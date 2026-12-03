import { jsPDF } from 'jspdf';
import {
  BranchReturn,
  DcMasterPo,
  DocumentPrintTarget,
  PurchaseOrder,
  StockTransfer,
  StoreDay,
  StoreSettings,
  SupplierInvoice,
  SupplierReturn,
  Transaction,
  isTransactionPointsVisible,
} from '../types/models';
import { FormatUtils } from './formatUtils';

function openPrintDocumentHtml(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  }, 250);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printTransactionReceipt(tx: Transaction, settings: StoreSettings, paperMm: 58 | 80 = 58): void {
  const rows = tx.items
    .map(
      (i) => `
      <div class="item">
        <div class="bold">${escapeHtml(i.productName)}</div>
        <div class="row"><span>${i.qty} x ${FormatUtils.formatRupiah(i.price)}</span><span>${FormatUtils.formatRupiah(i.subtotal)}</span></div>
      </div>`
    )
    .join('');

  const pointsHtml = isTransactionPointsVisible(tx)
    ? `<div class="sep"></div>
       <div class="row"><span>Jumlah Poin</span><span>${tx.customerPointsBefore ?? 0} poin</span></div>
       ${
         (tx.customerPointsRedeemed ?? 0) > 0
           ? `<div class="row"><span>Poin Di-redeem</span><span>-${tx.customerPointsRedeemed} poin</span></div>
              <div class="row"><span>Potongan Redeem</span><span>-${FormatUtils.formatRupiah(tx.redeemDiscountAmount)}</span></div>`
           : ''
       }
       <div class="row"><span>Ketambahan Poin</span><span>+${tx.customerPointsEarned ?? 0} poin</span></div>
       <div class="row bold"><span>Poin Akhir</span><span>${tx.customerPointsAfter ?? 0} poin</span></div>`
    : '';

  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(tx.invoiceNumber)}</title>
  <style>
    @page { size: ${paperMm}mm auto; margin: 3mm; }
    body { font-family: 'Courier New', monospace; font-size: ${paperMm === 58 ? '11px' : '12px'}; width: ${paperMm - 6}mm; margin: 0 auto; color: #000; }
    .center { text-align: center; } .bold { font-weight: 700; }
    .sep { border-top: 1px dashed #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin: 2px 0; }
    .item { margin-bottom: 4px; }
  </style></head><body>
    <div class="center bold">${escapeHtml(settings.storeName || 'KasirPro POS')}</div>
    ${settings.storeAddress ? `<div class="center">${escapeHtml(settings.storeAddress)}</div>` : ''}
    ${settings.storePhone ? `<div class="center">Telp: ${escapeHtml(settings.storePhone)}</div>` : ''}
    <div class="sep"></div>
    <div class="row"><span>Nota</span><span>${escapeHtml(tx.invoiceNumber)}</span></div>
    <div class="row"><span>Tanggal</span><span>${FormatUtils.formatDateTimeDisplay(tx.createdAt)}</span></div>
    <div class="row"><span>Kasir</span><span>${escapeHtml(tx.cashierName || '-')}</span></div>
    ${tx.customerName ? `<div class="row"><span>Member</span><span>${escapeHtml(tx.customerName)}</span></div>` : ''}
    ${tx.status === 'VOID' ? `<div class="center bold" style="margin-top:4px;">*** TRANSAKSI VOID ***</div>` : ''}
    <div class="sep"></div>
    ${rows}
    <div class="sep"></div>
    <div class="row"><span>Subtotal</span><span>${FormatUtils.formatRupiah(tx.subtotal)}</span></div>
    ${tx.discountAmount > 0 ? `<div class="row"><span>Diskon</span><span>-${FormatUtils.formatRupiah(tx.discountAmount)}</span></div>` : ''}
    ${tx.taxAmount > 0 ? `<div class="row"><span>Pajak</span><span>${FormatUtils.formatRupiah(tx.taxAmount)}</span></div>` : ''}
    <div class="row bold" style="font-size:13px;"><span>TOTAL</span><span>${FormatUtils.formatRupiah(tx.grandTotal)}</span></div>
    <div class="row"><span>Bayar (${escapeHtml(tx.paymentMethod)})</span><span>${FormatUtils.formatRupiah(tx.amountPaid)}</span></div>
    <div class="row"><span>Kembali</span><span>${FormatUtils.formatRupiah(tx.changeAmount)}</span></div>
    ${pointsHtml}
    <div class="sep"></div>
    <div class="center">${escapeHtml(settings.receiptFooter || 'Terima kasih!')}</div>
  </body></html>`;
  openPrintDocumentHtml(html);
}

export function buildDocumentLines(target: DocumentPrintTarget): { title: string; docNumber: string; rows: [string, string][]; items: string[]; footer: string } {
  switch (target.kind) {
    case 'StoreDayDoc': {
      const sd: StoreDay = target.storeDay;
      return {
        title: 'LAPORAN TUTUP HARI (EOD)',
        docNumber: sd.id,
        rows: [
          ['Cabang', sd.branchName],
          ['Tanggal Bisnis', FormatUtils.apiDateToDisplay(sd.businessDate)],
          ['Status SOD / EOD', `${sd.sodStatus} / ${sd.eodStatus}`],
          ['Buka oleh / Jam', `${sd.openedBy} (${FormatUtils.formatDateTimeDisplay(sd.openedAt)})`],
          ['Tutup oleh / Jam', `${sd.closedBy || '-'} (${FormatUtils.formatDateTimeDisplay(sd.closedAt)})`],
          ['Modal Awal Brankas', FormatUtils.formatRupiah(sd.openingSafeCash)],
          ['Penjualan Bersih', FormatUtils.formatRupiah(sd.netSales)],
          ['Kas Tunai Sistem', FormatUtils.formatRupiah(sd.expectedCash)],
          ['Kas Fisik Aktual', FormatUtils.formatRupiah(sd.actualCash)],
          ['Selisih Kas', FormatUtils.formatRupiah(sd.cashVariance)],
          ['Total Safe Drop', FormatUtils.formatRupiah(sd.safeDropsTotal)],
        ],
        items: sd.auditTrail.map((a) => `${FormatUtils.formatDateTimeDisplay(a.timestamp)} • ${a.actor}: ${a.action} (${a.notes})`),
        footer: sd.autoPoNumber ? `Auto-PO EOD: ${sd.autoPoNumber}` : 'Dokumen Resmi Operasional Toko',
      };
    }
    case 'PurchaseOrderDoc': {
      const po: PurchaseOrder = target.po;
      return {
        title: po.isBklPo ? 'PURCHASE ORDER (BKL LANGSUNG)' : 'PURCHASE ORDER (PO CABANG -> DC)',
        docNumber: po.poNumber,
        rows: [
          ['Tanggal PO', FormatUtils.apiDateToDisplay(po.poDate)],
          ['Cabang Pemesan', po.branchName],
          ['Supplier / Tujuan', po.supplierName],
          ['Tipe / Status', `${po.poType} • ${po.status}`],
          ['Total Qty', `${po.totalOrderedQty} unit`],
          ['Estimasi Nilai', FormatUtils.formatRupiah(po.totalEstimatedAmount)],
        ],
        items: po.items.map((i) => `${i.sku} - ${i.productName}: ${i.orderedQty} ${i.unit} @ ${FormatUtils.formatRupiah(i.unitCostPrice)} = ${FormatUtils.formatRupiah(i.estimatedSubtotal)}`),
        footer: po.notes || 'Surat Pesanan Resmi KasirPro POS',
      };
    }
    case 'StockTransferDoc': {
      const t: StockTransfer = target.transfer;
      return {
        title: 'SURAT JALAN TRANSFER STOK',
        docNumber: t.transferNumber,
        rows: [
          ['Tanggal', FormatUtils.apiDateToDisplay(t.transferDate)],
          ['Dari Cabang', t.sourceBranchName],
          ['Ke Cabang', t.targetBranchName],
          ['Status', t.status],
          ['Pengirim', `${t.dispatchedBy} (${FormatUtils.formatDateTimeDisplay(t.dispatchedAt)})`],
          ['Penerima', t.receivedBy ? `${t.receivedBy} (${FormatUtils.formatDateTimeDisplay(t.receivedAt)})` : 'Belum Diterima'],
          ['Total Qty / Nilai', `${t.totalQty} unit / ${FormatUtils.formatRupiah(t.totalValue)}`],
        ],
        items: t.items.map((i) => `${i.sku} - ${i.productName}: ${i.qty} ${i.unit} (${FormatUtils.formatRupiah(i.subtotal)})`),
        footer: t.notes || 'Surat Jalan Transfer Antar Cabang',
      };
    }
    case 'DcMasterPoDoc': {
      const m: DcMasterPo = target.masterPo;
      return {
        title: 'PO INDUK / BUFFER GUDANG DC',
        docNumber: m.masterPoNumber,
        rows: [
          ['Tanggal', FormatUtils.apiDateToDisplay(m.poDate)],
          ['Gudang DC', m.dcBranchName],
          ['Supplier', m.supplierName],
          ['Tipe / Status', `${m.poType} • ${m.status}`],
          ['Total Diminta / Diterima', `${m.totalRequestedQty} / ${m.totalReceivedQty} unit`],
          ['Total Nominal', FormatUtils.formatRupiah(m.totalAmount)],
        ],
        items: m.items.map((i) => `${i.sku} - ${i.productName}: Req ${i.requestedQty} • Rec ${i.receivedQty} ${i.unit} = ${FormatUtils.formatRupiah(i.subtotal)}`),
        footer: m.linkedBranchPoNumbers.length ? `Konsolidasi PO Cabang: ${m.linkedBranchPoNumbers.join(', ')}` : m.notes,
      };
    }
    case 'BranchReturnDoc': {
      const r: BranchReturn = target.branchReturn;
      return {
        title: `NOTA RETUR CABANG KE DC (${r.returnCode})`,
        docNumber: r.returnNumber,
        rows: [
          ['Tanggal Retur', FormatUtils.apiDateToDisplay(r.returnDate)],
          ['Dari Cabang', r.branchName],
          ['Ke Gudang DC', r.dcBranchName],
          ['Kode / Status', `${r.returnCode} • ${r.status}`],
          ['Ref Transfer', r.refTransferNumber || '-'],
          ['Total Qty / HPP', `${r.totalQty} unit / ${FormatUtils.formatRupiah(r.totalCostValue)}`],
        ],
        items: r.items.map((i) => `${i.sku} - ${i.productName}: ${i.qty} ${i.unit} (${i.reason}) = ${FormatUtils.formatRupiah(i.subtotal)}`),
        footer: r.notes || 'Berita Acara Retur Cabang ke DC',
      };
    }
    case 'SupplierInvoiceDoc': {
      const inv: SupplierInvoice = target.invoice;
      return {
        title: 'FAKTUR PENERIMAAN BARANG SUPPLIER',
        docNumber: inv.invoiceNumber,
        rows: [
          ['Tanggal Faktur', FormatUtils.apiDateToDisplay(inv.invoiceDate)],
          ['Supplier', inv.supplierName],
          ['Cabang', inv.branchName],
          ['Status Bayar', `${inv.paymentStatus} (Sisa: ${FormatUtils.formatRupiah(inv.remainingDebt)})`],
          ['Total Faktur', FormatUtils.formatRupiah(inv.totalAmount)],
        ],
        items: inv.items.map((i) => `${i.sku} - ${i.productName}: ${i.qty} ${i.unit} @ ${FormatUtils.formatRupiah(i.costPrice)} = ${FormatUtils.formatRupiah(i.subtotal)}`),
        footer: inv.notes || 'Dokumen Pembelian Supplier',
      };
    }
    case 'SupplierReturnDoc': {
      const ret: SupplierReturn = target.supplierReturn;
      return {
        title: 'NOTA RETUR PEMBELIAN SUPPLIER',
        docNumber: ret.returnNumber,
        rows: [
          ['Tanggal Retur', FormatUtils.apiDateToDisplay(ret.returnDate)],
          ['Supplier', ret.supplierName],
          ['Ref Faktur', ret.invoiceNumber || '-'],
          ['Penyelesaian', ret.settlementType],
          ['Total Retur', FormatUtils.formatRupiah(ret.totalAmount)],
        ],
        items: ret.items.map((i) => `${i.sku} - ${i.productName}: ${i.qty} ${i.unit} = ${FormatUtils.formatRupiah(i.subtotal)}`),
        footer: ret.reason || ret.notes || 'Dokumen Retur Supplier',
      };
    }
  }
}

export function printLogisticsDocument(target: DocumentPrintTarget, mode: 'THERMAL_58' | 'THERMAL_80' | 'A4'): void {
  const { title, docNumber, rows, items, footer } = buildDocumentLines(target);
  const isThermal = mode !== 'A4';
  const paperMm = mode === 'THERMAL_58' ? 58 : mode === 'THERMAL_80' ? 80 : 210;

  const rowsHtml = rows
    .map(([k, v]) => `<div class="row"><span>${escapeHtml(k)}</span><span class="bold">${escapeHtml(v)}</span></div>`)
    .join('');
  const itemsHtml = items
    .map((line, i) => `<div style="margin:3px 0;">${i + 1}. ${escapeHtml(line)}</div>`)
    .join('');

  const html = `<!doctype html><html><head><meta charset="utf-8" /><title>${escapeHtml(docNumber)}</title>
  <style>
    @page { size: ${isThermal ? `${paperMm}mm auto` : 'A4'}; margin: ${isThermal ? '3mm' : '14mm'}; }
    body { font-family: ${isThermal ? "'Courier New', monospace" : "'Plus Jakarta Sans', sans-serif"}; font-size: ${mode === 'THERMAL_58' ? '11px' : isThermal ? '12px' : '12px'}; max-width: ${isThermal ? `${paperMm - 6}mm` : '100%'}; margin: 0 auto; color: #000; }
    .hdr { border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px; }
    .bold { font-weight: 700; }
    .row { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; border-bottom: 1px dotted #ccc; }
    .sep { border-top: 1px dashed #000; margin: 8px 0; }
  </style></head><body>
    <div class="hdr">
      <div class="bold" style="font-size:${isThermal ? '13px' : '16px'};">${escapeHtml(title)}</div>
      <div>No. Dokumen: <span class="bold">${escapeHtml(docNumber)}</span></div>
    </div>
    ${rowsHtml}
    <div class="sep"></div>
    <div class="bold" style="margin-bottom:4px;">Rincian Item / Log:</div>
    ${itemsHtml}
    <div class="sep"></div>
    <div>${escapeHtml(footer)}</div>
  </body></html>`;
  openPrintDocumentHtml(html);
}

export const FIRESTORE_RULES_TEMPLATE = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }
    match /{document=**} {
      allow read, write: if isSignedIn();
    }
  }
}`;

export const ADMIN_JSON_TEMPLATE = `{
  "id": "admin",
  "username": "admin",
  "fullName": "Owner / Administrator",
  "role": "owner",
  "branchId": "",
  "branchName": "Semua Cabang",
  "isActive": "TRUE",
  "isDeleted": "FALSE"
}`;

export function downloadFirebaseGuidePdf(): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  pdf.setFontSize(16);
  pdf.text('Panduan Instalasi Firebase - KasirPro POS Admin Web', 40, 48);
  pdf.setFontSize(10);
  const lines = [
    '1. Buat project baru di Firebase Console (Spark Plan gratis).',
    '2. Aktifkan Authentication -> Sign-in method -> Email/Password.',
    '3. Tambahkan user admin pertama: admin@kasirpro.local dengan password PIN 6 digit (contoh: 123456).',
    '4. Aktifkan Cloud Firestore Database di region asia-southeast2 (Jakarta).',
    '5. Buat dokumen awal users/admin dengan role: "owner", isActive: "TRUE", isDeleted: "FALSE".',
    '6. Buat dokumen awal store_settings/SET-DEFAULT dan cabang default branches/BR-PUSAT.',
    '7. Import google-services.json via modal Koneksi Firebase atau gunakan konfigurasi default.',
  ];
  let y = 80;
  lines.forEach((l) => {
    pdf.text(l, 40, y);
    y += 20;
  });
  pdf.save('Panduan_Instalasi_Firebase_KasirPro_POS.pdf');
}

export function downloadAppUserGuidePdf(): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  pdf.setFontSize(16);
  pdf.text('Buku Panduan KasirPro POS — Versi Web Admin & Logistik DC', 40, 48);
  pdf.setFontSize(10);
  const sections = [
    '1. Peran Pengguna Web: Hanya Owner, Admin DC, dan Admin Cabang. Fitur Kasir POS dinonaktifkan.',
    '2. Cluster Harga: Rumus Harga Jual = HPP / (1 - Margin%) dengan pembulatan otomatis per cluster.',
    '3. Produk, BKL & PKM-Minor: Kelola katalog SKU, satuan bertingkat, harga grosir, serta stok opname.',
    '4. Siklus Harian Toko: Jalankan SOD, catat Safe Drop ke brankas, dan tutup EOD dengan Auto-PO PKM.',
    '5. Hub DC & Purchase Order: Konsolidasi PO cabang ke PO Induk DC, terima faktur, dan kirim transfer.',
    '6. Retur Cabang (BTA, BRP, BL, BKE) & Bad Stock DC: Alur retur 2 arah lengkap hingga resolusi Owner.',
  ];
  let y = 80;
  sections.forEach((s) => {
    pdf.text(s, 40, y, { maxWidth: 515 });
    y += 28;
  });
  pdf.save('Panduan_Penggunaan_KasirPro_POS.pdf');
}
