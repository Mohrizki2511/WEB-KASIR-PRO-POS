import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CloudUpload,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import {
  ExportReportType,
  STOCK_DATE_LABELS,
  StockDateFilter,
  getUserRoleFlags,
} from '../../types/models';
import { buildDailyStockMutations } from '../../utils/businessLogic';
import { FormatUtils } from '../../utils/formatUtils';
import {
  GlassCard,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';
import { SupplierManagementTab } from './SupplierManagementTab';

export function ProductsScreen() {
  const {
    user,
    branches,
    activeBranchId,
    products,
    stockLogs,
    productSearch,
    productCategory,
    stockDateFilter,
    stockCustomFrom,
    stockCustomTo,
    stockProductIdFilter,
    setProductFilter,
    setStockFilter,
    pushOverlay,
  } = usePos();

  const [subTab, setSubTab] = useState<'CATALOG' | 'STOCK' | 'SUPPLIER'>('CATALOG');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [stockViewMode, setStockViewMode] = useState<'MUTATION' | 'LOGS'>('MUTATION');
  const [stockLogTypeFilter, setStockLogTypeFilter] = useState('');
  const [stockSearch, setStockSearch] = useState('');

  const flags = getUserRoleFlags(user);
  const activeBranch = branches.find((b) => b.id === activeBranchId);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products]
  );

  const displayedProducts = useMemo(
    () => products.filter((p) => !lowStockOnly || p.stock <= p.minStock),
    [products, lowStockOnly]
  );

  const skuMap = useMemo(() => {
    const m: Record<string, string> = {};
    products.forEach((p) => { m[p.id] = p.sku; });
    return m;
  }, [products]);

  const dailyMutations = useMemo(() => {
    const rows = buildDailyStockMutations(stockLogs, skuMap);
    const kw = stockSearch.trim().toLowerCase();
    return rows.filter(
      (r) => !kw || r.productName.toLowerCase().includes(kw) || r.sku.toLowerCase().includes(kw)
    );
  }, [stockLogs, skuMap, stockSearch]);

  const filteredLogs = useMemo(() => {
    const kw = stockSearch.trim().toLowerCase();
    return stockLogs.filter((l) => {
      if (stockLogTypeFilter && l.type !== stockLogTypeFilter) return false;
      if (!kw) return true;
      return l.productName.toLowerCase().includes(kw) || l.sku.toLowerCase().includes(kw) || l.notes.toLowerCase().includes(kw);
    });
  }, [stockLogs, stockLogTypeFilter, stockSearch]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#F3F6FC] sm:text-2xl">
            Produk, Stok & Supplier
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {activeBranch && (
              <button
                type="button"
                onClick={flags.isOwner ? () => pushOverlay({ type: 'BranchSwitcherModal' }) : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-[#00FFAA]/30 bg-[#00FFAA]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#00FFAA] ${
                  flags.isOwner ? 'cursor-pointer hover:bg-[#00FFAA]/20' : ''
                }`}
              >
                <Building2 className="h-3 w-3" />
                {activeBranch.code} - {activeBranch.name}
              </button>
            )}
            <span className="text-xs text-[#9AA5B8]">
              {products.length} SKU aktif
            </span>
          </div>
        </div>

        {subTab === 'CATALOG' && (
          <div className="flex flex-wrap items-center gap-2">
            {flags.isDcManager && (
              <SecondaryOutlineButton
                onClick={() => pushOverlay({ type: 'ImportCatalogModal' })}
                testId="open_import_catalog_button"
              >
                <CloudUpload className="h-3.5 w-3.5 text-[#00FFAA]" />
                Impor Excel/CSV
              </SecondaryOutlineButton>
            )}
            <NeonPrimaryButton
              onClick={() => pushOverlay({ type: 'ProductFormModal', product: null })}
              testId="add_product_button"
            >
              <Plus className="h-4 w-4" />
              Tambah Produk
            </NeonPrimaryButton>
          </div>
        )}
      </div>

      {/* 3 Sub-Tabs matching Android ProductsScreen */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-[#101622] p-1.5">
        {[
          { key: 'CATALOG' as const, label: 'Katalog Produk' },
          { key: 'STOCK' as const, label: 'Stok & Mutasi' },
          { key: 'SUPPLIER' as const, label: 'Supplier' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
              subTab === t.key
                ? 'bg-[#00FFAA] text-[#051B11] shadow'
                : 'text-[#9AA5B8] hover:text-[#F3F6FC]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'CATALOG' && (
        <div className="space-y-3">
          <GlassCard className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647085]" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductFilter({ search: e.target.value })}
                  placeholder="Cari nama produk, SKU, barcode satuan..."
                  className="w-full rounded-xl border border-white/15 bg-[#0B0F19] pl-9 pr-8 py-2 text-sm text-[#F3F6FC] placeholder-[#647085] outline-none focus:border-[#00FFAA]/70"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductFilter({ search: '' })}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#647085] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setLowStockOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  lowStockOnly
                    ? 'border-[#FFB020]/60 bg-[#FFB020]/15 text-[#FFB020]'
                    : 'border-white/15 bg-[#0B0F19] text-[#9AA5B8]'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Stok Menipis Saja
              </button>
            </div>

            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setProductFilter({ category: '' })}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    !productCategory
                      ? 'border-[#00FFAA]/60 bg-[#00FFAA]/15 text-[#00FFAA]'
                      : 'border-white/10 bg-[#0B0F19] text-[#9AA5B8]'
                  }`}
                >
                  Semua Kategori
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setProductFilter({ category: cat })}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      productCategory === cat
                        ? 'border-[#00FFAA]/60 bg-[#00FFAA]/15 text-[#00FFAA]'
                        : 'border-white/10 bg-[#0B0F19] text-[#9AA5B8]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </GlassCard>

          {displayedProducts.length === 0 ? (
            <GlassCard className="py-12 text-center">
              <Package className="mx-auto h-10 w-10 text-[#647085]" />
              <p className="mt-3 text-sm font-semibold text-[#F3F6FC]">Produk tidak ditemukan</p>
            </GlassCard>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {displayedProducts.map((p) => {
                const isLow = p.stock <= p.minStock;
                return (
                  <GlassCard key={p.id} highlighted={isLow}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-[#F3F6FC] truncate">{p.name}</h3>
                          {p.isBkl && <StatusChip label="BKL" tone="purple" />}
                          {!p.isActive && <StatusChip label="Nonaktif" tone="red" />}
                          {isLow && <StatusChip label="Stok Menipis" tone="amber" />}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-[#9AA5B8]">
                          SKU: {p.sku || '-'} • {p.category || 'Umum'} • Minor {p.minorQty}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-4 text-xs">
                          <div>
                            <span className="text-[#647085]">Jual: </span>
                            <strong className="font-mono tabular-nums text-[#00FFAA]">
                              {FormatUtils.formatRupiah(p.sellPrice)}
                            </strong>
                            <span className="text-[#647085]">/{p.unit}</span>
                          </div>
                          <div>
                            <span className="text-[#647085]">Modal: </span>
                            <span className="font-mono tabular-nums text-[#9AA5B8]">
                              {FormatUtils.formatRupiah(p.costPrice)}
                            </span>
                          </div>
                          {p.appliedClusterName && (
                            <StatusChip
                              label={
                                p.appliedClusterName.includes('%')
                                  ? p.appliedClusterName
                                  : `${p.appliedClusterName} (${p.appliedMarginPercent}%)`
                              }
                              tone="blue"
                            />
                          )}
                        </div>
                        {(p.additionalUnits.length > 0 || p.wholesaleTiers.length > 0) && (
                          <p className="mt-1.5 text-[11px] text-[#38BDF8]">
                            {p.additionalUnits.length > 0 && `Satuan: ${p.additionalUnits.map((u) => `${u.unitName} (${u.conversionFactor}x)`).join(', ')} `}
                            {p.wholesaleTiers.length > 0 && `• Grosir: ${p.wholesaleTiers.length} tier`}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 space-y-2">
                        <div>
                          <span
                            className={`font-mono text-lg font-bold tabular-nums ${
                              isLow ? 'text-[#FFB020]' : 'text-[#F3F6FC]'
                            }`}
                          >
                            {p.stock}
                          </span>
                          <p className="text-[10px] text-[#647085]">
                            Min {p.minStock} • PKM {p.pkmQty}
                          </p>
                          {p.inTransitQty > 0 && (
                            <p className="text-[10px] font-semibold text-[#38BDF8]">
                              +{p.inTransitQty} In Transit
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-2.5">
                      <SecondaryOutlineButton
                        onClick={() => pushOverlay({ type: 'AdjustStockModal', product: p })}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5 text-[#00FFAA]" />
                        Opname / Mutasi
                      </SecondaryOutlineButton>
                      <SecondaryOutlineButton
                        onClick={() =>
                          pushOverlay({
                            type: 'EditPkmConfigModal',
                            product: p,
                            branchId: activeBranchId,
                          })
                        }
                      >
                        PKM
                      </SecondaryOutlineButton>
                      <SecondaryOutlineButton
                        onClick={() => pushOverlay({ type: 'ProductFormModal', product: p })}
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#38BDF8]" />
                        Edit
                      </SecondaryOutlineButton>
                      <SecondaryOutlineButton
                        onClick={() => pushOverlay({ type: 'DeleteProductConfirm', product: p })}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-[#FF4D6D]" />
                      </SecondaryOutlineButton>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'STOCK' && (
        <div className="space-y-3">
          <GlassCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStockViewMode('MUTATION')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    stockViewMode === 'MUTATION'
                      ? 'bg-[#00FFAA] text-[#051B11]'
                      : 'border border-white/15 bg-[#0B0F19] text-[#9AA5B8]'
                  }`}
                >
                  Mutasi Harian
                </button>
                <button
                  type="button"
                  onClick={() => setStockViewMode('LOGS')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    stockViewMode === 'LOGS'
                      ? 'bg-[#00FFAA] text-[#051B11]'
                      : 'border border-white/15 bg-[#0B0F19] text-[#9AA5B8]'
                  }`}
                >
                  Log Detail ({filteredLogs.length})
                </button>
              </div>
              <div className="flex items-center gap-2">
                <SecondaryOutlineButton
                  onClick={() =>
                    pushOverlay({
                      type: 'ExportReportsModal',
                      initialReportType: ExportReportType.STOCK_MUTATION,
                    })
                  }
                >
                  Ekspor Mutasi
                </SecondaryOutlineButton>
                <SecondaryOutlineButton
                  onClick={() =>
                    pushOverlay({
                      type: 'ExportReportsModal',
                      initialReportType: ExportReportType.OPNAME_LOSS,
                    })
                  }
                >
                  Laporan Opname
                </SecondaryOutlineButton>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Cari SKU / nama produk..."
                className="rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-xs text-[#F3F6FC] placeholder-[#647085]"
              />
              <select
                value={stockDateFilter}
                onChange={(e) => setStockFilter({ dateFilter: e.target.value as StockDateFilter })}
                className="rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-xs text-[#F3F6FC]"
              >
                {Object.values(StockDateFilter).map((f) => (
                  <option key={f} value={f} className="bg-[#101622]">
                    {STOCK_DATE_LABELS[f]}
                  </option>
                ))}
              </select>
              <select
                value={stockProductIdFilter}
                onChange={(e) => setStockFilter({ productId: e.target.value })}
                className="rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-xs text-[#F3F6FC]"
              >
                <option value="" className="bg-[#101622]">Semua Produk</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#101622]">
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {stockDateFilter === StockDateFilter.CUSTOM && (
              <div className="grid grid-cols-2 gap-3 sm:max-w-md">
                <input
                  type="date"
                  value={stockCustomFrom}
                  onChange={(e) => setStockFilter({ customFrom: e.target.value })}
                  className="rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-1.5 text-xs text-[#F3F6FC]"
                />
                <input
                  type="date"
                  value={stockCustomTo}
                  onChange={(e) => setStockFilter({ customTo: e.target.value })}
                  className="rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-1.5 text-xs text-[#F3F6FC]"
                />
              </div>
            )}
          </GlassCard>

          {stockViewMode === 'MUTATION' ? (
            <GlassCard className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#101622] text-[#9AA5B8]">
                  <tr>
                    <th className="px-3 py-2.5">Tanggal</th>
                    <th className="px-3 py-2.5">Produk</th>
                    <th className="px-3 py-2.5 text-right">Awal</th>
                    <th className="px-3 py-2.5 text-right">Jual</th>
                    <th className="px-3 py-2.5 text-right">Masuk</th>
                    <th className="px-3 py-2.5 text-right">Mat.In</th>
                    <th className="px-3 py-2.5 text-right">Keluar</th>
                    <th className="px-3 py-2.5 text-right">Mat.Out</th>
                    <th className="px-3 py-2.5 text-right">Opname</th>
                    <th className="px-3 py-2.5 text-right">Void</th>
                    <th className="px-3 py-2.5 text-right">Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                  {dailyMutations.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-3 py-8 text-center font-sans text-[#647085]">
                        Tidak ada mutasi stok pada rentang tanggal ini.
                      </td>
                    </tr>
                  ) : (
                    dailyMutations.map((r) => (
                      <tr key={`${r.date}-${r.productId}`} className="hover:bg-white/5">
                        <td className="px-3 py-2 text-[#9AA5B8]">{r.date}</td>
                        <td className="px-3 py-2 font-sans">
                          <p className="font-semibold text-[#F3F6FC]">{r.productName}</p>
                          <p className="font-mono text-[10px] text-[#647085]">{r.sku}</p>
                        </td>
                        <td className="px-3 py-2 text-right">{r.openingStock}</td>
                        <td className="px-3 py-2 text-right text-[#FF4D6D]">{r.saleQty}</td>
                        <td className="px-3 py-2 text-right text-[#00FFAA]">{r.inQty}</td>
                        <td className="px-3 py-2 text-right text-[#38BDF8]">{r.matInQty}</td>
                        <td className="px-3 py-2 text-right text-[#FFB020]">{r.outQty}</td>
                        <td className="px-3 py-2 text-right text-[#FFB020]">{r.matOutQty}</td>
                        <td className="px-3 py-2 text-right text-[#A78BFA]">{r.opnameQty}</td>
                        <td className="px-3 py-2 text-right text-[#38BDF8]">{r.voidQty}</td>
                        <td className="px-3 py-2 text-right font-bold text-[#00FFAA]">{r.closingStock}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </GlassCard>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {['', 'IN', 'OUT', 'OPNAME', 'SALE', 'VOID', 'TRANSFER_IN', 'TRANSFER_OUT'].map((tp) => (
                  <button
                    key={tp || 'ALL'}
                    type="button"
                    onClick={() => setStockLogTypeFilter(tp)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      stockLogTypeFilter === tp
                        ? 'border-[#00FFAA]/60 bg-[#00FFAA]/15 text-[#00FFAA]'
                        : 'border-white/10 bg-[#101622] text-[#9AA5B8]'
                    }`}
                  >
                    {tp || 'Semua Tipe'}
                  </button>
                ))}
              </div>
              {filteredLogs.map((l) => (
                <GlassCard key={l.id} className="flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusChip
                        label={l.type}
                        tone={l.qtyChange >= 0 ? 'green' : 'amber'}
                      />
                      <span className="text-xs font-bold text-[#F3F6FC]">{l.productName}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#9AA5B8]">{l.notes || '-'}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[#647085]">
                      {FormatUtils.formatDateTimeDisplay(l.createdAt)} • Oleh {l.createdBy}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className={`text-sm font-bold ${l.qtyChange >= 0 ? 'text-[#00FFAA]' : 'text-[#FF4D6D]'}`}>
                      {l.qtyChange >= 0 ? `+${l.qtyChange}` : l.qtyChange}
                    </p>
                    <p className="text-[11px] text-[#9AA5B8]">
                      {l.stockBefore} -&gt; {l.stockAfter}
                    </p>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'SUPPLIER' && <SupplierManagementTab />}
    </div>
  );
}
