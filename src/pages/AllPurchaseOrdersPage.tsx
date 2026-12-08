import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Filter,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { POStatusSelect } from '../components/StatusBadge';
import { PURCHASE_ORDER_STATUSES } from '../constants/defaults';
import { useAppData } from '../context/AppDataContext';
import { PurchaseOrder, PurchaseOrderStatus } from '../types/quotation';
import { exportPurchaseOrdersToExcel } from '../utils/excelExport';
import { formatDateDisplay, formatINR } from '../utils/formatters';
import { downloadPurchaseOrderPdf } from '../utils/poPdfGenerator';

interface AllPurchaseOrdersPageProps {
  onCreateNew: () => void;
  onView: (po: PurchaseOrder) => void;
  onEdit: (po: PurchaseOrder) => void;
}

export const AllPurchaseOrdersPage: React.FC<AllPurchaseOrdersPageProps> = ({
  onCreateNew,
  onView,
  onEdit,
}) => {
  const {
    purchaseOrders,
    settings,
    updatePurchaseOrderStatus,
    duplicatePurchaseOrder,
    deletePurchaseOrder,
    pushToast,
  } = useAppData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'amount_desc' | 'amount_asc'>('newest');
  const [showFilters, setShowFilters] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrder | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const queryText = search.trim().toLowerCase();
    const min = minAmount ? Number(minAmount) : null;
    const max = maxAmount ? Number(maxAmount) : null;

    return purchaseOrders
      .filter((po) => {
        if (statusFilter !== 'All' && po.status !== statusFilter) return false;
        if (dateFrom && po.poDate && po.poDate < dateFrom) return false;
        if (dateTo && po.poDate && po.poDate > dateTo) return false;
        if (min !== null && (po.grandTotal || 0) < min) return false;
        if (max !== null && (po.grandTotal || 0) > max) return false;

        if (queryText) {
          const hay = [
            po.poNumber,
            po.customer.companyName,
            po.customer.contactPerson,
            po.subject,
            po.referenceNumber,
            po.preparedBy,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(queryText)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'amount_desc') return (b.grandTotal || 0) - (a.grandTotal || 0);
        if (sortBy === 'amount_asc') return (a.grandTotal || 0) - (b.grandTotal || 0);
        if (sortBy === 'oldest') {
          return (a.poDate || '').localeCompare(b.poDate || '');
        }
        return (b.poDate || '').localeCompare(a.poDate || '');
      });
  }, [purchaseOrders, search, statusFilter, dateFrom, dateTo, minAmount, maxAmount, sortBy]);

  const hasActiveFilters =
    statusFilter !== 'All' || Boolean(dateFrom || dateTo || minAmount || maxAmount || search);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setDateFrom('');
    setDateTo('');
    setMinAmount('');
    setMaxAmount('');
  };

  const filteredTotalValue = useMemo(
    () =>
      filtered
        .filter((po) => po.status !== 'Cancelled')
        .reduce((sum, po) => sum + (po.grandTotal || 0), 0),
    [filtered]
  );

  const handleStatusChange = async (po: PurchaseOrder, nextStatus: PurchaseOrderStatus) => {
    setBusyId(po.id);
    try {
      await updatePurchaseOrderStatus(po.id, nextStatus);
      pushToast({
        type: 'success',
        title: 'PO status updated',
        description: `${po.poNumber} marked as ${nextStatus}.`,
      });
    } catch {
      pushToast({
        type: 'error',
        title: 'Status update failed',
        description: 'Could not update Purchase Order status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (po: PurchaseOrder) => {
    setBusyId(po.id);
    try {
      const copy = await duplicatePurchaseOrder(po);
      pushToast({
        type: 'success',
        title: 'Purchase Order duplicated',
        description: `Created ${copy.poNumber} as Draft.`,
      });
    } catch {
      pushToast({
        type: 'error',
        title: 'Duplicate failed',
        description: 'Could not duplicate Purchase Order.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadPdf = async (po: PurchaseOrder) => {
    setBusyId(po.id);
    try {
      await downloadPurchaseOrderPdf(po, settings);
    } catch {
      pushToast({
        type: 'error',
        title: 'PDF export failed',
        description: 'Could not generate PDF for this Purchase Order.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deletePurchaseOrder(deleteTarget.id);
      pushToast({
        type: 'success',
        title: 'Purchase Order deleted',
        description: `${deleteTarget.poNumber} removed permanently.`,
      });
      setDeleteTarget(null);
    } catch {
      pushToast({
        type: 'error',
        title: 'Delete failed',
        description: 'Could not delete Purchase Order.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#071D36] tracking-tight">All Purchase Orders</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Showing {filtered.length} of {purchaseOrders.length} purchase order
            {purchaseOrders.length === 1 ? '' : 's'} · Active total{' '}
            <span className="font-semibold text-[#071D36] tabular-nums">
              {formatINR(filteredTotalValue)}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => exportPurchaseOrdersToExcel(filtered)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#071D36] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#071D36] hover:bg-[#0E2B4D] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#F5B51B]" />
            New Purchase Order
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by PO number, customer, subject, or reference..."
              className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by PO status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-[#071D36] focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
            >
              <option value="All">All Statuses</option>
              {PURCHASE_ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort purchase orders"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'oldest' | 'amount_desc' | 'amount_asc')
              }
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-[#071D36] focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
            >
              <option value="newest">Newest Date</option>
              <option value="oldest">Oldest Date</option>
              <option value="amount_desc">Highest Amount</option>
              <option value="amount_asc">Lowest Amount</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                showFilters
                  ? 'bg-[#071D36] text-white border-[#071D36]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              More Filters
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                PO Date From
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                PO Date To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Min Amount (INR)
              </label>
              <input
                type="number"
                min="0"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Max Amount (INR)
              </label>
              <input
                type="number"
                min="0"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="Any"
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#F5B51B]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Purchase Orders Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-[#F4F6F9] text-[#071D36] flex items-center justify-center mx-auto mb-3">
              <ShoppingCart className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-[#071D36]">
              {purchaseOrders.length === 0
                ? 'No Purchase Orders created yet'
                : 'No Purchase Orders match your filters'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {purchaseOrders.length === 0
                ? 'Create your first Purchase Order using your shared Customer Database and independent PO line items.'
                : 'Try adjusting your search query, status filter, or date range.'}
            </p>
            {purchaseOrders.length === 0 ? (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#071D36] hover:bg-[#0E2B4D] rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#F5B51B]" />
                Create Purchase Order
              </button>
            ) : (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 px-3.5 py-2 text-xs font-semibold text-[#071D36] bg-[#F4F6F9] hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4F6F9] text-[11px] font-semibold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-3 px-4">PO Number</th>
                  <th className="py-3 px-4">Customer / Party</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4 whitespace-nowrap">PO Date</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Grand Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#071D36] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onView(po)}
                        className="hover:underline text-left cursor-pointer"
                      >
                        {po.poNumber}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-800 truncate max-w-[200px]">
                        {po.customer.companyName}
                      </p>
                      {po.customer.contactPerson && (
                        <p className="text-xs text-slate-400 truncate max-w-[200px]">
                          {po.customer.contactPerson}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-700 truncate max-w-[240px]">{po.subject}</p>
                      <p className="text-[11px] text-slate-400">
                        {po.lineItems.length} item{po.lineItems.length === 1 ? '' : 's'}
                        {po.deliveryDate ? ` · Delivery: ${formatDateDisplay(po.deliveryDate)}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateDisplay(po.poDate)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#071D36] tabular-nums whitespace-nowrap">
                      {formatINR(po.grandTotal)}
                    </td>
                    <td className="py-3 px-4">
                      <POStatusSelect
                        value={po.status}
                        disabled={busyId === po.id}
                        onChange={(next) => handleStatusChange(po, next)}
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onView(po)}
                          className="p-1.5 text-slate-500 hover:text-[#071D36] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Preview PO"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(po)}
                          className="p-1.5 text-slate-500 hover:text-[#071D36] hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Edit PO"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === po.id}
                          onClick={() => handleDownloadPdf(po)}
                          className="p-1.5 text-slate-500 hover:text-[#071D36] hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-40"
                          title="Download PDF"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === po.id}
                          onClick={() => handleDuplicate(po)}
                          className="p-1.5 text-slate-500 hover:text-[#071D36] hover:bg-slate-100 rounded-md cursor-pointer disabled:opacity-40"
                          title="Duplicate PO"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(po)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          title="Delete PO"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete Purchase Order?"
        description={
          deleteTarget
            ? `Permanently delete Purchase Order ${deleteTarget.poNumber} for ${deleteTarget.customer.companyName}? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete PO"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
