import React, { useState } from 'react';
import { Download, Edit3, Printer, X } from 'lucide-react';
import { CompanySettings, PurchaseOrder } from '../types/quotation';
import { downloadPurchaseOrderPdf, printPurchaseOrderPdf } from '../utils/poPdfGenerator';
import { PurchaseOrderDocumentView } from './PurchaseOrderDocumentView';
import { POStatusLabel } from './StatusBadge';

interface PurchaseOrderPreviewModalProps {
  purchaseOrder: PurchaseOrder | null;
  settings: CompanySettings;
  onClose: () => void;
  onEdit?: (po: PurchaseOrder) => void;
}

export const PurchaseOrderPreviewModal: React.FC<PurchaseOrderPreviewModalProps> = ({
  purchaseOrder,
  settings,
  onClose,
  onEdit,
}) => {
  const [busy, setBusy] = useState<'pdf' | 'print' | null>(null);

  if (!purchaseOrder) return null;

  const handleDownload = async () => {
    setBusy('pdf');
    try {
      await downloadPurchaseOrderPdf(purchaseOrder, settings);
    } finally {
      setBusy(null);
    }
  };

  const handlePrint = async () => {
    setBusy('print');
    try {
      await printPurchaseOrderPdf(purchaseOrder, settings);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#071D36]/65 backdrop-blur-[2px] flex flex-col">
      {/* Top Action Bar */}
      <div className="bg-[#071D36] text-white px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono font-bold text-sm text-[#F5B51B]">
                {purchaseOrder.poNumber}
              </span>
              <POStatusLabel status={purchaseOrder.status} />
            </div>
            <p className="text-xs text-slate-300 truncate max-w-md">
              {purchaseOrder.customer.companyName} — {purchaseOrder.subject}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(purchaseOrder);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit PO
            </button>
          )}
          <button
            type="button"
            disabled={busy !== null}
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            {busy === 'print' ? 'Preparing...' : 'Print'}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#071D36] bg-[#F5B51B] hover:bg-[#e5a610] rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {busy === 'pdf' ? 'Generating PDF...' : 'Download PDF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Document Preview */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex justify-center">
        <div className="w-full max-w-[820px]">
          <PurchaseOrderDocumentView purchaseOrder={purchaseOrder} settings={settings} />
        </div>
      </div>
    </div>
  );
};
