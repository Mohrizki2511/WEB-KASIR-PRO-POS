import React, { useState } from 'react';
import {
  Check,
  Edit3,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  Printer,
  Tag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import {
  Branch,
  Customer,
  PriceCluster,
  SHIFT_DATE_LABELS,
  Shift,
  ShiftDateFilter,
  User,
  getUserRoleFlags,
} from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  Code128BarcodeSvg,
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

// ==================== BRANCH MANAGEMENT ====================

export function ManageBranchesSheet() {
  const { branches, priceClusters, activeBranchId, popOverlay, pushOverlay } = usePos();

  return (
    <KasirModalDialog
      title="Manajemen Cabang (Multi-Outlet)"
      subtitle="Tambah, edit, atau tetapkan Gudang Pusat (DC) dan klaster harga cabang"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="flex justify-end">
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'BranchFormModal', branch: null })}>
            <Plus className="w-4 h-4" />
            Tambah Cabang
          </NeonPrimaryButton>
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {branches.map((br) => {
            const cls = priceClusters.find((c) => c.id === br.clusterId);
            return (
              <GlassCard key={br.id} highlighted={br.id === activeBranchId} className="p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-[#F3F7FF]">{br.name}</span>
                    <StatusChip label={br.code} tone="blue" />
                    {br.isHeadOffice && <StatusChip label="DC / Pusat" tone="green" />}
                    {!br.isActive && <StatusChip label="Nonaktif" tone="red" />}
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    Klaster: {cls?.name || 'Harga Master'} • Pajak: {br.taxPercent}% • Toleransi Kas:{' '}
                    {FormatUtils.formatRupiah(br.cashToleranceAmount)}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Edit cabang ${br.name}`}
                    onClick={() => pushOverlay({ type: 'BranchFormModal', branch: br })}
                    className="p-2 rounded-lg text-[#38BDF8] hover:bg-[#38BDF8]/15"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {br.id !== activeBranchId && (
                    <button
                      type="button"
                      aria-label={`Hapus cabang ${br.name}`}
                      onClick={() => pushOverlay({ type: 'DeleteBranchConfirm', branch: br })}
                      className="p-2 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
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

export function BranchFormModal({ branch }: { branch: Branch | null }) {
  const { priceClusters, isSubmitting, popOverlay, runAction } = usePos();
  const [code, setCode] = useState(branch?.code || '');
  const [name, setName] = useState(branch?.name || '');
  const [address, setAddress] = useState(branch?.address || '');
  const [phone, setPhone] = useState(branch?.phone || '');
  const [receiptFooter, setReceiptFooter] = useState(branch?.receiptFooter || 'Terima kasih atas kunjungan Anda!');
  const [taxPercent, setTaxPercent] = useState(String(branch?.taxPercent ?? 0));
  const [clusterId, setClusterId] = useState(branch?.clusterId || '');
  const [cashToleranceAmount, setCashToleranceAmount] = useState(String(branch?.cashToleranceAmount ?? 5000));
  const [isHeadOffice, setIsHeadOffice] = useState(branch?.isHeadOffice ?? false);
  const [isActive, setIsActive] = useState(branch?.isActive ?? true);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.saveBranch({
          id: branch?.id || '',
          code: code.trim(),
          name: name.trim(),
          address: address.trim(),
          phone: phone.trim(),
          receiptFooter: receiptFooter.trim(),
          taxPercent: Number(taxPercent) || 0,
          clusterId,
          isHeadOffice,
          cashToleranceAmount: Number(cashToleranceAmount) || 0,
          isActive,
        }),
      branch ? 'Data cabang diperbarui.' : 'Cabang baru berhasil ditambahkan!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog title={branch ? `Edit Cabang ${branch.name}` : 'Tambah Cabang Baru'} onDismiss={popOverlay}>
      <form onSubmit={handleSave} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirInput label="Kode Cabang (2-20 huruf/angka) *" value={code} onChange={setCode} required />
          <KasirInput label="Nama Cabang *" value={name} onChange={setName} required />
          <KasirInput label="No. Telepon" value={phone} onChange={setPhone} />
          <KasirInput label="Pajak PPN (%)" type="number" step="0.1" value={taxPercent} onChange={setTaxPercent} />
          <KasirSelect
            label="Klaster Harga Gross Margin"
            value={clusterId}
            onChange={setClusterId}
            options={[
              { value: '', label: 'Harga Master Default' },
              ...priceClusters.filter((c) => c.isActive).map((c) => ({
                value: c.id,
                label: `${c.name} (${c.grossMarginPercent}%)`,
              })),
            ]}
          />
          <KasirInput
            label="Batas Toleransi Kas EOD (Rp)"
            type="number"
            value={cashToleranceAmount}
            onChange={setCashToleranceAmount}
          />
        </div>
        <KasirInput label="Alamat Cabang" value={address} onChange={setAddress} />
        <KasirInput label="Footer Struk" value={receiptFooter} onChange={setReceiptFooter} />

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-xs text-[#F3F7FF] cursor-pointer">
            <input type="checkbox" checked={isHeadOffice} onChange={(e) => setIsHeadOffice(e.target.checked)} className="w-4 h-4 accent-[#00FFAA]" />
            Jadikan Gudang Pusat (DC / Head Office)
          </label>
          <label className="flex items-center gap-2 text-xs text-[#F3F7FF] cursor-pointer">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-[#00FFAA]" />
            Cabang Aktif
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            Simpan Cabang
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function BranchSwitcherModal() {
  const { branches, activeBranchId, switchActiveBranch, popOverlay } = usePos();

  return (
    <KasirModalDialog
      title="Pilih Cabang Operasional Aktif"
      subtitle="Data produk, stok, transaksi & laporan cabang akan mengikuti pilihan ini"
      onDismiss={popOverlay}
    >
      <div className="space-y-2 max-h-80 overflow-y-auto">
        {branches
          .filter((b) => b.isActive)
          .map((br) => {
            const active = br.id === activeBranchId;
            return (
              <button
                key={br.id}
                type="button"
                onClick={async () => {
                  await switchActiveBranch(br.id);
                  popOverlay();
                }}
                className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-[#00FFAA]/12 border-[#00FFAA]/50 text-[#F3F7FF]'
                    : 'bg-[#101622] border-[#1E293B] text-[#94A3B8] hover:text-[#F3F7FF]'
                }`}
              >
                <div>
                  <p className="text-xs font-bold text-[#F3F7FF]">
                    {br.name} <span className="font-mono text-[#64748B]">({br.code})</span>
                  </p>
                  <p className="text-[11px] text-[#94A3B8]">{br.address || '-'}</p>
                </div>
                {active && <Check className="w-4 h-4 text-[#00FFAA]" />}
              </button>
            );
          })}
      </div>
    </KasirModalDialog>
  );
}

// ==================== PRICE CLUSTERS ====================

export function ManagePriceClustersSheet() {
  const { priceClusters, popOverlay, pushOverlay } = usePos();

  return (
    <KasirModalDialog
      title="Cluster Harga Cabang (Gross Margin)"
      subtitle="Hitung harga jual cabang otomatis dari HPP berdasarkan target Gross Margin & pembulatan"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="flex justify-end">
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'PriceClusterFormModal', cluster: null })}>
            <Plus className="w-4 h-4" />
            Tambah Klaster
          </NeonPrimaryButton>
        </div>

        <div className="space-y-2 max-h-80 overflow-y-auto">
          {priceClusters.map((c) => (
            <GlassCard key={c.id} className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-[#00FFAA]" />
                  <span className="text-xs font-bold text-[#F3F7FF]">{c.name}</span>
                  <StatusChip label={`GM ${c.grossMarginPercent}%`} tone="green" />
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                  Pembulatan: Rp {c.roundingStep || 1} {c.description ? `• ${c.description}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => pushOverlay({ type: 'PriceClusterFormModal', cluster: c })}
                  className="p-2 rounded-lg text-[#38BDF8] hover:bg-[#38BDF8]/15"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => pushOverlay({ type: 'DeletePriceClusterConfirm', cluster: c })}
                  className="p-2 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </GlassCard>
          ))}
        </div>

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function PriceClusterFormModal({ cluster }: { cluster: PriceCluster | null }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [name, setName] = useState(cluster?.name || '');
  const [grossMarginPercent, setGrossMarginPercent] = useState(String(cluster?.grossMarginPercent ?? 25));
  const [roundingStep, setRoundingStep] = useState(String(cluster?.roundingStep ?? 100));
  const [description, setDescription] = useState(cluster?.description || '');
  const [isActive, setIsActive] = useState(cluster?.isActive ?? true);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.savePriceCluster({
          id: cluster?.id || '',
          name: name.trim(),
          grossMarginPercent: Number(grossMarginPercent) || 0,
          roundingStep: Number(roundingStep) || 0,
          description: description.trim(),
          isActive,
        }),
      'Klaster harga berhasil disimpan.'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog title={cluster ? `Edit Klaster ${cluster.name}` : 'Tambah Klaster Harga'} onDismiss={popOverlay}>
      <form onSubmit={handleSave} className="space-y-3">
        <KasirInput label="Nama Klaster *" value={name} onChange={setName} required />
        <div className="grid grid-cols-2 gap-3">
          <KasirInput
            label="Target Gross Margin (%)"
            type="number"
            step="0.1"
            min={0}
            max={94.9}
            value={grossMarginPercent}
            onChange={setGrossMarginPercent}
            required
          />
          <KasirSelect
            label="Pembulatan Harga Jual"
            value={roundingStep}
            onChange={setRoundingStep}
            options={[
              { value: '0', label: 'Rp 1 (Exact)' },
              { value: '50', label: 'Kelipatan Rp 50' },
              { value: '100', label: 'Kelipatan Rp 100' },
              { value: '500', label: 'Kelipatan Rp 500' },
              { value: '1000', label: 'Kelipatan Rp 1.000' },
            ]}
          />
        </div>
        <KasirInput label="Deskripsi" value={description} onChange={setDescription} />
        <label className="flex items-center gap-2 text-xs text-[#F3F7FF] cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-[#00FFAA]" />
          Klaster Aktif
        </label>
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            Simpan Klaster
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

// ==================== USERS ====================

export function ManageUsersSheet() {
  const { users, user: currentUser, popOverlay, pushOverlay } = usePos();

  return (
    <KasirModalDialog
      title="Manajemen Pengguna & Staf"
      subtitle="Kelola akun Owner, Admin DC, Admin Cabang & Kasir (Android)"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="flex justify-end">
          <NeonPrimaryButton onClick={() => pushOverlay({ type: 'UserFormModal', user: null })}>
            <UserPlus className="w-4 h-4" />
            Tambah Pengguna
          </NeonPrimaryButton>
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {users.map((u) => {
            const flags = getUserRoleFlags(u);
            const isSelf = u.username.toLowerCase() === currentUser?.username.toLowerCase();
            return (
              <GlassCard key={u.id} className="p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#F3F7FF]">{u.fullName}</span>
                    <StatusChip label={flags.roleLabel} tone={flags.isOwner ? 'green' : flags.isAdmin ? 'blue' : 'muted'} />
                    {!u.isActive && <StatusChip label="Nonaktif" tone="red" />}
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    @{u.username} • {u.branchName || 'Semua Cabang'}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => pushOverlay({ type: 'UserFormModal', user: u })}
                    className="p-2 rounded-lg text-[#38BDF8] hover:bg-[#38BDF8]/15"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => pushOverlay({ type: 'DeleteUserConfirm', user: u })}
                      className="p-2 rounded-lg text-[#EF4444] hover:bg-[#EF4444]/15"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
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

export function UserFormModal({ targetUser }: { targetUser: User | null }) {
  const { user: currentUser, branches, activeBranchId, isSubmitting, popOverlay, runAction } = usePos();
  const { isOwner } = getUserRoleFlags(currentUser);

  const [username, setUsername] = useState(targetUser?.username || '');
  const [fullName, setFullName] = useState(targetUser?.fullName || '');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState(targetUser?.role || 'admin');
  const [branchId, setBranchId] = useState(targetUser?.branchId || activeBranchId);
  const [isActive, setIsActive] = useState(targetUser?.isActive ?? true);

  const roleOptions = [
    ...(isOwner ? [{ value: 'owner', label: 'Owner' }, { value: 'admin_dc', label: 'Admin DC' }] : []),
    { value: 'admin', label: 'Admin Cabang' },
    { value: 'kasir', label: 'Kasir (Hanya Login Android)' },
  ];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.saveUser({
          id: targetUser?.id || '',
          username: username.trim(),
          fullName: fullName.trim(),
          pin: pin.trim(),
          role,
          branchId,
          isActive,
        }),
      targetUser ? 'Data pengguna diperbarui.' : 'Pengguna baru berhasil didaftarkan!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog title={targetUser ? `Edit Pengguna @${targetUser.username}` : 'Tambah Pengguna Baru'} onDismiss={popOverlay}>
      <form onSubmit={handleSave} className="space-y-3">
        <KasirInput label="Username *" value={username} onChange={setUsername} disabled={Boolean(targetUser)} required />
        <KasirInput label="Nama Lengkap *" value={fullName} onChange={setFullName} required />
        <KasirInput
          label={targetUser ? 'PIN Baru (Kosongkan jika tidak diubah)' : 'PIN 6 Digit *'}
          type="password"
          maxLength={6}
          value={pin}
          onChange={(val) => setPin(val.replace(/[^0-9]/g, ''))}
          required={!targetUser}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirSelect label="Role Akun *" value={role} onChange={setRole} options={roleOptions} />
          {role !== 'owner' && (
            <KasirSelect
              label="Cabang Penugasan"
              value={branchId}
              onChange={setBranchId}
              disabled={!isOwner}
              options={branches.filter((b) => b.isActive).map((b) => ({ value: b.id, label: b.name }))}
            />
          )}
        </div>
        <label className="flex items-center gap-2 text-xs text-[#F3F7FF] cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-[#00FFAA]" />
          Akun Aktif
        </label>
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            Simpan Pengguna
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

// ==================== STORE SETTINGS & PIN ====================

export function StoreSettingsModal() {
  const { storeSettings, isSubmitting, popOverlay, runAction } = usePos();
  const [storeName, setStoreName] = useState(storeSettings.storeName);
  const [storeAddress, setStoreAddress] = useState(storeSettings.storeAddress);
  const [storePhone, setStorePhone] = useState(storeSettings.storePhone);
  const [receiptFooter, setReceiptFooter] = useState(storeSettings.receiptFooter);
  const [taxPercent, setTaxPercent] = useState(String(storeSettings.taxPercent));
  const [pointsPerAmount, setPointsPerAmount] = useState(String(storeSettings.pointsPerAmount));
  const [redeemPointValue, setRedeemPointValue] = useState(String(storeSettings.redeemPointValue));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.saveStoreSettings({
          storeName: storeName.trim(),
          storeAddress: storeAddress.trim(),
          storePhone: storePhone.trim(),
          receiptFooter: receiptFooter.trim(),
          taxPercent: Number(taxPercent) || 0,
          pointsPerAmount: Number(pointsPerAmount) || 10000,
          redeemPointValue: Number(redeemPointValue) || 100,
        }),
      'Pengaturan toko berhasil disimpan!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog title="Pengaturan Toko & Pajak" subtitle="Informasi struk, PPN & aturan poin loyalitas" onDismiss={popOverlay}>
      <form onSubmit={handleSave} className="space-y-3">
        <KasirInput label="Nama Toko *" value={storeName} onChange={setStoreName} required />
        <KasirInput label="Alamat Toko" value={storeAddress} onChange={setStoreAddress} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirInput label="Telepon Toko" value={storePhone} onChange={setStorePhone} />
          <KasirInput label="Pajak PPN (%)" type="number" step="0.1" value={taxPercent} onChange={setTaxPercent} />
          <KasirInput label="Belanja per 1 Poin (Rp)" type="number" value={pointsPerAmount} onChange={setPointsPerAmount} />
          <KasirInput label="Nilai Tukar 1 Poin (Rp)" type="number" value={redeemPointValue} onChange={setRedeemPointValue} />
        </div>
        <KasirInput label="Footer Struk" value={receiptFooter} onChange={setReceiptFooter} />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            Simpan Pengaturan
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function ChangePinModal() {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin !== confirmPin) return;
    const res = await runAction(() => posRepository.changePin(oldPin, newPin), 'PIN akun Anda berhasil diubah!');
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog title="Ganti PIN Akun" subtitle="Masukkan PIN lama dan PIN baru 6 digit angka" onDismiss={popOverlay}>
      <form onSubmit={handleSave} className="space-y-3">
        <KasirInput
          label="PIN Lama *"
          type="password"
          maxLength={6}
          value={oldPin}
          onChange={(val) => setOldPin(val.replace(/[^0-9]/g, ''))}
          required
        />
        <KasirInput
          label="PIN Baru (6 Digit) *"
          type="password"
          maxLength={6}
          value={newPin}
          onChange={(val) => setNewPin(val.replace(/[^0-9]/g, ''))}
          required
        />
        <KasirInput
          label="Konfirmasi PIN Baru *"
          type="password"
          maxLength={6}
          value={confirmPin}
          onChange={(val) => setConfirmPin(val.replace(/[^0-9]/g, ''))}
          required
        />
        {newPin && confirmPin && newPin !== confirmPin && (
          <p className="text-xs text-[#EF4444]">Konfirmasi PIN tidak cocok.</p>
        )}
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            type="submit"
            disabled={oldPin.length !== 6 || newPin.length !== 6 || newPin !== confirmPin || isSubmitting}
          >
            <KeyRound className="w-4 h-4" />
            Ubah PIN
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

// ==================== CUSTOMERS & BARCODE ====================

export function CustomerFormModal({ customer }: { customer: Customer | null }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [name, setName] = useState(customer?.name || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [loyaltyPoints, setLoyaltyPoints] = useState(String(customer?.loyaltyPoints ?? 0));
  const [notes, setNotes] = useState(customer?.notes || '');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.saveCustomer({
          id: customer?.id || '',
          name: name.trim(),
          phone: phone.trim(),
          notes: notes.trim(),
          loyaltyPoints: Number(loyaltyPoints) || 0,
        }),
      customer ? 'Data pelanggan diperbarui.' : 'Pelanggan baru berhasil ditambahkan!'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog title={customer ? `Edit Pelanggan ${customer.name}` : 'Tambah Pelanggan Baru'} onDismiss={popOverlay}>
      <form onSubmit={handleSave} className="space-y-3">
        <KasirInput label="Nama Pelanggan *" value={name} onChange={setName} required />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirInput label="Nomor HP" value={phone} onChange={setPhone} />
          <KasirInput label="Poin Loyalitas" type="number" min={0} value={loyaltyPoints} onChange={setLoyaltyPoints} />
        </div>
        <KasirTextArea label="Catatan Member" value={notes} onChange={setNotes} rows={2} />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            Simpan Pelanggan
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function CustomerBarcodeModal({ customer }: { customer: Customer }) {
  const { popOverlay } = usePos();

  return (
    <KasirModalDialog title="Kartu Barcode Member" subtitle={customer.name} onDismiss={popOverlay}>
      <div className="space-y-4 text-center">
        <div className="p-4 rounded-2xl bg-white text-[#0B0F19] inline-flex flex-col items-center gap-2 mx-auto">
          <p className="text-sm font-bold">{customer.name}</p>
          <Code128BarcodeSvg value={customer.id} height={64} />
          <p className="text-xs font-mono font-bold tracking-wider">{customer.id}</p>
        </div>
        <p className="text-xs text-[#94A3B8]">
          Poin saat ini: <strong className="text-[#00FFAA]">{customer.loyaltyPoints} pts</strong>
        </p>
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={() => window.print()}>
            <Printer className="w-4 h-4" />
            Cetak Kartu
          </SecondaryOutlineButton>
          <NeonPrimaryButton onClick={popOverlay}>Tutup</NeonPrimaryButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

// ==================== SHIFTS (VIEW & CLOSE ONLY - NO OPEN SHIFT ON WEB) ====================

export function ShiftHistoryModal() {
  const { filteredShifts, shiftDateFilter, setShiftFilter, popOverlay, pushOverlay } = usePos();

  return (
    <KasirModalDialog
      title="Riwayat Shift Kasir"
      subtitle="Monitoring & audit rekonsiliasi shift kasir (Pembukaan shift dilakukan dari aplikasi kasir Android)"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {(Object.values(ShiftDateFilter) as ShiftDateFilter[]).map((sf) => (
            <button
              key={sf}
              type="button"
              onClick={() => setShiftFilter({ dateFilter: sf })}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                shiftDateFilter === sf
                  ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                  : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
              }`}
            >
              {SHIFT_DATE_LABELS[sf]}
            </button>
          ))}
        </div>

        {filteredShifts.length === 0 ? (
          <p className="text-xs text-[#64748B] text-center py-8">Belum ada riwayat shift.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredShifts.map((sh) => (
              <GlassCard
                key={sh.id}
                highlighted={sh.status.toUpperCase() === 'OPEN'}
                onClick={() => pushOverlay({ type: 'ShiftDetailModal', shift: sh })}
                className="p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#F3F7FF]">{sh.cashierName}</span>
                    <StatusChip
                      label={sh.status}
                      tone={sh.status.toUpperCase() === 'OPEN' ? 'amber' : 'green'}
                    />
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5">
                    {sh.branchName} • Buka: {FormatUtils.formatDateTimeDisplay(sh.openedAt)}
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <p className="text-xs font-bold text-[#00FFAA]">{FormatUtils.formatRupiah(sh.totalSales)}</p>
                  <p className="text-[11px] text-[#94A3B8]">{sh.transactionCount} trx</p>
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

export function ShiftDetailModal({ shift }: { shift: Shift }) {
  const { popOverlay, pushOverlay } = usePos();

  return (
    <KasirModalDialog
      title={`Detail Shift ${shift.cashierName}`}
      subtitle={`${shift.branchName} • Status: ${shift.status}`}
      onDismiss={popOverlay}
    >
      <div className="space-y-3 text-xs">
        <GlassCard className="p-3 space-y-1.5">
          <div className="flex justify-between"><span className="text-[#94A3B8]">Dibuka</span><span className="font-mono">{FormatUtils.formatDateTimeDisplay(shift.openedAt)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Ditutup</span><span className="font-mono">{shift.closedAt ? FormatUtils.formatDateTimeDisplay(shift.closedAt) : 'Masih OPEN'}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Modal Awal</span><span className="font-mono">{FormatUtils.formatRupiah(shift.openingCash)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Penjualan Tunai</span><span className="font-mono text-[#00FFAA]">{FormatUtils.formatRupiah(shift.cashSales)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Penjualan Non-Tunai</span><span className="font-mono text-[#38BDF8]">{FormatUtils.formatRupiah(shift.nonCashSales)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Total Penjualan</span><span className="font-mono font-bold text-[#00FFAA]">{FormatUtils.formatRupiah(shift.totalSales)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Kas Ekspektasi</span><span className="font-mono">{FormatUtils.formatRupiah(shift.expectedCash)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Kas Aktual</span><span className="font-mono">{FormatUtils.formatRupiah(shift.actualCash)}</span></div>
          <div className="flex justify-between"><span className="text-[#94A3B8]">Selisih</span><span className={`font-mono font-bold ${shift.cashDifference === 0 ? 'text-[#00FFAA]' : 'text-[#F59E0B]'}`}>{FormatUtils.formatRupiah(shift.cashDifference)}</span></div>
        </GlassCard>
        <div className="flex justify-end gap-2">
          {shift.status.toUpperCase() === 'OPEN' && (
            <NeonPrimaryButton onClick={() => pushOverlay({ type: 'CloseShiftModal', shift })}>
              <Lock className="w-4 h-4" />
              Tutup Shift Ini
            </NeonPrimaryButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function CloseShiftModal({ shift }: { shift: Shift }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [actualCash, setActualCash] = useState(String(Math.round(shift.expectedCash)));
  const [notes, setNotes] = useState('');

  const parsedActual = Number(actualCash.replace(/[^0-9]/g, '')) || 0;
  const diff = parsedActual - shift.expectedCash;

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () => posRepository.closeShift(shift.id, parsedActual, notes.trim()),
      `Shift kasir ${shift.cashierName} berhasil ditutup!`
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title={`Tutup Shift: ${shift.cashierName}`}
      subtitle={`Kas sistem ekspektasi: ${FormatUtils.formatRupiah(shift.expectedCash)}`}
      onDismiss={popOverlay}
    >
      <form onSubmit={handleClose} className="space-y-3">
        <KasirInput
          label="Total Uang Tunai Laci Aktual (Rp) *"
          type="number"
          min={0}
          value={actualCash}
          onChange={setActualCash}
          required
        />
        <p className={`text-xs font-mono ${diff === 0 ? 'text-[#00FFAA]' : 'text-[#F59E0B]'}`}>
          Selisih Shift: {FormatUtils.formatRupiah(diff)}
        </p>
        <KasirTextArea label="Catatan Penutupan Shift" value={notes} onChange={setNotes} rows={2} />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting}>
            <Lock className="w-4 h-4" />
            Tutup Shift Kasir
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function LogoutConfirmModal() {
  const { logout, popOverlay } = usePos();

  return (
    <KasirModalDialog title="Keluar dari Aplikasi?" subtitle="Sesi login admin saat ini akan ditutup" onDismiss={popOverlay}>
      <div className="space-y-4">
        <p className="text-xs text-[#94A3B8]">
          Pastikan seluruh transaksi, mutasi stok, atau penutupan hari telah tersimpan sebelum keluar.
        </p>
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <DangerButton
            onClick={() => {
              void logout();
            }}
          >
            <LogOut className="w-4 h-4" />
            Ya, Keluar
          </DangerButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}
