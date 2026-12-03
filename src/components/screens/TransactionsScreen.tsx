import React from 'react';
import {
  Building2,
  Calendar,
  FileSpreadsheet,
  ReceiptText,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import {
  DATE_RANGE_LABELS,
  DateRangeFilter,
  ExportReportType,
  getUserRoleFlags,
} from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  GlassCard,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function TransactionsScreen() {
  const {
    user,
    branches,
    transactions,
    isLoading,
    trxDateFilter,
    trxCustomFrom,
    trxCustomTo,
    trxSearch,
    trxStatusFilter,
    trxPaymentFilter,
    selectedBranchFilterId,
    setSelectedBranchFilterId,
    setTrxFilter,
    refreshTransactions,
    pushOverlay,
  } = usePos();

  const flags = getUserRoleFlags(user);
  const completedCount = transactions.filter((t) => t.status === 'COMPLETED').length;
  const completedTotal = transactions
    .filter((t) => t.status === 'COMPLETED')
    .reduce((s, t) => s + t.grandTotal, 0);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#F3F6FC] sm:text-2xl">
            Riwayat Transaksi
          </h1>
          <p className="text-xs text-[#9AA5B8]">
            Monitoring nota penjualan, detail item, loyalty poin & otorisasi Void Admin.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({ type: 'ExportReportsModal', initialReportType: ExportReportType.TRANSACTIONS })
            }
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#00FFAA]" />
            Ekspor
          </SecondaryOutlineButton>
          <SecondaryOutlineButton onClick={() => void refreshTransactions()} disabled={isLoading}>
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#00FFAA]' : ''}`} />
            Refresh
          </SecondaryOutlineButton>
        </div>
      </div>

      {/* Filters Card */}
      <GlassCard className="space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#647085]" />
            <input
              type="text"
              data-testid="tx_search_input"
              value={trxSearch}
              onChange={(e) => setTrxFilter({ search: e.target.value })}
              placeholder="Cari no. nota (INV-...), nama pelanggan, atau kasir..."
              className="w-full rounded-xl border border-white/15 bg-[#0B0F19] pl-9 pr-8 py-2 text-sm text-[#F3F6FC] placeholder-[#647085] outline-none focus:border-[#00FFAA]/70"
            />
            {trxSearch && (
              <button
                type="button"
                onClick={() => setTrxFilter({ search: '' })}
                aria-label="Bersihkan pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#647085] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {flags.isOwner && branches.length > 0 && (
            <div className="md:col-span-3">
              <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2">
                <Building2 className="h-4 w-4 shrink-0 text-[#00FFAA]" />
                <select
                  aria-label="Filter cabang transaksi"
                  value={selectedBranchFilterId}
                  onChange={(e) => setSelectedBranchFilterId(e.target.value)}
                  className="w-full bg-transparent text-xs font-semibold text-[#F3F6FC] outline-none"
                >
                  <option value="ALL" className="bg-[#101622]">Semua Cabang</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id} className="bg-[#101622]">
                      {b.code} - {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className={flags.isOwner && branches.length > 0 ? 'md:col-span-3' : 'md:col-span-6'}>
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2">
              <Calendar className="h-4 w-4 shrink-0 text-[#38BDF8]" />
              <select
                aria-label="Filter rentang tanggal"
                value={trxDateFilter}
                onChange={(e) => setTrxFilter({ dateFilter: e.target.value as DateRangeFilter })}
                className="w-full bg-transparent text-xs font-semibold text-[#F3F6FC] outline-none"
              >
                {Object.values(DateRangeFilter).map((f) => (
                  <option key={f} value={f} className="bg-[#101622]">
                    {DATE_RANGE_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {trxDateFilter === DateRangeFilter.CUSTOM && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div>
              <label className="block text-[11px] text-[#9AA5B8] mb-1">Dari Tanggal</label>
              <input
                type="date"
                value={trxCustomFrom}
                onChange={(e) => setTrxFilter({ customFrom: e.target.value })}
                className="w-full rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-1.5 text-xs text-[#F3F6FC]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#9AA5B8] mb-1">Sampai Tanggal</label>
              <input
                type="date"
                value={trxCustomTo}
                onChange={(e) => setTrxFilter({ customTo: e.target.value })}
                className="w-full rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-1.5 text-xs text-[#F3F6FC]"
              />
            </div>
          </div>
        )}

        {/* Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { code: '', label: 'Semua Status' },
              { code: 'COMPLETED', label: 'COMPLETED' },
              { code: 'VOID', label: 'VOID' },
            ].map((st) => (
              <button
                key={st.code || 'all'}
                type="button"
                onClick={() => setTrxFilter({ status: st.code })}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  trxStatusFilter === st.code
                    ? 'border-[#00FFAA]/60 bg-[#00FFAA]/15 text-[#00FFAA]'
                    : 'border-white/10 bg-[#0B0F19] text-[#9AA5B8] hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
            <span className="mx-1 text-white/15">|</span>
            {['', 'TUNAI', 'QRIS', 'TRANSFER', 'DEBIT'].map((pm) => (
              <button
                key={pm || 'all_pm'}
                type="button"
                onClick={() => setTrxFilter({ paymentMethod: pm })}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  trxPaymentFilter === pm
                    ? 'border-[#38BDF8]/60 bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-white/10 bg-[#0B0F19] text-[#9AA5B8] hover:text-white'
                }`}
              >
                {pm || 'Semua Bayar'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-[#9AA5B8]">
              Nota Valid: <strong className="font-mono text-[#F3F6FC]">{completedCount}</strong>
            </span>
            <span className="text-[#9AA5B8]">
              Omzet: <strong className="font-mono tabular-nums text-[#00FFAA]">{FormatUtils.formatRupiah(completedTotal)}</strong>
            </span>
          </div>
        </div>
      </GlassCard>

      {/* Transactions List */}
      {transactions.length === 0 ? (
        <GlassCard className="py-12 text-center">
          <ReceiptText className="mx-auto h-10 w-10 text-[#647085]" />
          <p className="mt-3 text-sm font-semibold text-[#F3F6FC]">Belum ada transaksi pada filter ini</p>
          <p className="mt-1 text-xs text-[#9AA5B8]">
            Ubah rentang tanggal atau kata kunci pencarian untuk melihat riwayat transaksi cabang.
          </p>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {transactions.map((tx) => {
            const isVoid = tx.status.toUpperCase() === 'VOID';
            return (
              <GlassCard
                key={tx.id}
                onClick={() => pushOverlay({ type: 'TransactionDetailSheet', transaction: tx })}
                className="hover:border-[#00FFAA]/35"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-bold text-[#F3F6FC]">
                        {tx.invoiceNumber || tx.id}
                      </span>
                      <StatusChip
                        label={tx.status}
                        tone={isVoid ? 'red' : 'green'}
                      />
                      <StatusChip label={tx.paymentMethod} tone="blue" />
                    </div>
                    <p className="mt-1 text-xs text-[#9AA5B8]">
                      {FormatUtils.formatDateTimeDisplay(tx.createdAt)} • Kasir: {tx.cashierName || '-'}
                      {tx.branchName ? ` • ${tx.branchName}` : ''}
                    </p>
                    {tx.customerName && (
                      <p className="mt-0.5 text-xs text-[#38BDF8]">Pelanggan: {tx.customerName}</p>
                    )}
                    {isVoid && tx.voidReason && (
                      <p className="mt-1 text-xs text-[#FF4D6D]">Alasan Void: {tx.voidReason}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono text-base font-bold tabular-nums ${
                        isVoid ? 'text-[#647085] line-through' : 'text-[#00FFAA]'
                      }`}
                    >
                      {FormatUtils.formatRupiah(tx.grandTotal)}
                    </p>
                    <p className="text-[11px] text-[#9AA5B8]">
                      {tx.items.length} item ({tx.items.reduce((s, i) => s + i.qty, 0)} qty)
                    </p>
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
