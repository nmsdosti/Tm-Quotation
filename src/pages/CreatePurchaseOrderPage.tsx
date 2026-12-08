import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Send,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { PurchaseOrderDocumentView } from '../components/PurchaseOrderDocumentView';
import { PurchaseOrderPreviewModal } from '../components/PurchaseOrderPreviewModal';
import {
  DEFAULT_PO_PAYMENT_TERMS,
  DEFAULT_PO_TERMS,
  DEFAULT_PO_UNIT_TYPES,
  INDIAN_STATES,
} from '../constants/defaults';
import { useAppData } from '../context/AppDataContext';
import {
  Customer,
  POLineItem,
  PurchaseOrder,
  PurchaseOrderStatus,
} from '../types/quotation';
import {
  addDaysISO,
  buildPurchaseOrderNumber,
  calculatePOLineItem,
  calculatePOTotals,
  formatINR,
  generateSafeId,
  getTodayISO,
  numberToIndianWords,
} from '../utils/formatters';
import { downloadPurchaseOrderPdf, printPurchaseOrderPdf } from '../utils/poPdfGenerator';

const PO_AUTOSAVE_KEY = 'tm_po_manager_autosave_draft_v1';

interface CreatePurchaseOrderPageProps {
  editingPO: PurchaseOrder | null;
  preselectedCustomer?: Customer | null;
  onSaved: (saved: PurchaseOrder) => void;
  onCancelEdit: () => void;
}

interface POFormState {
  poNumber: string;
  poDate: string;
  deliveryDate: string;
  subject: string;
  referenceNumber: string;
  preparedBy: string;
  status: PurchaseOrderStatus;
  customerId: string;
  customer: {
    companyName: string;
    address: string;
    contactPerson: string;
    designation: string;
    phone: string;
    email: string;
    gstin: string;
    state: string;
  };
  deliveryAddress: string;
  lineItems: POLineItem[];
  gstEnabled: boolean;
  terms: string[];
  paymentTerms: string;
  notes: string;
}

export const CreatePurchaseOrderPage: React.FC<CreatePurchaseOrderPageProps> = ({
  editingPO,
  preselectedCustomer,
  onSaved,
  onCancelEdit,
}) => {
  const { settings, customers, addCustomer, savePurchaseOrder, pushToast } = useAppData();

  const buildFreshForm = (customerSeed?: Customer | null): POFormState => {
    const today = getTodayISO();
    const defaultGst = settings.defaultPoGstRate ?? 18;
    const defaultTerms =
      settings.defaultPoTerms && settings.defaultPoTerms.length > 0
        ? [...settings.defaultPoTerms]
        : [...DEFAULT_PO_TERMS];

    return {
      poNumber: buildPurchaseOrderNumber(
        settings.poPrefix,
        settings.poFinancialYear,
        settings.nextPoSerialNumber || 1
      ),
      poDate: today,
      deliveryDate: addDaysISO(today, settings.defaultPoDeliveryDays || 15),
      subject: '',
      referenceNumber: '',
      preparedBy: settings.contactPerson || 'Rinkesh Patel',
      status: 'Draft',
      customerId: customerSeed?.id || '',
      customer: customerSeed
        ? {
            companyName: customerSeed.companyName,
            address: customerSeed.address,
            contactPerson: customerSeed.contactPerson,
            designation: customerSeed.designation,
            phone: customerSeed.phone,
            email: customerSeed.email,
            gstin: customerSeed.gstin,
            state: customerSeed.state,
          }
        : {
            companyName: '',
            address: '',
            contactPerson: '',
            designation: '',
            phone: '',
            email: '',
            gstin: '',
            state: '',
          },
      deliveryAddress: settings.defaultPoDeliveryAddress || settings.address || '',
      lineItems: [
        calculatePOLineItem(
          {
            id: generateSafeId('poitem'),
            description: '',
            quantity: 1,
            unit: 'Nos',
            rate: 0,
            gstRate: defaultGst,
          },
          true
        ),
      ],
      gstEnabled: true,
      terms: defaultTerms,
      paymentTerms: settings.defaultPoPaymentTerms || DEFAULT_PO_PAYMENT_TERMS,
      notes: '',
    };
  };

  const [form, setForm] = useState<POFormState>(() => {
    if (editingPO) {
      return {
        poNumber: editingPO.poNumber,
        poDate: editingPO.poDate,
        deliveryDate: editingPO.deliveryDate || '',
        subject: editingPO.subject,
        referenceNumber: editingPO.referenceNumber || '',
        preparedBy: editingPO.preparedBy || settings.contactPerson,
        status: editingPO.status,
        customerId: editingPO.customerId || '',
        customer: { ...editingPO.customer },
        deliveryAddress: editingPO.deliveryAddress || '',
        lineItems: editingPO.lineItems.map((item) => ({ ...item })),
        gstEnabled: editingPO.gstEnabled,
        terms: [...editingPO.terms],
        paymentTerms: editingPO.paymentTerms || '',
        notes: editingPO.notes || '',
      };
    }
    if (preselectedCustomer) {
      return buildFreshForm(preselectedCustomer);
    }
    try {
      const savedDraft = localStorage.getItem(PO_AUTOSAVE_KEY);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft) as POFormState;
        if (parsed && parsed.customer && Array.isArray(parsed.lineItems)) {
          return {
            ...buildFreshForm(null),
            ...parsed,
            poNumber: buildPurchaseOrderNumber(
              settings.poPrefix,
              settings.poFinancialYear,
              settings.nextPoSerialNumber || 1
            ),
          };
        }
      }
    } catch {
      // Ignore malformed local draft
    }
    return buildFreshForm(null);
  });

  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<'pdf' | 'print' | null>(null);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [showPreviewPanel, setShowPreviewPanel] = useState(true);
  const [pendingOverwriteStatus, setPendingOverwriteStatus] = useState<PurchaseOrderStatus | null>(
    null
  );
  const [lastAutosaved, setLastAutosaved] = useState<string>('');
  const previewSectionRef = useRef<HTMLElement | null>(null);

  // Sync editing PO or preselected customer changes
  useEffect(() => {
    if (editingPO) {
      setForm({
        poNumber: editingPO.poNumber,
        poDate: editingPO.poDate,
        deliveryDate: editingPO.deliveryDate || '',
        subject: editingPO.subject,
        referenceNumber: editingPO.referenceNumber || '',
        preparedBy: editingPO.preparedBy || settings.contactPerson,
        status: editingPO.status,
        customerId: editingPO.customerId || '',
        customer: { ...editingPO.customer },
        deliveryAddress: editingPO.deliveryAddress || '',
        lineItems: editingPO.lineItems.map((item) => ({ ...item })),
        gstEnabled: editingPO.gstEnabled,
        terms: [...editingPO.terms],
        paymentTerms: editingPO.paymentTerms || '',
        notes: editingPO.notes || '',
      });
    } else if (preselectedCustomer) {
      setForm(buildFreshForm(preselectedCustomer));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingPO?.id, preselectedCustomer?.id]);

  // Keep fresh PO number in sync with Firestore nextPoSerialNumber when creating new
  useEffect(() => {
    if (!editingPO) {
      setForm((prev) => ({
        ...prev,
        poNumber: buildPurchaseOrderNumber(
          settings.poPrefix,
          settings.poFinancialYear,
          settings.nextPoSerialNumber || 1
        ),
      }));
    }
  }, [editingPO, settings.poPrefix, settings.poFinancialYear, settings.nextPoSerialNumber]);

  // Autosave draft locally while creating a new PO
  useEffect(() => {
    if (editingPO) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(PO_AUTOSAVE_KEY, JSON.stringify(form));
        setLastAutosaved(
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        );
      } catch {
        // Ignore storage quota errors
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [form, editingPO]);

  const totals = useMemo(
    () => calculatePOTotals(form.lineItems, form.gstEnabled),
    [form.lineItems, form.gstEnabled]
  );

  const previewPO: PurchaseOrder = useMemo(
    () => ({
      id: editingPO?.id || 'preview',
      ownerId: editingPO?.ownerId || '',
      poNumber: form.poNumber,
      poDate: form.poDate,
      deliveryDate: form.deliveryDate,
      subject: form.subject,
      referenceNumber: form.referenceNumber,
      preparedBy: form.preparedBy,
      status: form.status,
      customerId: form.customerId,
      customer: form.customer,
      deliveryAddress: form.deliveryAddress,
      lineItems: totals.items,
      gstEnabled: form.gstEnabled,
      subtotal: totals.subtotal,
      totalGst: totals.totalGst,
      grandTotal: totals.grandTotal,
      terms: form.terms,
      paymentTerms: form.paymentTerms,
      notes: form.notes,
    }),
    [editingPO, form, totals]
  );

  // Select customer from shared Customer Database
  const handleSelectCustomer = (customerId: string) => {
    if (!customerId) {
      setForm((prev) => ({ ...prev, customerId: '' }));
      return;
    }
    const found = customers.find((c) => c.id === customerId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      customerId: found.id,
      customer: {
        companyName: found.companyName,
        address: found.address,
        contactPerson: found.contactPerson,
        designation: found.designation,
        phone: found.phone,
        email: found.email,
        gstin: found.gstin,
        state: found.state,
      },
    }));
  };

  // Create customer directly in shared Customer Database
  const handleQuickAddCustomer = async (
    data: Omit<Customer, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => {
    setSavingCustomer(true);
    try {
      const created = await addCustomer(data);
      setForm((prev) => ({
        ...prev,
        customerId: created.id,
        customer: {
          companyName: created.companyName,
          address: created.address,
          contactPerson: created.contactPerson,
          designation: created.designation,
          phone: created.phone,
          email: created.email,
          gstin: created.gstin,
          state: created.state,
        },
      }));
      setShowCustomerModal(false);
      pushToast({
        type: 'success',
        title: 'Customer added to shared database',
        description: `${created.companyName} is now available for both Quotations and Purchase Orders.`,
      });
    } catch {
      pushToast({
        type: 'error',
        title: 'Could not save customer',
        description: 'Please check customer details and try again.',
      });
    } finally {
      setSavingCustomer(false);
    }
  };

  // PO Line Item handlers
  const handleAddLineItem = () => {
    setForm((prev) => ({
      ...prev,
      lineItems: [
        ...prev.lineItems,
        calculatePOLineItem(
          {
            id: generateSafeId('poitem'),
            description: '',
            quantity: 1,
            unit: 'Nos',
            rate: 0,
            gstRate: settings.defaultPoGstRate ?? 18,
          },
          prev.gstEnabled
        ),
      ],
    }));
  };

  const updateLineItem = (
    idx: number,
    patch: Partial<Pick<POLineItem, 'description' | 'quantity' | 'unit' | 'rate' | 'gstRate'>>
  ) => {
    setForm((prev) => {
      const next = [...prev.lineItems];
      next[idx] = calculatePOLineItem({ ...next[idx], ...patch }, prev.gstEnabled);
      return { ...prev, lineItems: next };
    });
  };

  const moveLineItem = (idx: number, delta: number) => {
    setForm((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.lineItems.length) return prev;
      const next = [...prev.lineItems];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, lineItems: next };
    });
  };

  const removeLineItem = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, i) => i !== idx),
    }));
  };

  // PO Terms handlers
  const moveTerm = (idx: number, delta: number) => {
    setForm((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.terms.length) return prev;
      const next = [...prev.terms];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, terms: next };
    });
  };

  const validateBeforeSave = (): boolean => {
    if (!form.poNumber.trim()) {
      pushToast({
        type: 'error',
        title: 'Missing PO Number',
        description: 'Please enter a valid Purchase Order number.',
      });
      return false;
    }
    if (!form.customer.companyName.trim()) {
      pushToast({
        type: 'error',
        title: 'Customer required',
        description: 'Please select a customer from the database or enter the company name.',
      });
      return false;
    }
    if (!form.subject.trim()) {
      pushToast({
        type: 'error',
        title: 'Subject required',
        description: 'Please enter a clear Purchase Order subject.',
      });
      return false;
    }
    if (form.lineItems.length === 0) {
      pushToast({
        type: 'error',
        title: 'Line item required',
        description: 'Please add at least one line item before saving the Purchase Order.',
      });
      return false;
    }
    return true;
  };

  const executeSave = async (targetStatus: PurchaseOrderStatus) => {
    if (!validateBeforeSave()) return;
    setSaving(true);
    try {
      const validCustomerId =
        form.customerId && customers.some((c) => c.id === form.customerId) ? form.customerId : '';

      const saved = await savePurchaseOrder(
        {
          poNumber: form.poNumber,
          poDate: form.poDate,
          deliveryDate: form.deliveryDate,
          subject: form.subject,
          referenceNumber: form.referenceNumber,
          preparedBy: form.preparedBy,
          status: targetStatus,
          customerId: validCustomerId,
          customer: form.customer,
          deliveryAddress: form.deliveryAddress,
          lineItems: totals.items,
          gstEnabled: form.gstEnabled,
          subtotal: totals.subtotal,
          totalGst: totals.totalGst,
          grandTotal: totals.grandTotal,
          terms: form.terms,
          paymentTerms: form.paymentTerms,
          notes: form.notes,
        },
        editingPO?.id
      );

      if (!editingPO) {
        localStorage.removeItem(PO_AUTOSAVE_KEY);
      }

      pushToast({
        type: 'success',
        title: editingPO ? 'Purchase Order updated' : 'Purchase Order saved',
        description: `${saved.poNumber} saved as ${targetStatus}.`,
      });
      onSaved(saved);
    } catch {
      pushToast({
        type: 'error',
        title: 'Save failed',
        description: 'Could not save Purchase Order to Firestore. Please try again.',
      });
    } finally {
      setSaving(false);
      setPendingOverwriteStatus(null);
    }
  };

  const requestSave = (targetStatus: PurchaseOrderStatus) => {
    if (!validateBeforeSave()) return;
    if (editingPO) {
      setPendingOverwriteStatus(targetStatus);
    } else {
      void executeSave(targetStatus);
    }
  };

  const handleResetDraft = () => {
    localStorage.removeItem(PO_AUTOSAVE_KEY);
    setForm(buildFreshForm(null));
    pushToast({
      type: 'info',
      title: 'Purchase Order form reset',
      description: 'Started a fresh PO with your latest Company Settings.',
    });
  };

  const handleDownloadPdf = async () => {
    setPdfBusy('pdf');
    try {
      await downloadPurchaseOrderPdf(previewPO, settings);
      pushToast({
        type: 'success',
        title: 'Purchase Order PDF Downloaded',
        description: `${previewPO.poNumber} generated successfully.`,
      });
    } catch {
      pushToast({
        type: 'error',
        title: 'PDF export failed',
        description: 'Could not generate the Purchase Order PDF.',
      });
    } finally {
      setPdfBusy(null);
    }
  };

  const handlePrintPdf = async () => {
    setPdfBusy('print');
    try {
      await printPurchaseOrderPdf(previewPO, settings);
    } finally {
      setPdfBusy(null);
    }
  };

  const scrollToPreview = () => {
    setShowPreviewPanel(true);
    setTimeout(() => {
      previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sticky top-0 z-20 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-[#071D36] tracking-tight">
              {editingPO ? `Edit Purchase Order ${editingPO.poNumber}` : 'Create New Purchase Order'}
            </h1>
            {!editingPO && lastAutosaved && (
              <span className="text-[11px] text-slate-400">Draft autosaved at {lastAutosaved}</span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Shared customer database · Independent PO line items, numbering, GST breakdown &amp; PO
            terms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editingPO ? (
            <button
              type="button"
              onClick={onCancelEdit}
              className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Cancel Edit
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResetDraft}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={scrollToPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#071D36] bg-[#F4F6F9] hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            Jump to Preview
          </button>

          <button
            type="button"
            onClick={() => setShowFullPreview(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            Full-Screen Preview
          </button>

          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            {pdfBusy === 'print' ? 'Preparing...' : 'Print'}
          </button>

          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#071D36] bg-[#F5B51B] hover:bg-[#e4a611] rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {pdfBusy === 'pdf' ? 'Generating...' : 'Download PDF'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => requestSave('Draft')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#071D36] bg-white border border-[#071D36] hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Save Draft
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => requestSave(editingPO ? form.status : 'Issued')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#071D36] hover:bg-[#0E2B4D] rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5 text-[#F5B51B]" />
            {saving ? 'Saving...' : editingPO ? 'Save Changes' : 'Save & Issue PO'}
          </button>
        </div>
      </div>

      {/* Main Full-Width Editor Sections */}
      <div className="space-y-6">
        {/* SECTION A: Purchase Order Information */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#071D36] uppercase tracking-wider">
                A. Purchase Order Details
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-generated PO number, dates, reference, and order subject.
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#071D36] bg-[#F4F6F9] px-2.5 py-1 rounded border border-slate-200">
              {form.poNumber}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                PO Number <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={60}
                value={form.poNumber}
                onChange={(e) => setForm({ ...form, poNumber: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                PO Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={form.poDate}
                onChange={(e) =>
                  setForm({
                    ...form,
                    poDate: e.target.value,
                    deliveryDate: addDaysISO(e.target.value, settings.defaultPoDeliveryDays || 15),
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Expected Delivery Date
              </label>
              <input
                type="date"
                value={form.deliveryDate}
                onChange={(e) => setForm({ ...form, deliveryDate: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Subject / Order Description <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={300}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="e.g., Purchase Order for Vibration Accelerometer Sensors, Mounting Studs & Cables"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Reference No. / Quote Ref (Optional)
              </label>
              <input
                type="text"
                maxLength={100}
                value={form.referenceNumber}
                onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })}
                placeholder="e.g., Quotation Ref / Email Date"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Prepared By
              </label>
              <input
                type="text"
                maxLength={120}
                value={form.preparedBy}
                onChange={(e) => setForm({ ...form, preparedBy: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as PurchaseOrderStatus })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              >
                <option value="Draft">Draft</option>
                <option value="Issued">Issued</option>
                <option value="Acknowledged">Acknowledged</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          </div>
        </section>

        {/* SECTION B: Shared Customer / Party Details */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#071D36] uppercase tracking-wider">
                B. Customer Details (Shared Customer Database)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any customer from the common database or add a new customer available across
                both Quotations and Purchase Orders.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCustomerModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#071D36] bg-[#F5B51B]/20 hover:bg-[#F5B51B]/35 rounded-lg transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add New Customer
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select Saved Customer
              </label>
              <select
                value={form.customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              >
                <option value="">— Select from saved customers or type manually below —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                    {c.contactPerson ? ` (${c.contactPerson})` : ''}
                    {c.state ? ` — ${c.state}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Customer / Company Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={200}
                value={form.customer.companyName}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, companyName: e.target.value },
                  })
                }
                placeholder="Company name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Person
              </label>
              <input
                type="text"
                maxLength={150}
                value={form.customer.contactPerson}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, contactPerson: e.target.value },
                  })
                }
                placeholder="Name"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Designation / Department
              </label>
              <input
                type="text"
                maxLength={150}
                value={form.customer.designation}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, designation: e.target.value },
                  })
                }
                placeholder="e.g., Sales / Procurement"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone</label>
              <input
                type="tel"
                maxLength={40}
                value={form.customer.phone}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, phone: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                maxLength={150}
                value={form.customer.email}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, email: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">GSTIN</label>
              <input
                type="text"
                maxLength={30}
                value={form.customer.gstin}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, gstin: e.target.value.toUpperCase() },
                  })
                }
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">State</label>
              <select
                value={form.customer.state}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customer: { ...form.customer, state: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Customer / Billing Address
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.customer.address}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      customer: { ...form.customer, address: e.target.value },
                    })
                  }
                  placeholder="Complete company address..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Delivery / Shipping Address (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={form.deliveryAddress}
                  onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
                  placeholder="Delivery location / plant / warehouse address..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION C: Purchase Order Line Items & Tax Breakdown */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#071D36] uppercase tracking-wider">
                C. Purchase Order Line Items &amp; GST Calculation
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Independent Purchase Order line items with automatic subtotal, rate-wise GST
                breakdown, and grand total calculation.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#071D36] bg-[#F4F6F9] px-3 py-2 rounded-lg border border-slate-200 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={form.gstEnabled}
                  onChange={(e) => setForm({ ...form, gstEnabled: e.target.checked })}
                  className="rounded border-slate-300 text-[#071D36] focus:ring-[#F5B51B]"
                />
                Apply GST
              </label>
              <button
                type="button"
                onClick={handleAddLineItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#071D36] hover:bg-[#0E2B4D] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#F5B51B]" />
                Add Line Item
              </button>
            </div>
          </div>

          <datalist id="po-unit-options">
            {DEFAULT_PO_UNIT_TYPES.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead>
                <tr className="bg-[#071D36] text-white text-xs font-semibold">
                  <th className="py-3 px-3 w-10 text-center">#</th>
                  <th className="py-3 px-3 min-w-[260px]">Item Description</th>
                  <th className="py-3 px-3 w-24 text-center">Qty</th>
                  <th className="py-3 px-3 w-28 text-center">Unit</th>
                  <th className="py-3 px-3 w-36 text-right">Rate (₹)</th>
                  {form.gstEnabled && (
                    <>
                      <th className="py-3 px-3 w-24 text-center">GST %</th>
                      <th className="py-3 px-3 w-32 text-right">GST Amt</th>
                    </>
                  )}
                  <th className="py-3 px-3 w-36 text-right">Total (₹)</th>
                  <th className="py-3 px-2 w-24 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {totals.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={form.gstEnabled ? 9 : 7}
                      className="py-8 text-center text-sm text-slate-400"
                    >
                      No items added yet. Click &ldquo;Add Line Item&rdquo; to begin.
                    </td>
                  </tr>
                ) : (
                  totals.items.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 text-center text-xs font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          maxLength={300}
                          value={item.description}
                          onChange={(e) => updateLineItem(idx, { description: e.target.value })}
                          placeholder="Enter item name, part no. or specification..."
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(idx, { quantity: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full px-2.5 py-2 text-sm text-center font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          list="po-unit-options"
                          maxLength={50}
                          value={item.unit}
                          onChange={(e) => updateLineItem(idx, { unit: e.target.value })}
                          placeholder="Nos"
                          className="w-full px-2.5 py-2 text-sm text-center border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.rate}
                          onChange={(e) =>
                            updateLineItem(idx, { rate: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full px-2.5 py-2 text-sm text-right font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                        />
                      </td>
                      {form.gstEnabled && (
                        <>
                          <td className="py-2.5 px-2">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              value={item.gstRate}
                              onChange={(e) =>
                                updateLineItem(idx, {
                                  gstRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                                })
                              }
                              className="w-full px-2 py-2 text-sm text-center font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatINR(item.gstAmount)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-3 text-right font-bold text-[#071D36] tabular-nums whitespace-nowrap">
                        {formatINR(item.totalAmount)}
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveLineItem(idx, -1)}
                            className="p-1 text-slate-400 hover:text-[#071D36] disabled:opacity-30 cursor-pointer"
                            title="Move up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === totals.items.length - 1}
                            onClick={() => moveLineItem(idx, 1)}
                            className="p-1 text-slate-400 hover:text-[#071D36] disabled:opacity-30 cursor-pointer"
                            title="Move down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Remove line item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Summary & GST Breakdown Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
            <div className="lg:col-span-7 bg-[#F4F6F9] border border-slate-200 rounded-xl p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#071D36]">
                Amount in Words
              </p>
              <p className="text-sm font-medium text-slate-800">
                {numberToIndianWords(totals.grandTotal)}
              </p>
              {form.gstEnabled && totals.gstBreakdown.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                    GST Tax Breakdown
                  </p>
                  <div className="space-y-1 text-xs text-slate-600">
                    {totals.gstBreakdown.map((row) => (
                      <div key={row.gstRate} className="flex justify-between gap-2 tabular-nums">
                        <span>
                          GST @ {row.gstRate}% on taxable value {formatINR(row.taxableValue)}
                        </span>
                        <span className="font-semibold text-[#071D36]">
                          {formatINR(row.gstAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 border border-slate-200 rounded-xl overflow-hidden">
              <div className="flex justify-between px-4 py-2.5 bg-[#F4F6F9] border-b border-slate-200 text-sm">
                <span className="text-slate-600">Subtotal (Taxable Value)</span>
                <span className="font-semibold text-[#071D36] tabular-nums">
                  {formatINR(totals.subtotal)}
                </span>
              </div>
              {form.gstEnabled && (
                <div className="flex justify-between px-4 py-2.5 bg-white border-b border-slate-200 text-sm">
                  <span className="text-slate-600">Total GST</span>
                  <span className="font-semibold text-[#071D36] tabular-nums">
                    {formatINR(totals.totalGst)}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center px-4 py-3.5 bg-[#071D36] text-white border-l-4 border-l-[#F5B51B]">
                <span className="text-sm font-bold tracking-wide">GRAND TOTAL</span>
                <span className="text-lg font-extrabold text-[#F5B51B] tabular-nums">
                  {formatINR(totals.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION D: PO Payment Terms, Notes & Standard PO Terms & Conditions */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-[#071D36] uppercase tracking-wider">
              D. Payment Terms &amp; Purchase Order Terms &amp; Conditions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pre-populated from Purchase Order Settings. Edits here apply only to this PO without
              altering saved defaults or previous Purchase Orders.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Payment Terms
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      paymentTerms: settings.defaultPoPaymentTerms || DEFAULT_PO_PAYMENT_TERMS,
                    })
                  }
                  className="text-xs font-medium text-slate-500 hover:text-[#071D36] cursor-pointer"
                >
                  Load PO Default
                </button>
              </div>
              <textarea
                rows={3}
                maxLength={1000}
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                placeholder="e.g., 100% payment within 30 days from receipt and inspection of material..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Delivery / Special Instructions (Optional)
              </label>
              <textarea
                rows={3}
                maxLength={1500}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="e.g., Include calibration certificate, test report, or dispatch intimation details..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#071D36]">
                  Terms &amp; Conditions ({form.terms.filter((t) => t.trim()).length})
                </h3>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      terms:
                        settings.defaultPoTerms && settings.defaultPoTerms.length > 0
                          ? [...settings.defaultPoTerms]
                          : [...DEFAULT_PO_TERMS],
                    })
                  }
                  className="text-xs font-medium text-slate-500 hover:text-[#071D36] cursor-pointer"
                >
                  Load PO Defaults
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, terms: [...form.terms, ''] })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#071D36] bg-[#F4F6F9] hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Term
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {form.terms.map((term, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-400 w-6 text-right shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    maxLength={500}
                    value={term}
                    onChange={(e) => {
                      const next = [...form.terms];
                      next[idx] = e.target.value;
                      setForm({ ...form, terms: next });
                    }}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveTerm(idx, -1)}
                    className="p-1.5 text-slate-400 hover:text-[#071D36] disabled:opacity-30 cursor-pointer"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === form.terms.length - 1}
                    onClick={() => moveTerm(idx, 1)}
                    className="p-1.5 text-slate-400 hover:text-[#071D36] disabled:opacity-30 cursor-pointer"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        terms: form.terms.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    title="Remove term"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* BOTTOM FULL-WIDTH LIVE PURCHASE ORDER PREVIEW */}
        <section
          ref={previewSectionRef}
          className="bg-white border border-slate-200 rounded-xl overflow-hidden"
        >
          <div className="px-6 py-4 bg-[#071D36] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold tracking-wide text-white">
                Live Purchase Order Document Preview
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Updates instantly as you edit fields above · Matches exported A4 PDF layout.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFullPreview(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                Full Screen
              </button>
              <button
                type="button"
                disabled={pdfBusy !== null}
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#071D36] bg-[#F5B51B] hover:bg-[#e5a610] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => setShowPreviewPanel((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-white/10 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {showPreviewPanel ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Hide
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Show
                  </>
                )}
              </button>
            </div>
          </div>

          {showPreviewPanel && (
            <div className="p-4 sm:p-8 bg-[#F4F6F9] flex justify-center">
              <div className="w-full max-w-[860px]">
                <PurchaseOrderDocumentView purchaseOrder={previewPO} settings={settings} />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Shared Customer Modal */}
      <CustomerFormModal
        open={showCustomerModal}
        saving={savingCustomer}
        onSave={handleQuickAddCustomer}
        onClose={() => setShowCustomerModal(false)}
      />

      {/* Full-Screen PO Preview Modal */}
      <PurchaseOrderPreviewModal
        purchaseOrder={showFullPreview ? previewPO : null}
        settings={settings}
        onClose={() => setShowFullPreview(false)}
      />

      {/* Overwrite Confirmation Modal when editing an existing PO */}
      <ConfirmModal
        open={pendingOverwriteStatus !== null}
        variant="primary"
        title={`Update Purchase Order ${form.poNumber}?`}
        description="This will overwrite the saved Purchase Order record with your updated line items, totals, and terms."
        confirmLabel="Save Changes"
        loading={saving}
        onConfirm={() => {
          if (pendingOverwriteStatus) void executeSave(pendingOverwriteStatus);
        }}
        onCancel={() => setPendingOverwriteStatus(null)}
      />
    </div>
  );
};
