import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { CompanySettings, PurchaseOrder } from '../types/quotation';
import {
  calculatePOTotals,
  formatDateDisplay,
  formatINR,
  numberToIndianWords,
} from './formatters';

const NAVY: [number, number, number] = [7, 29, 54]; // #071D36
const NAVY_MID: [number, number, number] = [18, 52, 92];
const YELLOW: [number, number, number] = [245, 181, 27]; // #F5B51B
const SLATE_DARK: [number, number, number] = [30, 41, 59];
const SLATE_MUTED: [number, number, number] = [100, 116, 139];
const BORDER_LIGHT: [number, number, number] = [226, 232, 240];
const SURFACE_TINT: [number, number, number] = [244, 246, 249];
const WHITE: [number, number, number] = [255, 255, 255];

interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
  format: 'PNG' | 'JPEG';
}

async function loadImageForPdf(url: string): Promise<LoadedImage | null> {
  if (!url) return null;
  try {
    return await new Promise<LoadedImage | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 400;
          canvas.height = img.naturalHeight || 120;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0);
          const dataUrl = canvas.toDataURL('image/png');
          resolve({
            dataUrl,
            width: canvas.width,
            height: canvas.height,
            format: 'PNG',
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  } catch {
    return null;
  }
}

export async function generatePurchaseOrderPdfDoc(
  po: PurchaseOrder,
  settings: CompanySettings
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const marginX = 15;
  const contentWidth = pageWidth - marginX * 2; // 180mm
  const footerReserved = 16;
  const maxBodyY = pageHeight - footerReserved - 4; // 277mm

  const logoImage = await loadImageForPdf(settings.logoUrl);
  const computed = calculatePOTotals(po.lineItems, po.gstEnabled);

  const drawContinuationHeader = (sectionLabel: string) => {
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, pageWidth, 13, 'F');
    doc.setFillColor(...YELLOW);
    doc.rect(0, 13, pageWidth, 1.4, 'F');
    doc.setFillColor(...YELLOW);
    doc.rect(0, 0, 3, 13, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...WHITE);
    doc.text(settings.companyName || 'TM INDUSTRIAL SOLUTION', marginX, 8.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(215, 224, 236);
    doc.text(
      `${sectionLabel}   |   ${po.poNumber}   |   ${formatDateDisplay(po.poDate)}`,
      pageWidth - marginX,
      8.2,
      { align: 'right' }
    );
  };

  let cursorY = 0;

  const ensureSpace = (neededH: number, continuationLabel: string) => {
    if (cursorY + neededH > maxBodyY) {
      doc.addPage();
      drawContinuationHeader(continuationLabel);
      cursorY = 22;
    }
  };

  // =========================================================================
  // LETTERHEAD BANNER (PAGE 1)
  // =========================================================================
  const headerHeight = 36;
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');
  doc.setFillColor(...YELLOW);
  doc.rect(0, headerHeight, pageWidth, 2.2, 'F');
  doc.setFillColor(...YELLOW);
  doc.rect(0, 0, 3.5, headerHeight, 'F');

  if (logoImage) {
    const maxLogoH = 14;
    const maxLogoW = 46;
    const ratio = logoImage.width / logoImage.height;
    let drawW = maxLogoH * ratio;
    let drawH = maxLogoH;
    if (drawW > maxLogoW) {
      drawW = maxLogoW;
      drawH = drawW / ratio;
    }
    doc.addImage(logoImage.dataUrl, logoImage.format, marginX, 5.5, drawW, drawH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(...WHITE);
    doc.text(settings.companyName || 'TM INDUSTRIAL SOLUTION', marginX, 25.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...YELLOW);
    doc.text(
      (settings.tagline || 'THE INTELLIGENCE BEHIND RELIABLE MACHINES.').toUpperCase(),
      marginX,
      30.5
    );
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(...WHITE);
    doc.text(settings.companyName || 'TM INDUSTRIAL SOLUTION', marginX, 16);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...YELLOW);
    doc.text(
      (settings.tagline || 'THE INTELLIGENCE BEHIND RELIABLE MACHINES.').toUpperCase(),
      marginX,
      22.5
    );
  }

  // Right-aligned Company Contact Information
  const contactLines: string[] = [];
  if (settings.contactPerson) contactLines.push(`Contact: ${settings.contactPerson}`);
  if (settings.phone) contactLines.push(`Phone: ${settings.phone}`);
  if (settings.email) contactLines.push(`Email: ${settings.email}`);
  if (settings.website) contactLines.push(`Web: ${settings.website.replace(/^https?:\/\//i, '')}`);
  if (settings.gstin) contactLines.push(`GSTIN: ${settings.gstin}`);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(235, 241, 248);
  let contactY = 8.2;
  contactLines.slice(0, 5).forEach((line) => {
    doc.text(line, pageWidth - marginX, contactY, { align: 'right' });
    contactY += 4.5;
  });

  if (settings.address) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const addrLines = doc.splitTextToSize(settings.address, 86);
    doc.setTextColor(198, 211, 226);
    doc.text(addrLines[0] || '', pageWidth - marginX, 32.5, { align: 'right' });
  }

  cursorY = headerHeight + 10.5;

  // =========================================================================
  // TITLE & PO METADATA STRIP
  // =========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...YELLOW);
  doc.text('OFFICIAL PROCUREMENT ORDER', marginX, cursorY - 2.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19.5);
  doc.setTextColor(...NAVY);
  doc.text('PURCHASE ORDER', marginX, cursorY + 4.8);

  doc.setFillColor(...YELLOW);
  doc.rect(marginX, cursorY + 7, 26, 1.3, 'F');

  const metaBoxW = 104;
  const metaBoxX = pageWidth - marginX - metaBoxW;
  const metaBoxY = cursorY - 5;
  doc.setFillColor(...SURFACE_TINT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.35);
  doc.roundedRect(metaBoxX, metaBoxY, metaBoxW, 15.5, 1.5, 1.5, 'FD');

  const colW = metaBoxW / 3;
  const drawMetaCell = (label: string, val: string, index: number) => {
    const x = metaBoxX + index * colW + 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(label.toUpperCase(), x, metaBoxY + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    const clipped = doc.splitTextToSize(val || '—', colW - 4.5) as string[];
    doc.text(clipped[0] || '—', x, metaBoxY + 11.4);
  };

  drawMetaCell('PO Number', po.poNumber, 0);
  drawMetaCell('PO Date', formatDateDisplay(po.poDate), 1);
  drawMetaCell('Delivery Date', po.deliveryDate ? formatDateDisplay(po.deliveryDate) : 'As Agreed', 2);

  cursorY += 15.5;

  // =========================================================================
  // CUSTOMER / PARTY DETAILS CARD & ORDER / DELIVERY CARD
  // =========================================================================
  const cardsTopY = cursorY;
  const leftColW = 104;
  const rightColX = marginX + leftColW + 6;
  const rightColW = contentWidth - leftColW - 6;

  const cust = po.customer;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const addressLines = cust.address
    ? (doc.splitTextToSize(cust.address, leftColW - 10) as string[])
    : [];

  const leftMetaLines: string[] = [];
  if (cust.contactPerson) {
    leftMetaLines.push(
      `Contact: ${cust.contactPerson}${cust.designation ? ` (${cust.designation})` : ''}`
    );
  }
  if (cust.phone) leftMetaLines.push(`Phone: ${cust.phone}`);
  if (cust.email) leftMetaLines.push(`Email: ${cust.email}`);
  const gstState = [
    cust.gstin ? `GSTIN: ${cust.gstin}` : '',
    cust.state ? `State: ${cust.state}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  if (gstState) leftMetaLines.push(gstState);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  const wrappedLeftMeta = leftMetaLines.flatMap(
    (line) => doc.splitTextToSize(line, leftColW - 10) as string[]
  );

  const orderRows: [string, string][] = [
    ['Reference', po.referenceNumber || 'Direct PO'],
    ['Prepared By', po.preparedBy || settings.contactPerson || 'Rinkesh Patel'],
    ['Tax Basis', po.gstEnabled ? 'GST Applicable' : 'Without GST'],
    ['Currency', 'Indian Rupees (INR)'],
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const wrappedOrderRows = orderRows.map(([label, val]) => ({
    label,
    lines: (doc.splitTextToSize(val, rightColW - 29) as string[]).slice(0, 2),
  }));

  const deliveryLines =
    po.deliveryAddress && po.deliveryAddress.trim()
      ? (doc.splitTextToSize(po.deliveryAddress.trim(), rightColW - 10) as string[]).slice(0, 3)
      : [];

  const measuredLeftH =
    15 +
    (addressLines.length > 0 ? addressLines.length * 4 + 1.5 : 0) +
    wrappedLeftMeta.length * 4.2 +
    4;
  const measuredRightH =
    13 +
    wrappedOrderRows.reduce((sum, r) => sum + Math.max(1, r.lines.length) * 3.9 + 1, 0) +
    (deliveryLines.length > 0 ? 5.5 + deliveryLines.length * 3.8 : 0) +
    4;

  const boxHeight = Math.max(36, measuredLeftH, measuredRightH);

  doc.setFillColor(...WHITE);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, cardsTopY, leftColW, boxHeight, 1.5, 1.5, 'FD');
  doc.roundedRect(rightColX, cardsTopY, rightColW, boxHeight, 1.5, 1.5, 'FD');

  doc.setFillColor(...YELLOW);
  doc.rect(marginX, cardsTopY, 1.5, boxHeight, 'F');
  doc.setFillColor(...NAVY);
  doc.rect(rightColX, cardsTopY, 1.5, boxHeight, 'F');

  // Left card: Customer / Party Details
  let ly = cardsTopY + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('TO / CUSTOMER & PARTY DETAILS', marginX + 5.2, ly);
  ly += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  const compLines = doc.splitTextToSize(cust.companyName || 'Customer / Vendor', leftColW - 10) as string[];
  doc.text(compLines[0] || 'Customer / Vendor', marginX + 5.2, ly);
  ly += 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_DARK);
  addressLines.forEach((line) => {
    doc.text(line, marginX + 5.2, ly);
    ly += 4;
  });
  if (addressLines.length > 0) ly += 1;

  doc.setFontSize(8.1);
  wrappedLeftMeta.forEach((line) => {
    doc.text(line, marginX + 5.2, ly);
    ly += 4.2;
  });

  // Right card: Order & Delivery Details
  let ry = cardsTopY + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('ORDER & DELIVERY DETAILS', rightColX + 5.2, ry);
  ry += 5.4;

  wrappedOrderRows.forEach(({ label, lines }) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(`${label}:`, rightColX + 5.2, ry);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_DARK);
    lines.forEach((line, lIdx) => {
      doc.text(line, rightColX + 25.5, ry + lIdx * 3.9);
    });
    ry += Math.max(1, lines.length) * 3.9 + 1;
  });

  if (deliveryLines.length > 0) {
    ry += 1.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...NAVY);
    doc.text('DELIVERY ADDRESS:', rightColX + 5.2, ry);
    ry += 3.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.7);
    doc.setTextColor(...SLATE_DARK);
    deliveryLines.forEach((line) => {
      doc.text(line, rightColX + 5.2, ry);
      ry += 3.8;
    });
  }

  cursorY = cardsTopY + boxHeight + 6;

  // =========================================================================
  // SUBJECT BAND (Measured AFTER setting exact font & size so it never overflows)
  // =========================================================================
  const subjectText = (po.subject || 'Purchase Order for Supply of Goods / Services').trim();
  const subjectTextX = marginX + 25;
  const subjectMaxWidth = contentWidth - 30;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  const subjectLines = doc.splitTextToSize(subjectText, subjectMaxWidth) as string[];
  const subjectLineH = 4.5;
  const subjectBoxH =
    subjectLines.length <= 1 ? 11 : Math.max(14, subjectLines.length * subjectLineH + 6);
  const subjectFirstLineY = subjectLines.length <= 1 ? cursorY + 6.8 : cursorY + 6.3;

  doc.setFillColor(...SURFACE_TINT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.roundedRect(marginX, cursorY, contentWidth, subjectBoxH, 1.5, 1.5, 'FD');
  doc.setFillColor(...NAVY);
  doc.rect(marginX, cursorY, 2.5, subjectBoxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text('SUBJECT:', marginX + 6, subjectFirstLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...SLATE_DARK);
  subjectLines.forEach((line, idx) => {
    doc.text(line, subjectTextX, subjectFirstLineY + idx * subjectLineH);
  });

  cursorY += subjectBoxH + 6;

  // =========================================================================
  // LINE ITEMS TABLE (Auto multi-page pagination with repeating header)
  // =========================================================================
  const tableHead = po.gstEnabled
    ? [['Sr.', 'Item Description', 'Qty', 'Unit', 'Rate (INR)', 'GST %', 'GST Amt (INR)', 'Total (INR)']]
    : [['Sr.', 'Item Description', 'Qty', 'Unit', 'Rate (INR)', 'Total (INR)']];

  const tableBody = computed.items.map((item, idx) =>
    po.gstEnabled
      ? [
          String(idx + 1),
          item.description || 'Item',
          String(item.quantity),
          item.unit || 'Nos',
          formatINR(item.rate, false),
          `${item.gstRate}%`,
          formatINR(item.gstAmount, false),
          formatINR(item.totalAmount, false),
        ]
      : [
          String(idx + 1),
          item.description || 'Item',
          String(item.quantity),
          item.unit || 'Nos',
          formatINR(item.rate, false),
          formatINR(item.totalAmount, false),
        ]
  );

  autoTable(doc, {
    startY: cursorY,
    head: tableHead,
    body: tableBody,
    theme: 'grid',
    margin: { left: marginX, right: marginX, top: 20, bottom: footerReserved + 4 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader('PURCHASE ORDER (CONTINUED)');
      }
    },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.6, right: 2.6, bottom: 2.6, left: 2.6 },
      textColor: SLATE_DARK,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.25,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 7.6,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [249, 250, 252],
    },
    columnStyles: po.gstEnabled
      ? {
          0: { halign: 'center', cellWidth: 9 },
          1: { halign: 'left', cellWidth: 55 },
          2: { halign: 'center', cellWidth: 11 },
          3: { halign: 'center', cellWidth: 16 },
          4: { halign: 'right', cellWidth: 25 },
          5: { halign: 'center', cellWidth: 13 },
          6: { halign: 'right', cellWidth: 24 },
          7: { halign: 'right', cellWidth: 27, fontStyle: 'bold', textColor: NAVY },
        }
      : {
          0: { halign: 'center', cellWidth: 10 },
          1: { halign: 'left', cellWidth: 82 },
          2: { halign: 'center', cellWidth: 14 },
          3: { halign: 'center', cellWidth: 18 },
          4: { halign: 'right', cellWidth: 28 },
          5: { halign: 'right', cellWidth: 28, fontStyle: 'bold', textColor: NAVY },
        },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cursorY = ((doc as any).lastAutoTable?.finalY ?? cursorY) + 5;

  // =========================================================================
  // TOTALS SUMMARY + GST BREAKDOWN + AMOUNT IN WORDS
  // =========================================================================
  const gstRowsCount = po.gstEnabled ? computed.gstBreakdown.length : 0;
  const estimatedSummaryH = 22 + gstRowsCount * 5.8 + 8;
  ensureSpace(estimatedSummaryH, 'PURCHASE ORDER — SUMMARY & TERMS');

  const summaryW = 84;
  const summaryX = pageWidth - marginX - summaryW;
  let sy = cursorY;

  const drawSummaryRow = (label: string, value: string, highlight = false, subtle = false) => {
    if (highlight) {
      doc.setFillColor(...NAVY);
      doc.rect(summaryX, sy, summaryW, 7.8, 'F');
      doc.setFillColor(...YELLOW);
      doc.rect(summaryX, sy, 2, 7.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...WHITE);
      doc.text(label, summaryX + 4.5, sy + 5.2);
      doc.setTextColor(...YELLOW);
      doc.text(value, summaryX + summaryW - 3.2, sy + 5.2, { align: 'right' });
      sy += 7.8;
    } else {
      doc.setFillColor(...(subtle ? WHITE : SURFACE_TINT));
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.25);
      doc.rect(summaryX, sy, summaryW, 6, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(subtle ? 7.5 : 8);
      doc.setTextColor(...(subtle ? SLATE_MUTED : SLATE_DARK));
      doc.text(label, summaryX + 3.8, sy + 4.1);
      doc.setFont('helvetica', subtle ? 'normal' : 'bold');
      doc.setTextColor(...NAVY);
      doc.text(value, summaryX + summaryW - 3.2, sy + 4.1, { align: 'right' });
      sy += 6;
    }
  };

  drawSummaryRow('Subtotal (Taxable Value)', formatINR(computed.subtotal, false));
  if (po.gstEnabled) {
    if (computed.gstBreakdown.length > 1) {
      computed.gstBreakdown.forEach((row) => {
        drawSummaryRow(
          `GST @ ${row.gstRate}% (on ${formatINR(row.taxableValue, false)})`,
          formatINR(row.gstAmount, false),
          false,
          true
        );
      });
    } else if (computed.gstBreakdown.length === 1) {
      drawSummaryRow(
        `GST @ ${computed.gstBreakdown[0].gstRate}%`,
        formatINR(computed.totalGst, false)
      );
    }
    if (computed.gstBreakdown.length !== 1) {
      drawSummaryRow('Total GST', formatINR(computed.totalGst, false));
    }
  }
  drawSummaryRow('GRAND TOTAL', formatINR(computed.grandTotal, false), true);

  // Left side: Amount in Words
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...NAVY);
  doc.text('AMOUNT IN WORDS:', marginX, cursorY + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_DARK);
  const wordsWrapped = doc.splitTextToSize(
    numberToIndianWords(computed.grandTotal),
    summaryX - marginX - 6
  ) as string[];
  doc.text(wordsWrapped, marginX, cursorY + 8.6);

  const leftBottomY = cursorY + 9.5 + wordsWrapped.length * 4;
  cursorY = Math.max(sy, leftBottomY) + 6;

  // =========================================================================
  // SUB-HEADING HELPER
  // =========================================================================
  const drawSubHeading = (label: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(...NAVY);
    doc.text(label.toUpperCase(), marginX, cursorY);
    doc.setDrawColor(...YELLOW);
    doc.setLineWidth(0.7);
    doc.line(marginX, cursorY + 1.5, marginX + 20, cursorY + 1.5);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(marginX + 20, cursorY + 1.5, pageWidth - marginX, cursorY + 1.5);
    cursorY += 5.5;
  };

  // =========================================================================
  // PAYMENT TERMS
  // =========================================================================
  if (po.paymentTerms && po.paymentTerms.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    const ptLines = doc.splitTextToSize(po.paymentTerms.trim(), contentWidth) as string[];
    ensureSpace(8 + ptLines.length * 3.9 + 3, 'PURCHASE ORDER — TERMS & CONDITIONS');
    drawSubHeading('Payment Terms');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(...SLATE_DARK);
    doc.text(ptLines, marginX, cursorY);
    cursorY += ptLines.length * 3.9 + 4.5;
  }

  // =========================================================================
  // SPECIAL / DELIVERY NOTES
  // =========================================================================
  if (po.notes && po.notes.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    const noteLines = doc.splitTextToSize(po.notes.trim(), contentWidth) as string[];
    ensureSpace(8 + noteLines.length * 3.9 + 3, 'PURCHASE ORDER — TERMS & CONDITIONS');
    drawSubHeading('Delivery & Special Instructions');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.1);
    doc.setTextColor(...SLATE_DARK);
    doc.text(noteLines, marginX, cursorY);
    cursorY += noteLines.length * 3.9 + 4.5;
  }

  // =========================================================================
  // PURCHASE ORDER TERMS & CONDITIONS (Auto-paginates cleanly if long)
  // =========================================================================
  const cleanTerms = (po.terms || []).map((t) => t.trim()).filter(Boolean);
  if (cleanTerms.length > 0) {
    ensureSpace(18, 'PURCHASE ORDER — TERMS & CONDITIONS');
    drawSubHeading('Terms & Conditions');

    const termFont = 7.9;
    const termLineH = 3.7;
    const termGap = 1.2;

    cleanTerms.forEach((term, idx) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(termFont);
      const wrapped = doc.splitTextToSize(term, contentWidth - 7) as string[];
      const neededH = wrapped.length * termLineH + termGap;
      ensureSpace(neededH + 2, 'PURCHASE ORDER — TERMS & CONDITIONS');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(termFont);
      doc.setTextColor(...NAVY);
      doc.text(`${idx + 1}.`, marginX, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(termFont);
      doc.setTextColor(...SLATE_DARK);
      doc.text(wrapped, marginX + 5.5, cursorY);
      cursorY += neededH;
    });
    cursorY += 3;
  }

  // =========================================================================
  // AUTHORIZED SIGNATORY & ACCEPTANCE BLOCK
  // =========================================================================
  const signatoryH = 31;
  ensureSpace(signatoryH + 2, 'PURCHASE ORDER — AUTHORIZATION');

  const sigStartY = Math.max(cursorY + 2, maxBodyY - signatoryH);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.3);
  doc.line(marginX, sigStartY, pageWidth - marginX, sigStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_DARK);
  doc.text(
    'Please acknowledge receipt of this Purchase Order and confirm delivery schedule.',
    marginX,
    sigStartY + 5
  );

  // Left side: Issuing company signatory
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...NAVY);
  doc.text(`For ${settings.companyName || 'TM INDUSTRIAL SOLUTION'}`, marginX, sigStartY + 11.5);

  doc.setDrawColor(...NAVY_MID);
  doc.setLineWidth(0.4);
  doc.line(marginX, sigStartY + 21, marginX + 54, sigStartY + 21);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...NAVY);
  doc.text(
    settings.signatoryName || settings.contactPerson || 'Rinkesh Patel',
    marginX,
    sigStartY + 25
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(settings.signatoryTitle || 'Authorized Signatory', marginX, sigStartY + 28.6);

  // Right side: Vendor / Party acceptance block
  const rightSigX = pageWidth - marginX - 58;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Order Acknowledged & Accepted By', rightSigX, sigStartY + 11.5);

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.4);
  doc.line(rightSigX, sigStartY + 21, pageWidth - marginX, sigStartY + 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Signature, Name & Company Stamp', rightSigX, sigStartY + 25.2);

  // =========================================================================
  // CONSISTENT FOOTER WITH PAGE NUMBERS ON EVERY PAGE
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageHeight - 9.5;

    doc.setDrawColor(...YELLOW);
    doc.setLineWidth(0.6);
    doc.line(marginX, footerY - 3.5, marginX + 26, footerY - 3.5);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(marginX + 26, footerY - 3.5, pageWidth - marginX, footerY - 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...SLATE_MUTED);
    const leftFooter = [
      settings.companyName || 'TM INDUSTRIAL SOLUTION',
      settings.phone,
      settings.email,
      settings.website ? settings.website.replace(/^https?:\/\//i, '') : '',
    ]
      .filter(Boolean)
      .join('  |  ');
    doc.text(leftFooter, marginX, footerY + 0.8);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, footerY + 0.8, { align: 'right' });
  }

  return doc;
}

export async function downloadPurchaseOrderPdf(po: PurchaseOrder, settings: CompanySettings) {
  const doc = await generatePurchaseOrderPdfDoc(po, settings);
  const safeNum = (po.poNumber || 'Purchase_Order').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeCust = (po.customer.companyName || 'Customer')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .slice(0, 32);
  doc.save(`${safeNum}_${safeCust}.pdf`);
}

export async function printPurchaseOrderPdf(po: PurchaseOrder, settings: CompanySettings) {
  const doc = await generatePurchaseOrderPdfDoc(po, settings);
  doc.autoPrint();
  const blobUrl = doc.output('bloburl');
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = String(blobUrl);
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      void downloadPurchaseOrderPdf(po, settings);
    }
    setTimeout(() => {
      document.body.removeChild(iframe);
    }, 60000);
  };
}
