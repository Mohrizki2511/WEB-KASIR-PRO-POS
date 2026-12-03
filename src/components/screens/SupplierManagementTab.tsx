import React, { useMemo, useState } from 'react';
import {
  CreditCard,
  Edit3,
  FileText,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { FormatUtils } from '../../utils/formatUtils';
import {
  GlassCard,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function SupplierManagementTab() {
  const {
    suppliers,
    supplierInvoices,
    supplierReturns,
    pushOverlay,
  } = usePos();

  const [subView, setSubView] = useState<'SUPPLIERS' | 'INVOICES' | 'RETURNS'>('SUPPLIERS');
  const [search, setSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'ALL' | 'UNPAID_PARTIAL' | 'PAID'>('ALL');

  const totalDebt = useMemo(
    () => supplierInvoices.reduce((s, i) => s + i.remainingDebt, 0),
    [supplierInvoices]
  );

  const filteredSuppliers = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return suppliers.filter(
      (s) => !kw || s.name.toLowerCase().includes(kw) || s.phone.toLowerCase().includes(kw)
    );
  }, [suppliers, search]);

  const filteredInvoices = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return supplierInvoices.filter((inv) => {
      if (invoiceStatusFilter === 'UNPAID_PARTIAL' && inv.remainingDebt <= 0) return false;
      if (invoiceStatusFilter === 'PAID' && inv.remainingDebt > 0) return false;
      if (!kw) return true;
      return inv.invoiceNumber.toLowerCase().includes(kw) || inv.supplierName.toLowerCase().includes(kw);
    });
  }, [supplierInvoices, invoiceStatusFilter, search]);

  const filteredReturns = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return supplierReturns.filter(
      (r) => !kw || r.returnNumber.toLowerCase().includes(kw) || r.supplierName.toLowerCase().includes(kw)
    );
  }, [supplierReturns, search]);

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'SUPPLIERS' as const, label: `Daftar Supplier (${suppliers.length})` },
            { key: 'INVOICES' as const, label: `Riwayat Faktur & Hutang (${supplierInvoices.length})` },
            { key: 'RETURNS' as const, label: `Riwayat Retur (${supplierReturns.length})` },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSubView(t.key)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                subView === t.key
                  ? 'border-[#00FFAA] bg-[#00FFAA]/15 text-[#00FFAA]'
                  : 'border-white/15 bg-[#101622] text-[#9AA5B8]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <SecondaryOutlineButton
            onClick={() => pushOverlay({ type: 'CreateSupplierReturnModal', preselectedSupplier: null })}
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#FFB020]" />
            Buat Retur Supplier
          </SecondaryOutlineButton>
          <SecondaryOutlineButton
            onClick={() => pushOverlay({ type: 'ReceiveSupplierInvoiceModal', preselectedSupplier: null })}
          >
            <FileText className="h-3.5 w-3.5 text-[#38BDF8]" />
            Terima Faktur Baru
          </SecondaryOutlineButton>
          <NeonPrimaryButton
            onClick={() => pushOverlay({ type: 'SupplierFormModal', supplier: null })}
          >
            <Plus className="h-4 w-4" />
            Tambah Supplier
          </NeonPrimaryButton>
        </div>
      </div>

      {/* Summary & Search */}
      <GlassCard className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647085]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari supplier, no. faktur, atau no. retur..."
            className="w-full rounded-xl border border-white/15 bg-[#0B0F19] pl-9 pr-3 py-2 text-xs text-[#F3F6FC] placeholder-[#647085]"
          />
        </div>
        <div className="rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/10 px-3 py-1.5 text-xs">
          <span className="text-[#9AA5B8]">Total Hutang Supplier Aktif: </span>
          <strong className="font-mono text-[#FFB020]">{FormatUtils.formatRupiah(totalDebt)}</strong>
        </div>
      </GlassCard>

      {subView === 'SUPPLIERS' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredSuppliers.map((sup) => (
            <GlassCard key={sup.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#00FFAA]" />
                    <h3 className="text-sm font-bold text-[#F3F6FC]">{sup.name}</h3>
                    {!sup.isActive && <StatusChip label="Nonaktif" tone="red" />}
                  </div>
                  <p className="mt-1 text-xs text-[#9AA5B8]">
                    {sup.phone || 'Tanpa telepon'} • {sup.address || 'Alamat belum diisi'}
                  </p>
                  <p className="mt-1 text-[11px] text-[#38BDF8]">
                    {sup.productIds.length} produk tertaut • Lead Time {sup.leadTimeDays} hari
                    {sup.minOrderAmount > 0 ? ` • Min Nota ${FormatUtils.formatRupiah(sup.minOrderAmount)}` : ''}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-white/10 pt-2.5">
                <SecondaryOutlineButton
                  onClick={() => pushOverlay({ type: 'SupplierProductsModal', supplier: sup })}
                >
                  <Link2 className="h-3.5 w-3.5 text-[#00FFAA]" />
                  Tautkan Produk ({sup.productIds.length})
                </SecondaryOutlineButton>
                <SecondaryOutlineButton
                  onClick={() => pushOverlay({ type: 'ReceiveSupplierInvoiceModal', preselectedSupplier: sup })}
                >
                  <FileText className="h-3.5 w-3.5 text-[#38BDF8]" />
                  Faktur Masuk
                </SecondaryOutlineButton>
                <SecondaryOutlineButton
                  onClick={() => pushOverlay({ type: 'SupplierFormModal', supplier: sup })}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </SecondaryOutlineButton>
                <SecondaryOutlineButton
                  onClick={() => pushOverlay({ type: 'DeleteSupplierConfirm', supplier: sup })}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#FF4D6D]" />
                </SecondaryOutlineButton>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {subView === 'INVOICES' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'ALL' as const, label: 'Semua Faktur' },
              { key: 'UNPAID_PARTIAL' as const, label: 'Belum Lunas (Hutang)' },
              { key: 'PAID' as const, label: 'Lunas' },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setInvoiceStatusFilter(f.key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  invoiceStatusFilter === f.key
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-white/10 bg-[#101622] text-[#9AA5B8]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filteredInvoices.map((inv) => (
              <GlassCard
                key={inv.id}
                onClick={() => pushOverlay({ type: 'SupplierInvoiceDetailModal', invoice: inv })}
                highlighted={inv.remainingDebt > 0}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-bold text-[#F3F6FC]">
                        {inv.invoiceNumber}
                      </span>
                      <StatusChip
                        label={inv.paymentStatus}
                        tone={inv.paymentStatus === 'PAID' ? 'green' : inv.paymentStatus === 'PARTIAL' ? 'amber' : 'red'}
                      />
                      {inv.isBklInvoice && <StatusChip label="BKL" tone="purple" />}
                    </div>
                    <p className="mt-1 text-xs text-[#9AA5B8]">
                      {inv.supplierName} • {FormatUtils.formatDateDisplay(inv.invoiceDate)}
                    </p>
                    {inv.remainingDebt > 0 && (
                      <p className="mt-1 font-mono text-xs text-[#FFB020]">
                        Sisa Hutang: {FormatUtils.formatRupiah(inv.remainingDebt)}
                        {inv.dueDate ? ` (Tempo: ${FormatUtils.formatDateDisplay(inv.dueDate)})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-sm font-bold text-[#00FFAA]">
                      {FormatUtils.formatRupiah(inv.totalAmount)}
                    </p>
                    {inv.remainingDebt > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          pushOverlay({ type: 'PaySupplierDebtModal', invoice: inv });
                        }}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#00FFAA] px-2.5 py-1 text-[11px] font-bold text-[#051B11] cursor-pointer"
                      >
                        <CreditCard className="h-3 w-3" /> Bayar
                      </button>
                    )}
                  </div>
                </div>
              </GlassCard>
            ))}
          </div>
        </div>
      )}

      {subView === 'RETURNS' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filteredReturns.map((ret) => (
            <GlassCard
              key={ret.id}
              onClick={() => pushOverlay({ type: 'SupplierReturnDetailModal', supplierReturn: ret })}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#F3F6FC]">{ret.returnNumber}</span>
                    <StatusChip label={ret.settlementType} tone="amber" />
                  </div>
                  <p className="mt-1 text-xs text-[#9AA5B8]">
                    {ret.supplierName} • {FormatUtils.formatDateDisplay(ret.returnDate)}
                  </p>
                  <p className="mt-1 text-xs text-[#647085]">{ret.reason || 'Retur barang'}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-bold text-[#FFB020]">
                    {FormatUtils.formatRupiah(ret.totalAmount)}
                  </p>
                  <p className="text-[11px] text-[#9AA5B8]">{ret.totalQty} item</p>
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
