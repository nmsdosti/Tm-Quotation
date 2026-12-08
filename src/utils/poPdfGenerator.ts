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
  const footerReserved = 15;
  const maxBodyY = pageHeight - footerReserved - 3; // 279mm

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

  const startContinuationPage = (label: string) => {
    doc.addPage();
    drawContinuationHeader(label);
    cursorY = 21;
  };

  const ensureSpace = (neededH: number, continuationLabel: string) => {
    if (cursorY + neededH > maxBodyY) {
      startContinuationPage(continuationLabel);
    }
  };

  // =========================================================================
  // LETTERHEAD BANNER (PAGE 1)
  // =========================================================================
  const headerHeight = 33;
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');
  doc.setFillColor(...YELLOW);
  doc.rect(0, headerHeight, pageWidth, 2, 'F');
  doc.setFillColor(...YELLOW);
  doc.rect(0, 0, 3.5, headerHeight, 'F');

  if (logoImage) {
    const maxLogoH = 13;
    const maxLogoW = 44;
    const ratio = logoImage.width / logoImage.height;
    let drawW = maxLogoH * ratio;
    let drawH = maxLogoH;
    if (drawW > maxLogoW) {
      drawW = maxLogoW;
      drawH = drawW / ratio;
    }
    doc.addImage(logoImage.dataUrl, logoImage.format, marginX, 4.8, drawW, drawH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...WHITE);
    doc.text(settings.companyName || 'TM INDUSTRIAL SOLUTION', marginX, 23.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...YELLOW);
    doc.text(
      (settings.tagline || 'THE INTELLIGENCE BEHIND RELIABLE MACHINES.').toUpperCase(),
      marginX,
      28.2
    );
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16.5);
    doc.setTextColor(...WHITE);
    doc.text(settings.companyName || 'TM INDUSTRIAL SOLUTION', marginX, 15);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...YELLOW);
    doc.text(
      (settings.tagline || 'THE INTELLIGENCE BEHIND RELIABLE MACHINES.').toUpperCase(),
      marginX,
      21.2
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
  doc.setFontSize(7.6);
  doc.setTextColor(235, 241, 248);
  let contactY = 7.4;
  contactLines.slice(0, 5).forEach((line) => {
    doc.text(line, pageWidth - marginX, contactY, { align: 'right' });
    contactY += 4.2;
  });

  if (settings.address) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    const addrLines = doc.splitTextToSize(settings.address, 86);
    doc.setTextColor(198, 211, 226);
    doc.text(addrLines[0] || '', pageWidth - marginX, 29.8, { align: 'right' });
  }

  cursorY = headerHeight + 9;

  // =========================================================================
  // TITLE & PO METADATA STRIP
  // =========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(...YELLOW);
  doc.text('OFFICIAL PROCUREMENT ORDER', marginX, cursorY - 2.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18.5);
  doc.setTextColor(...NAVY);
  doc.text('PURCHASE ORDER', marginX, cursorY + 4.6);

  doc.setFillColor(...YELLOW);
  doc.rect(marginX, cursorY + 6.6, 25, 1.2, 'F');

  const metaBoxW = 104;
  const metaBoxX = pageWidth - marginX - metaBoxW;
  const metaBoxY = cursorY - 4.6;
  doc.setFillColor(...SURFACE_TINT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.35);
  doc.roundedRect(metaBoxX, metaBoxY, metaBoxW, 14.2, 1.5, 1.5, 'FD');

  const colW = metaBoxW / 3;
  const drawMetaCell = (label: string, val: string, index: number) => {
    const x = metaBoxX + index * colW + 3;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(label.toUpperCase(), x, metaBoxY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...NAVY);
    const clipped = doc.splitTextToSize(val || '—', colW - 4.5) as string[];
    doc.text(clipped[0] || '—', x, metaBoxY + 10.6);
  };

  drawMetaCell('PO Number', po.poNumber, 0);
  drawMetaCell('PO Date', formatDateDisplay(po.poDate), 1);
  drawMetaCell('Delivery Date', po.deliveryDate ? formatDateDisplay(po.deliveryDate) : 'As Agreed', 2);

  cursorY += 13.5;

  // =========================================================================
  // CUSTOMER / PARTY DETAILS CARD & ORDER / DELIVERY CARD
  // =========================================================================
  const cardsTopY = cursorY;
  const leftColW = 104;
  const rightColX = marginX + leftColW + 6;
  const rightColW = contentWidth - leftColW - 6;

  const cust = po.customer;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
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
  doc.setFontSize(7.9);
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
  doc.setFontSize(7.7);
  const wrappedOrderRows = orderRows.map(([label, val]) => ({
    label,
    lines: (doc.splitTextToSize(val, rightColW - 29) as string[]).slice(0, 2),
  }));

  const deliveryLines =
    po.deliveryAddress && po.deliveryAddress.trim()
      ? (doc.splitTextToSize(po.deliveryAddress.trim(), rightColW - 10) as string[]).slice(0, 3)
      : [];

  const measuredLeftH =
    13.5 +
    (addressLines.length > 0 ? addressLines.length * 3.8 + 1 : 0) +
    wrappedLeftMeta.length * 3.9 +
    3;
  const measuredRightH =
    12 +
    wrappedOrderRows.reduce((sum, r) => sum + Math.max(1, r.lines.length) * 3.8 + 0.9, 0) +
    (deliveryLines.length > 0 ? 5 + deliveryLines.length * 3.6 : 0) +
    3;

  const boxHeight = Math.max(30, measuredLeftH, measuredRightH);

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
  let ly = cardsTopY + 5.4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('TO / CUSTOMER & PARTY DETAILS', marginX + 5.2, ly);
  ly += 4.6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.2);
  doc.setTextColor(...NAVY);
  const compLines = doc.splitTextToSize(cust.companyName || 'Customer / Vendor', leftColW - 10) as string[];
  doc.text(compLines[0] || 'Customer / Vendor', marginX + 5.2, ly);
  ly += 4.4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_DARK);
  addressLines.forEach((line) => {
    doc.text(line, marginX + 5.2, ly);
    ly += 3.8;
  });
  if (addressLines.length > 0) ly += 0.8;

  doc.setFontSize(7.9);
  wrappedLeftMeta.forEach((line) => {
    doc.text(line, marginX + 5.2, ly);
    ly += 3.9;
  });

  // Right card: Order & Delivery Details
  let ry = cardsTopY + 5.4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('ORDER & DELIVERY DETAILS', rightColX + 5.2, ry);
  ry += 5;

  wrappedOrderRows.forEach(({ label, lines }) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.7);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(`${label}:`, rightColX + 5.2, ry);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.7);
    doc.setTextColor(...SLATE_DARK);
    lines.forEach((line, lIdx) => {
      doc.text(line, rightColX + 25.5, ry + lIdx * 3.8);
    });
    ry += Math.max(1, lines.length) * 3.8 + 0.9;
  });

  if (deliveryLines.length > 0) {
    ry += 1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...NAVY);
    doc.text('DELIVERY ADDRESS:', rightColX + 5.2, ry);
    ry += 3.6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_DARK);
    deliveryLines.forEach((line) => {
      doc.text(line, rightColX + 5.2, ry);
      ry += 3.6;
    });
  }

  cursorY = cardsTopY + boxHeight + 4.5;

  // =========================================================================
  // SUBJECT BAND (Measured AFTER setting exact font & size so it never overflows)
  // =========================================================================
  const subjectText = (po.subject || 'Purchase Order for Supply of Goods / Services').trim();
  const subjectTextX = marginX + 24;
  const subjectMaxWidth = contentWidth - 29;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const subjectLines = doc.splitTextToSize(subjectText, subjectMaxWidth) as string[];
  const subjectLineH = 4.3;
  const subjectBoxH =
    subjectLines.length <= 1 ? 9.8 : Math.max(13, subjectLines.length * subjectLineH + 5.2);
  const subjectFirstLineY = subjectLines.length <= 1 ? cursorY + 6.1 : cursorY + 5.8;

  doc.setFillColor(...SURFACE_TINT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.roundedRect(marginX, cursorY, contentWidth, subjectBoxH, 1.5, 1.5, 'FD');
  doc.setFillColor(...NAVY);
  doc.rect(marginX, cursorY, 2.5, subjectBoxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('SUBJECT:', marginX + 5.5, subjectFirstLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE_DARK);
  subjectLines.forEach((line, idx) => {
    doc.text(line, subjectTextX, subjectFirstLineY + idx * subjectLineH);
  });

  cursorY += subjectBoxH + 4.5;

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
      fontSize: 7.9,
      cellPadding: { top: 2.3, right: 2.4, bottom: 2.3, left: 2.4 },
      textColor: SLATE_DARK,
      lineColor: BORDER_LIGHT,
      lineWidth: 0.25,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: WHITE,
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [249, 250, 252],
    },
    columnStyles: po.gstEnabled
      ? {
          0: { halign: 'center', cellWidth: 9 },
          1: { halign: 'left', cellWidth: 53.5 },
          2: { halign: 'center', cellWidth: 11 },
          3: { halign: 'center', cellWidth: 15.5 },
          4: { halign: 'right', cellWidth: 25 },
          5: { halign: 'center', cellWidth: 15 },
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
  cursorY = ((doc as any).lastAutoTable?.finalY ?? cursorY) + 4.5;

  // =========================================================================
  // TOTALS SUMMARY + GST BREAKDOWN + AMOUNT IN WORDS
  // =========================================================================
  const gstRowsCount = po.gstEnabled ? computed.gstBreakdown.length : 0;
  const estimatedSummaryH = 20 + gstRowsCount * 5.6 + 6;
  ensureSpace(estimatedSummaryH, 'PURCHASE ORDER — SUMMARY & TERMS');

  const summaryW = 84;
  const summaryX = pageWidth - marginX - summaryW;
  let sy = cursorY;

  const drawSummaryRow = (label: string, value: string, highlight = false, subtle = false) => {
    if (highlight) {
      doc.setFillColor(...NAVY);
      doc.rect(summaryX, sy, summaryW, 7.2, 'F');
      doc.setFillColor(...YELLOW);
      doc.rect(summaryX, sy, 2, 7.2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...WHITE);
      doc.text(label, summaryX + 4.5, sy + 4.9);
      doc.setTextColor(...YELLOW);
      doc.text(value, summaryX + summaryW - 3.2, sy + 4.9, { align: 'right' });
      sy += 7.2;
    } else {
      doc.setFillColor(...(subtle ? WHITE : SURFACE_TINT));
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.25);
      doc.rect(summaryX, sy, summaryW, 5.6, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(subtle ? 7.4 : 7.9);
      doc.setTextColor(...(subtle ? SLATE_MUTED : SLATE_DARK));
      doc.text(label, summaryX + 3.8, sy + 3.9);
      doc.setFont('helvetica', subtle ? 'normal' : 'bold');
      doc.setTextColor(...NAVY);
      doc.text(value, summaryX + summaryW - 3.2, sy + 3.9, { align: 'right' });
      sy += 5.6;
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
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('AMOUNT IN WORDS:', marginX, cursorY + 3.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_DARK);
  const wordsWrapped = doc.splitTextToSize(
    numberToIndianWords(computed.grandTotal),
    summaryX - marginX - 6
  ) as string[];
  doc.text(wordsWrapped, marginX, cursorY + 8.1);

  const leftBottomY = cursorY + 8.8 + wordsWrapped.length * 3.8;
  cursorY = Math.max(sy, leftBottomY) + 5;

  // =========================================================================
  // SUB-HEADING HELPER
  // =========================================================================
  const drawSubHeading = (label: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    doc.text(label.toUpperCase(), marginX, cursorY);
    doc.setDrawColor(...YELLOW);
    doc.setLineWidth(0.7);
    doc.line(marginX, cursorY + 1.4, marginX + 20, cursorY + 1.4);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(marginX + 20, cursorY + 1.4, pageWidth - marginX, cursorY + 1.4);
    cursorY += 5;
  };

  // =========================================================================
  // PAYMENT TERMS
  // =========================================================================
  if (po.paymentTerms && po.paymentTerms.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const ptLines = doc.splitTextToSize(po.paymentTerms.trim(), contentWidth) as string[];
    ensureSpace(8 + ptLines.length * 3.7 + 3, 'PURCHASE ORDER — TERMS & CONDITIONS');
    drawSubHeading('Payment Terms');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_DARK);
    doc.text(ptLines, marginX, cursorY);
    cursorY += ptLines.length * 3.7 + 3.8;
  }

  // =========================================================================
  // SPECIAL / DELIVERY NOTES
  // =========================================================================
  if (po.notes && po.notes.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const noteLines = doc.splitTextToSize(po.notes.trim(), contentWidth) as string[];
    ensureSpace(8 + noteLines.length * 3.7 + 3, 'PURCHASE ORDER — TERMS & CONDITIONS');
    drawSubHeading('Delivery & Special Instructions');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_DARK);
    doc.text(noteLines, marginX, cursorY);
    cursorY += noteLines.length * 3.7 + 3.8;
  }

  // =========================================================================
  // PURCHASE ORDER TERMS & CONDITIONS + ANTI-ORPHAN SIGNATORY PLANNING
  // =========================================================================
  const signatoryH = 27;
  const cleanTerms = (po.terms || []).map((t) => t.trim()).filter(Boolean);

  const measureTerms = (fontSize: number, lineH: number, gap: number) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    const items = cleanTerms.map((term) => {
      const wrapped = doc.splitTextToSize(term, contentWidth - 7) as string[];
      return { wrapped, height: wrapped.length * lineH + gap };
    });
    const totalTermsH = 5 + items.reduce((sum, item) => sum + item.height, 0) + 2;
    return { items, totalTermsH, fontSize, lineH, gap };
  };

  if (cleanTerms.length > 0) {
    const remaining = maxBodyY - cursorY;
    const normalLayout = measureTerms(7.7, 3.5, 1.0);
    const compactLayout = measureTerms(7.1, 3.15, 0.7);

    let chosen = normalLayout;

    // If normal Terms + Signatory slightly overflow the current page, tighten to compact mode
    // so standard POs stay neatly on 1 page without spilling just the signature onto Page 2.
    if (normalLayout.totalTermsH + signatoryH + 2 > remaining) {
      if (compactLayout.totalTermsH + signatoryH + 2 <= remaining) {
        chosen = compactLayout;
      } else {
        // Genuine multi-page overflow: check how many terms fit on the current page.
        // If fewer than 3 terms fit (or if the entire Terms + Signatory block fits cleanly
        // on a fresh page and < half the terms fit here), move the entire Terms + Signatory
        // section to the next page so Page 2 is balanced and never looks nearly blank.
        let fitCount = 0;
        let used = 5;
        for (const item of normalLayout.items) {
          if (used + item.height <= remaining - 2) {
            used += item.height;
            fitCount += 1;
          } else {
            break;
          }
        }
        const fitsEntirelyOnFreshPage =
          normalLayout.totalTermsH + signatoryH + 4 <= maxBodyY - 21;

        if (fitCount < 3 || (fitsEntirelyOnFreshPage && fitCount < Math.ceil(cleanTerms.length / 2))) {
          startContinuationPage('PURCHASE ORDER — TERMS & AUTHORIZATION');
          chosen = normalLayout;
        }
      }
    }

    drawSubHeading('Terms & Conditions');

    // Widow/orphan protection: if all terms fit on this page EXCEPT the signatory won't fit
    // afterwards, break 2 terms early so the final page holds the last terms + signatory together.
    const totalTermsRemainingAfterStart = chosen.items.reduce((s, it) => s + it.height, 0);
    const willOrphanSignatory =
      cursorY + totalTermsRemainingAfterStart <= maxBodyY &&
      cursorY + totalTermsRemainingAfterStart + signatoryH + 2 > maxBodyY &&
      chosen.items.length >= 4;
    const earlyBreakIndex = willOrphanSignatory ? chosen.items.length - 2 : -1;

    chosen.items.forEach((item, idx) => {
      if (idx === earlyBreakIndex || cursorY + item.height > maxBodyY) {
        startContinuationPage('PURCHASE ORDER — TERMS & AUTHORIZATION');
        drawSubHeading('Terms & Conditions (Continued)');
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(chosen.fontSize);
      doc.setTextColor(...NAVY);
      doc.text(`${idx + 1}.`, marginX, cursorY);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(chosen.fontSize);
      doc.setTextColor(...SLATE_DARK);
      doc.text(item.wrapped, marginX + 5.5, cursorY);
      cursorY += item.height;
    });
    cursorY += 2;
  }

  // =========================================================================
  // AUTHORIZED SIGNATORY & ACCEPTANCE BLOCK
  // =========================================================================
  ensureSpace(signatoryH + 2, 'PURCHASE ORDER — AUTHORIZATION');

  // Anchor neatly to bottom only when page is already well-filled (gap <= 32mm);
  // otherwise keep signatory close to content so there is never an awkward blank void.
  const bottomAnchoredY = maxBodyY - signatoryH;
  const sigStartY =
    bottomAnchoredY - cursorY <= 32 ? Math.max(cursorY + 2, bottomAnchoredY) : cursorY + 8;

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.3);
  doc.line(marginX, sigStartY, pageWidth - marginX, sigStartY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_DARK);
  doc.text(
    'Please acknowledge receipt of this Purchase Order and confirm delivery schedule.',
    marginX,
    sigStartY + 4.6
  );

  // Left side: Issuing company signatory
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(...NAVY);
  doc.text(`For ${settings.companyName || 'TM INDUSTRIAL SOLUTION'}`, marginX, sigStartY + 10.4);

  doc.setDrawColor(...NAVY_MID);
  doc.setLineWidth(0.4);
  doc.line(marginX, sigStartY + 19, marginX + 54, sigStartY + 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...NAVY);
  doc.text(
    settings.signatoryName || settings.contactPerson || 'Rinkesh Patel',
    marginX,
    sigStartY + 22.8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(settings.signatoryTitle || 'Authorized Signatory', marginX, sigStartY + 26.2);

  // Right side: Vendor / Party acceptance block
  const rightSigX = pageWidth - marginX - 58;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Order Acknowledged & Accepted By', rightSigX, sigStartY + 10.4);

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.4);
  doc.line(rightSigX, sigStartY + 19, pageWidth - marginX, sigStartY + 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Signature, Name & Company Stamp', rightSigX, sigStartY + 22.8);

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
