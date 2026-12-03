import React, { useState } from 'react';
import {
  Ban,
  Copy,
  Printer,
  Share2,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import { ToastType, Transaction, isTransactionPointsVisible } from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import { printTransactionReceipt } from '../../utils/printDocs';
import {
  DangerButton,
  KasirModalDialog,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function TransactionDetailSheet({ transaction }: { transaction: Transaction }) {
  const { pushOverlay, popOverlay } = usePos();
  const isVoid = transaction.status.toUpperCase() === 'VOID';

  return (
    <KasirModalDialog
      title={`Nota ${transaction.invoiceNumber || transaction.id}`}
      subtitle={`${FormatUtils.formatDateTimeDisplay(transaction.createdAt)} • ${transaction.branchName || 'Pusat'}`}
      onDismiss={popOverlay}
      footer={
        <>
          {!isVoid && (
            <DangerButton
              onClick={() => pushOverlay({ type: 'VoidTransactionModal', transaction })}
            >
              <Ban className="h-3.5 w-3.5" />
              Void Transaksi
            </DangerButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
          <NeonPrimaryButton
            onClick={() => pushOverlay({ type: 'ReceiptModal', transaction })}
          >
            <Printer className="h-4 w-4" />
            Lihat & Cetak Struk
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip label={transaction.status} tone={isVoid ? 'red' : 'green'} />
        <StatusChip label={transaction.paymentMethod} tone="blue" />
        <StatusChip label={`Kasir: ${transaction.cashierName || '-'}`} tone="muted" />
        {transaction.customerName && (
          <StatusChip label={`Member: ${transaction.customerName}`} tone="purple" />
        )}
      </div>

      {isVoid && transaction.voidReason && (
        <div className="rounded-xl border border-[#FF4D6D]/40 bg-[#FF4D6D]/12 p-3 text-xs text-[#FF4D6D]">
          <strong>Alasan Void:</strong> {transaction.voidReason}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#151B26]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 text-[#9AA5B8]">
            <tr>
              <th className="px-3 py-2">Produk</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Harga</th>
              <th className="px-3 py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {transaction.items.map((item, idx) => (
              <tr key={`${item.productId}-${idx}`}>
                <td className="px-3 py-2">
                  <p className="font-semibold text-[#F3F6FC]">{item.productName}</p>
                  <p className="font-mono text-[10px] text-[#647085]">{item.sku}</p>
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[#F3F6FC]">
                  {item.qty} {item.unit}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[#9AA5B8]">
                  {FormatUtils.formatRupiah(item.price)}
                </td>
                <td className="px-3 py-2 text-right font-mono font-bold tabular-nums text-[#00FFAA]">
                  {FormatUtils.formatRupiah(item.subtotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3.5 space-y-1.5 text-xs">
        <div className="flex justify-between">
          <span className="text-[#9AA5B8]">Subtotal</span>
          <span className="font-mono tabular-nums text-[#F3F6FC]">{FormatUtils.formatRupiah(transaction.subtotal)}</span>
        </div>
        {transaction.discountAmount > 0 && (
          <div className="flex justify-between">
            <span className="text-[#9AA5B8]">Diskon</span>
            <span className="font-mono tabular-nums text-[#FFB020]">-{FormatUtils.formatRupiah(transaction.discountAmount)}</span>
          </div>
        )}
        {transaction.redeemDiscountAmount > 0 && (
          <div className="flex justify-between">
            <span className="text-[#9AA5B8]">Redeem Poin ({transaction.customerPointsRedeemed ?? 0} pt)</span>
            <span className="font-mono tabular-nums text-[#A78BFA]">-{FormatUtils.formatRupiah(transaction.redeemDiscountAmount)}</span>
          </div>
        )}
        {transaction.taxAmount > 0 && (
          <div className="flex justify-between">
            <span className="text-[#9AA5B8]">Pajak</span>
            <span className="font-mono tabular-nums text-[#F3F6FC]">{FormatUtils.formatRupiah(transaction.taxAmount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-white/10 pt-2 text-sm font-bold">
          <span className="text-[#F3F6FC]">Grand Total</span>
          <span className="font-mono tabular-nums text-[#00FFAA]">{FormatUtils.formatRupiah(transaction.grandTotal)}</span>
        </div>
        <div className="flex justify-between text-[#9AA5B8]">
          <span>Bayar ({transaction.paymentMethod})</span>
          <span className="font-mono tabular-nums">{FormatUtils.formatRupiah(transaction.amountPaid)}</span>
        </div>
        <div className="flex justify-between text-[#9AA5B8]">
          <span>Kembalian</span>
          <span className="font-mono tabular-nums">{FormatUtils.formatRupiah(transaction.changeAmount)}</span>
        </div>
      </div>

      {isTransactionPointsVisible(transaction) && (
        <div className="rounded-xl border border-[#A78BFA]/35 bg-[#A78BFA]/10 p-3 text-xs space-y-1">
          <p className="font-bold text-[#A78BFA]">Ringkasan Poin Member</p>
          <div className="flex justify-between text-[#9AA5B8]">
            <span>Poin Awal</span>
            <span className="font-mono">{transaction.customerPointsBefore ?? 0} poin</span>
          </div>
          <div className="flex justify-between text-[#00FFAA]">
            <span>Poin Didapat</span>
            <span className="font-mono">+{transaction.customerPointsEarned ?? 0} poin</span>
          </div>
          <div className="flex justify-between font-bold text-[#F3F6FC]">
            <span>Poin Akhir</span>
            <span className="font-mono">{transaction.customerPointsAfter ?? 0} poin</span>
          </div>
        </div>
      )}
    </KasirModalDialog>
  );
}

export function VoidTransactionModal({ transaction }: { transaction: Transaction }) {
  const { popOverlay, runAction, closeAllOverlays } = usePos();
  const [reason, setReason] = useState('');

  return (
    <KasirModalDialog
      title={`Void Transaksi ${transaction.invoiceNumber}`}
      subtitle="Stok produk, laporan omzet & poin pelanggan akan otomatis dikembalikan."
      onDismiss={popOverlay}
      maxWidth="max-w-md"
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <DangerButton
            disabled={!reason.trim()}
            onClick={async () => {
              const ok = await runAction(
                () => posRepository.voidTransaction(transaction.id, reason),
                `Transaksi ${transaction.invoiceNumber} berhasil di-void.`
              );
              if (ok) closeAllOverlays();
            }}
          >
            Konfirmasi Void Permanen
          </DangerButton>
        </>
      }
    >
      <div className="rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/10 p-3 text-xs text-[#FFB020]">
        Nilai Nota: <strong className="font-mono">{FormatUtils.formatRupiah(transaction.grandTotal)}</strong>
      </div>
      <KasirTextArea
        label="Alasan Void *"
        value={reason}
        onChange={setReason}
        placeholder="Contoh: Salah input jumlah item / batal dibayar pelanggan"
      />
    </KasirModalDialog>
  );
}

export function ReceiptModal({ transaction }: { transaction: Transaction }) {
  const { storeSettings, popOverlay, showToast } = usePos();
  const waText = FormatUtils.buildWhatsAppReceiptText(transaction, storeSettings);

  return (
    <KasirModalDialog
      title={`Struk ${transaction.invoiceNumber}`}
      subtitle="Pratinjau struk thermal 58mm / 80mm & salin teks WhatsApp."
      onDismiss={popOverlay}
      maxWidth="max-w-lg"
      footer={
        <>
          <SecondaryOutlineButton
            onClick={async () => {
              await navigator.clipboard.writeText(waText).catch(() => {});
              showToast('Teks struk WhatsApp disalin.', ToastType.SUCCESS);
            }}
          >
            <Copy className="h-3.5 w-3.5" /> Salin WA
          </SecondaryOutlineButton>
          <SecondaryOutlineButton onClick={() => printTransactionReceipt(transaction, storeSettings, 80)}>
            <Printer className="h-3.5 w-3.5 text-[#38BDF8]" /> Cetak 80mm
          </SecondaryOutlineButton>
          <NeonPrimaryButton onClick={() => printTransactionReceipt(transaction, storeSettings, 58)}>
            <Printer className="h-4 w-4" /> Cetak Thermal 58mm
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="mx-auto max-w-xs rounded-xl border border-white/15 bg-white p-4 font-mono text-[11px] leading-relaxed text-black shadow-inner">
        <pre className="whitespace-pre-wrap break-words">{waText.replace(/\*/g, '')}</pre>
      </div>
    </KasirModalDialog>
  );
}

export function StockLogsBarcodeScannerModal() {
  const { products, setStockFilter, popOverlay, showToast } = usePos();
  const [queryText, setQueryText] = useState('');

  const handleFind = (e: React.FormEvent) => {
    e.preventDefault();
    const q = queryText.trim().toLowerCase();
    if (!q) return;
    const match = products.find(
      (p) =>
        p.sku.toLowerCase() === q ||
        p.additionalUnits.some((u) => u.barcode.toLowerCase() === q) ||
        p.name.toLowerCase().includes(q)
    );
    if (!match) {
      showToast(`SKU/Barcode "${queryText}" tidak ditemukan.`, ToastType.WARNING);
      return;
    }
    setStockFilter({ productId: match.id });
    showToast(`Filter mutasi stok diatur ke: ${match.name}`, ToastType.SUCCESS);
    popOverlay();
  };

  return (
    <KasirModalDialog
      title="Filter Mutasi via SKU / Barcode"
      subtitle="Scan barcode scanner USB atau ketik kode SKU produk"
      onDismiss={popOverlay}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleFind} className="space-y-3">
        <input
          type="text"
          autoFocus
          value={queryText}
          onChange={(e) => setQueryText(e.target.value)}
          placeholder="Tempel / scan SKU atau barcode produk..."
          className="w-full rounded-xl border border-white/15 bg-[#0B0F19] px-3 py-2 text-sm text-[#F3F6FC] placeholder-[#647085] outline-none focus:border-[#00FFAA]"
        />
        <div className="flex justify-end gap-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={!queryText.trim()}>
            Terapkan Filter Produk
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}
