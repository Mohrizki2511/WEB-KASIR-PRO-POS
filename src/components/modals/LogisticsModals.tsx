import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  CheckCircle2,
  Layers,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Truck,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import {
  BranchReturn,
  BranchSkuActivationItem,
  DcMasterPo,
  DcReceiptItemInput,
  Product,
  PurchaseOrder,
  StockTransfer,
  getUserRoleFlags,
} from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  DangerButton,
  GlassCard,
  KasirInput,
  KasirModalDialog,
  KasirSelect,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

// ==================== PKM MANAGER & EDIT ====================

export function PkmManagerModal() {
  const {
    activeBranchId,
    branches,
    products,
    pkmCalculations,
    isSubmitting,
    popOverlay,
    pushOverlay,
    runAction,
    refreshLogistics,
  } = usePos();
  const [windowDays, setWindowDays] = useState<number>(14);
  const [search, setSearch] = useState('');

  const branchName = branches.find((b) => b.id === activeBranchId)?.name || activeBranchId;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pkmCalculations;
    return pkmCalculations.filter(
      (c) => c.productName.toLowerCase().includes(q) || c.sku.toLowerCase().includes(q)
    );
  }, [pkmCalculations, search]);

  const handleRecalcApply = async () => {
    await runAction(
      () => posRepository.applyRecalculatedPkmForBranch(activeBranchId, windowDays),
      `PKM cabang ${branchName} berhasil dihitung ulang & disimpan!`
    );
  };

  return (
    <KasirModalDialog
      title="Kalkulator PKM & Parameter Stok"
      subtitle={`Cabang: ${branchName} • Anti-Promo-Spike + Batas Shelf-Life`}
      onDismiss={popOverlay}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#94A3B8]">Window Hitung:</span>
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setWindowDays(d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  windowDays === d
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                {d} Hari
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <SecondaryOutlineButton onClick={() => void refreshLogistics()}>
              <RefreshCw className="w-3.5 h-3.5" />
              Hitung Preview
            </SecondaryOutlineButton>
            <NeonPrimaryButton onClick={() => void handleRecalcApply()} disabled={isSubmitting}>
              <Calculator className="w-3.5 h-3.5" />
              Terapkan Semua PKM
            </NeonPrimaryButton>
          </div>
        </div>

        <KasirInput
          label="Cari Produk / SKU"
          value={search}
          onChange={setSearch}
          placeholder="Cari nama produk atau SKU..."
        />

        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {filtered.map((item) => {
            const prod = products.find((p) => p.id === item.productId);
            return (
              <GlassCard
                key={item.productId}
                highlighted={item.suggestedOrderQty > 0}
                onClick={() => {
                  if (prod) pushOverlay({ type: 'EditPkmConfigModal', product: prod, branchId: activeBranchId });
                }}
                className="p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#F3F7FF] truncate">
                      {item.productName} <span className="font-mono text-[#64748B]">({item.sku})</span>
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Avg/hr: {item.avgDailySales.toFixed(2)} • LT: {item.leadTimeDays}h • Safety:{' '}
                      {item.safetyStockDays}h • Minor: {item.minorQty}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {item.suggestedOrderQty > 0 ? (
                      <StatusChip label={`Saran PO: ${item.suggestedOrderQty} ${item.unit}`} tone="green" />
                    ) : item.isSkippedBelowMinor ? (
                      <StatusChip label="Skip < Minor" tone="amber" />
                    ) : (
                      <StatusChip label="Stok Aman" tone="muted" />
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] font-mono tabular-nums text-[#94A3B8]">
                  <span>Stok: {item.currentStock}</span>
                  <span>In-Transit: {item.inTransitQty}</span>
                  <span className="text-[#38BDF8]">PKM Lama: {item.previousPkmQty}</span>
                  <span className="text-[#00FFAA]">PKM Rekomendasi: {item.recommendedPkmQty}</span>
                </div>
              </GlassCard>
            );
          })}
        </div>

        <div className="flex justify-between pt-2">
          <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'CreatePurchaseOrderModal' })}>
            <Plus className="w-4 h-4" />
            Buat PO dari Saran PKM
          </SecondaryOutlineButton>
          <NeonPrimaryButton onClick={popOverlay}>Selesai</NeonPrimaryButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function EditPkmConfigModal({ product, branchId }: { product: Product; branchId: string }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [pkmQty, setPkmQty] = useState(String(product.pkmQty));
  const [minStock, setMinStock] = useState(String(product.minStock));
  const [displayMinCapacity, setDisplayMinCapacity] = useState(String(product.displayMinCapacity));
  const [maxStockCapacity, setMaxStockCapacity] = useState(String(product.maxStockCapacity));
  const [leadTimeDays, setLeadTimeDays] = useState(String(product.leadTimeDays || 2));
  const [safetyStockDays, setSafetyStockDays] = useState(String(product.safetyStockDays || 3));
  const [shelfLifeDays, setShelfLifeDays] = useState(String(product.shelfLifeDays || 0));
  const [pkmWindowDays, setPkmWindowDays] = useState(String(product.pkmWindowDays || 14));
  const [minItemOrderQty, setMinItemOrderQty] = useState(String(product.minItemOrderQty || 1));
  const [skipBelowMinor, setSkipBelowMinor] = useState(product.skipBelowMinor);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      () =>
        posRepository.saveProductPkmConfig({
          branchId,
          productId: product.id,
          pkmQty: Number(pkmQty) || 0,
          minStock: Number(minStock) || 0,
          displayMinCapacity: Number(displayMinCapacity) || 0,
          maxStockCapacity: Number(maxStockCapacity) || 0,
          leadTimeDays: Number(leadTimeDays) || 1,
          safetyStockDays: Number(safetyStockDays) || 0,
          shelfLifeDays: Number(shelfLifeDays) || 0,
          pkmWindowDays: Number(pkmWindowDays) || 14,
          minItemOrderQty: Number(minItemOrderQty) || 1,
          skipBelowMinor,
        }),
      `Parameter PKM ${product.name} berhasil diperbarui.`
    );
    popOverlay();
  };

  return (
    <KasirModalDialog
      title={`Parameter PKM: ${product.name}`}
      subtitle={`SKU ${product.sku} • Minor Qty: ${product.minorQty} ${product.unit}`}
      onDismiss={popOverlay}
    >
      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <KasirInput label="PKM Qty" type="number" value={pkmQty} onChange={setPkmQty} />
          <KasirInput label="Min Stok Alert" type="number" value={minStock} onChange={setMinStock} />
          <KasirInput label="Display Min Capacity" type="number" value={displayMinCapacity} onChange={setDisplayMinCapacity} />
          <KasirInput label="Max Stock Capacity" type="number" value={maxStockCapacity} onChange={setMaxStockCapacity} />
          <KasirInput label="Lead Time (Hari)" type="number" value={leadTimeDays} onChange={setLeadTimeDays} />
          <KasirInput label="Safety Stock (Hari)" type="number" value={safetyStockDays} onChange={setSafetyStockDays} />
          <KasirInput label="Shelf Life Maks (0 = Non-Exp)" type="number" value={shelfLifeDays} onChange={setShelfLifeDays} />
          <KasirInput label="Window Penjualan (Hari)" type="number" value={pkmWindowDays} onChange={setPkmWindowDays} />
          <KasirInput label="Min Order Qty (Item)" type="number" value={minItemOrderQty} onChange={setMinItemOrderQty} />
        </div>
        <label className="flex items-center gap-2 text-xs text-[#F3F7FF] cursor-pointer">
          <input
            type="checkbox"
            checked={skipBelowMinor}
            onChange={(e) => setSkipBelowMinor(e.target.checked)}
            className="w-4 h-4 accent-[#00FFAA]"
          />
          Skip Auto-PO bila kebutuhan di bawah batas Minor ({product.minorQty})
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            Simpan Parameter
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

// ==================== PURCHASE ORDERS ====================

export function PurchaseOrderListModal() {
  const { purchaseOrders, popOverlay, pushOverlay } = usePos();
  const [statusFilter, setStatusFilter] = useState('ALL');

  const filtered = useMemo(() => {
    if (statusFilter === 'ALL') return purchaseOrders;
    return purchaseOrders.filter((p) => p.status.toUpperCase() === statusFilter);
  }, [purchaseOrders, statusFilter]);

  return (
    <KasirModalDialog
      title="Purchase Order (PO) & Auto-PO PKM"
      subtitle="Daftar PO cabang ke DC dan PO BKL langsung ke supplier"
      onDismiss={popOverlay}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'SUBMITTED', 'CONSOLIDATED_TO_DC', 'READY_TO_DISPATCH', 'APPROVED_IN_TRANSIT', 'BKL_DRAFT_SUPPLIER', 'RECEIVED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                  statusFilter === st
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st}
              </button>
            ))}
          </div>
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'CreatePurchaseOrderModal' })}>
            <Plus className="w-4 h-4" />
            Buat PO Baru
          </NeonPrimaryButton>
        </div>

        {filtered.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-8">Belum ada Purchase Order.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filtered.map((po) => (
              <GlassCard
                key={po.id}
                onClick={() => pushOverlay({ type: 'PurchaseOrderDetailModal', po })}
                className="p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold font-mono text-[#F3F7FF]">{po.poNumber}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {po.branchName} • {po.supplierName} • {FormatUtils.apiDateToDisplay(po.poDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {po.isBklPo && <StatusChip label="BKL" tone="purple" />}
                    <StatusChip
                      label={po.status}
                      tone={
                        po.status === 'RECEIVED'
                          ? 'green'
                          : po.status === 'REJECTED'
                            ? 'red'
                            : po.status === 'APPROVED_IN_TRANSIT'
                              ? 'blue'
                              : 'amber'
                      }
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[#94A3B8]">
                    {po.items.length} SKU ({po.totalOrderedQty} qty)
                  </span>
                  <span className="text-[#00FFAA] font-bold">
                    {FormatUtils.formatRupiah(po.totalEstimatedAmount)}
                  </span>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function CreatePurchaseOrderModal() {
  const { activeBranchId, products, pkmCalculations, isSubmitting, popOverlay, runAction } = usePos();
  const [notes, setNotes] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    pkmCalculations.forEach((c) => {
      if (c.suggestedOrderQty > 0) init[c.productId] = c.suggestedOrderQty;
    });
    return init;
  });

  const selectedItems = Object.entries(qtyMap)
    .filter(([, q]) => q > 0)
    .map(([productId, orderedQty]) => ({ productId, orderedQty }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.createPurchaseOrdersSplit({
          branchId: activeBranchId,
          items: selectedItems,
          notes: notes.trim(),
        }),
      'Purchase Order berhasil dibuat (otomatis split DC & BKL).'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Buat Purchase Order (PO) Cabang"
      subtitle="Item reguler akan masuk ke DC, item BKL otomatis dipisah ke supplier BKL"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {products.filter((p) => p.isActive).map((p) => {
            const sug = pkmCalculations.find((c) => c.productId === p.id)?.suggestedOrderQty || 0;
            const qty = qtyMap[p.id] || 0;
            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-semibold text-[#F3F7FF] truncate">{p.name}</p>
                    {p.isBkl && <StatusChip label="BKL" tone="purple" />}
                  </div>
                  <p className="text-[11px] text-[#94A3B8]">
                    Stok: {p.stock} • PKM: {p.pkmQty} • Saran: {sug} • HPP: {FormatUtils.formatRupiah(p.costPrice)}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  aria-label={`Qty order ${p.name}`}
                  value={qty}
                  onChange={(e) =>
                    setQtyMap((prev) => ({ ...prev, [p.id]: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-[#101622] border border-[#1E293B] text-right font-mono text-xs text-[#00FFAA]"
                />
              </div>
            );
          })}
        </div>

        <KasirTextArea
          label="Catatan PO (Opsional)"
          value={notes}
          onChange={setNotes}
          placeholder="Catatan pengiriman atau prioritas..."
          rows={2}
        />

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-[#94A3B8]">
            Dipilih: <strong className="text-[#00FFAA]">{selectedItems.length} SKU</strong>
          </span>
          <div className="flex gap-2">
            <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
            <NeonPrimaryButton type="submit" disabled={selectedItems.length === 0 || isSubmitting}>
              Simpan & Kirim PO
            </NeonPrimaryButton>
          </div>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function PurchaseOrderDetailModal({ po }: { po: PurchaseOrder }) {
  const { user, activeBranchId, isSubmitting, popOverlay, pushOverlay, runAction } = usePos();
  const { isDcManager } = getUserRoleFlags(user);
  const [rejectReason, setRejectReason] = useState('');
  const [showReject, setShowReject] = useState(false);

  const canDispatchFromDc =
    isDcManager && !po.isBklPo && (po.status === 'SUBMITTED' || po.status === 'READY_TO_DISPATCH');
  const canReceiveAtBranch =
    (po.status === 'APPROVED_IN_TRANSIT' && po.branchId === activeBranchId) ||
    (po.status === 'BKL_DRAFT_SUPPLIER' && po.branchId === activeBranchId);

  return (
    <KasirModalDialog
      title={`Detail PO ${po.poNumber}`}
      subtitle={`${po.branchName} • ${po.supplierName} • Status: ${po.status}`}
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {po.items.map((it) => (
            <div
              key={it.productId}
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]"
            >
              <div>
                <p className="text-xs font-semibold text-[#F3F7FF]">{it.productName}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  SKU: {it.sku} • Qty: {it.orderedQty} {it.unit} @ {FormatUtils.formatRupiah(it.unitCostPrice)}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-[#00FFAA]">
                {FormatUtils.formatRupiah(it.estimatedSubtotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between p-3 rounded-xl bg-[#101622] border border-[#1E293B]">
          <span className="text-xs font-bold text-[#F3F7FF]">Total Estimasi ({po.totalOrderedQty} qty)</span>
          <span className="text-sm font-mono tabular-nums font-bold text-[#00FFAA]">
            {FormatUtils.formatRupiah(po.totalEstimatedAmount)}
          </span>
        </div>

        {showReject && (
          <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 space-y-2">
            <KasirTextArea label="Alasan Penolakan PO *" value={rejectReason} onChange={setRejectReason} rows={2} />
            <div className="flex justify-end gap-2">
              <SecondaryOutlineButton onClick={() => setShowReject(false)}>Batal</SecondaryOutlineButton>
              <DangerButton
                disabled={!rejectReason.trim() || isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.rejectPurchaseOrder(po.id, rejectReason.trim()),
                    'PO ditolak.'
                  );
                  if (res) popOverlay();
                }}
              >
                Konfirmasi Tolak PO
              </DangerButton>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: `Cetak PO ${po.poNumber}`,
                subtitle: po.branchName,
                targets: [{ kind: 'PurchaseOrderDoc', po }],
              })
            }
          >
            <Printer className="w-4 h-4" />
            Cetak PO
          </SecondaryOutlineButton>
          {canDispatchFromDc && !showReject && (
            <>
              <DangerButton onClick={() => setShowReject(true)}>Tolak PO</DangerButton>
              <NeonPrimaryButton
                disabled={isSubmitting}
                onClick={async () => {
                  const trf = await runAction(
                    () => posRepository.dispatchBranchPoFromDcStock(po.id),
                    'Stok dikirim dari DC (Surat Jalan Transfer dibuat)!'
                  );
                  if (trf) popOverlay();
                }}
              >
                <Truck className="w-4 h-4" />
                Kirim dari Stok DC
              </NeonPrimaryButton>
            </>
          )}
          {canReceiveAtBranch && (
            <NeonPrimaryButton
              disabled={isSubmitting}
              onClick={async () => {
                const res = await runAction(
                  () => posRepository.receivePurchaseOrder(po.id),
                  'Barang PO berhasil diterima & masuk stok cabang!'
                );
                if (res) popOverlay();
              }}
            >
              <PackageCheck className="w-4 h-4" />
              Terima Barang PO
            </NeonPrimaryButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

// ==================== STOCK TRANSFERS ====================

export function StockTransferListModal() {
  const { stockTransfers, popOverlay, pushOverlay } = usePos();
  const [filter, setFilter] = useState('ALL');

  const filtered = useMemo(() => {
    if (filter === 'ALL') return stockTransfers;
    return stockTransfers.filter((t) => t.status.toUpperCase() === filter);
  }, [stockTransfers, filter]);

  return (
    <KasirModalDialog
      title="Transfer Stok Antar Cabang"
      subtitle="Pengiriman stok dari DC/cabang asal & konfirmasi penerimaan tujuan"
      onDismiss={popOverlay}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {['ALL', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  filter === st
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                {st === 'ALL' ? 'Semua' : st}
              </button>
            ))}
          </div>
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'CreateStockTransferModal' })}>
            <Plus className="w-4 h-4" />
            Buat Transfer Baru
          </NeonPrimaryButton>
        </div>

        {filtered.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-8">Belum ada dokumen transfer stok.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filtered.map((trf) => (
              <GlassCard
                key={trf.id}
                onClick={() => pushOverlay({ type: 'StockTransferDetailModal', transfer: trf })}
                className="p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold font-mono text-[#F3F7FF]">{trf.transferNumber}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {trf.sourceBranchName} → {trf.targetBranchName} • {FormatUtils.apiDateToDisplay(trf.transferDate)}
                    </p>
                  </div>
                  <StatusChip
                    label={trf.status}
                    tone={trf.status === 'RECEIVED' ? 'green' : trf.status === 'CANCELLED' ? 'red' : 'amber'}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[#94A3B8]">{trf.items.length} SKU ({trf.totalQty} qty)</span>
                  <span className="text-[#38BDF8] font-bold">{FormatUtils.formatRupiah(trf.totalValue)}</span>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function CreateStockTransferModal() {
  const { branches, activeBranchId, products, isSubmitting, popOverlay, runAction } = usePos();
  const activeBranches = branches.filter((b) => b.isActive);
  const [sourceBranchId, setSourceBranchId] = useState(
    activeBranches.find((b) => b.isHeadOffice)?.id || activeBranchId
  );
  const [targetBranchId, setTargetBranchId] = useState(
    activeBranches.find((b) => b.id !== sourceBranchId)?.id || ''
  );
  const [notes, setNotes] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const selectedItems = Object.entries(qtyMap)
    .filter(([, q]) => q > 0)
    .map(([productId, qty]) => ({ productId, qty }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.createAndDispatchStockTransfer({
          sourceBranchId,
          targetBranchId,
          items: selectedItems,
          notes: notes.trim(),
        }),
      'Transfer stok berhasil dibuat & dikirim (IN_TRANSIT)!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Buat Transfer Stok Antar Cabang"
      subtitle="Kirim stok dari DC / cabang asal ke cabang tujuan"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirSelect
            label="Cabang Asal *"
            value={sourceBranchId}
            onChange={setSourceBranchId}
            options={activeBranches.map((b) => ({ value: b.id, label: `${b.name} (${b.code})` }))}
          />
          <KasirSelect
            label="Cabang Tujuan *"
            value={targetBranchId}
            onChange={setTargetBranchId}
            options={activeBranches
              .filter((b) => b.id !== sourceBranchId)
              .map((b) => ({ value: b.id, label: `${b.name} (${b.code})` }))}
          />
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {products.filter((p) => p.isActive).map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#F3F7FF] truncate">{p.name}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  SKU: {p.sku} • Stok Tampil: {p.stock} {p.unit}
                </p>
              </div>
              <input
                type="number"
                min={0}
                value={qtyMap[p.id] || 0}
                onChange={(e) =>
                  setQtyMap((prev) => ({ ...prev, [p.id]: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#101622] border border-[#1E293B] text-right font-mono text-xs text-[#00FFAA]"
              />
            </div>
          ))}
        </div>

        <KasirTextArea label="Catatan Pengiriman" value={notes} onChange={setNotes} rows={2} />

        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            type="submit"
            disabled={!sourceBranchId || !targetBranchId || sourceBranchId === targetBranchId || selectedItems.length === 0 || isSubmitting}
          >
            <Send className="w-4 h-4" />
            Kirim Transfer
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function StockTransferDetailModal({ transfer }: { transfer: StockTransfer }) {
  const { activeBranchId, user, isSubmitting, popOverlay, pushOverlay, runAction } = usePos();
  const { isDcManager } = getUserRoleFlags(user);
  const [cancelReason, setCancelReason] = useState('');
  const [showCancel, setShowCancel] = useState(false);

  const canReceive =
    transfer.status === 'IN_TRANSIT' && (transfer.targetBranchId === activeBranchId || isDcManager);
  const canCancel = transfer.status === 'IN_TRANSIT' && isDcManager;

  return (
    <KasirModalDialog
      title={`Surat Jalan ${transfer.transferNumber}`}
      subtitle={`${transfer.sourceBranchName} → ${transfer.targetBranchName} • Status: ${transfer.status}`}
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
          {transfer.items.map((it) => (
            <div
              key={it.productId}
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]"
            >
              <div>
                <p className="text-xs font-semibold text-[#F3F7FF]">{it.productName}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  SKU: {it.sku} • Qty: {it.qty} {it.unit}
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums font-bold text-[#38BDF8]">
                {FormatUtils.formatRupiah(it.subtotal)}
              </span>
            </div>
          ))}
        </div>

        {showCancel && (
          <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 space-y-2">
            <KasirTextArea label="Alasan Pembatalan Transfer *" value={cancelReason} onChange={setCancelReason} rows={2} />
            <div className="flex justify-end gap-2">
              <SecondaryOutlineButton onClick={() => setShowCancel(false)}>Batal</SecondaryOutlineButton>
              <DangerButton
                disabled={!cancelReason.trim() || isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.cancelStockTransfer(transfer.id, cancelReason.trim()),
                    'Transfer dibatalkan.'
                  );
                  if (res) popOverlay();
                }}
              >
                Konfirmasi Batal
              </DangerButton>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: `Cetak Surat Jalan ${transfer.transferNumber}`,
                subtitle: `${transfer.sourceBranchName} → ${transfer.targetBranchName}`,
                targets: [{ kind: 'StockTransferDoc', transfer }],
              })
            }
          >
            <Printer className="w-4 h-4" />
            Cetak Surat Jalan
          </SecondaryOutlineButton>
          {canCancel && !showCancel && <DangerButton onClick={() => setShowCancel(true)}>Batalkan</DangerButton>}
          {canReceive && (
            <NeonPrimaryButton
              disabled={isSubmitting}
              onClick={async () => {
                const res = await runAction(
                  () => posRepository.receiveStockTransfer(transfer.id),
                  'Transfer diterima & stok cabang tujuan bertambah!'
                );
                if (res) popOverlay();
              }}
            >
              <PackageCheck className="w-4 h-4" />
              Konfirmasi Terima Barang
            </NeonPrimaryButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

// ==================== DC HUB, MASTER PO, SKU ACTIVATION ====================

export function DcHubModal() {
  const { purchaseOrders, dcMasterPos, branches, popOverlay, pushOverlay, runAction } = usePos();
  const [tab, setTab] = useState<'INCOMING' | 'MASTER' | 'SKU'>('INCOMING');

  const submittedPos = purchaseOrders.filter((p) => !p.isBklPo && p.status === 'SUBMITTED');
  const readyPos = purchaseOrders.filter((p) => !p.isBklPo && p.status === 'READY_TO_DISPATCH');

  return (
    <KasirModalDialog
      title="Hub Logistik Gudang Pusat (DC)"
      subtitle="Konsolidasi PO cabang, Buffer PO ke supplier, penerimaan DC & aktivasi SKU cabang"
      onDismiss={popOverlay}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setTab('INCOMING')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'INCOMING'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            PO Cabang ({submittedPos.length + readyPos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('MASTER')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'MASTER'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            PO Master DC ({dcMasterPos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('SKU')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'SKU'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            Aktivasi SKU Cabang
          </button>
        </div>

        {tab === 'INCOMING' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 justify-end">
              <NeonPrimaryButton
                disabled={submittedPos.length === 0}
                onClick={() => pushOverlay({ type: 'ConsolidateMasterPoModal' })}
              >
                <Layers className="w-4 h-4" />
                Konsolidasi PO Masuk ({submittedPos.length})
              </NeonPrimaryButton>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {[...readyPos, ...submittedPos].map((po) => (
                <GlassCard
                  key={po.id}
                  highlighted={po.status === 'READY_TO_DISPATCH'}
                  onClick={() => pushOverlay({ type: 'PurchaseOrderDetailModal', po })}
                  className="p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold font-mono text-[#F3F7FF]">{po.poNumber}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {po.branchName} • {po.items.length} SKU ({po.totalOrderedQty} qty)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusChip label={po.status} tone={po.status === 'READY_TO_DISPATCH' ? 'green' : 'amber'} />
                    {po.status === 'READY_TO_DISPATCH' && (
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await runAction(
                            () => posRepository.dispatchBranchPoFromDcStock(po.id),
                            `Transfer untuk ${po.poNumber} berhasil dikirim!`
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#00FFAA] text-[#051014] text-xs font-bold"
                      >
                        Kirim
                      </button>
                    )}
                  </div>
                </GlassCard>
              ))}
              {submittedPos.length + readyPos.length === 0 && (
                <p className="text-xs text-[#64748B] text-center py-8">Tidak ada PO cabang menunggu diproses.</p>
              )}
            </div>
          </div>
        )}

        {tab === 'MASTER' && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <NeonPrimaryButton onClick={() => pushOverlay({ type: 'CreateDcBufferPoModal' })}>
                <Plus className="w-4 h-4" />
                Buat PO Buffer DC
              </NeonPrimaryButton>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {dcMasterPos.map((mp) => (
                <GlassCard
                  key={mp.id}
                  onClick={() => pushOverlay({ type: 'DcMasterPoDetailModal', masterPo: mp })}
                  className="p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold font-mono text-[#F3F7FF]">{mp.masterPoNumber}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {mp.supplierName} • {mp.poType} • {mp.totalRequestedQty} qty
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusChip
                      label={mp.status}
                      tone={mp.status === 'RECEIVED' ? 'green' : mp.status === 'SENT_TO_SUPPLIER' ? 'blue' : 'amber'}
                    />
                    <p className="text-xs font-mono text-[#00FFAA] mt-1">{FormatUtils.formatRupiah(mp.totalAmount)}</p>
                  </div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}

        {tab === 'SKU' && (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {branches
              .filter((b) => b.isActive)
              .map((br) => (
                <GlassCard
                  key={br.id}
                  onClick={() => pushOverlay({ type: 'BranchSkuActivationModal', initialBranchId: br.id })}
                  className="p-3 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#00FFAA]" />
                    <span className="text-xs font-bold text-[#F3F7FF]">
                      {br.name} ({br.code})
                    </span>
                  </div>
                  <span className="text-xs text-[#38BDF8] font-semibold">Kelola SKU Cabang →</span>
                </GlassCard>
              ))}
          </div>
        )}

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function ConsolidateMasterPoModal() {
  const { purchaseOrders, isSubmitting, popOverlay, runAction } = usePos();
  const eligible = purchaseOrders.filter((p) => !p.isBklPo && p.status === 'SUBMITTED');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => eligible.map((p) => p.id));
  const [notes, setNotes] = useState('');

  const handleConsolidate = async () => {
    const res = await runAction(
      () => posRepository.consolidateBranchPosToMasterPo(selectedIds, notes.trim()),
      'PO Cabang berhasil dikonsolidasikan menjadi Master PO DC!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Konsolidasi PO Cabang -> Master PO DC"
      subtitle="Gabungkan beberapa PO cabang (non-BKL) per supplier untuk pembelian ke supplier pusat"
      onDismiss={popOverlay}
    >
      <div className="space-y-3">
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {eligible.map((po) => {
            const checked = selectedIds.includes(po.id);
            return (
              <label
                key={po.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedIds((prev) =>
                        e.target.checked ? [...prev, po.id] : prev.filter((id) => id !== po.id)
                      )
                    }
                    className="w-4 h-4 accent-[#00FFAA]"
                  />
                  <div>
                    <p className="text-xs font-bold font-mono text-[#F3F7FF]">{po.poNumber}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {po.branchName} • {po.totalOrderedQty} qty
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-[#00FFAA]">
                  {FormatUtils.formatRupiah(po.totalEstimatedAmount)}
                </span>
              </label>
            );
          })}
        </div>
        <KasirTextArea label="Catatan Konsolidasi" value={notes} onChange={setNotes} rows={2} />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton disabled={selectedIds.length === 0 || isSubmitting} onClick={() => void handleConsolidate()}>
            Konsolidasikan ({selectedIds.length} PO)
          </NeonPrimaryButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function CreateDcBufferPoModal() {
  const { suppliers, products, isSubmitting, popOverlay, runAction } = usePos();
  const activeSuppliers = suppliers.filter((s) => s.isActive);
  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id || '');
  const [notes, setNotes] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const items = Object.entries(qtyMap)
    .filter(([, q]) => q > 0)
    .map(([productId, orderedQty]) => ({ productId, orderedQty }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () => posRepository.createDcBufferPo({ supplierId, items, notes: notes.trim() }),
      'PO Buffer DC berhasil dibuat!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Buat PO Buffer Gudang DC"
      subtitle="Tambah stok penyangga Gudang Pusat langsung ke supplier"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <KasirSelect
          label="Supplier *"
          value={supplierId}
          onChange={setSupplierId}
          options={activeSuppliers.map((s) => ({ value: s.id, label: s.name }))}
        />
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {products.filter((p) => p.isActive).map((p) => (
            <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
              <div>
                <p className="text-xs font-semibold text-[#F3F7FF]">{p.name}</p>
                <p className="text-[11px] text-[#94A3B8]">HPP: {FormatUtils.formatRupiah(p.costPrice)}</p>
              </div>
              <input
                type="number"
                min={0}
                value={qtyMap[p.id] || 0}
                onChange={(e) =>
                  setQtyMap((prev) => ({ ...prev, [p.id]: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#101622] border border-[#1E293B] text-right font-mono text-xs text-[#00FFAA]"
              />
            </div>
          ))}
        </div>
        <KasirTextArea label="Catatan" value={notes} onChange={setNotes} rows={2} />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={!supplierId || items.length === 0 || isSubmitting}>
            Buat PO Buffer
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function DcMasterPoDetailModal({ masterPo }: { masterPo: DcMasterPo }) {
  const { isSubmitting, popOverlay, pushOverlay, runAction } = usePos();

  return (
    <KasirModalDialog
      title={`Master PO DC ${masterPo.masterPoNumber}`}
      subtitle={`${masterPo.supplierName} • ${masterPo.poType} • Status: ${masterPo.status}`}
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {masterPo.items.map((it) => (
            <div key={it.productId} className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
              <div>
                <p className="text-xs font-semibold text-[#F3F7FF]">{it.productName}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  Order: {it.requestedQty} {it.unit} • Diterima: {it.receivedQty} {it.unit}
                </p>
              </div>
              <span className="text-xs font-mono text-[#00FFAA]">{FormatUtils.formatRupiah(it.subtotal)}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: `Cetak Master PO ${masterPo.masterPoNumber}`,
                subtitle: masterPo.supplierName,
                targets: [{ kind: 'DcMasterPoDoc', masterPo }],
              })
            }
          >
            <Printer className="w-4 h-4" />
            Cetak Master PO
          </SecondaryOutlineButton>
          {masterPo.status === 'DRAFT' && (
            <NeonPrimaryButton
              disabled={isSubmitting}
              onClick={async () => {
                const res = await runAction(
                  () => posRepository.sendDcMasterPoToSupplier(masterPo.id),
                  'Master PO DC dikirim ke Supplier!'
                );
                if (res) popOverlay();
              }}
            >
              <Send className="w-4 h-4" />
              Kirim ke Supplier
            </NeonPrimaryButton>
          )}
          {masterPo.status !== 'RECEIVED' && masterPo.status !== 'CANCELLED' && (
            <NeonPrimaryButton onClick={() => pushOverlay({ type: 'DcMasterPoReceiptModal', masterPo })}>
              <PackageCheck className="w-4 h-4" />
              Terima Barang (Inbound DC)
            </NeonPrimaryButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function DcMasterPoReceiptModal({ masterPo }: { masterPo: DcMasterPo }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [invoiceNumber, setInvoiceNumber] = useState(`FKT-${masterPo.masterPoNumber}`);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'UNPAID'>('UNPAID');
  const [rows, setRows] = useState<DcReceiptItemInput[]>(() =>
    masterPo.items.map((it) => ({
      productId: it.productId,
      receivedQty: it.requestedQty,
      unitCostPrice: it.unitCostPrice,
      notes: '',
    }))
  );

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.receiptDcMasterPoToStock({
          masterPoId: masterPo.id,
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: FormatUtils.todayApiDate(),
          adjustedItems: rows,
          recordAsExpense: paymentStatus === 'PAID',
          paymentStatus,
          paidAmount: paymentStatus === 'PAID' ? rows.reduce((s, r) => s + r.receivedQty * r.unitCostPrice, 0) : 0,
          dueDate: FormatUtils.dateOffsetApiDate(-14),
          notes: `Penerimaan Master PO ${masterPo.masterPoNumber}`,
        }),
      'Barang diterima di DC! Stok DC bertambah & PO cabang siap kirim.'
    );
    if (res) {
      popOverlay();
      popOverlay();
    }
  };

  return (
    <KasirModalDialog
      title={`Penerimaan Inbound DC: ${masterPo.masterPoNumber}`}
      subtitle="Sesuaikan jumlah diterima & harga modal faktur supplier"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleConfirm} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirInput label="No. Faktur Supplier *" value={invoiceNumber} onChange={setInvoiceNumber} required />
          <KasirSelect
            label="Status Pembayaran Faktur"
            value={paymentStatus}
            onChange={(val) => setPaymentStatus(val as 'PAID' | 'UNPAID')}
            options={[
              { value: 'UNPAID', label: 'TEMPO (Belum Lunas)' },
              { value: 'PAID', label: 'LUNAS' },
            ]}
          />
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto">
          {rows.map((r, idx) => {
            const orig = masterPo.items.find((i) => i.productId === r.productId);
            return (
              <div key={r.productId} className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6">
                  <p className="text-xs font-semibold text-[#F3F7FF]">{orig?.productName || r.productId}</p>
                  <p className="text-[11px] text-[#94A3B8]">Dipesan: {orig?.requestedQty || 0}</p>
                </div>
                <input
                  type="number"
                  min={0}
                  value={r.receivedQty}
                  onChange={(e) => {
                    const next = [...rows];
                    next[idx] = { ...r, receivedQty: Math.max(0, Number(e.target.value) || 0) };
                    setRows(next);
                  }}
                  className="col-span-3 px-2 py-1.5 rounded-lg bg-[#101622] border border-[#1E293B] text-xs font-mono text-[#00FFAA] text-right"
                />
                <input
                  type="number"
                  min={0}
                  value={r.unitCostPrice}
                  onChange={(e) => {
                    const next = [...rows];
                    next[idx] = { ...r, unitCostPrice: Math.max(0, Number(e.target.value) || 0) };
                    setRows(next);
                  }}
                  className="col-span-3 px-2 py-1.5 rounded-lg bg-[#101622] border border-[#1E293B] text-xs font-mono text-[#F3F7FF] text-right"
                />
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            <CheckCircle2 className="w-4 h-4" />
            Konfirmasi Terima di DC
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function BranchSkuActivationModal({ initialBranchId }: { initialBranchId?: string }) {
  const { branches, activeBranchId, isSubmitting, popOverlay, runAction } = usePos();
  const [branchId, setBranchId] = useState(initialBranchId || activeBranchId);
  const [catalog, setCatalog] = useState<BranchSkuActivationItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    posRepository.getBranchSkuActivationCatalog(branchId).then(setCatalog).catch(() => {});
  }, [branchId]);

  return (
    <KasirModalDialog
      title="Aktivasi SKU Cabang"
      subtitle="Aktifkan atau nonaktifkan produk tertentu di cabang pilihan"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <KasirSelect
          label="Pilih Cabang"
          value={branchId}
          onChange={setBranchId}
          options={branches.filter((b) => b.isActive).map((b) => ({ value: b.id, label: `${b.name} (${b.code})` }))}
        />

        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {catalog.map((item) => {
            const checked = selected.includes(item.product.id);
            return (
              <label
                key={item.product.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelected((prev) =>
                        e.target.checked
                          ? [...prev, item.product.id]
                          : prev.filter((id) => id !== item.product.id)
                      )
                    }
                    className="w-4 h-4 accent-[#00FFAA]"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#F3F7FF]">{item.product.name}</p>
                    <p className="text-[11px] text-[#94A3B8]">
                      SKU: {item.product.sku} • Stok Cabang: {item.branchStock}
                    </p>
                  </div>
                </div>
                <StatusChip
                  label={item.isActiveAtBranch ? 'AKTIF' : 'NONAKTIF'}
                  tone={item.isActiveAtBranch ? 'green' : 'muted'}
                />
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <DangerButton
            disabled={selected.length === 0 || isSubmitting}
            onClick={async () => {
              await runAction(() => posRepository.activateBranchSkus(branchId, selected, false), 'SKU dinonaktifkan di cabang.');
              const updated = await posRepository.getBranchSkuActivationCatalog(branchId);
              setCatalog(updated);
              setSelected([]);
            }}
          >
            Nonaktifkan ({selected.length})
          </DangerButton>
          <NeonPrimaryButton
            disabled={selected.length === 0 || isSubmitting}
            onClick={async () => {
              await runAction(() => posRepository.activateBranchSkus(branchId, selected, true), 'SKU diaktifkan di cabang.');
              const updated = await posRepository.getBranchSkuActivationCatalog(branchId);
              setCatalog(updated);
              setSelected([]);
            }}
          >
            Aktifkan ({selected.length})
          </NeonPrimaryButton>
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

// ==================== BRANCH RETURNS & DC BAD STOCK ====================

export function BranchReturnListModal() {
  const { branchReturns, popOverlay, pushOverlay } = usePos();

  return (
    <KasirModalDialog
      title="Retur Barang Cabang ke DC"
      subtitle="BTA (>24 jam butuh otorisasi), BRP (Rusak), BL (Barang Lebih) & BKE (Kedaluwarsa)"
      onDismiss={popOverlay}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="flex justify-end">
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'CreateBranchReturnModal' })}>
            <Plus className="w-4 h-4" />
            Buat Retur Cabang
          </NeonPrimaryButton>
        </div>

        {branchReturns.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-8">Belum ada dokumen retur cabang ke DC.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {branchReturns.map((ret) => (
              <GlassCard
                key={ret.id}
                onClick={() => pushOverlay({ type: 'BranchReturnDetailModal', branchReturn: ret })}
                className="p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold font-mono text-[#F3F7FF]">{ret.returnNumber}</p>
                      <StatusChip label={ret.returnCode} tone="blue" />
                      {ret.isOver24h && <StatusChip label=">24 Jam" tone="amber" />}
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">
                      {ret.branchName} → {ret.dcBranchName} • {FormatUtils.apiDateToDisplay(ret.returnDate)}
                    </p>
                  </div>
                  <StatusChip
                    label={ret.status}
                    tone={
                      ret.status.includes('RECEIVED') || ret.status.includes('RESOLVED')
                        ? 'green'
                        : ret.status.includes('REJECTED') || ret.status.includes('DISPUTED')
                          ? 'red'
                          : 'amber'
                    }
                  />
                </div>
                <div className="flex justify-between text-[11px] font-mono tabular-nums">
                  <span className="text-[#94A3B8]">{ret.totalQty} qty</span>
                  <span className="text-[#F59E0B] font-bold">{FormatUtils.formatRupiah(ret.totalCostValue)}</span>
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function CreateBranchReturnModal() {
  const { activeBranchId, products, stockTransfers, isSubmitting, popOverlay, runAction } = usePos();
  const [returnCode, setReturnCode] = useState<'BTA' | 'BRP' | 'BL' | 'BKE'>('BTA');
  const [blCondition, setBlCondition] = useState<'SAVE_AT_BRANCH' | 'RETURN_TO_DC'>('RETURN_TO_DC');
  const [refTransferId, setRefTransferId] = useState('');
  const [notes, setNotes] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const branchTransfers = stockTransfers.filter((t) => t.targetBranchId === activeBranchId && t.status === 'RECEIVED');

  const items = Object.entries(qtyMap)
    .filter(([, q]) => q > 0)
    .map(([productId, qty]) => ({ productId, qty, reason: returnCode }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.createBranchReturn({
          branchId: activeBranchId,
          returnCode,
          blCondition: returnCode === 'BL' ? blCondition : '',
          refTransferId,
          items,
          notes: notes.trim(),
        }),
      'Dokumen retur cabang berhasil dibuat!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Buat Dokumen Retur Cabang ke DC"
      subtitle="BTA: Tak Ada Barang | BRP: Rusak Pengiriman | BL: Barang Lebih | BKE: Kedaluwarsa"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirSelect
            label="Jenis Kode Retur *"
            value={returnCode}
            onChange={(val) => setReturnCode(val as 'BTA' | 'BRP' | 'BL' | 'BKE')}
            options={[
              { value: 'BTA', label: 'BTA (Barang Tak Ada)' },
              { value: 'BRP', label: 'BRP (Barang Rusak Pengiriman)' },
              { value: 'BL', label: 'BL (Barang Lebih)' },
              { value: 'BKE', label: 'BKE (Barang Kedaluwarsa)' },
            ]}
          />
          <KasirSelect
            label="Referensi Surat Jalan (Opsional)"
            value={refTransferId}
            onChange={setRefTransferId}
            options={[
              { value: '', label: 'Tanpa Referensi Transfer' },
              ...branchTransfers.map((t) => ({
                value: t.id,
                label: `${t.transferNumber} (${FormatUtils.apiDateToDisplay(t.transferDate)})`,
              })),
            ]}
          />
        </div>

        {returnCode === 'BL' && (
          <KasirSelect
            label="Penanganan Barang Lebih (BL)"
            value={blCondition}
            onChange={(val) => setBlCondition(val as 'SAVE_AT_BRANCH' | 'RETURN_TO_DC')}
            options={[
              { value: 'RETURN_TO_DC', label: 'Kembalikan ke Gudang DC' },
              { value: 'SAVE_AT_BRANCH', label: 'Simpan & Tambah Stok Cabang' },
            ]}
          />
        )}

        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {products.filter((p) => p.isActive).map((p) => (
            <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
              <div>
                <p className="text-xs font-semibold text-[#F3F7FF]">{p.name}</p>
                <p className="text-[11px] text-[#94A3B8]">SKU: {p.sku} • HPP: {FormatUtils.formatRupiah(p.costPrice)}</p>
              </div>
              <input
                type="number"
                min={0}
                value={qtyMap[p.id] || 0}
                onChange={(e) =>
                  setQtyMap((prev) => ({ ...prev, [p.id]: Math.max(0, Number(e.target.value) || 0) }))
                }
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#101622] border border-[#1E293B] text-right font-mono text-xs text-[#00FFAA]"
              />
            </div>
          ))}
        </div>

        <KasirTextArea label="Catatan / Kronologi Retur" value={notes} onChange={setNotes} rows={2} />

        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={items.length === 0 || isSubmitting}>
            Kirim Dokumen Retur
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function BranchReturnDetailModal({ branchReturn }: { branchReturn: BranchReturn }) {
  const { user, activeBranchId, isSubmitting, popOverlay, pushOverlay, runAction } = usePos();
  const { isOwner, isDcManager } = getUserRoleFlags(user);
  const [reasonInput, setReasonInput] = useState('');

  return (
    <KasirModalDialog
      title={`Detail Retur ${branchReturn.returnNumber}`}
      subtitle={`${branchReturn.branchName} • Kode ${branchReturn.returnCode} • Status: ${branchReturn.status}`}
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {branchReturn.items.map((it) => (
            <div key={it.productId} className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
              <div>
                <p className="text-xs font-semibold text-[#F3F7FF]">{it.productName}</p>
                <p className="text-[11px] text-[#94A3B8]">
                  Qty: {it.qty} {it.unit} • HPP: {FormatUtils.formatRupiah(it.unitCostPrice)}
                </p>
              </div>
              <span className="text-xs font-mono text-[#F59E0B]">{FormatUtils.formatRupiah(it.subtotal)}</span>
            </div>
          ))}
        </div>

        {branchReturn.dcRejectReason && (
          <div className="p-2.5 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/30 text-xs text-[#EF4444]">
            Alasan Penolakan DC: {branchReturn.dcRejectReason}
          </div>
        )}
        {branchReturn.storeDisputeReason && (
          <div className="p-2.5 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F59E0B]">
            Alasan Sanggahan Toko: {branchReturn.storeDisputeReason}
          </div>
        )}

        {(branchReturn.status === 'DRAFT_AT_DC' || branchReturn.status === 'REJECTED_DRAFT_TO_STORE' || branchReturn.status === 'DISPUTED_BACK_TO_DC') && (
          <KasirInput
            label="Catatan Keputusan / Alasan Tolak atau Sanggah"
            value={reasonInput}
            onChange={setReasonInput}
            placeholder="Wajib diisi jika menolak retur atau menyanggah keputusan DC..."
          />
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: `Cetak Retur ${branchReturn.returnNumber}`,
                subtitle: branchReturn.branchName,
                targets: [{ kind: 'BranchReturnDoc', branchReturn }],
              })
            }
          >
            <Printer className="w-4 h-4" />
            Cetak Dokumen
          </SecondaryOutlineButton>

          {isDcManager && branchReturn.status === 'PENDING_BTA_AUTH' && (
            <NeonPrimaryButton
              disabled={isSubmitting}
              onClick={async () => {
                const res = await runAction(
                  () => posRepository.authorizeBtaOver24h(branchReturn.id),
                  'Otorisasi BTA > 24 jam disetujui!'
                );
                if (res) popOverlay();
              }}
            >
              Otorisasi BTA &gt;24 Jam
            </NeonPrimaryButton>
          )}

          {isDcManager && branchReturn.status === 'DRAFT_AT_DC' && (
            <>
              <DangerButton
                disabled={!reasonInput.trim() || isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.rejectBranchReturnByDc(branchReturn.id, reasonInput.trim()),
                    'Retur ditolak oleh DC & dikembalikan ke cabang.'
                  );
                  if (res) popOverlay();
                }}
              >
                Tolak Retur
              </DangerButton>
              <NeonPrimaryButton
                disabled={isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.receiptBranchReturnByDc(branchReturn.id),
                    'Retur diterima DC (BRP/BKE masuk Karantina Bad Stock)!'
                  );
                  if (res) popOverlay();
                }}
              >
                Terima di DC
              </NeonPrimaryButton>
            </>
          )}

          {branchReturn.status === 'REJECTED_DRAFT_TO_STORE' && branchReturn.branchId === activeBranchId && (
            <>
              <DangerButton
                disabled={!reasonInput.trim() || isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.disputeRejectedReturnByStore(branchReturn.id, reasonInput.trim()),
                    'Sanggahan toko dikirim ke Owner & DC!'
                  );
                  if (res) popOverlay();
                }}
              >
                Sanggah Penolakan
              </DangerButton>
              <NeonPrimaryButton
                disabled={isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.acceptRejectedReturnByStore(branchReturn.id),
                    'Penolakan DC diterima oleh cabang.'
                  );
                  if (res) popOverlay();
                }}
              >
                Terima Penolakan DC
              </NeonPrimaryButton>
            </>
          )}

          {isOwner && branchReturn.status === 'DISPUTED_BACK_TO_DC' && (
            <>
              <DangerButton
                disabled={isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.ownerResolveBranchReturnDispute(branchReturn.id, 'DC', reasonInput.trim()),
                    'Sengketa dimenangkan pihak DC.'
                  );
                  if (res) popOverlay();
                }}
              >
                Menangkan DC
              </DangerButton>
              <NeonPrimaryButton
                disabled={isSubmitting}
                onClick={async () => {
                  const res = await runAction(
                    () => posRepository.ownerResolveBranchReturnDispute(branchReturn.id, 'STORE', reasonInput.trim()),
                    'Sengketa dimenangkan pihak Toko.'
                  );
                  if (res) popOverlay();
                }}
              >
                Menangkan Toko
              </NeonPrimaryButton>
            </>
          )}

          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function DcBadStockModal() {
  const { dcBadStocks, isSubmitting, popOverlay, runAction } = usePos();
  const [tab, setTab] = useState<'ACTIVE' | 'RESOLVED'>('ACTIVE');

  const list = dcBadStocks.filter((b) =>
    tab === 'ACTIVE' ? b.status === 'ACTIVE' : b.status !== 'ACTIVE'
  );

  return (
    <KasirModalDialog
      title="Karantina Bad Stock DC (BRP / BKE)"
      subtitle="Kelola barang rusak/kedaluwarsa untuk pemusnahan (Write-Off) atau klaim supplier"
      onDismiss={popOverlay}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('ACTIVE')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'ACTIVE'
                ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            Karantina Aktif ({dcBadStocks.filter((b) => b.status === 'ACTIVE').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('RESOLVED')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'RESOLVED'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            Riwayat Disposisi ({dcBadStocks.filter((b) => b.status !== 'ACTIVE').length})
          </button>
        </div>

        {list.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-8">Tidak ada data Bad Stock pada tab ini.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {list.map((entry) => (
              <GlassCard key={entry.id} className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#F3F7FF]">
                      {entry.productName} ({entry.qty} {entry.unit})
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Dari: {entry.sourceBranchName} • Retur: {entry.sourceReturnNumber} ({entry.returnCode})
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusChip
                      label={entry.status}
                      tone={entry.status === 'ACTIVE' ? 'red' : 'blue'}
                    />
                    <p className="text-xs font-mono text-[#EF4444] mt-1">
                      {FormatUtils.formatRupiah(entry.totalLossCost)}
                    </p>
                  </div>
                </div>
                {entry.status === 'ACTIVE' && (
                  <div className="flex justify-end gap-2">
                    <DangerButton
                      disabled={isSubmitting}
                      onClick={() =>
                        void runAction(
                          () => posRepository.disposeDcBadStock(entry.id, 'WRITTEN_OFF', 'Dimusnahkan di gudang DC'),
                          'Bad stock ditandai WRITTEN_OFF.'
                        )
                      }
                    >
                      Musnahkan (Write-Off)
                    </DangerButton>
                    <NeonPrimaryButton
                      disabled={isSubmitting}
                      onClick={() =>
                        void runAction(
                          () => posRepository.disposeDcBadStock(entry.id, 'CLAIMED_SUPPLIER', 'Diklaim ke supplier terkait'),
                          'Bad stock ditandai CLAIMED_SUPPLIER.'
                        )
                      }
                    >
                      Klaim Supplier
                    </NeonPrimaryButton>
                  </div>
                )}
              </GlassCard>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}
