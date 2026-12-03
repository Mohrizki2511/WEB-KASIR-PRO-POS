import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Download,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import {
  DATE_RANGE_LABELS,
  DateRangeFilter,
  ExportReportType,
  getUserRoleFlags,
  isStockCapitalCategory,
} from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  GlassCard,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function ReportsScreen() {
  const {
    user,
    branches,
    activeBranchId,
    selectedBranchFilterId,
    setSelectedBranchFilterId,
    reportDateFilter,
    reportCustomFrom,
    reportCustomTo,
    setReportFilter,
    dashboardSummary,
    branchConsolidatedReport,
    opnameLossSummary,
    expenses,
    isLoading,
    refreshReports,
    pushOverlay,
  } = usePos();

  const { isOwner, isAdminDc, isAdmin } = getUserRoleFlags(user);
  const effectiveBranchId = isOwner ? selectedBranchFilterId || 'ALL' : activeBranchId;
  const activeBranches = branches.filter((b) => b.isActive);
  const [showCustomDates, setShowCustomDates] = useState(reportDateFilter === DateRangeFilter.CUSTOM);
  const [showAllOpname, setShowAllOpname] = useState(false);

  const branchScopeLabel = useMemo(() => {
    if (isOwner && effectiveBranchId.toUpperCase() === 'ALL') {
      return `Konsolidasi Semua Cabang (${activeBranches.length} cabang aktif)`;
    }
    const br = branches.find((b) => b.id === effectiveBranchId);
    return br ? `Cabang: ${br.name}` : 'Cabang Aktif';
  }, [isOwner, effectiveBranchId, activeBranches.length, branches]);

  const maxPaymentAmount = useMemo(() => {
    const items = dashboardSummary?.paymentBreakdown || [];
    return Math.max(1, ...items.map((p) => p.amount));
  }, [dashboardSummary]);

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F3F7FF]">
            {isAdminDc ? 'Laporan Stok & Operasional' : 'Laporan & Keuangan'}
          </h1>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {branches.length > 0 && (
              <span className="text-xs font-medium text-[#00FFAA]">{branchScopeLabel}</span>
            )}
            {reportDateFilter === DateRangeFilter.CUSTOM && reportCustomFrom && (
              <span className="text-xs text-[#38BDF8]">
                ({FormatUtils.apiDateToDisplay(reportCustomFrom)} - {FormatUtils.apiDateToDisplay(reportCustomTo)})
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SecondaryOutlineButton onClick={() => void refreshReports()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Segarkan
          </SecondaryOutlineButton>
          <NeonPrimaryButton
            onClick={() => pushOverlay({ type: 'ExportReportsModal', initialReportType: ExportReportType.FINANCIAL })}
          >
            <Download className="w-4 h-4" />
            Export Laporan
          </NeonPrimaryButton>
        </div>
      </div>

      {/* Owner Branch Filter */}
      {isOwner && branches.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedBranchFilterId('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors ${
              effectiveBranchId.toUpperCase() === 'ALL'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/45'
                : 'bg-[#151B26] text-[#94A3B8] border-[#1E293B] hover:text-[#F3F7FF]'
            }`}
          >
            Semua Cabang
          </button>
          {activeBranches.map((br) => (
            <button
              key={br.id}
              type="button"
              onClick={() => setSelectedBranchFilterId(br.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                effectiveBranchId === br.id
                  ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/45'
                  : 'bg-[#151B26] text-[#94A3B8] border-[#1E293B] hover:text-[#F3F7FF]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              {br.name}
            </button>
          ))}
        </div>
      )}

      {/* Date Range Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.values(DateRangeFilter) as DateRangeFilter[]).map((df) => {
          const active = reportDateFilter === df;
          return (
            <button
              key={df}
              type="button"
              onClick={() => {
                if (df === DateRangeFilter.CUSTOM) {
                  setShowCustomDates(true);
                  setReportFilter({ dateFilter: DateRangeFilter.CUSTOM });
                } else {
                  setShowCustomDates(false);
                  setReportFilter({ dateFilter: df });
                }
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/45'
                  : 'bg-[#151B26] text-[#94A3B8] border-[#1E293B] hover:text-[#F3F7FF]'
              }`}
            >
              {DATE_RANGE_LABELS[df]}
            </button>
          );
        })}

        {showCustomDates && (
          <div className="flex items-center gap-2 ml-1">
            <input
              type="date"
              aria-label="Tanggal mulai laporan"
              value={reportCustomFrom}
              onChange={(e) => setReportFilter({ dateFilter: DateRangeFilter.CUSTOM, customFrom: e.target.value })}
              className="px-2.5 py-1 rounded-lg bg-[#101622] border border-[#1E293B] text-xs text-[#F3F7FF]"
            />
            <span className="text-xs text-[#64748B]">s/d</span>
            <input
              type="date"
              aria-label="Tanggal akhir laporan"
              value={reportCustomTo}
              onChange={(e) => setReportFilter({ dateFilter: DateRangeFilter.CUSTOM, customTo: e.target.value })}
              className="px-2.5 py-1 rounded-lg bg-[#101622] border border-[#1E293B] text-xs text-[#F3F7FF]"
            />
          </div>
        )}
      </div>

      {/* KPI Cards */}
      {!dashboardSummary ? (
        <GlassCard className="p-6 text-center">
          <BarChart3 className="w-8 h-8 text-[#64748B] mx-auto mb-2" />
          <p className="text-sm font-semibold text-[#F3F7FF]">Ringkasan Belum Tersedia</p>
          <p className="text-xs text-[#94A3B8] mt-1">
            Pastikan koneksi Firebase aktif lalu klik Segarkan untuk memuat laporan.
          </p>
        </GlassCard>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <GlassCard className="p-4">
              <p className="text-xs text-[#94A3B8]">Total Omzet</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#00FFAA] mt-1">
                {FormatUtils.formatRupiah(dashboardSummary.totalRevenue)}
              </p>
            </GlassCard>
            <GlassCard className="p-4">
              <p className="text-xs text-[#94A3B8]">Jumlah Transaksi</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#38BDF8] mt-1">
                {dashboardSummary.transactionCount}
              </p>
            </GlassCard>
            <GlassCard className="p-4">
              <p className="text-xs text-[#94A3B8]">Rata-rata Belanja</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#A855F7] mt-1">
                {FormatUtils.formatRupiah(dashboardSummary.avgBasketSize)}
              </p>
            </GlassCard>
            <GlassCard className="p-4">
              <p className="text-xs text-[#94A3B8]">Biaya Operasional (OPEX)</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#F59E0B] mt-1">
                {FormatUtils.formatRupiah(dashboardSummary.totalExpenses)}
              </p>
            </GlassCard>
          </div>

          {isAdmin && !isAdminDc && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <GlassCard className="p-4">
                <p className="text-xs text-[#94A3B8]">Total HPP</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#F3F7FF] mt-1">
                  {FormatUtils.formatRupiah(dashboardSummary.totalCost)}
                </p>
              </GlassCard>
              <GlassCard className="p-4">
                <p className="text-xs text-[#94A3B8]">Laba Kotor</p>
                <p className="text-lg font-bold font-mono tabular-nums text-[#38BDF8] mt-1">
                  {FormatUtils.formatRupiah(dashboardSummary.grossProfit)}
                </p>
              </GlassCard>
              <GlassCard highlighted className="p-4">
                <p className="text-xs text-[#94A3B8]">Laba Bersih</p>
                <p
                  className={`text-xl font-bold font-mono tabular-nums mt-1 ${
                    dashboardSummary.netProfit >= 0 ? 'text-[#00FFAA]' : 'text-[#EF4444]'
                  }`}
                >
                  {FormatUtils.formatRupiah(dashboardSummary.netProfit)}
                </p>
              </GlassCard>
            </div>
          )}

          {dashboardSummary.totalStockSpend > 0 && isAdmin && !isAdminDc && (
            <GlassCard className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#38BDF8]">Arus Kas Modal Stok (Non-OPEX)</p>
                <p className="text-xs text-[#94A3B8]">
                  Pembelian faktur & pelunasan hutang supplier (tidak mengurangi laba bersih sampai terjual sebagai HPP)
                </p>
              </div>
              <p className="text-base font-bold font-mono tabular-nums text-[#38BDF8]">
                {FormatUtils.formatRupiah(dashboardSummary.totalStockSpend)}
              </p>
            </GlassCard>
          )}

          {/* Payment & Top Products */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <GlassCard className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#F3F7FF]">Rincian Metode Pembayaran</h2>
                <span className="text-xs text-[#64748B]">
                  {dashboardSummary.paymentBreakdown.length} metode
                </span>
              </div>
              {dashboardSummary.paymentBreakdown.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4 text-center">Belum ada transaksi pada periode ini.</p>
              ) : (
                <div className="space-y-2.5">
                  {dashboardSummary.paymentBreakdown.map((item) => {
                    const pct = Math.round((item.amount / maxPaymentAmount) * 100);
                    return (
                      <div key={item.method} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#F3F7FF]">
                            {item.method}{' '}
                            <span className="text-[#94A3B8] font-normal">({item.count} trx)</span>
                          </span>
                          <span className="font-mono tabular-nums text-[#00FFAA] font-semibold">
                            {FormatUtils.formatRupiah(item.amount)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#0B0F19] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#00FFAA] to-[#38BDF8]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </GlassCard>

            <GlassCard className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#F3F7FF]">Produk Terlaris</h2>
                <span className="text-xs text-[#64748B]">Top {dashboardSummary.topProducts.length}</span>
              </div>
              {dashboardSummary.topProducts.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4 text-center">Belum ada penjualan produk.</p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {dashboardSummary.topProducts.map((top, idx) => (
                    <div
                      key={top.productId || `${top.name}-${idx}`}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#0B0F19]/60 border border-[#1E293B]/60"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-xs font-semibold text-[#F3F7FF] truncate">
                          #{idx + 1} {top.name}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          {top.qtySold} qty terjual • {top.transactionCount} struk
                        </p>
                      </div>
                      <p className="text-xs font-mono tabular-nums font-bold text-[#00FFAA] shrink-0">
                        {FormatUtils.formatRupiah(top.revenue)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          </div>

          {/* Low Stock Alerts */}
          {dashboardSummary.lowStockProducts.length > 0 && (
            <GlassCard className="p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[#EF4444]">
                <AlertTriangle className="w-4 h-4" />
                <h2 className="text-sm font-bold">
                  Peringatan Stok Menipis ({dashboardSummary.lowStockProducts.length})
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {dashboardSummary.lowStockProducts.slice(0, 12).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-medium text-[#F3F7FF] truncate">{p.name}</p>
                      <p className="text-[11px] text-[#94A3B8]">Min: {p.minStock} {p.unit}</p>
                    </div>
                    <StatusChip label={`Sisa ${p.stock} ${p.unit}`} tone="red" />
                  </div>
                ))}
              </div>
            </GlassCard>
          )}
        </>
      )}

      {/* Owner Multi-Branch Comparison */}
      {isOwner && branchConsolidatedReport.length > 0 && (
        <GlassCard className="p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#F3F7FF]">Perbandingan Performa Antar Cabang</h2>
              <p className="text-xs text-[#94A3B8]">
                Ringkasan omzet, HPP, laba bersih, aset stok & status hari operasional
              </p>
            </div>
            <SecondaryOutlineButton
              onClick={() =>
                pushOverlay({ type: 'ExportReportsModal', initialReportType: ExportReportType.BRANCH_CONSOLIDATED })
              }
            >
              <Download className="w-3.5 h-3.5" />
              Export Konsolidasi
            </SecondaryOutlineButton>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-[#94A3B8] border-b border-[#1E293B]">
                  <th className="py-2 pr-3 font-semibold">Cabang</th>
                  <th className="py-2 px-2 font-semibold">Klaster</th>
                  <th className="py-2 px-2 font-semibold text-right">Trx</th>
                  <th className="py-2 px-2 font-semibold text-right">Omzet</th>
                  <th className="py-2 px-2 font-semibold text-right">HPP</th>
                  <th className="py-2 px-2 font-semibold text-right">OPEX</th>
                  <th className="py-2 px-2 font-semibold text-right">Laba Bersih</th>
                  <th className="py-2 px-2 font-semibold text-right">Aset Stok</th>
                  <th className="py-2 pl-2 font-semibold text-right">SOD/EOD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]/60 tabular-nums">
                {branchConsolidatedReport.map((b) => (
                  <tr key={b.branchId} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 font-semibold text-[#F3F7FF]">
                      {b.branchName}{' '}
                      <span className="text-[#64748B] font-mono">({b.branchCode})</span>
                    </td>
                    <td className="py-2.5 px-2 text-[#94A3B8]">{b.clusterName || '-'}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#F3F7FF]">{b.transactionCount}</td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#00FFAA]">
                      {FormatUtils.formatRupiah(b.totalRevenue)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#94A3B8]">
                      {FormatUtils.formatRupiah(b.totalCost)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#F59E0B]">
                      {FormatUtils.formatRupiah(b.totalExpenses)}
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-mono font-bold ${
                        b.netProfit >= 0 ? 'text-[#00FFAA]' : 'text-[#EF4444]'
                      }`}
                    >
                      {FormatUtils.formatRupiah(b.netProfit)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-[#38BDF8]">
                      {FormatUtils.formatRupiah(b.stockAssetValue)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <StatusChip
                        label={b.sodEodStatus}
                        tone={b.sodEodStatus === 'OPEN' ? 'green' : b.sodEodStatus === 'BELUM SOD' ? 'amber' : 'blue'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Opname & Potensi Kerugian Card */}
      <GlassCard className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#F3F7FF]">Opname & Potensi Kerugian</h2>
            <p className="text-xs text-[#94A3B8]">
              Analisis selisih stok opname (kurang/lebih) beserta valuasi HPP & potensi omzet
            </p>
          </div>
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({ type: 'ExportReportsModal', initialReportType: ExportReportType.OPNAME_LOSS })
            }
          >
            <Download className="w-3.5 h-3.5" />
            Export Opname
          </SecondaryOutlineButton>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-[#0B0F19]/70 border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Total Catatan Opname</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#F3F7FF]">
              {opnameLossSummary.totalRecords}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0F19]/70 border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Selisih Kurang</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#EF4444]">
              {opnameLossSummary.totalShortageUnits} unit ({opnameLossSummary.shortageRecords}x)
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0F19]/70 border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Potensi Rugi HPP</p>
            <p className="text-base font-bold font-mono tabular-nums text-[#EF4444]">
              {FormatUtils.formatRupiah(opnameLossSummary.totalPotentialLossCost)}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#0B0F19]/70 border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Dampak Bersih HPP</p>
            <p
              className={`text-base font-bold font-mono tabular-nums ${
                opnameLossSummary.netCostImpact >= 0 ? 'text-[#00FFAA]' : 'text-[#EF4444]'
              }`}
            >
              {FormatUtils.formatRupiah(opnameLossSummary.netCostImpact)}
            </p>
          </div>
        </div>

        {opnameLossSummary.items.length > 0 ? (
          <div className="space-y-2">
            {(showAllOpname ? opnameLossSummary.items : opnameLossSummary.items.slice(0, 5)).map((item) => {
              const isShortage = item.log.qtyChange < 0;
              return (
                <div
                  key={item.log.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-2.5 rounded-xl bg-[#0B0F19]/60 border border-[#1E293B]/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {isShortage ? (
                        <TrendingDown className="w-3.5 h-3.5 text-[#EF4444]" />
                      ) : (
                        <TrendingUp className="w-3.5 h-3.5 text-[#00FFAA]" />
                      )}
                      <p className="text-xs font-semibold text-[#F3F7FF] truncate">
                        {item.log.productName} ({item.sku})
                      </p>
                      <StatusChip
                        label={`${item.log.qtyChange > 0 ? '+' : ''}${item.log.qtyChange} ${item.unit}`}
                        tone={isShortage ? 'red' : 'green'}
                      />
                    </div>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      {FormatUtils.formatDateTimeDisplay(item.log.createdAt)} • {item.log.notes || 'Opname'} • Oleh:{' '}
                      {item.log.createdBy}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-xs font-mono tabular-nums font-bold ${
                        isShortage ? 'text-[#EF4444]' : 'text-[#00FFAA]'
                      }`}
                    >
                      {isShortage
                        ? `Rugi HPP ${FormatUtils.formatRupiah(item.potentialLossCost)}`
                        : `Surplus HPP +${FormatUtils.formatRupiah(item.surplusCostValue)}`}
                    </p>
                    {isShortage && (
                      <p className="text-[11px] text-[#94A3B8] font-mono tabular-nums">
                        Potensi Omzet: {FormatUtils.formatRupiah(item.potentialLossRevenue)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {opnameLossSummary.items.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllOpname((v) => !v)}
                className="text-xs font-semibold text-[#00FFAA] hover:underline"
              >
                {showAllOpname
                  ? 'Tampilkan lebih sedikit'
                  : `Lihat semua ${opnameLossSummary.items.length} riwayat opname`}
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-[#64748B]">Belum ada riwayat stok opname pada periode ini.</p>
        )}
      </GlassCard>

      {/* Expenses Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#F3F7FF]">Catatan Pengeluaran Toko</h2>
            <p className="text-xs text-[#94A3B8]">
              Biaya operasional (OPEX) & catatan arus kas modal stok cabang
            </p>
          </div>
          {isAdmin && (
            <NeonPrimaryButton onClick={() => pushOverlay({ type: 'ExpenseFormModal', expense: null })}>
              <Plus className="w-4 h-4" />
              Catat
            </NeonPrimaryButton>
          )}
        </div>

        {expenses.length === 0 ? (
          <GlassCard className="p-6 text-center">
            <Receipt className="w-8 h-8 text-[#64748B] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#F3F7FF]">Belum Ada Pengeluaran</p>
            <p className="text-xs text-[#94A3B8] mt-1">
              Catat biaya operasional harian toko seperti listrik, plastik, atau transportasi.
            </p>
          </GlassCard>
        ) : (
          <div className="space-y-2">
            {expenses.map((exp) => {
              const isCapital = isStockCapitalCategory(exp.category);
              return (
                <GlassCard
                  key={exp.clientId || exp.id}
                  onClick={isAdmin ? () => pushOverlay({ type: 'ExpenseFormModal', expense: exp }) : undefined}
                  className="p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-[#F3F7FF]">{exp.category}</span>
                      {isOwner && effectiveBranchId.toUpperCase() === 'ALL' && exp.branchName && (
                        <StatusChip label={exp.branchName} tone="purple" />
                      )}
                      {isCapital && <StatusChip label="Modal Stok (Non-OPEX)" tone="blue" />}
                      {exp.isPendingSync && <StatusChip label="Offline" tone="amber" />}
                    </div>
                    {exp.description && (
                      <p className="text-xs text-[#94A3B8] mt-0.5 truncate">{exp.description}</p>
                    )}
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {FormatUtils.formatDateDisplay(exp.expenseDate || exp.createdAt)} • Oleh: {exp.createdBy || '-'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-mono tabular-nums font-bold text-[#F59E0B]">
                      {FormatUtils.formatRupiah(exp.amount)}
                    </span>
                    {isAdmin && !exp.isPendingSync && (
                      <button
                        type="button"
                        aria-label={`Hapus pengeluaran ${exp.category}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          pushOverlay({ type: 'DeleteExpenseConfirm', expense: exp });
                        }}
                        className="p-2 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </GlassCard>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
