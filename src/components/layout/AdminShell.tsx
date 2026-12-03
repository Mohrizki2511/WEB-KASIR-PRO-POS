import React from 'react';
import {
  BarChart3,
  Building2,
  Grid,
  LogOut,
  Package2,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { MainTab, getUserRoleFlags } from '../../types/models';
import { APP_API_VERSION } from '../../utils/formatUtils';
import { OnlineStatusBadge, StatusChip } from '../ui/GlassUI';

interface AdminShellProps {
  children: React.ReactNode;
}

const NAV_TABS: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: MainTab.TRANSACTIONS, label: 'Transaksi', icon: ReceiptText },
  { id: MainTab.PRODUCTS, label: 'Produk', icon: Package2 },
  { id: MainTab.REPORTS, label: 'Laporan', icon: BarChart3 },
  { id: MainTab.MORE, label: 'Lainnya', icon: Grid },
];

export function AdminShell({ children }: AdminShellProps) {
  const {
    user,
    branches,
    activeBranchId,
    storeSettings,
    activeTab,
    isOnline,
    isLoading,
    activeStoreDay,
    selectTab,
    pushOverlay,
    refreshAll,
  } = usePos();

  const flags = getUserRoleFlags(user);
  const activeBranch = branches.find((b) => b.id === activeBranchId);

  return (
    <div className="flex min-h-screen bg-[#0B0F19] text-[#F3F6FC]">
      {/* Desktop Sidebar Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-white/10 bg-[#101622]">
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00FFAA]/40 bg-[#00FFAA]/12">
            <Store className="h-5 w-5 text-[#00FFAA]" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-[#F3F6FC]">
              {storeSettings.storeName || 'KasirPro POS'}
            </h1>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] text-[#647085]">v{APP_API_VERSION}</span>
              <span className="text-[10px] font-semibold text-[#38BDF8]">• Admin Web</span>
            </div>
          </div>
        </div>

        {/* Active Branch Selector Card */}
        <div className="border-b border-white/10 p-3 space-y-2">
          <div className="rounded-xl border border-white/10 bg-[#151B26] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#647085]">
                Cabang Aktif
              </span>
              {activeStoreDay ? (
                <StatusChip label="SOD OPEN" tone="green" />
              ) : (
                <StatusChip label="BELUM SOD" tone="amber" />
              )}
            </div>
            <p className="mt-1 truncate text-xs font-bold text-[#F3F6FC]">
              {activeBranch?.name || storeSettings.storeName || 'Pusat'}
            </p>
            {flags.isOwner && branches.length > 1 && (
              <button
                type="button"
                onClick={() => pushOverlay({ type: 'BranchSwitcherModal' })}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#00FFAA]/30 bg-[#00FFAA]/10 py-1 text-[11px] font-semibold text-[#00FFAA] hover:bg-[#00FFAA]/20 cursor-pointer"
              >
                <Building2 className="h-3 w-3" />
                Ganti Cabang Aktif
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-[#FFB020]/30 bg-[#FFB020]/10 px-2.5 py-1.5 text-[10px] font-medium text-[#FFB020]">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
            <span>Fitur Kasir dinonaktifkan (Khusus Admin)</span>
          </div>
        </div>

        {/* Navigation Links (4 Admin Tabs ONLY - POS disabled) */}
        <nav className="flex-1 space-y-1 p-3" aria-label="Navigasi Utama Admin">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`nav_tab_${tab.id.toLowerCase()}`}
                onClick={() => selectTab(tab.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${
                  selected
                    ? 'border border-[#00FFAA]/40 bg-[#00FFAA]/12 text-[#00FFAA]'
                    : 'border border-transparent text-[#9AA5B8] hover:bg-[#151B26] hover:text-[#F3F6FC]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="border-t border-white/10 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <OnlineStatusBadge isOnline={isOnline} />
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={isLoading}
              aria-label="Muat ulang semua data"
              className="rounded-lg border border-white/10 bg-[#151B26] p-1.5 text-[#9AA5B8] hover:text-[#00FFAA] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#00FFAA]' : ''}`} />
            </button>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#151B26] px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#F3F6FC]">
                {user?.fullName || user?.username}
              </p>
              <p className="text-[11px] font-medium text-[#00FFAA]">{flags.roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => pushOverlay({ type: 'LogoutConfirmModal' })}
              aria-label="Keluar"
              className="rounded-lg border border-[#FF4D6D]/30 bg-[#FF4D6D]/10 p-1.5 text-[#FF4D6D] hover:bg-[#FF4D6D]/20 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 pb-20 lg:pb-6">
        {/* Top Compact Mobile/Tablet Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B0F19]/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#00FFAA]/40 bg-[#00FFAA]/12">
              <Store className="h-4 w-4 text-[#00FFAA]" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#F3F6FC]">
                {activeBranch?.name || storeSettings.storeName}
              </p>
              <p className="text-[10px] text-[#00FFAA]">{flags.roleLabel} • Admin Web</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <OnlineStatusBadge isOnline={isOnline} />
            <button
              type="button"
              onClick={() => void refreshAll()}
              aria-label="Refresh"
              className="rounded-lg border border-white/10 bg-[#151B26] p-1.5 text-[#9AA5B8] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#00FFAA]' : ''}`} />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 sm:py-5">{children}</main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi Bawah"
        className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-4 border-t border-white/10 bg-[#151B26]/95 backdrop-blur-md lg:hidden"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold cursor-pointer ${
                selected ? 'text-[#00FFAA]' : 'text-[#9AA5B8]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
