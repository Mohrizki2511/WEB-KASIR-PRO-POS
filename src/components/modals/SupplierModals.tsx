import React, { useState } from 'react';
import { Printer, Trash2 } from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import {
  Supplier,
  SupplierInvoice,
  SupplierInvoiceItemInput,
  SupplierReturn,
  SupplierReturnItemInput,
} from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import {
  KasirInput,
  KasirModalDialog,
  KasirSelect,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function SupplierFormModal({ supplier }: { supplier: Supplier | null }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [name, setName] = useState(supplier?.name || '');
  const [phone, setPhone] = useState(supplier?.phone || '');
  const [address, setAddress] = useState(supplier?.address || '');
  const [notes, setNotes] = useState(supplier?.notes || '');
  const [minOrderAmount, setMinOrderAmount] = useState(String(supplier?.minOrderAmount ?? 0));
  const [minOrderQty, setMinOrderQty] = useState(String(supplier?.minOrderQty ?? 0));
  const [leadTimeDays, setLeadTimeDays] = useState(String(supplier?.leadTimeDays ?? 2));
  const [isActive, setIsActive] = useState(supplier?.isActive ?? true);

  return (
    <KasirModalDialog
      title={supplier ? `Edit Supplier • ${supplier.name}` : 'Tambah Supplier Baru'}
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || !name.trim()}
            onClick={async () => {
              const ok = await runAction(
                () =>
                  posRepository.saveSupplier({
                    id: supplier?.id || '',
                    name,
                    phone,
                    address,
                    notes,
                    productIds: supplier?.productIds || [],
                    minOrderAmount: FormatUtils.parseNumber(minOrderAmount),
                    minOrderQty: FormatUtils.parseIntSafe(minOrderQty),
                    leadTimeDays: Math.max(1, FormatUtils.parseIntSafe(leadTimeDays) || 2),
                    isActive,
                  }),
                supplier ? 'Supplier diperbarui.' : 'Supplier baru ditambahkan.'
              );
              if (ok) popOverlay();
            }}
          >
            Simpan Supplier
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <KasirInput label="Nama Supplier *" value={name} onChange={setName} />
        <KasirInput label="Nomor Telepon" value={phone} onChange={setPhone} />
        <KasirInput label="Min. Order Nota (Rp)" type="number" value={minOrderAmount} onChange={setMinOrderAmount} />
        <KasirInput label="Min. Order Qty (Unit)" type="number" value={minOrderQty} onChange={setMinOrderQty} />
        <KasirInput label="Lead Time Kirim (Hari)" type="number" value={leadTimeDays} onChange={setLeadTimeDays} />
        <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0F19] px-3 py-2 text-xs text-[#F3F6FC] self-end cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#00FFAA]" />
          Supplier Aktif
        </label>
      </div>
      <KasirInput label="Alamat Gudang / Kantor" value={address} onChange={setAddress} />
      <KasirTextArea label="Catatan Supplier" value={notes} onChange={setNotes} />
    </KasirModalDialog>
  );
}

export function SupplierProductsModal({ supplier }: { supplier: Supplier }) {
  const { products, isSubmitting, popOverlay, runAction } = usePos();
  const [selectedIds, setSelectedIds] = useState<string[]>(supplier.productIds);
  const [search, setSearch] = useState('');

  const filtered = products.filter(
    (p) => !search.trim() || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <KasirModalDialog
      title={`Tautkan Produk • ${supplier.name}`}
      subtitle="Pilih produk yang dipasok oleh supplier ini untuk Auto-PO & Faktur."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting}
            onClick={async () => {
              const ok = await runAction(
                () => posRepository.updateSupplierProducts(supplier.id, selectedIds),
                'Tautan produk supplier disimpan.'
              );
              if (ok) popOverlay();
            }}
          >
            Simpan ({selectedIds.length} SKU)
          </NeonPrimaryButton>
        </>
      }
    >
      <KasirInput value={search} onChange={setSearch} placeholder="Cari nama produk atau SKU..." />
      <div className="max-h-72 overflow-y-auto space-y-1.5">
        {filtered.map((p) => {
          const checked = selectedIds.includes(p.id);
          return (
            <label
              key={p.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                checked ? 'border-[#00FFAA]/45 bg-[#00FFAA]/10' : 'border-white/10 bg-[#151B26]'
              }`}
            >
              <div>
                <p className="font-semibold text-[#F3F6FC]">{p.name}</p>
                <p className="font-mono text-[10px] text-[#9AA5B8]">{p.sku} • HPP {FormatUtils.formatRupiah(p.costPrice)}</p>
              </div>
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) =>
                  setSelectedIds((prev) =>
                    e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                  )
                }
                className="accent-[#00FFAA]"
              />
            </label>
          );
        })}
      </div>
    </KasirModalDialog>
  );
}

export function ReceiveSupplierInvoiceModal({ preselectedSupplier }: { preselectedSupplier: Supplier | null }) {
  const { suppliers, products, isSubmitting, popOverlay, runAction } = usePos();
  const [supplierId, setSupplierId] = useState(preselectedSupplier?.id || suppliers[0]?.id || '');
  const [invoiceNumber, setInvoiceNumber] = useState(`FKT-${FormatUtils.todayDateKey()}-${Math.floor(100 + Math.random() * 900)}`);
  const [invoiceDate, setInvoiceDate] = useState(FormatUtils.todayApiDate());
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'UNPAID' | 'PARTIAL'>('PAID');
  const [paidAmount, setPaidAmount] = useState('0');
  const [dueDate, setDueDate] = useState(FormatUtils.dateOffsetApiDate(-14));
  const [recordAsExpense, setRecordAsExpense] = useState(true);
  const [isBklInvoice, setIsBklInvoice] = useState(false);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<SupplierInvoiceItemInput[]>(
    products[0] ? [{ productId: products[0].id, qty: 10, unitCostPrice: products[0].costPrice }] : []
  );

  const totalAmount = items.reduce((s, i) => s + i.qty * i.unitCostPrice, 0);

  return (
    <KasirModalDialog
      title="Terima Faktur Barang Masuk (Supplier)"
      subtitle="Stok cabang bertambah & HPP master diperbarui sesuai harga faktur."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || !supplierId || !invoiceNumber.trim() || items.length === 0}
            onClick={async () => {
              const ok = await runAction(
                () =>
                  posRepository.receiveSupplierInvoice({
                    supplierId,
                    invoiceNumber,
                    invoiceDate,
                    items,
                    recordAsExpense,
                    paymentStatus,
                    paidAmount: FormatUtils.parseNumber(paidAmount),
                    dueDate,
                    notes,
                    isBklInvoice,
                  }),
                `Faktur ${invoiceNumber} berhasil disimpan & menambah stok.`
              );
              if (ok) popOverlay();
            }}
          >
            Simpan Faktur Masuk
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <KasirSelect
          label="Supplier *"
          value={supplierId}
          onChange={setSupplierId}
          options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
        />
        <KasirInput label="Nomor Faktur *" value={invoiceNumber} onChange={setInvoiceNumber} />
        <KasirInput label="Tanggal Faktur" type="date" value={invoiceDate} onChange={setInvoiceDate} />
        <KasirSelect
          label="Status Pembayaran"
          value={paymentStatus}
          onChange={(v) => setPaymentStatus(v as 'PAID' | 'UNPAID' | 'PARTIAL')}
          options={[
            { value: 'PAID', label: 'Lunas Tunai / Transfer' },
            { value: 'UNPAID', label: 'Tempo (Hutang Penuh)' },
            { value: 'PARTIAL', label: 'DP / Sebagian' },
          ]}
        />
        {paymentStatus !== 'PAID' && (
          <>
            <KasirInput label="Jatuh Tempo" type="date" value={dueDate} onChange={setDueDate} />
            {paymentStatus === 'PARTIAL' && (
              <KasirInput label="Nominal DP Dibayar" type="number" value={paidAmount} onChange={setPaidAmount} />
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="flex items-center gap-2 text-xs text-[#F3F6FC] cursor-pointer">
          <input type="checkbox" checked={recordAsExpense} onChange={(e) => setRecordAsExpense(e.target.checked)} className="accent-[#00FFAA]" />
          Catat arus kas Belanja Stok (Non-OPEX)
        </label>
        <label className="flex items-center gap-2 text-xs text-[#F3F6FC] cursor-pointer">
          <input type="checkbox" checked={isBklInvoice} onChange={(e) => setIsBklInvoice(e.target.checked)} className="accent-[#00FFAA]" />
          Faktur BKL (Kirim Langsung Cabang)
        </label>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#F3F6FC]">Daftar Barang Masuk</span>
          <SecondaryOutlineButton
            onClick={() => {
              const p = products[0];
              if (p) setItems((prev) => [...prev, { productId: p.id, qty: 1, unitCostPrice: p.costPrice }]);
            }}
          >
            + Tambah Item
          </SecondaryOutlineButton>
        </div>
        {items.map((it, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-5">
              <KasirSelect
                label={idx === 0 ? 'Produk' : undefined}
                value={it.productId}
                onChange={(pid) => {
                  const p = products.find((x) => x.id === pid);
                  setItems((prev) =>
                    prev.map((x, i) => (i === idx ? { ...x, productId: pid, unitCostPrice: p?.costPrice ?? x.unitCostPrice } : x))
                  );
                }}
                options={products.map((p) => ({ value: p.id, label: `${p.name} (${p.unit})` }))}
              />
            </div>
            <div className="col-span-2">
              <KasirInput
                label={idx === 0 ? 'Qty' : undefined}
                type="number"
                min={1}
                value={String(it.qty)}
                onChange={(v) =>
                  setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: Math.max(1, FormatUtils.parseIntSafe(v) || 1) } : x)))
                }
              />
            </div>
            <div className="col-span-4">
              <KasirInput
                label={idx === 0 ? 'Harga Beli' : undefined}
                type="number"
                value={String(it.unitCostPrice)}
                onChange={(v) =>
                  setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitCostPrice: FormatUtils.parseNumber(v) } : x)))
                }
              />
            </div>
            <div className="col-span-1">
              <SecondaryOutlineButton onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="px-2">
                <Trash2 className="h-3.5 w-3.5 text-[#FF4D6D]" />
              </SecondaryOutlineButton>
            </div>
          </div>
        ))}
        <div className="flex justify-between border-t border-white/10 pt-2 text-xs font-bold">
          <span className="text-[#9AA5B8]">Total Nilai Faktur</span>
          <span className="font-mono text-[#00FFAA]">{FormatUtils.formatRupiah(totalAmount)}</span>
        </div>
      </div>

      <KasirInput label="Catatan Faktur" value={notes} onChange={setNotes} />
    </KasirModalDialog>
  );
}

export function SupplierInvoiceDetailModal({ invoice }: { invoice: SupplierInvoice }) {
  const { supplierDebtPayments, pushOverlay, popOverlay } = usePos();
  const payments = supplierDebtPayments.filter((p) => p.invoiceId === invoice.id);

  return (
    <KasirModalDialog
      title={`Faktur ${invoice.invoiceNumber}`}
      subtitle={`${invoice.supplierName} • ${FormatUtils.formatDateDisplay(invoice.invoiceDate)}`}
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: `Faktur ${invoice.invoiceNumber}`,
                subtitle: invoice.supplierName,
                targets: [{ kind: 'SupplierInvoiceDoc', invoice }],
              })
            }
          >
            <Printer className="h-3.5 w-3.5 text-[#38BDF8]" /> Cetak Faktur
          </SecondaryOutlineButton>
          {invoice.remainingDebt > 0 && (
            <NeonPrimaryButton onClick={() => pushOverlay({ type: 'PaySupplierDebtModal', invoice })}>
              Bayar / Cicil Hutang
            </NeonPrimaryButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <StatusChip
          label={invoice.paymentStatus}
          tone={invoice.paymentStatus === 'PAID' ? 'green' : invoice.paymentStatus === 'PARTIAL' ? 'amber' : 'red'}
        />
        <StatusChip label={`Sisa Hutang: ${FormatUtils.formatRupiah(invoice.remainingDebt)}`} tone="amber" />
      </div>
      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-1.5 text-xs">
        {invoice.items.map((it, idx) => (
          <div key={idx} className="flex justify-between border-b border-white/5 pb-1.5 last:border-0 last:pb-0">
            <div>
              <p className="font-semibold text-[#F3F6FC]">{it.productName}</p>
              <p className="font-mono text-[10px] text-[#9AA5B8]">
                {it.qty} {it.unit} x {FormatUtils.formatRupiah(it.costPrice)}
              </p>
            </div>
            <span className="font-mono font-bold text-[#00FFAA]">{FormatUtils.formatRupiah(it.subtotal)}</span>
          </div>
        ))}
      </div>
      {payments.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-1 text-xs">
          <p className="font-bold text-[#38BDF8]">Riwayat Cicilan Hutang</p>
          {payments.map((p) => (
            <div key={p.id} className="flex justify-between text-[#9AA5B8]">
              <span>{FormatUtils.formatDateDisplay(p.paymentDate)} • {p.paymentMethod}</span>
              <span className="font-mono text-[#00FFAA]">{FormatUtils.formatRupiah(p.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </KasirModalDialog>
  );
}

export function PaySupplierDebtModal({ invoice }: { invoice: SupplierInvoice }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [amount, setAmount] = useState(String(invoice.remainingDebt));
  const [paymentMethod, setPaymentMethod] = useState('TRANSFER');
  const [paymentDate, setPaymentDate] = useState(FormatUtils.todayApiDate());
  const [recordAsExpense, setRecordAsExpense] = useState(true);
  const [notes, setNotes] = useState('');

  return (
    <KasirModalDialog
      title={`Bayar Hutang Faktur ${invoice.invoiceNumber}`}
      subtitle={`Sisa tagihan: ${FormatUtils.formatRupiah(invoice.remainingDebt)} (${invoice.supplierName})`}
      onDismiss={popOverlay}
      maxWidth="max-w-md"
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || FormatUtils.parseNumber(amount) <= 0}
            onClick={async () => {
              const ok = await runAction(
                () =>
                  posRepository.paySupplierInvoiceDebt({
                    invoiceId: invoice.id,
                    amount: FormatUtils.parseNumber(amount),
                    paymentDate,
                    paymentMethod,
                    recordAsExpense,
                    notes,
                  }),
                'Pembayaran hutang supplier berhasil dicatat.'
              );
              if (ok) popOverlay();
            }}
          >
            Simpan Pembayaran
          </NeonPrimaryButton>
        </>
      }
    >
      <KasirInput label="Nominal Bayar (Rp)" type="number" value={amount} onChange={setAmount} />
      <KasirSelect
        label="Metode Pembayaran"
        value={paymentMethod}
        onChange={setPaymentMethod}
        options={[
          { value: 'TRANSFER', label: 'Transfer Bank' },
          { value: 'TUNAI', label: 'Tunai Kas' },
          { value: 'QRIS', label: 'QRIS' },
        ]}
      />
      <KasirInput label="Tanggal Bayar" type="date" value={paymentDate} onChange={setPaymentDate} />
      <label className="flex items-center gap-2 text-xs text-[#F3F6FC] cursor-pointer">
        <input type="checkbox" checked={recordAsExpense} onChange={(e) => setRecordAsExpense(e.target.checked)} className="accent-[#00FFAA]" />
        Catat ke Pembayaran Hutang Supplier (Non-OPEX)
      </label>
      <KasirInput label="Catatan" value={notes} onChange={setNotes} />
    </KasirModalDialog>
  );
}

export function CreateSupplierReturnModal({
  preselectedSupplier,
  preselectedInvoice,
}: {
  preselectedSupplier?: Supplier | null;
  preselectedInvoice?: SupplierInvoice | null;
}) {
  const { suppliers, supplierInvoices, products, isSubmitting, popOverlay, runAction } = usePos();
  const [supplierId, setSupplierId] = useState(
    preselectedSupplier?.id || preselectedInvoice?.supplierId || suppliers[0]?.id || ''
  );
  const [invoiceId, setInvoiceId] = useState(preselectedInvoice?.id || '');
  const [settlementType, setSettlementType] = useState<'CASH_REFUND' | 'DEBT_DEDUCTION' | 'STOCK_ONLY'>('DEBT_DEDUCTION');
  const [reason, setReason] = useState('Barang rusak / kedaluwarsa');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<SupplierReturnItemInput[]>(
    products[0] ? [{ productId: products[0].id, qty: 1, unitCostPrice: products[0].costPrice }] : []
  );

  return (
    <KasirModalDialog
      title="Buat Retur Pembelian ke Supplier"
      subtitle="Mengurangi stok cabang & memotong hutang faktur atau mencatat refund tunai."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || !supplierId || items.length === 0}
            onClick={async () => {
              const ok = await runAction(
                () =>
                  posRepository.createSupplierReturn({
                    supplierId,
                    invoiceId,
                    returnDate: FormatUtils.todayApiDate(),
                    items,
                    reason,
                    notes,
                    settlementType,
                  }),
                'Retur ke supplier berhasil dicatat.'
              );
              if (ok) popOverlay();
            }}
          >
            Simpan Retur Supplier
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <KasirSelect
          label="Supplier *"
          value={supplierId}
          onChange={setSupplierId}
          options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
        />
        <KasirSelect
          label="Ref Faktur (Opsional)"
          value={invoiceId}
          onChange={setInvoiceId}
          options={[
            { value: '', label: 'Tanpa Referensi Faktur' },
            ...supplierInvoices
              .filter((i) => i.supplierId === supplierId)
              .map((i) => ({ value: i.id, label: `${i.invoiceNumber} (Sisa ${FormatUtils.formatRupiah(i.remainingDebt)})` })),
          ]}
        />
      </div>
      <KasirSelect
        label="Jenis Penyelesaian"
        value={settlementType}
        onChange={(v) => setSettlementType(v as 'CASH_REFUND' | 'DEBT_DEDUCTION' | 'STOCK_ONLY')}
        options={[
          { value: 'DEBT_DEDUCTION', label: 'Potong Hutang Faktur' },
          { value: 'CASH_REFUND', label: 'Refund Tunai dari Supplier' },
          { value: 'STOCK_ONLY', label: 'Tukar Barang / Potong Stok Saja' },
        ]}
      />
      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-2">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-[#F3F6FC]">Item Diretur</span>
          <SecondaryOutlineButton
            onClick={() => {
              const p = products[0];
              if (p) setItems((prev) => [...prev, { productId: p.id, qty: 1, unitCostPrice: p.costPrice }]);
            }}
          >
            + Tambah Item
          </SecondaryOutlineButton>
        </div>
        {items.map((it, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-6">
              <KasirSelect
                value={it.productId}
                onChange={(pid) => {
                  const p = products.find((x) => x.id === pid);
                  setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, productId: pid, unitCostPrice: p?.costPrice ?? x.unitCostPrice } : x)));
                }}
                options={products.map((p) => ({ value: p.id, label: `${p.name} (Stok ${p.stock})` }))}
              />
            </div>
            <div className="col-span-2">
              <KasirInput
                type="number"
                min={1}
                value={String(it.qty)}
                onChange={(v) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, qty: Math.max(1, FormatUtils.parseIntSafe(v) || 1) } : x)))}
              />
            </div>
            <div className="col-span-3">
              <KasirInput
                type="number"
                value={String(it.unitCostPrice)}
                onChange={(v) => setItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unitCostPrice: FormatUtils.parseNumber(v) } : x)))}
              />
            </div>
            <div className="col-span-1">
              <SecondaryOutlineButton onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="px-2">
                <Trash2 className="h-3.5 w-3.5 text-[#FF4D6D]" />
              </SecondaryOutlineButton>
            </div>
          </div>
        ))}
      </div>
      <KasirInput label="Alasan Retur" value={reason} onChange={setReason} />
      <KasirInput label="Catatan Tambahan" value={notes} onChange={setNotes} />
    </KasirModalDialog>
  );
}

export function SupplierReturnDetailModal({ supplierReturn }: { supplierReturn: SupplierReturn }) {
  const { pushOverlay, popOverlay } = usePos();
  return (
    <KasirModalDialog
      title={`Retur ${supplierReturn.returnNumber}`}
      subtitle={`${supplierReturn.supplierName} • ${FormatUtils.formatDateDisplay(supplierReturn.returnDate)}`}
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton
            onClick={() =>
              pushOverlay({
                type: 'DocumentPrintPromptModal',
                heading: `Retur ${supplierReturn.returnNumber}`,
                subtitle: supplierReturn.supplierName,
                targets: [{ kind: 'SupplierReturnDoc', supplierReturn }],
              })
            }
          >
            <Printer className="h-3.5 w-3.5 text-[#38BDF8]" /> Cetak Nota Retur
          </SecondaryOutlineButton>
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </>
      }
    >
      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-1.5 text-xs">
        {supplierReturn.items.map((it, i) => (
          <div key={i} className="flex justify-between">
            <span>{it.productName} ({it.qty} {it.unit})</span>
            <span className="font-mono text-[#FFB020]">{FormatUtils.formatRupiah(it.subtotal)}</span>
          </div>
        ))}
      </div>
    </KasirModalDialog>
  );
}
