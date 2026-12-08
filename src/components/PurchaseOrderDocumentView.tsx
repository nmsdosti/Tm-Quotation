import React from 'react';
import { DEFAULT_LOGO_PATH } from '../constants/defaults';
import { CompanySettings, PurchaseOrder } from '../types/quotation';
import {
  calculatePOTotals,
  formatDateDisplay,
  formatINR,
  numberToIndianWords,
} from '../utils/formatters';

interface PurchaseOrderDocumentViewProps {
  purchaseOrder: PurchaseOrder;
  settings: CompanySettings;
}

export const PurchaseOrderDocumentView: React.FC<PurchaseOrderDocumentViewProps> = ({
  purchaseOrder,
  settings,
}) => {
  const { customer } = purchaseOrder;
  const computed = calculatePOTotals(purchaseOrder.lineItems, purchaseOrder.gstEnabled);
  const cleanTerms = (purchaseOrder.terms || []).map((t) => t.trim()).filter(Boolean);

  return (
    <div className="bg-white text-slate-800 border border-slate-200 rounded-md shadow-sm overflow-hidden text-[12px] leading-relaxed">
      {/* Navy Letterhead Banner */}
      <div className="bg-[#071D36] text-white border-b-4 border-[#F5B51B] border-l-4 border-l-[#F5B51B] px-6 py-5 flex flex-col sm:flex-row justify-between gap-4">
        <div className="flex flex-col justify-center">
          <img
            src={settings.logoUrl || DEFAULT_LOGO_PATH}
            alt={settings.companyName}
            referrerPolicy="no-referrer"
            className="h-11 w-auto max-w-[160px] object-contain object-left mb-1.5"
          />
          <h2 className="text-sm font-bold tracking-wide text-white">
            {settings.companyName || 'TM INDUSTRIAL SOLUTION'}
          </h2>
          <p className="text-[9.5px] font-semibold tracking-wider text-[#F5B51B] uppercase">
            {settings.tagline || 'THE INTELLIGENCE BEHIND RELIABLE MACHINES.'}
          </p>
        </div>

        <div className="text-left sm:text-right text-[10.5px] text-slate-200 space-y-0.5 self-start sm:self-center">
          {settings.contactPerson && <p>Contact: {settings.contactPerson}</p>}
          {settings.phone && <p>Phone: {settings.phone}</p>}
          {settings.email && <p>Email: {settings.email}</p>}
          {settings.website && <p>Web: {settings.website.replace(/^https?:\/\//i, '')}</p>}
          {settings.gstin && <p className="font-mono text-[#F5B51B]">GSTIN: {settings.gstin}</p>}
          {settings.address && (
            <p className="text-[10px] text-slate-300 max-w-[260px] sm:ml-auto">{settings.address}</p>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5">
        {/* Title & PO Metadata Strip */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-[#C88E0B]">
              Official Procurement Order
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#071D36] leading-tight">
              PURCHASE ORDER
            </h1>
            <div className="w-12 h-1 bg-[#F5B51B] mt-1.5" />
          </div>

          <div className="grid grid-cols-3 gap-3 bg-[#F4F6F9] border border-slate-200 rounded px-3.5 py-2.5 text-[10.5px]">
            <div>
              <span className="block text-[9px] font-semibold uppercase text-slate-500">
                PO Number
              </span>
              <span className="font-bold text-[#071D36] font-mono">
                {purchaseOrder.poNumber || '—'}
              </span>
            </div>
            <div>
              <span className="block text-[9px] font-semibold uppercase text-slate-500">
                PO Date
              </span>
              <span className="font-bold text-[#071D36]">
                {formatDateDisplay(purchaseOrder.poDate)}
              </span>
            </div>
            <div>
              <span className="block text-[9px] font-semibold uppercase text-slate-500">
                Delivery Date
              </span>
              <span className="font-bold text-[#071D36]">
                {purchaseOrder.deliveryDate
                  ? formatDateDisplay(purchaseOrder.deliveryDate)
                  : 'As Agreed'}
              </span>
            </div>
          </div>
        </div>

        {/* Customer / Party Card & Order / Delivery Card */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-7 border border-slate-200 border-l-[3px] border-l-[#F5B51B] rounded p-3.5 bg-white">
            <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              To / Customer &amp; Party Details
            </p>
            <p className="text-sm font-bold text-[#071D36]">
              {customer.companyName || 'Select or enter customer name'}
            </p>
            {customer.address && (
              <p className="text-slate-600 mt-1 whitespace-pre-line">{customer.address}</p>
            )}
            <div className="mt-2 space-y-0.5 text-[11px] text-slate-700">
              {customer.contactPerson && (
                <p>
                  <span className="font-semibold text-slate-500">Contact:</span>{' '}
                  {customer.contactPerson}
                  {customer.designation ? ` (${customer.designation})` : ''}
                </p>
              )}
              {customer.phone && (
                <p>
                  <span className="font-semibold text-slate-500">Phone:</span> {customer.phone}
                </p>
              )}
              {customer.email && (
                <p>
                  <span className="font-semibold text-slate-500">Email:</span> {customer.email}
                </p>
              )}
              {(customer.gstin || customer.state) && (
                <p className="font-mono text-[10.5px]">
                  {customer.gstin ? `GSTIN: ${customer.gstin}` : ''}
                  {customer.gstin && customer.state ? '  |  ' : ''}
                  {customer.state ? `State: ${customer.state}` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="sm:col-span-5 border border-slate-200 border-l-[3px] border-l-[#071D36] rounded p-3.5 bg-white space-y-2.5">
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Order &amp; Delivery Details
              </p>
              <dl className="space-y-1 text-[11px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Reference:</dt>
                  <dd className="font-medium text-slate-800 text-right">
                    {purchaseOrder.referenceNumber || 'Direct PO'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Prepared By:</dt>
                  <dd className="font-medium text-slate-800 text-right">
                    {purchaseOrder.preparedBy || settings.contactPerson || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Tax Regime:</dt>
                  <dd className="font-medium text-slate-800 text-right">
                    {purchaseOrder.gstEnabled ? 'GST Applicable' : 'Without GST'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Currency:</dt>
                  <dd className="font-medium text-slate-800 text-right">INR (₹)</dd>
                </div>
              </dl>
            </div>

            {purchaseOrder.deliveryAddress && purchaseOrder.deliveryAddress.trim() && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#071D36] mb-0.5">
                  Delivery Address
                </p>
                <p className="text-[11px] text-slate-700 whitespace-pre-line">
                  {purchaseOrder.deliveryAddress}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Subject Band */}
        <div className="bg-[#F4F6F9] border border-slate-200 border-l-4 border-l-[#071D36] rounded px-3.5 py-2.5 flex items-start gap-2.5">
          <span className="text-[10px] font-bold uppercase text-[#071D36] tracking-wider mt-0.5 shrink-0">
            Subject:
          </span>
          <span className="font-semibold text-slate-800 break-words">
            {purchaseOrder.subject || 'Purchase Order for Supply of Goods / Services'}
          </span>
        </div>

        {/* Line Items Table */}
        <div>
          <div className="overflow-x-auto border border-slate-200 rounded">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#071D36] text-white">
                  <th className="py-2.5 px-2.5 text-center w-9 font-semibold">Sr.</th>
                  <th className="py-2.5 px-2.5 font-semibold">Item Description</th>
                  <th className="py-2.5 px-2.5 text-center font-semibold">Qty</th>
                  <th className="py-2.5 px-2.5 text-center font-semibold">Unit</th>
                  <th className="py-2.5 px-2.5 text-right font-semibold">Rate</th>
                  {purchaseOrder.gstEnabled && (
                    <>
                      <th className="py-2.5 px-2.5 text-center font-semibold">GST %</th>
                      <th className="py-2.5 px-2.5 text-right font-semibold">GST Amt</th>
                    </>
                  )}
                  <th className="py-2.5 px-2.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {computed.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={purchaseOrder.gstEnabled ? 8 : 6}
                      className="py-6 text-center text-slate-400"
                    >
                      No line items added yet.
                    </td>
                  </tr>
                ) : (
                  computed.items.map((item, idx) => (
                    <tr
                      key={item.id || idx}
                      className="border-t border-slate-200 odd:bg-white even:bg-slate-50/70"
                    >
                      <td className="py-2 px-2.5 text-center text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-2.5 font-medium text-slate-800">
                        {item.description || 'Item'}
                      </td>
                      <td className="py-2 px-2.5 text-center tabular-nums">{item.quantity}</td>
                      <td className="py-2 px-2.5 text-center text-slate-600">{item.unit || 'Nos'}</td>
                      <td className="py-2 px-2.5 text-right tabular-nums">
                        {formatINR(item.rate)}
                      </td>
                      {purchaseOrder.gstEnabled && (
                        <>
                          <td className="py-2 px-2.5 text-center tabular-nums">{item.gstRate}%</td>
                          <td className="py-2 px-2.5 text-right tabular-nums">
                            {formatINR(item.gstAmount)}
                          </td>
                        </>
                      )}
                      <td className="py-2 px-2.5 text-right font-semibold text-[#071D36] tabular-nums">
                        {formatINR(item.totalAmount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Totals & Amount in Words */}
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
            <div className="sm:col-span-6 space-y-2">
              <div className="bg-[#F4F6F9] border border-slate-200 rounded p-3">
                <p className="text-[9.5px] font-bold uppercase text-[#071D36]">Amount in Words</p>
                <p className="text-[11px] font-medium text-slate-700 mt-0.5">
                  {numberToIndianWords(computed.grandTotal)}
                </p>
              </div>
            </div>

            <div className="sm:col-span-6 border border-slate-200 rounded overflow-hidden text-[11px]">
              <div className="flex justify-between px-3 py-1.5 bg-[#F4F6F9] border-b border-slate-200">
                <span className="text-slate-600">Subtotal (Taxable Value)</span>
                <span className="font-semibold text-[#071D36] tabular-nums">
                  {formatINR(computed.subtotal)}
                </span>
              </div>
              {purchaseOrder.gstEnabled && (
                <>
                  {computed.gstBreakdown.length > 1 ? (
                    <>
                      {computed.gstBreakdown.map((row) => (
                        <div
                          key={row.gstRate}
                          className="flex justify-between px-3 py-1 bg-white border-b border-slate-200 text-[10.5px]"
                        >
                          <span className="text-slate-500">
                            GST @ {row.gstRate}% (on {formatINR(row.taxableValue)})
                          </span>
                          <span className="text-[#071D36] tabular-nums">
                            {formatINR(row.gstAmount)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between px-3 py-1.5 bg-[#F4F6F9] border-b border-slate-200">
                        <span className="text-slate-600">Total GST</span>
                        <span className="font-semibold text-[#071D36] tabular-nums">
                          {formatINR(computed.totalGst)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between px-3 py-1.5 bg-[#F4F6F9] border-b border-slate-200">
                      <span className="text-slate-600">
                        {computed.gstBreakdown.length === 1
                          ? `GST @ ${computed.gstBreakdown[0].gstRate}%`
                          : 'Total GST'}
                      </span>
                      <span className="font-semibold text-[#071D36] tabular-nums">
                        {formatINR(computed.totalGst)}
                      </span>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between px-3 py-2.5 bg-[#071D36] text-white border-l-4 border-l-[#F5B51B]">
                <span className="font-bold tracking-wide">GRAND TOTAL</span>
                <span className="font-bold text-[#F5B51B] tabular-nums text-[12.5px]">
                  {formatINR(computed.grandTotal)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Payment Terms */}
        {purchaseOrder.paymentTerms && purchaseOrder.paymentTerms.trim() && (
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#071D36] pb-1 border-b border-slate-200 flex items-center gap-2">
              <span className="w-6 h-0.5 bg-[#F5B51B] inline-block" />
              Payment Terms
            </h3>
            <p className="mt-2 text-slate-700 whitespace-pre-line">{purchaseOrder.paymentTerms}</p>
          </div>
        )}

        {/* Delivery & Special Notes */}
        {purchaseOrder.notes && purchaseOrder.notes.trim() && (
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#071D36] pb-1 border-b border-slate-200 flex items-center gap-2">
              <span className="w-6 h-0.5 bg-[#F5B51B] inline-block" />
              Delivery &amp; Special Instructions
            </h3>
            <p className="mt-2 text-slate-700 whitespace-pre-line">{purchaseOrder.notes}</p>
          </div>
        )}

        {/* Terms & Conditions */}
        {cleanTerms.length > 0 && (
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#071D36] pb-1 border-b border-slate-200 flex items-center gap-2">
              <span className="w-6 h-0.5 bg-[#F5B51B] inline-block" />
              Terms &amp; Conditions
            </h3>
            <ol className="mt-2 space-y-1 text-[11px] text-slate-700 list-decimal pl-4">
              {cleanTerms.map((term, i) => (
                <li key={i}>{term}</li>
              ))}
            </ol>
          </div>
        )}

        {/* Authorized Signatory & Acceptance */}
        <div className="pt-4 border-t border-slate-200">
          <p className="text-slate-700 text-[11px]">
            Please acknowledge receipt of this Purchase Order and confirm delivery schedule.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
            <div>
              <p className="font-bold text-[#071D36] text-[11.5px]">
                For {settings.companyName || 'TM INDUSTRIAL SOLUTION'}
              </p>
              <div className="w-44 border-b border-[#071D36] mt-9 mb-1" />
              <p className="font-bold text-[#071D36] text-[11.5px]">
                {settings.signatoryName || settings.contactPerson || 'Rinkesh Patel'}
              </p>
              <p className="text-[10.5px] text-slate-500">
                {settings.signatoryTitle || 'Authorized Signatory'}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="font-semibold text-slate-500 text-[11px]">
                Order Acknowledged &amp; Accepted By
              </p>
              <div className="w-48 border-b border-slate-300 mt-9 mb-1 sm:ml-auto" />
              <p className="text-[10.5px] text-slate-500">Signature, Name &amp; Company Stamp</p>
            </div>
          </div>
        </div>
      </div>

      {/* Document Footer */}
      <div className="px-6 py-2.5 bg-[#F4F6F9] border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
        <span>
          {[
            settings.companyName || 'TM INDUSTRIAL SOLUTION',
            settings.phone,
            settings.email,
            settings.website ? settings.website.replace(/^https?:\/\//i, '') : '',
          ]
            .filter(Boolean)
            .join('  |  ')}
        </span>
        <span className="font-semibold text-[#071D36] whitespace-nowrap">Purchase Order</span>
      </div>
    </div>
  );
};
