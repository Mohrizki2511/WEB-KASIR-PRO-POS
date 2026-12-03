import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Award,
  BookOpen,
  Building2,
  Calculator,
  ClipboardList,
  Clock,
  Cloud,
  FileCheck2,
  Flame,
  History,
  KeyRound,
  Lock,
  LogOut,
  PackageX,
  PiggyBank,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import { MainTab, getUserRoleFlags } from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  GlassCard,
  NeonPrimaryButton,
  OnlineStatusBadge,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function MoreScreen() {
  const {
    user,
    branches,
    activeBranchId,
    isOnline,
    activeStoreDay,
    activeShift,
    stockTransfers,
    purchaseOrders,
    branchReturns,
    dcBadStocks,
    customers,
    refreshAll,
    isLoading,
    pushOverlay,
  } = usePos();

  const { isOwner, isAdminDc, isDcManager, isAdmin, roleLabel } = getUserRoleFlags(user);
  const [customerSearch, setCustomerSearch] = useState('');

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === activeBranchId) || null,
    [branches, activeBranchId]
  );

  const isStoreDayOpen = Boolean(
    activeStoreDay && activeStoreDay.sodStatus.toUpperCase() === 'OPEN' && !activeStoreDay.isLocked
  );

  const incomingTransfersCount = useMemo(
    () =>
      stockTransfers.filter(
        (t) =>
          t.status.toUpperCase() === 'IN_TRANSIT' &&
          (isDcManager || t.targetBranchId === activeBranchId)
      ).length,
    [stockTransfers, activeBranchId, isDcManager]
  );

  const pendingPoCount = useMemo(
    () =>
      purchaseOrders.filter((po) => {
        const st = po.status.toUpperCase();
        if (isDcManager) return st === 'SUBMITTED' || st === 'READY_TO_DISPATCH';
        return st === 'APPROVED_IN_TRANSIT' && po.branchId === activeBranchId;
      }).length,
    [purchaseOrders, activeBranchId, isDcManager]
  );

  const pendingReturnCount = useMemo(
    () =>
      branchReturns.filter((r) => {
        if (isDcManager) {
          return ['PENDING_BTA_AUTH', 'DRAFT_AT_DC', 'DISPUTED_BACK_TO_DC'].includes(r.status);
        }
        return r.branchId === activeBranchId && r.status === 'REJECTED_DRAFT_TO_STORE';
      }).length,
    [branchReturns, activeBranchId, isDcManager]
  );

  const activeBadStockCount = useMemo(
    () => dcBadStocks.filter((b) => b.status.toUpperCase() === 'ACTIVE').length,
    [dcBadStocks]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  return (
    <div className="space-y-4">
      {/* User & Branch Header */}
      <GlassCard className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-[#F3F7FF]">Lainnya & Operasional</h1>
            <StatusChip label={roleLabel} tone="blue" />
          </div>
          <p className="text-xs text-[#94A3B8] mt-1">
            {user?.fullName || user?.username} (@{user?.username})
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {activeBranch && (
              <button
                type="button"
                disabled={!isOwner}
                onClick={() => isOwner && pushOverlay({ type: 'BranchSwitcherModal' })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                  isOwner
                    ? 'bg-[#00FFAA]/10 text-[#00FFAA] border-[#00FFAA]/40 hover:bg-[#00FFAA]/20'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                {activeBranch.name} ({activeBranch.code})
                {isOwner && <span className="text-[10px] opacity-80">• Ganti</span>}
              </button>
            )}
            <OnlineStatusBadge isOnline={isOnline} />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SecondaryOutlineButton onClick={() => void refreshAll()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            Sinkronkan Data
          </SecondaryOutlineButton>
        </div>
      </GlassCard>

      {/* SOD / EOD & Safe Drop */}
      {isAdmin && (
        <GlassCard highlighted={isStoreDayOpen} className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#F3F7FF]">Siklus Toko (SOD / EOD) & Brankas</h2>
              <p className="text-xs mt-0.5 text-[#94A3B8]">
                {activeStoreDay
                  ? `Hari Bisnis: ${FormatUtils.apiDateToDisplay(activeStoreDay.businessDate)} (${activeStoreDay.syncMode || 'ONLINE'})`
                  : 'Belum ada hari bisnis aktif untuk cabang ini.'}
              </p>
            </div>
            <StatusChip
              label={isStoreDayOpen ? 'OPEN' : 'BELUM SOD'}
              tone={isStoreDayOpen ? 'green' : 'amber'}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {!isStoreDayOpen ? (
              <NeonPrimaryButton onClick={() => pushOverlay({ type: 'StartOfDayModal' })}>
                <Store className="w-4 h-4" />
                Mulai Hari (Start of Day)
              </NeonPrimaryButton>
            ) : (
              <>
                <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'SafeDropModal' })}>
                  <PiggyBank className="w-4 h-4" />
                  Safe Drop / Bank
                </SecondaryOutlineButton>
                <NeonPrimaryButton onClick={() => pushOverlay({ type: 'EndOfDayModal' })}>
                  <Lock className="w-4 h-4" />
                  Tutup Hari (EOD)
                </NeonPrimaryButton>
              </>
            )}
            <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'StoreDayHistoryModal' })}>
              <History className="w-4 h-4" />
              Riwayat SOD, EOD & Audit Trail
            </SecondaryOutlineButton>
            {isDcManager && (
              <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'BranchDayMonitorModal' })}>
                <Activity className="w-4 h-4 text-[#38BDF8]" />
                Pantau SOD & EOD Cabang
              </SecondaryOutlineButton>
            )}
          </div>
        </GlassCard>
      )}

      {/* Logistics DC Hub, PKM, PO, Transfers, Returns */}
      {isAdmin && (
        <GlassCard className="p-4 space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#F3F7FF]">Logistik Gudang Pusat (DC), PKM & PO</h2>
            <p className="text-xs text-[#94A3B8]">
              Replenishment PKM otomatis, Purchase Order cabang, transfer antar cabang, retur & bad stock
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {isDcManager && (
              <button
                type="button"
                onClick={() => pushOverlay({ type: 'DcHubModal' })}
                className="flex items-center justify-between p-3 rounded-xl bg-[#00FFAA]/10 border border-[#00FFAA]/35 text-left hover:bg-[#00FFAA]/15 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Truck className="w-5 h-5 text-[#00FFAA] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#F3F7FF] truncate">Hub Logistik DC</p>
                    <p className="text-[11px] text-[#94A3B8] truncate">Konsolidasi PO, Buffer, SKU</p>
                  </div>
                </div>
                {pendingPoCount > 0 && <StatusChip label={`${pendingPoCount}`} tone="amber" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => pushOverlay({ type: 'PurchaseOrderListModal' })}
              className="flex items-center justify-between p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#38BDF8]/50 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardList className="w-5 h-5 text-[#38BDF8] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F3F7FF] truncate">Purchase Order (PO)</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">PO DC, BKL & Auto-PO EOD</p>
                </div>
              </div>
              {pendingPoCount > 0 && <StatusChip label={`${pendingPoCount}`} tone="blue" />}
            </button>

            <button
              type="button"
              onClick={() => pushOverlay({ type: 'PkmManagerModal' })}
              className="flex items-center justify-between p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Calculator className="w-5 h-5 text-[#00FFAA] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F3F7FF] truncate">Kalkulator PKM</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">Parameter Min-Max & Lead Time</p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => pushOverlay({ type: 'StockTransferListModal' })}
              className="flex items-center justify-between p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#38BDF8]/50 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ArrowLeftRight className="w-5 h-5 text-[#A855F7] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F3F7FF] truncate">Transfer Stok Cabang</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">Kirim, Terima & Surat Jalan</p>
                </div>
              </div>
              {incomingTransfersCount > 0 && <StatusChip label={`${incomingTransfersCount}`} tone="amber" />}
            </button>

            <button
              type="button"
              onClick={() => pushOverlay({ type: 'BranchReturnListModal' })}
              className="flex items-center justify-between p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#F59E0B]/50 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <RotateCcw className="w-5 h-5 text-[#F59E0B] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#F3F7FF] truncate">Retur Cabang ke DC</p>
                  <p className="text-[11px] text-[#94A3B8] truncate">BTA, BRP, BL & BKE + Sanggah</p>
                </div>
              </div>
              {pendingReturnCount > 0 && <StatusChip label={`${pendingReturnCount}`} tone="amber" />}
            </button>

            {isDcManager && (
              <button
                type="button"
                onClick={() => pushOverlay({ type: 'DcBadStockModal' })}
                className="flex items-center justify-between p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#EF4444]/50 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PackageX className="w-5 h-5 text-[#EF4444] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#F3F7FF] truncate">Bad Stock DC</p>
                    <p className="text-[11px] text-[#94A3B8] truncate">Pemusnahan & Klaim Supplier</p>
                  </div>
                </div>
                {activeBadStockCount > 0 && <StatusChip label={`${activeBadStockCount}`} tone="red" />}
              </button>
            )}
          </div>
        </GlassCard>
      )}

      {/* Cashier Shift Control (Web Admin Notice: POS Disabled) */}
      <GlassCard className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#F3F7FF]">Monitoring Shift Kasir</h2>
            <p className="text-xs text-[#94A3B8]">
              Fitur Kasir (POS) dinonaktifkan di versi Web. Gunakan halaman ini untuk audit shift atau menutup shift yang masih terbuka sebelum EOD.
            </p>
          </div>
          <StatusChip
            label={activeShift && activeShift.status.toUpperCase() === 'OPEN' ? '1 Shift OPEN' : 'Tidak Ada Shift OPEN'}
            tone={activeShift && activeShift.status.toUpperCase() === 'OPEN' ? 'amber' : 'muted'}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {activeShift && activeShift.status.toUpperCase() === 'OPEN' && (
            <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'CloseShiftModal', shift: activeShift })}>
              <Lock className="w-4 h-4 text-[#F59E0B]" />
              Tutup Shift ({activeShift.cashierName})
            </SecondaryOutlineButton>
          )}
          <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'ShiftHistoryModal' })}>
            <Clock className="w-4 h-4" />
            Riwayat Shift Kasir
          </SecondaryOutlineButton>
        </div>
      </GlassCard>

      {/* Manajemen Sistem, Multi-Cabang & Firebase */}
      <GlassCard className="p-4 space-y-3">
        <h2 className="text-base font-bold text-[#F3F7FF]">Pengaturan Multi-Cabang, Akun & Cloud</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => pushOverlay({ type: 'ManageBranchesSheet' })}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
              >
                <Building2 className="w-4 h-4 text-[#00FFAA] shrink-0" />
                <span className="text-xs font-semibold text-[#F3F7FF]">Manajemen Cabang (Multi-Outlet)</span>
              </button>
              <button
                type="button"
                onClick={() => pushOverlay({ type: 'ManagePriceClustersSheet' })}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
              >
                <Tag className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="text-xs font-semibold text-[#F3F7FF]">Cluster Harga Cabang (Margin)</span>
              </button>
              <button
                type="button"
                onClick={() => pushOverlay({ type: 'BranchSwitcherModal' })}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#38BDF8]/50 transition-colors"
              >
                <Store className="w-4 h-4 text-[#A855F7] shrink-0" />
                <span className="text-xs font-semibold text-[#F3F7FF]">Ganti Cabang Aktif</span>
              </button>
            </>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => pushOverlay({ type: 'ManageUsersSheet' })}
              className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
            >
              <Users className="w-4 h-4 text-[#00FFAA] shrink-0" />
              <span className="text-xs font-semibold text-[#F3F7FF]">Manajemen Pengguna & Staf</span>
            </button>
          )}

          {(isOwner || !isAdminDc) && isAdmin && (
            <button
              type="button"
              onClick={() => pushOverlay({ type: 'StoreSettingsModal' })}
              className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
            >
              <Settings className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span className="text-xs font-semibold text-[#F3F7FF]">Pengaturan Toko & Pajak</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => pushOverlay({ type: 'ChangePinModal' })}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
          >
            <KeyRound className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span className="text-xs font-semibold text-[#F3F7FF]">Ganti PIN Saya</span>
          </button>

          <button
            type="button"
            onClick={() => pushOverlay({ type: 'FirebaseConfigModal' })}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#38BDF8]/50 transition-colors"
          >
            <Cloud className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <span className="text-xs font-semibold text-[#F3F7FF]">Koneksi Cloud Firebase</span>
          </button>

          <button
            type="button"
            onClick={() => pushOverlay({ type: 'FirebaseGuideModal' })}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#F59E0B]/50 transition-colors"
          >
            <Flame className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span className="text-xs font-semibold text-[#F3F7FF]">Panduan Setup Firebase</span>
          </button>

          <button
            type="button"
            onClick={() => pushOverlay({ type: 'AppUserGuideModal' })}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#101622] border border-[#1E293B] text-left hover:border-[#00FFAA]/50 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#00FFAA] shrink-0" />
            <span className="text-xs font-semibold text-[#F3F7FF]">Panduan Penggunaan Aplikasi</span>
          </button>

          <button
            type="button"
            onClick={() => pushOverlay({ type: 'LogoutConfirmModal' })}
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/35 text-left hover:bg-[#EF4444]/20 transition-colors"
          >
            <LogOut className="w-4 h-4 text-[#EF4444] shrink-0" />
            <span className="text-xs font-bold text-[#EF4444]">Keluar (Logout)</span>
          </button>
        </div>
      </GlassCard>

      {/* CRM Pelanggan Section */}
      <GlassCard className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#F3F7FF]">Pelanggan (CRM & Member Barcode)</h2>
            <p className="text-xs text-[#94A3B8]">Kelola data member, poin loyalitas & cetak kartu barcode</p>
          </div>
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'CustomerFormModal', customer: null })}>
            <UserPlus className="w-4 h-4" />
            Tambah Pelanggan
          </NeonPrimaryButton>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            placeholder="Cari nama, kode member, atau no. HP pelanggan..."
            className="w-full pl-9 pr-9 py-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-xs text-[#F3F7FF] placeholder-[#64748B] focus:outline-none focus:border-[#00FFAA]"
          />
          {customerSearch && (
            <button
              type="button"
              aria-label="Bersihkan pencarian pelanggan"
              onClick={() => setCustomerSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F3F7FF]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {filteredCustomers.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-4">
            Belum ada pelanggan yang sesuai pencarian.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredCustomers.map((cust) => (
              <div
                key={cust.clientId || cust.id}
                className="p-3 rounded-xl bg-[#0B0F19]/80 border border-[#1E293B] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-bold text-[#F3F7FF] truncate">{cust.name}</p>
                    <StatusChip label={`${cust.loyaltyPoints} poin`} tone="green" />
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate">
                    ID: {cust.id} {cust.phone ? `• ${cust.phone}` : ''}{' '}
                    {cust.registeredBranchName ? `• Asal: ${cust.registeredBranchName}` : ''}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[#64748B] mt-0.5">
                    Total Belanja: {FormatUtils.formatRupiah(cust.totalSpent)} ({cust.transactionCount}x)
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Kartu Barcode ${cust.name}`}
                    onClick={() => pushOverlay({ type: 'CustomerBarcodeModal', customer: cust })}
                    className="p-2 rounded-lg text-[#00FFAA] hover:bg-[#00FFAA]/15"
                  >
                    <QrCode className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Edit ${cust.name}`}
                    onClick={() => pushOverlay({ type: 'CustomerFormModal', customer: cust })}
                    className="p-2 rounded-lg text-[#38BDF8] hover:bg-[#38BDF8]/15"
                  >
                    <UserCheck className="w-4 h-4" />
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      aria-label={`Hapus ${cust.name}`}
                      onClick={() => pushOverlay({ type: 'DeleteCustomerConfirm', customer: cust })}
                      className="p-2 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </GlassCard>

      {posRepository.isSandboxMode() && (
        <p className="text-[11px] text-center text-[#64748B]">
          Mode Demo Preview (?autostart=1) — Login normal dengan Firebase Auth tersedia saat parameter autostart dimatikan.
        </p>
      )}
    </div>
  );
}
