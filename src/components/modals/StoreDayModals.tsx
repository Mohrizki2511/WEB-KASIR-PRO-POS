import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Landmark,
  Lock,
  LockOpen,
  PiggyBank,
  Printer,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import { EodPreviewSummary, StoreDay, getUserRoleFlags } from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  GlassCard,
  KasirInput,
  KasirModalDialog,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

function MetricRow({ label, value, bold, accent }: { label: string; value: string; bold?: boolean; accent?: string }) {
  return (
    <div className="flex items-center justify-between text-xs py-0.5">
      <span className={bold ? 'font-bold text-[#F3F7FF]' : 'text-[#94A3B8]'}>{label}</span>
      <span className={`font-mono tabular-nums ${bold ? 'font-bold' : ''} ${accent || 'text-[#F3F7FF]'}`}>
        {value}
      </span>
    </div>
  );
}

export function StartOfDayModal() {
  const { sodPrecheck, isOnline, isSubmitting, popOverlay, runAction } = usePos();
  const [openingCash, setOpeningCash] = useState(
    sodPrecheck?.suggestedOpeningSafeCash ? String(Math.round(sodPrecheck.suggestedOpeningSafeCash)) : '0'
  );
  const [deviceChecked, setDeviceChecked] = useState(true);
  const [stockValidated, setStockValidated] = useState(true);
  const [overrideReason, setOverrideReason] = useState('');
  const [briefingNotes, setBriefingNotes] = useState('');

  const parsedCash = Number(openingCash.replace(/[^0-9]/g, '')) || 0;
  const needsOverride = Boolean(sodPrecheck?.hasUnclosedPreviousDay);
  const canSubmit = deviceChecked && stockValidated && (!needsOverride || overrideReason.trim().length > 0);

  const handleConfirm = async () => {
    const res = await runAction(
      () =>
        posRepository.openStartOfDay({
          targetBusinessDate: sodPrecheck?.targetBusinessDate || FormatUtils.todayApiDate(),
          openingSafeCash: parsedCash,
          deviceChecked,
          stockValidated,
          overrideReason: overrideReason.trim(),
          briefingNotes: briefingNotes.trim(),
        }),
      'Hari operasional (Start of Day) berhasil dibuka!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Mulai Hari Operasional (Start of Day)"
      subtitle="Validasi kesiapan perangkat, stok cabang, dan modal brankas awal"
      onDismiss={popOverlay}
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <StatusChip
            label={`Bisnis: ${FormatUtils.apiDateToDisplay(sodPrecheck?.targetBusinessDate || FormatUtils.todayApiDate())}`}
            tone="green"
          />
          <StatusChip label={isOnline ? 'ONLINE' : 'OFFLINE'} tone={isOnline ? 'blue' : 'amber'} />
        </div>

        <GlassCard className="p-3 space-y-1">
          <p className="text-xs font-bold text-[#F3F7FF] mb-1">Pra-Cek Stok & Kesiapan Cabang</p>
          <MetricRow label="SKU Aktif Cabang" value={`${sodPrecheck?.activeSkuCount ?? 0} item`} />
          <MetricRow
            label="Stok Menipis"
            value={`${sodPrecheck?.lowStockSkuCount ?? 0} item`}
            accent={(sodPrecheck?.lowStockSkuCount ?? 0) > 0 ? 'text-[#F59E0B]' : 'text-[#00FFAA]'}
          />
          <MetricRow label="Transfer Dalam Perjalanan" value={`${sodPrecheck?.inTransitSkuCount ?? 0} dokumen`} />
        </GlassCard>

        {needsOverride && (
          <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/40 space-y-2">
            <div className="flex items-center gap-2 text-[#F59E0B]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <p className="text-xs font-bold">
                Hari sebelumnya ({FormatUtils.apiDateToDisplay(sodPrecheck?.previousOpenStoreDay?.businessDate || '')}) belum di-EOD!
              </p>
            </div>
            <KasirTextArea
              label="Alasan Buka Hari Tanpa EOD Sebelumnya *"
              value={overrideReason}
              onChange={setOverrideReason}
              placeholder="Contoh: Melanjutkan operasional sambil rekonsiliasi kemarin"
              rows={2}
            />
          </div>
        )}

        <KasirInput
          label="Saldo Brankas / Modal Awal Toko (Rp)"
          type="number"
          min={0}
          value={openingCash}
          onChange={setOpeningCash}
        />
        <p className="text-xs font-mono text-[#00FFAA]">Terbaca: {FormatUtils.formatRupiah(parsedCash)}</p>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#101622] border border-[#1E293B] cursor-pointer">
          <span className="text-xs text-[#F3F7FF]">Perangkat kasir, EDC/QRIS & printer siap digunakan</span>
          <input
            type="checkbox"
            checked={deviceChecked}
            onChange={(e) => setDeviceChecked(e.target.checked)}
            className="w-4 h-4 accent-[#00FFAA]"
          />
        </label>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#101622] border border-[#1E293B] cursor-pointer">
          <span className="text-xs text-[#F3F7FF]">Cek fisik stok awal & rak display sudah divalidasi</span>
          <input
            type="checkbox"
            checked={stockValidated}
            onChange={(e) => setStockValidated(e.target.checked)}
            className="w-4 h-4 accent-[#00FFAA]"
          />
        </label>

        <KasirTextArea
          label="Catatan Briefing Pagi (Opsional)"
          value={briefingNotes}
          onChange={setBriefingNotes}
          placeholder="Target promo, info shift, atau catatan stok..."
          rows={2}
        />

        <div className="flex items-center justify-end gap-2 pt-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton disabled={!canSubmit || isSubmitting} onClick={() => void handleConfirm()}>
            <LockOpen className="w-4 h-4" />
            {isSubmitting ? 'Membuka...' : 'Buka Toko (SOD)'}
          </NeonPrimaryButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function SafeDropModal() {
  const { activeStoreDay, safeDrops, isSubmitting, popOverlay, runAction } = usePos();
  const [type, setType] = useState<'SAFE_DROP' | 'BANK_DEPOSIT'>('SAFE_DROP');
  const [amount, setAmount] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');

  const parsedAmount = Number(amount.replace(/[^0-9]/g, '')) || 0;
  const isOpen = Boolean(activeStoreDay && activeStoreDay.sodStatus === 'OPEN' && !activeStoreDay.isLocked);
  const todayDrops = activeStoreDay
    ? safeDrops.filter((d) => d.businessDate === activeStoreDay.businessDate)
    : safeDrops;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.createSafeDrop({
          type,
          amount: parsedAmount,
          referenceNo: referenceNo.trim(),
          notes: notes.trim(),
        }),
      'Setoran brankas / bank berhasil dicatat.'
    );
    if (res) {
      setAmount('');
      setReferenceNo('');
      setNotes('');
    }
  };

  return (
    <KasirModalDialog
      title="Safe Drop & Setoran Bank"
      subtitle={
        activeStoreDay
          ? `Hari bisnis ${FormatUtils.apiDateToDisplay(activeStoreDay.businessDate)} • ${activeStoreDay.branchName}`
          : 'Catat pemindahan uang tunai dari kasir ke brankas/bank'
      }
      onDismiss={popOverlay}
    >
      {!isOpen ? (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/40 text-xs text-[#F59E0B]">
            Toko belum dibuka (SOD) atau hari bisnis sudah dikunci. Safe Drop hanya dapat dicatat pada hari bisnis OPEN.
          </div>
          <div className="flex justify-end">
            <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('SAFE_DROP')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold ${
                  type === 'SAFE_DROP'
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                <PiggyBank className="w-4 h-4" />
                Brankas (Safe Drop)
              </button>
              <button
                type="button"
                onClick={() => setType('BANK_DEPOSIT')}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border text-xs font-semibold ${
                  type === 'BANK_DEPOSIT'
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                <Landmark className="w-4 h-4" />
                Setor ke Bank
              </button>
            </div>

            <KasirInput
              label="Nominal Setoran (Rp) *"
              type="number"
              min={1}
              value={amount}
              onChange={setAmount}
              placeholder="0"
              required
            />
            <p className="text-xs font-mono text-[#00FFAA]">Nominal: {FormatUtils.formatRupiah(parsedAmount)}</p>

            <KasirInput
              label="No. Slip / Referensi (Opsional)"
              value={referenceNo}
              onChange={setReferenceNo}
              placeholder="Contoh: SLIP-BCA-001"
            />
            <KasirInput
              label="Catatan (Opsional)"
              value={notes}
              onChange={setNotes}
              placeholder="Keterangan setoran..."
            />

            <div className="flex justify-end gap-2">
              <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
              <NeonPrimaryButton type="submit" disabled={parsedAmount <= 0 || isSubmitting}>
                {isSubmitting ? 'Menyimpan...' : 'Catat Setoran'}
              </NeonPrimaryButton>
            </div>
          </form>

          {todayDrops.length > 0 && (
            <div className="pt-3 border-t border-[#1E293B] space-y-2">
              <p className="text-xs font-bold text-[#F3F7FF]">Riwayat Setoran Hari Ini ({todayDrops.length})</p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {todayDrops.map((d) => (
                  <div key={d.id} className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-[#F3F7FF]">
                        {d.type === 'BANK_DEPOSIT' ? 'Setoran Bank' : 'Safe Drop Brankas'}
                      </p>
                      <p className="text-[11px] text-[#94A3B8]">
                        {FormatUtils.formatDateTimeDisplay(d.createdAt)} {d.referenceNo ? `• Ref: ${d.referenceNo}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums font-bold text-[#00FFAA]">
                      {FormatUtils.formatRupiah(d.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </KasirModalDialog>
  );
}

export function EndOfDayModal() {
  const { activeStoreDay, isSubmitting, popOverlay, replaceOverlay, runAction } = usePos();
  const [preview, setPreview] = useState<EodPreviewSummary | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [errorPreview, setErrorPreview] = useState<string | null>(null);

  const [actualCash, setActualCash] = useState('');
  const [varianceReason, setVarianceReason] = useState('');
  const [varianceApproved, setVarianceApproved] = useState(false);
  const [actualQris, setActualQris] = useState('0');
  const [actualTransfer, setActualTransfer] = useState('0');
  const [actualDebit, setActualDebit] = useState('0');
  const [notes, setNotes] = useState('');
  const [generateAutoPo, setGenerateAutoPo] = useState(true);

  useEffect(() => {
    let active = true;
    setLoadingPreview(true);
    posRepository
      .previewEndOfDay(activeStoreDay?.id || '')
      .then((res) => {
        if (!active) return;
        setPreview(res);
        setActualCash(String(Math.round(res.expectedCash)));
        setActualQris(String(Math.round(res.qrisSales)));
        setActualTransfer(String(Math.round(res.transferSales)));
        setActualDebit(String(Math.round(res.debitSales)));
      })
      .catch((e) => {
        if (active) setErrorPreview(e instanceof Error ? e.message : 'Gagal memuat ringkasan EOD');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [activeStoreDay?.id]);

  const parsedActualCash = Number(actualCash.replace(/[^0-9]/g, '')) || 0;
  const variance = preview ? parsedActualCash - preview.expectedCash : 0;
  const tolerance = preview?.cashToleranceAmount ?? 5000;
  const withinTolerance = Math.abs(variance) <= tolerance;
  const blockedByShift = (preview?.openShiftCount ?? 0) > 0;

  const canClose =
    Boolean(preview) &&
    !blockedByShift &&
    (withinTolerance || (varianceReason.trim().length > 0 && varianceApproved)) &&
    !isSubmitting;

  const handleCloseEod = async () => {
    if (!preview) return;
    const result = await runAction(
      () =>
        posRepository.closeEndOfDay({
          storeDayId: preview.storeDay.id,
          actualCash: parsedActualCash,
          varianceReason: varianceReason.trim(),
          varianceApproved,
          actualQrisSettlement: Number(actualQris) || 0,
          actualTransferSettlement: Number(actualTransfer) || 0,
          actualDebitSettlement: Number(actualDebit) || 0,
          notes: notes.trim(),
          generateAutoPo,
        }),
      'End of Day (EOD) berhasil ditutup dan dikunci!'
    );
    if (result) {
      replaceOverlay({ type: 'StoreDaySummaryModal', storeDay: result.storeDay });
    }
  };

  return (
    <KasirModalDialog
      title="Tutup Hari Operasional (End of Day)"
      subtitle="Rekap omzet, rekonsiliasi kas fisik, settlement non-tunai & Auto-PO PKM"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      {loadingPreview ? (
        <p className="text-xs text-[#94A3B8] py-8 text-center">Menghitung rekonsiliasi End of Day...</p>
      ) : errorPreview || !preview ? (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 text-xs text-[#EF4444]">
            {errorPreview || 'Belum ada hari bisnis terbuka.'}
          </div>
          <div className="flex justify-end">
            <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {blockedByShift && (
            <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 space-y-1">
              <p className="text-xs font-bold text-[#EF4444]">EOD Belum Dapat Dijalankan</p>
              <p className="text-xs text-[#E2E8F0]">
                Masih ada {preview.openShiftCount} shift kasir OPEN ({preview.openShiftCashiers.join(', ')}). Tutup semua shift melalui menu Monitoring Shift terlebih dahulu.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <GlassCard className="p-3 space-y-1">
              <p className="text-xs font-bold text-[#F3F7FF] mb-1">Rekap Penjualan Otomatis</p>
              <MetricRow label="Total Transaksi" value={`${preview.totalTxCount} nota (${preview.totalShiftCount} shift)`} />
              <MetricRow label="Penjualan Kotor" value={FormatUtils.formatRupiah(preview.grossSales)} />
              <MetricRow label="Omzet Bersih" value={FormatUtils.formatRupiah(preview.netSales)} bold accent="text-[#00FFAA]" />
              <MetricRow label="Total HPP" value={FormatUtils.formatRupiah(preview.totalCost)} />
              <MetricRow label="Laba Kotor" value={FormatUtils.formatRupiah(preview.grossProfit)} bold accent="text-[#38BDF8]" />
              <div className="border-t border-[#1E293B] my-1.5 pt-1.5">
                <MetricRow label="Tunai" value={FormatUtils.formatRupiah(preview.cashSales)} />
                <MetricRow label="QRIS" value={FormatUtils.formatRupiah(preview.qrisSales)} />
                <MetricRow label="Transfer" value={FormatUtils.formatRupiah(preview.transferSales)} />
                <MetricRow label="Debit" value={FormatUtils.formatRupiah(preview.debitSales)} />
              </div>
            </GlassCard>

            <GlassCard className="p-3 space-y-2">
              <p className="text-xs font-bold text-[#F3F7FF]">Rekonsiliasi Kas & Brankas</p>
              <MetricRow label="Modal Brankas Awal (SOD)" value={FormatUtils.formatRupiah(preview.storeDay.openingSafeCash)} />
              <MetricRow label="Penjualan Tunai" value={`+${FormatUtils.formatRupiah(preview.cashSales)}`} />
              <MetricRow label={`Safe Drop (${preview.safeDropsCount}x)`} value={`-${FormatUtils.formatRupiah(preview.safeDropsTotal)}`} />
              <MetricRow label="OPEX Kas" value={`-${FormatUtils.formatRupiah(preview.cashExpensesTotal)}`} />
              <div className="border-t border-[#1E293B] pt-1.5">
                <MetricRow label="Kas Sistem (Expected)" value={FormatUtils.formatRupiah(preview.expectedCash)} bold accent="text-[#00FFAA]" />
              </div>
              <KasirInput
                label="Uang Fisik Aktual (Rp) *"
                type="number"
                value={actualCash}
                onChange={setActualCash}
              />
              <div className="flex items-center justify-between text-xs">
                <StatusChip
                  label={`Selisih: ${FormatUtils.formatRupiah(variance)}`}
                  tone={withinTolerance ? 'green' : 'red'}
                />
                <span className="text-[11px] font-mono text-[#94A3B8]">
                  Toleransi: {FormatUtils.formatRupiah(tolerance)}
                </span>
              </div>
            </GlassCard>
          </div>

          {!withinTolerance && (
            <div className="p-3 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/40 space-y-2">
              <p className="text-xs font-bold text-[#EF4444]">
                Selisih kas ({FormatUtils.formatRupiah(variance)}) melebihi batas toleransi!
              </p>
              <KasirTextArea
                label="Alasan Selisih Kas *"
                value={varianceReason}
                onChange={setVarianceReason}
                rows={2}
              />
              <label className="flex items-center gap-2 text-xs text-[#F3F7FF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={varianceApproved}
                  onChange={(e) => setVarianceApproved(e.target.checked)}
                  className="w-4 h-4 accent-[#00FFAA]"
                />
                Saya menyetujui selisih kas di atas batas toleransi cabang
              </label>
            </div>
          )}

          <GlassCard className="p-3 space-y-2">
            <p className="text-xs font-bold text-[#F3F7FF]">Settlement Non-Tunai Aktual</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <KasirInput label="QRIS (Rp)" type="number" value={actualQris} onChange={setActualQris} />
              <KasirInput label="Transfer (Rp)" type="number" value={actualTransfer} onChange={setActualTransfer} />
              <KasirInput label="Debit (Rp)" type="number" value={actualDebit} onChange={setActualDebit} />
            </div>
          </GlassCard>

          {preview.autoPoPreview && preview.autoPoPreview.eligibleItems.length > 0 && (
            <label className="flex items-start gap-3 p-3 rounded-xl bg-[#00FFAA]/10 border border-[#00FFAA]/35 cursor-pointer">
              <input
                type="checkbox"
                checked={generateAutoPo}
                onChange={(e) => setGenerateAutoPo(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[#00FFAA]"
              />
              <div className="text-xs">
                <p className="font-bold text-[#00FFAA]">
                  Buat PO Otomatis EOD PKM ({preview.autoPoPreview.eligibleItems.length} SKU •{' '}
                  {preview.autoPoPreview.totalOrderQty} qty • Est.{' '}
                  {FormatUtils.formatRupiah(preview.autoPoPreview.totalEstimatedAmount)})
                </p>
                <p className="text-[#94A3B8] mt-0.5">
                  Item reguler dikirim ke Gudang DC dan item BKL dipisah menjadi draft supplier langsung.
                </p>
              </div>
            </label>
          )}

          <KasirTextArea
            label="Catatan Penutupan EOD (Opsional)"
            value={notes}
            onChange={setNotes}
            rows={2}
          />

          <div className="flex justify-end gap-2 pt-2">
            <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
            <NeonPrimaryButton disabled={!canClose} onClick={() => void handleCloseEod()}>
              <Lock className="w-4 h-4" />
              {isSubmitting ? 'Menutup Hari...' : 'Tutup & Kunci EOD'}
            </NeonPrimaryButton>
          </div>
        </div>
      )}
    </KasirModalDialog>
  );
}

export function StoreDayHistoryModal() {
  const { storeDays, safeDrops, popOverlay, pushOverlay } = usePos();
  const [tab, setTab] = useState<'DAYS' | 'DROPS'>('DAYS');

  return (
    <KasirModalDialog
      title="Riwayat SOD, EOD & Audit Trail"
      subtitle="Daftar seluruh sesi hari bisnis toko & catatan Safe Drop"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('DAYS')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'DAYS'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            Riwayat SOD / EOD ({storeDays.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('DROPS')}
            className={`py-2 rounded-xl text-xs font-semibold border ${
              tab === 'DROPS'
                ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
            }`}
          >
            Safe Drop & Setoran ({safeDrops.length})
          </button>
        </div>

        {tab === 'DAYS' ? (
          storeDays.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-6">Belum ada riwayat SOD/EOD.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {storeDays.map((day) => {
                const isOpen = day.sodStatus === 'OPEN' && !day.isLocked;
                return (
                  <GlassCard
                    key={day.id}
                    highlighted={isOpen}
                    onClick={() => pushOverlay({ type: 'StoreDaySummaryModal', storeDay: day })}
                    className="p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#F3F7FF]">
                          {FormatUtils.apiDateToDisplay(day.businessDate)} • {day.branchName}
                        </p>
                        <p className="text-[11px] text-[#94A3B8]">
                          SOD: {day.openedBy || '-'} • EOD: {day.closedBy || 'Belum'}
                        </p>
                      </div>
                      <StatusChip
                        label={isOpen ? 'OPEN' : day.isLocked ? 'TERKUNCI' : day.eodStatus}
                        tone={isOpen ? 'green' : 'blue'}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="text-[#00FFAA]">
                        Omzet: {FormatUtils.formatRupiah(day.netSales)} ({day.totalTxCount} trx)
                      </span>
                      <span className={Math.abs(day.cashVariance) <= day.cashToleranceAmount ? 'text-[#94A3B8]' : 'text-[#EF4444]'}>
                        Selisih: {FormatUtils.formatRupiah(day.cashVariance)}
                      </span>
                    </div>
                  </GlassCard>
                );
              })}
            </div>
          )
        ) : safeDrops.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-6">Belum ada catatan Safe Drop.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {safeDrops.map((drop) => (
              <GlassCard key={drop.id} className="p-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[#F3F7FF]">
                    {drop.type === 'BANK_DEPOSIT' ? 'Setoran ke Bank' : 'Safe Drop Brankas'}
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">
                    {FormatUtils.apiDateToDisplay(drop.businessDate)} • {drop.branchName} • {drop.createdBy}
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-bold text-[#00FFAA]">
                  {FormatUtils.formatRupiah(drop.amount)}
                </span>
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

export function StoreDaySummaryModal({ storeDay }: { storeDay: StoreDay }) {
  const { user, popOverlay, pushOverlay } = usePos();
  const { isOwner } = getUserRoleFlags(user);

  return (
    <KasirModalDialog
      title={`Ringkasan Hari Bisnis ${FormatUtils.apiDateToDisplay(storeDay.businessDate)}`}
      subtitle={`${storeDay.branchName} • Status: ${storeDay.sodStatus} / ${storeDay.eodStatus}`}
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Omzet Bersih</p>
            <p className="text-xs font-mono tabular-nums font-bold text-[#00FFAA]">
              {FormatUtils.formatRupiah(storeDay.netSales)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Laba Kotor</p>
            <p className="text-xs font-mono tabular-nums font-bold text-[#38BDF8]">
              {FormatUtils.formatRupiah(storeDay.grossProfit)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Kas Aktual</p>
            <p className="text-xs font-mono tabular-nums font-bold text-[#F3F7FF]">
              {FormatUtils.formatRupiah(storeDay.actualCash)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B]">
            <p className="text-[11px] text-[#94A3B8]">Selisih Kas</p>
            <p
              className={`text-xs font-mono tabular-nums font-bold ${
                Math.abs(storeDay.cashVariance) <= storeDay.cashToleranceAmount
                  ? 'text-[#00FFAA]'
                  : 'text-[#EF4444]'
              }`}
            >
              {FormatUtils.formatRupiah(storeDay.cashVariance)}
            </p>
          </div>
        </div>

        <GlassCard className="p-3 space-y-1">
          <MetricRow label="Dibuka Oleh (SOD)" value={`${storeDay.openedBy || '-'} (${FormatUtils.formatDateTimeDisplay(storeDay.openedAt)})`} />
          <MetricRow label="Ditutup Oleh (EOD)" value={`${storeDay.closedBy || 'Belum'} ${storeDay.closedAt ? `(${FormatUtils.formatDateTimeDisplay(storeDay.closedAt)})` : ''}`} />
          <MetricRow label="Total Transaksi" value={`${storeDay.totalTxCount} nota (Void: ${storeDay.voidTxCount})`} />
          <MetricRow label="Safe Drop Total" value={FormatUtils.formatRupiah(storeDay.safeDropsTotal)} />
          <MetricRow label="OPEX Kas" value={FormatUtils.formatRupiah(storeDay.cashExpensesTotal)} />
          {storeDay.autoPoNumber && <MetricRow label="Auto-PO EOD" value={storeDay.autoPoNumber} accent="text-[#00FFAA]" />}
        </GlassCard>

        {storeDay.auditTrail.length > 0 && (
          <GlassCard className="p-3 space-y-1.5">
            <p className="text-xs font-bold text-[#F3F7FF]">Audit Trail</p>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {storeDay.auditTrail.map((a, idx) => (
                <div key={idx} className="text-[11px] text-[#94A3B8] border-l-2 border-[#00FFAA]/40 pl-2">
                  <span className="font-mono text-[#F3F7FF]">{a.action}</span> • {a.actor} •{' '}
                  {FormatUtils.formatDateTimeDisplay(a.timestamp)}
                  {a.notes ? ` — ${a.notes}` : ''}
                </div>
              ))}
            </div>
          </GlassCard>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: 'Cetak Laporan StoreDay / EOD',
                subtitle: `${storeDay.branchName} (${FormatUtils.apiDateToDisplay(storeDay.businessDate)})`,
                targets: [{ kind: 'StoreDayDoc', storeDay }],
              })
            }
          >
            <Printer className="w-4 h-4" />
            Cetak Dokumen
          </SecondaryOutlineButton>
          {isOwner && storeDay.isLocked && (
            <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'ReopenEodModal', storeDay })}>
              <Unlock className="w-4 h-4 text-[#F59E0B]" />
              Buka Ulang EOD
            </SecondaryOutlineButton>
          )}
          <NeonPrimaryButton onClick={popOverlay}>Tutup</NeonPrimaryButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function BranchDayMonitorModal() {
  const { branchDayMonitors, isLoading, user, refreshLogistics, popOverlay, pushOverlay } = usePos();
  const { isOwner } = getUserRoleFlags(user);

  const totalBranches = branchDayMonitors.length;
  const openedToday = branchDayMonitors.filter((m) => Boolean(m.todayStoreDay)).length;
  const sentToday = branchDayMonitors.filter((m) => m.todayStoreDay?.eodStatus === 'SENT_TO_HO').length;
  const alertCount = branchDayMonitors.filter((m) => m.hasAlert).length;

  return (
    <KasirModalDialog
      title="Pantau SOD & EOD Cabang"
      subtitle="Pemantauan status operasional seluruh cabang hari ini"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-2">
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-center">
            <p className="text-[11px] text-[#94A3B8]">Cabang</p>
            <p className="text-base font-bold font-mono text-[#38BDF8]">{totalBranches}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-center">
            <p className="text-[11px] text-[#94A3B8]">Sudah SOD</p>
            <p className="text-base font-bold font-mono text-[#00FFAA]">{openedToday}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-center">
            <p className="text-[11px] text-[#94A3B8]">EOD Kirim</p>
            <p className="text-base font-bold font-mono text-[#38BDF8]">{sentToday}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#0B0F19] border border-[#1E293B] text-center">
            <p className="text-[11px] text-[#94A3B8]">Alert</p>
            <p className={`text-base font-bold font-mono ${alertCount > 0 ? 'text-[#EF4444]' : 'text-[#64748B]'}`}>
              {alertCount}
            </p>
          </div>
        </div>

        <SecondaryOutlineButton onClick={() => void refreshLogistics()} disabled={isLoading}>
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Status Cabang
        </SecondaryOutlineButton>

        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {branchDayMonitors.map((item) => {
            const day = item.todayStoreDay || item.latestStoreDay;
            return (
              <GlassCard key={item.branch.id} highlighted={item.hasAlert} className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#00FFAA]" />
                    <span className="text-xs font-bold text-[#F3F7FF]">
                      {item.branch.name} ({item.branch.code})
                    </span>
                  </div>
                  <StatusChip
                    label={item.statusLabel}
                    tone={
                      item.hasAlert
                        ? 'red'
                        : item.statusLabel === 'OPERASIONAL AKTIF'
                          ? 'green'
                          : 'blue'
                    }
                  />
                </div>
                {item.alerts.length > 0 && (
                  <p className="text-[11px] text-[#F59E0B]">{item.alerts.join(' • ')}</p>
                )}
                {day && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                    <span>
                      Bisnis: {FormatUtils.apiDateToDisplay(day.businessDate)} • Omzet:{' '}
                      <strong className="text-[#00FFAA] font-mono">{FormatUtils.formatRupiah(day.netSales)}</strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => pushOverlay({ type: 'StoreDaySummaryModal', storeDay: day })}
                        className="text-xs font-semibold text-[#38BDF8] hover:underline"
                      >
                        Detail
                      </button>
                      {isOwner && day.isLocked && (
                        <button
                          type="button"
                          onClick={() => pushOverlay({ type: 'ReopenEodModal', storeDay: day })}
                          className="text-xs font-semibold text-[#F59E0B] hover:underline"
                        >
                          Buka Ulang EOD
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </GlassCard>
            );
          })}
        </div>

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function ReopenEodModal({ storeDay }: { storeDay: StoreDay }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [reason, setReason] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () => posRepository.reopenEndOfDay(storeDay.id, reason.trim()),
      'EOD berhasil dibuka ulang. Cabang dapat merevisi transaksi/kas.'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title="Buka Ulang Kunci EOD"
      subtitle={`${storeDay.branchName} • ${FormatUtils.apiDateToDisplay(storeDay.businessDate)}`}
      onDismiss={popOverlay}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-[#94A3B8]">
          Hanya Owner yang dapat membuka kunci EOD. Tindakan ini dicatat secara permanen di Audit Trail.
        </p>
        <KasirTextArea
          label="Alasan Pembukaan Kunci EOD *"
          value={reason}
          onChange={setReason}
          placeholder="Contoh: Koreksi selisih setoran QRIS / void nota salah input"
          rows={3}
          required
        />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={!reason.trim() || isSubmitting}>
            <Unlock className="w-4 h-4" />
            {isSubmitting ? 'Memproses...' : 'Buka Kunci EOD'}
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}
