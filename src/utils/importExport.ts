import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import {
  BranchPerformanceItem,
  BranchReturn,
  DashboardSummary,
  DatabaseTableDump,
  Expense,
  ExportFileFormat,
  ExportReportType,
  ImportPreviewResult,
  ImportProductPayload,
  ImportSupplierPayload,
  Product,
  ProductUnitOption,
  PurchaseOrder,
  Shift,
  StockLog,
  StockTransfer,
  StoreSettings,
  Supplier,
  SupplierDebtPayment,
  SupplierInvoice,
  SupplierReturn,
  Transaction,
  WholesaleTier,
  isStockCapitalCategory,
} from '../types/models';
import { buildDailyStockMutations, buildOpnameLossSummary } from './businessLogic';
import { FormatUtils } from './formatUtils';

export interface ExportSheet {
  sheetName: string;
  title?: string;
  headers: string[];
  rows: (string | number)[][];
}

export interface ExportReportContext {
  reportType: ExportReportType;
  dateFrom: string;
  dateTo: string;
  periodLabel: string;
  storeSettings: StoreSettings;
  transactions: Transaction[];
  products: Product[];
  stockLogs: StockLog[];
  expenses: Expense[];
  shifts: Shift[];
  suppliers: Supplier[];
  supplierInvoices: SupplierInvoice[];
  supplierDebtPayments: SupplierDebtPayment[];
  supplierReturns: SupplierReturn[];
  dashboardSummary: DashboardSummary | null;
  branchConsolidated: BranchPerformanceItem[];
  purchaseOrders: PurchaseOrder[];
  stockTransfers: StockTransfer[];
  branchReturns: BranchReturn[];
  databaseTables?: DatabaseTableDump[];
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ==================== PRODUCT & SUPPLIER IMPORTER ====================

const PRODUCT_HEADERS = [
  'SKU/Barcode',
  'Nama Produk',
  'Kategori',
  'Satuan Dasar',
  'Harga Modal',
  'Harga Jual',
  'Stok Awal',
  'Min Stok',
  'Status Aktif',
  'Nama Supplier',
  'Satuan Tambahan',
  'Harga Grosir',
  'BKL (Ya/Tidak)',
  'Minor Order',
  'PKM',
  'Min Display Rak',
  'Max Rak Gudang',
  'Lead Time (Hari)',
  'Safety Stock (Hari)',
  'Shelf Life (Hari)',
  'Min Item Order',
  'Skip Bawah Minor',
];

const SUPPLIER_HEADERS = ['Nama Supplier', 'Telepon', 'Alamat', 'Catatan', 'Daftar SKU'];

const SAMPLE_PRODUCT_ROWS = [
  [
    '8990001001',
    'Indomie Goreng Original',
    'Makanan',
    'pcs',
    2600,
    3500,
    120,
    24,
    'TRUE',
    'PT Sinar Pangan Distribusi',
    'Dus=40@132000',
    '5@3300;10@3150',
    'FALSE',
    40,
    160,
    20,
    240,
    2,
    1,
    180,
    40,
    'FALSE',
  ],
  [
    '8990001002',
    'Roti Tawar Segar (Contoh BKL)',
    'Roti & Kue',
    'bungkus',
    11000,
    15000,
    24,
    6,
    'TRUE',
    'CV Roti Nusantara (BKL)',
    '',
    '',
    'TRUE',
    4,
    20,
    8,
    32,
    1,
    1,
    5,
    4,
    'FALSE',
  ],
];

const SAMPLE_SUPPLIER_ROWS = [
  ['PT Sinar Pangan Distribusi', '081234567890', 'Jl. Industri No. 12', 'Tempo 14 hari', '8990001001'],
  ['CV Roti Nusantara (BKL)', '085299887766', 'Jl. Merdeka No. 8', 'Supplier BKL Kirim Langsung', '8990001002'],
];

export function downloadImportTemplateXlsx(): void {
  const wb = XLSX.utils.book_new();
  const wsProd = XLSX.utils.aoa_to_sheet([PRODUCT_HEADERS, ...SAMPLE_PRODUCT_ROWS]);
  const wsSup = XLSX.utils.aoa_to_sheet([SUPPLIER_HEADERS, ...SAMPLE_SUPPLIER_ROWS]);
  XLSX.utils.book_append_sheet(wb, wsProd, 'Produk');
  XLSX.utils.book_append_sheet(wb, wsSup, 'Supplier');
  XLSX.writeFile(wb, `Template_Impor_Produk_Supplier_KasirPro_${FormatUtils.todayDateKey()}.xlsx`);
}

export function downloadProductCsvTemplate(): void {
  const csv = [PRODUCT_HEADERS, ...SAMPLE_PRODUCT_ROWS]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }), 'Template_Produk_KasirPro.csv');
}

export function downloadSupplierCsvTemplate(): void {
  const csv = [SUPPLIER_HEADERS, ...SAMPLE_SUPPLIER_ROWS]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }), 'Template_Supplier_KasirPro.csv');
}

function parseBoolFlag(raw: unknown, defaultVal: boolean): boolean {
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s) return defaultVal;
  if (['TRUE', '1', 'YA', 'YES', 'Y', 'AKTIF', 'ACTIVE'].includes(s)) return true;
  if (['FALSE', '0', 'TIDAK', 'NO', 'N', 'NONAKTIF', 'INACTIVE'].includes(s)) return false;
  return defaultVal;
}

function parseAdditionalUnitsField(raw: unknown): ProductUnitOption[] {
  const text = String(raw ?? '').trim();
  if (!text) return [];
  return text
    .split(/[;|]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^([^=@]+)=([0-9]+)(?:@([0-9.,]+))?(?:#(.+))?$/.exec(part);
      if (!m) return null;
      return {
        unitName: m[1].trim(),
        conversionFactor: Math.max(2, Number(m[2]) || 2),
        sellPrice: m[3] ? FormatUtils.parseNumber(m[3]) : 0,
        barcode: (m[4] || '').trim(),
      };
    })
    .filter((u): u is ProductUnitOption => Boolean(u && u.unitName));
}

function parseWholesaleField(raw: unknown): WholesaleTier[] {
  const text = String(raw ?? '').trim();
  if (!text) return [];
  return text
    .split(/[;|]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^([0-9]+)\s*@\s*([0-9.,]+)$/.exec(part);
      if (!m) return null;
      return {
        minQty: Math.max(2, Number(m[1]) || 2),
        unitPrice: FormatUtils.parseNumber(m[2]),
      };
    })
    .filter((t): t is WholesaleTier => Boolean(t && t.unitPrice > 0))
    .sort((a, b) => a.minQty - b.minQty);
}

export async function parseImportFile(
  file: File,
  existingProducts: Product[],
  existingSuppliers: Supplier[]
): Promise<ImportPreviewResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const errors: string[] = [];
  const warnings: string[] = [];
  const parsedProducts: ImportProductPayload[] = [];
  const parsedSuppliers: ImportSupplierPayload[] = [];

  const normKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '');

  const prodSheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes('prod')) || wb.SheetNames[0];
  const supSheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('sup'));

  const getCol = (row: Record<string, unknown>, aliases: string[]): unknown => {
    for (const [k, v] of Object.entries(row)) {
      if (aliases.includes(normKey(k))) return v;
    }
    return '';
  };

  if (prodSheetName) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[prodSheetName], { defval: '' });
    rows.forEach((r, idx) => {
      const name = String(getCol(r, ['namaproduk', 'nama', 'productname', 'name'])).trim();
      const sku = String(getCol(r, ['skubarcode', 'sku', 'barcode', 'kode'])).trim();
      if (!name && !sku) return;
      if (!name) {
        errors.push(`Baris ${idx + 2} sheet Produk: Nama Produk wajib diisi.`);
        return;
      }
      const sellPrice = FormatUtils.parseNumber(getCol(r, ['hargajual', 'sellprice', 'harga']));
      if (sellPrice <= 0) {
        errors.push(`Baris ${idx + 2} (${name}): Harga Jual wajib > 0.`);
        return;
      }
      parsedProducts.push({
        sku,
        name,
        category: String(getCol(r, ['kategori', 'category']) || 'Umum').trim(),
        unit: String(getCol(r, ['satuandasar', 'satuan', 'unit']) || 'pcs').trim(),
        costPrice: FormatUtils.parseNumber(getCol(r, ['hargamodal', 'hpp', 'costprice', 'modal'])),
        sellPrice,
        stock: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['stokawal', 'stok', 'stock']))),
        minStock: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['minstok', 'minstock']))),
        isActive: parseBoolFlag(getCol(r, ['statusaktif', 'aktif', 'isactive']), true),
        supplierName: String(getCol(r, ['namasupplier', 'supplier'])).trim(),
        additionalUnits: parseAdditionalUnitsField(getCol(r, ['satuantambahan', 'additionalunits'])),
        wholesaleTiers: parseWholesaleField(getCol(r, ['hargagrosir', 'grosir', 'wholesaletiers'])),
        isBkl: parseBoolFlag(getCol(r, ['bklyatidak', 'bkl', 'isbkl']), false),
        minorQty: Math.max(1, FormatUtils.parseIntSafe(getCol(r, ['minororder', 'minor', 'minorqty']) || 1)),
        pkmQty: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['pkm', 'pkmqty']))),
        displayMinCapacity: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['mindisplayrak', 'mindisplay', 'displaymincapacity']))),
        maxStockCapacity: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['maxrakgudang', 'maxrak', 'maxstockcapacity']))),
        leadTimeDays: Math.max(1, FormatUtils.parseIntSafe(getCol(r, ['leadtimehari', 'leadtime']) || 2)),
        safetyStockDays: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['safetystockhari', 'safetystock']) || 1)),
        shelfLifeDays: Math.max(0, FormatUtils.parseIntSafe(getCol(r, ['shelflifehari', 'shelflife']))),
        pkmWindowDays: 28,
        minItemOrderQty: Math.max(1, FormatUtils.parseIntSafe(getCol(r, ['minitemorder', 'minitemorderqty']) || 1)),
        skipBelowMinor: parseBoolFlag(getCol(r, ['skipbawahminor', 'skipbelowminor']), false),
      });
    });
  }

  const supMap = new Map<string, ImportSupplierPayload>();
  if (supSheetName) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[supSheetName], { defval: '' });
    rows.forEach((r) => {
      const name = String(getCol(r, ['namasupplier', 'nama', 'suppliername'])).trim();
      if (!name) return;
      const skusRaw = String(getCol(r, ['daftarsku', 'sku', 'skus'])).trim();
      const linkedSkus = skusRaw ? skusRaw.split(/[,;|]+/).map((s) => s.trim()).filter(Boolean) : [];
      supMap.set(name.toLowerCase(), {
        name,
        phone: String(getCol(r, ['telepon', 'telp', 'hp', 'phone'])).trim(),
        address: String(getCol(r, ['alamat', 'address'])).trim(),
        notes: String(getCol(r, ['catatan', 'notes'])).trim(),
        linkedSkus,
      });
    });
  }

  // Merge product -> supplier links
  parsedProducts.forEach((p) => {
    if (!p.supplierName) return;
    const key = p.supplierName.toLowerCase();
    const cur = supMap.get(key) || {
      name: p.supplierName,
      phone: '',
      address: '',
      notes: '',
      linkedSkus: [],
    };
    if (p.sku && !cur.linkedSkus.includes(p.sku)) cur.linkedSkus.push(p.sku);
    supMap.set(key, cur);
  });

  parsedSuppliers.push(...Array.from(supMap.values()));

  const existingSkus = new Set(existingProducts.map((p) => p.sku.toLowerCase()).filter(Boolean));
  const existingSupNames = new Set(existingSuppliers.map((s) => s.name.toLowerCase()));
  const existingProdCount = parsedProducts.filter((p) => p.sku && existingSkus.has(p.sku.toLowerCase())).length;
  const existingSupCount = parsedSuppliers.filter((s) => existingSupNames.has(s.name.toLowerCase())).length;

  return {
    products: parsedProducts,
    suppliers: parsedSuppliers,
    newProductCount: parsedProducts.length - existingProdCount,
    existingProductCount: existingProdCount,
    newSupplierCount: parsedSuppliers.length - existingSupCount,
    existingSupplierCount: existingSupCount,
    mappedRelationCount: parsedSuppliers.reduce((sum, s) => sum + s.linkedSkus.length, 0),
    errors,
    warnings,
    sourceSummary: `${file.name} (${wb.SheetNames.join(', ')})`,
  };
}

// ==================== 17 REPORT EXPORTS (EXCEL, PDF, CSV, PNG) ====================

export function buildExportSheets(ctx: ExportReportContext): { title: string; subtitle: string; sheets: ExportSheet[] } {
  const { reportType, periodLabel, storeSettings } = ctx;
  const completedTxs = ctx.transactions.filter((t) => t.status.toUpperCase() === 'COMPLETED');

  if (reportType === ExportReportType.DATABASE_TABLES) {
    const tables = ctx.databaseTables || [];
    const sheets: ExportSheet[] = tables.map((t) => {
      const headers = t.defaultColumns.length ? t.defaultColumns : ['_docId'];
      const rows = t.documents.map((docMap) =>
        headers.map((col) => {
          const v = docMap[col];
          if (v === null || v === undefined) return '';
          if (typeof v === 'object') return JSON.stringify(v);
          return typeof v === 'number' ? v : String(v);
        })
      );
      return { sheetName: t.tableName.slice(0, 31), headers, rows };
    });
    return {
      title: 'Tarik Data Database Firestore',
      subtitle: `${storeSettings.storeName} • ${sheets.length} Tabel Koleksi`,
      sheets,
    };
  }

  switch (reportType) {
    case ExportReportType.SALES_DETAIL: {
      const headers = ['Tgl/Waktu', 'No. Nota', 'Kasir', 'SKU', 'Produk', 'Satuan', 'Qty', 'Harga Jual', 'HPP/Unit', 'Subtotal', 'Total HPP', 'Laba Kotor'];
      const rows: (string | number)[][] = [];
      completedTxs.forEach((tx) => {
        tx.items.forEach((it) => {
          const qtyBase = it.baseQty > 0 ? it.baseQty : it.qty;
          const totalCost = it.costPrice * qtyBase;
          rows.push([
            FormatUtils.formatDateTimeDisplay(tx.createdAt),
            tx.invoiceNumber,
            tx.cashierName,
            it.sku,
            it.productName,
            it.unit,
            it.qty,
            it.price,
            it.costPrice,
            it.subtotal,
            totalCost,
            it.subtotal - totalCost,
          ]);
        });
      });
      return {
        title: 'Laporan Detail Penjualan',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Detail Penjualan', headers, rows }],
      };
    }

    case ExportReportType.FINANCIAL: {
      const s = ctx.dashboardSummary;
      const rev = s?.totalRevenue ?? completedTxs.reduce((a, b) => a + b.grandTotal, 0);
      const cost = s?.totalCost ?? completedTxs.reduce((a, t) => a + t.items.reduce((x, i) => x + i.costPrice * (i.baseQty || i.qty), 0), 0);
      const gp = rev - cost;
      const opex = ctx.expenses.filter((e) => !isStockCapitalCategory(e.category)).reduce((a, b) => a + b.amount, 0);
      const stockSpend = ctx.expenses.filter((e) => isStockCapitalCategory(e.category)).reduce((a, b) => a + b.amount, 0);
      const np = gp - opex;
      return {
        title: 'Laporan Keuangan',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [
          {
            sheetName: 'Ringkasan Keuangan',
            headers: ['Komponen Keuangan', 'Jumlah Transaksi / Catatan', 'Nilai (Rp)'],
            rows: [
              ['Total Omzet Penjualan', completedTxs.length, rev],
              ['Total HPP / Harga Modal', '', cost],
              ['Laba Kotor (Gross Profit)', '', gp],
              ['Pengeluaran Operasional (OPEX)', ctx.expenses.filter((e) => !isStockCapitalCategory(e.category)).length, opex],
              ['Laba Bersih (Net Profit)', '', np],
              ['Pengeluaran Belanja Stok (Non-OPEX)', ctx.expenses.filter((e) => isStockCapitalCategory(e.category)).length, stockSpend],
            ],
          },
        ],
      };
    }

    case ExportReportType.GROSS_MARGIN: {
      const map = new Map<string, { sku: string; name: string; cat: string; qty: number; rev: number; cost: number }>();
      completedTxs.forEach((t) => {
        t.items.forEach((i) => {
          const p = ctx.products.find((pr) => pr.id === i.productId);
          const cur = map.get(i.productId) || { sku: i.sku, name: i.productName, cat: p?.category || 'Umum', qty: 0, rev: 0, cost: 0 };
          const bq = i.baseQty > 0 ? i.baseQty : i.qty;
          cur.qty += bq;
          cur.rev += i.subtotal;
          cur.cost += i.costPrice * bq;
          map.set(i.productId, cur);
        });
      });
      const rows = Array.from(map.values()).map((r) => {
        const gp = r.rev - r.cost;
        const pct = r.rev > 0 ? Math.round((gp / r.rev) * 10000) / 100 : 0;
        return [r.sku, r.name, r.cat, r.qty, r.rev, r.cost, gp, `${pct}%`];
      });
      return {
        title: 'Laporan Gross Margin',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Gross Margin', headers: ['SKU', 'Nama Produk', 'Kategori', 'Qty Terjual', 'Omzet', 'HPP', 'Laba Kotor', 'Margin (%)'], rows }],
      };
    }

    case ExportReportType.DAILY_PERFORMANCE: {
      const byDay = new Map<string, { qty: number; txs: number; rev: number; cost: number }>();
      completedTxs.forEach((t) => {
        const d = FormatUtils.toApiDateKey(t.businessDate || t.createdAt);
        const cur = byDay.get(d) || { qty: 0, txs: 0, rev: 0, cost: 0 };
        cur.txs += 1;
        cur.rev += t.grandTotal;
        t.items.forEach((i) => {
          const bq = i.baseQty > 0 ? i.baseQty : i.qty;
          cur.qty += bq;
          cur.cost += i.costPrice * bq;
        });
        byDay.set(d, cur);
      });
      const rows = Array.from(byDay.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([d, v]) => [d, v.txs, v.qty, v.rev, v.txs > 0 ? Math.round(v.rev / v.txs) : 0, v.cost, v.rev - v.cost]);
      return {
        title: 'Laporan Daily Performance',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Daily Performance', headers: ['Tanggal', 'Jml Struk', 'Qty Terjual', 'Sales Omzet', 'Rata-Rata Struk', 'Total HPP', 'Margin Kotor'], rows }],
      };
    }

    case ExportReportType.TAX_DISCOUNT_EROSION: {
      const rows = completedTxs.map((t) => {
        const totalDisc = t.discountAmount + t.redeemDiscountAmount;
        return [
          t.invoiceNumber,
          FormatUtils.formatDateTimeDisplay(t.createdAt),
          t.subtotal,
          t.discountAmount,
          t.redeemDiscountAmount,
          t.taxAmount,
          t.grandTotal,
          t.subtotal > 0 ? `${Math.round((totalDisc / t.subtotal) * 10000) / 100}%` : '0%',
        ];
      });
      return {
        title: 'Laporan Pajak, Diskon & Erosi Margin',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Pajak & Diskon', headers: ['No. Nota', 'Waktu', 'Subtotal', 'Diskon Manual', 'Potongan Poin', 'PPN / Pajak', 'Grand Total', 'Erosi Diskon (%)'], rows }],
      };
    }

    case ExportReportType.TRANSACTIONS: {
      const rows = ctx.transactions.map((t) => [
        t.invoiceNumber,
        FormatUtils.formatDateTimeDisplay(t.createdAt),
        t.branchName,
        t.cashierName,
        t.customerName || 'Umum',
        t.paymentMethod,
        t.subtotal,
        t.discountAmount + t.redeemDiscountAmount,
        t.taxAmount,
        t.grandTotal,
        t.status,
      ]);
      return {
        title: 'Laporan Transaksi',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Transaksi', headers: ['No. Nota', 'Tanggal', 'Cabang', 'Kasir', 'Pelanggan', 'Metode Bayar', 'Subtotal', 'Diskon', 'Pajak', 'Grand Total', 'Status'], rows }],
      };
    }

    case ExportReportType.CASHIER_SALES: {
      const rows = ctx.shifts.map((sh) => [
        sh.id,
        sh.branchName,
        sh.cashierName,
        sh.status,
        FormatUtils.formatDateTimeDisplay(sh.openedAt),
        FormatUtils.formatDateTimeDisplay(sh.closedAt),
        sh.transactionCount,
        sh.cashSales,
        sh.nonCashSales,
        sh.totalSales,
        sh.cashDifference,
      ]);
      return {
        title: 'Laporan Penjualan Kasir & Shift',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Shift Kasir', headers: ['ID Shift', 'Cabang', 'Kasir', 'Status', 'Buka', 'Tutup', 'Jml Trx', 'Tunai', 'Non-Tunai', 'Total Sales', 'Selisih Kas'], rows }],
      };
    }

    case ExportReportType.STOCK_MUTATION: {
      const skuMap: Record<string, string> = {};
      ctx.products.forEach((p) => { skuMap[p.id] = p.sku; });
      const mutations = buildDailyStockMutations(ctx.stockLogs, skuMap);
      const rows = mutations.map((m) => [
        m.date,
        m.sku,
        m.productName,
        m.openingStock,
        m.saleQty,
        m.inQty,
        m.matInQty,
        m.outQty,
        m.matOutQty,
        m.opnameQty,
        m.voidQty,
        m.closingStock,
      ]);
      return {
        title: 'Laporan Mutasi Stok Harian',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Mutasi Stok Harian', headers: ['Tanggal', 'SKU', 'Produk', 'Saldo Awal', 'Terjual', 'Masuk', 'Mat. In', 'Keluar', 'Mat. Out', 'Opname', 'Void', 'Saldo Akhir'], rows }],
      };
    }

    case ExportReportType.OPNAME_LOSS: {
      const summary = buildOpnameLossSummary(ctx.stockLogs, ctx.products);
      const rows = summary.items.map((it) => [
        FormatUtils.formatDateTimeDisplay(it.log.createdAt),
        it.sku,
        it.log.productName,
        it.log.stockBefore,
        it.log.stockAfter,
        it.log.qtyChange,
        it.unitCost,
        it.potentialLossCost,
        it.potentialLossRevenue,
        it.surplusCostValue,
        it.log.notes,
      ]);
      return {
        title: 'Laporan Opname & Potensi Kerugian',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Opname & Kerugian', headers: ['Waktu', 'SKU', 'Produk', 'Sebelum', 'Sesudah', 'Selisih', 'HPP/Unit', 'Potensi Rugi HPP', 'Potensi Rugi Omzet', 'Surplus HPP', 'Catatan'], rows }],
      };
    }

    case ExportReportType.PRODUCT_STOCK: {
      const rows = ctx.products.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.unit,
        p.costPrice,
        p.sellPrice,
        p.stock,
        p.minStock,
        p.pkmQty,
        p.inTransitQty,
        p.stock * p.costPrice,
        p.isBkl ? 'BKL' : 'DC',
        p.isActive ? 'AKTIF' : 'NONAKTIF',
      ]);
      return {
        title: 'Laporan Stok & Aset Produk',
        subtitle: `${storeSettings.storeName}`,
        sheets: [{ sheetName: 'Stok Produk', headers: ['SKU', 'Nama Produk', 'Kategori', 'Satuan', 'HPP', 'Harga Jual', 'Stok', 'Min Stok', 'PKM', 'In Transit', 'Nilai Aset (HPP)', 'Jalur', 'Status'], rows }],
      };
    }

    case ExportReportType.EXPENSES: {
      const rows = ctx.expenses.map((e) => [
        FormatUtils.formatDateDisplay(e.expenseDate),
        e.branchName,
        e.category,
        e.description,
        e.amount,
        isStockCapitalCategory(e.category) ? 'Non-OPEX (Modal Stok)' : 'OPEX',
        e.createdBy,
      ]);
      return {
        title: 'Laporan Pengeluaran',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Pengeluaran', headers: ['Tanggal', 'Cabang', 'Kategori', 'Deskripsi', 'Nominal', 'Tipe Biaya', 'Dibuat Oleh'], rows }],
      };
    }

    case ExportReportType.SUPPLIER_PURCHASES: {
      const rows = ctx.supplierInvoices.map((inv) => [
        inv.invoiceDate,
        inv.invoiceNumber,
        inv.supplierName,
        inv.branchName,
        inv.totalQty,
        inv.totalAmount,
        inv.paymentStatus,
        inv.paidAmount,
        inv.remainingDebt,
        inv.dueDate || '-',
      ]);
      return {
        title: 'Laporan Pembelian Supplier',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Faktur Supplier', headers: ['Tanggal', 'No. Faktur', 'Supplier', 'Cabang', 'Qty', 'Total Faktur', 'Status', 'Terbayar', 'Sisa Hutang', 'Jatuh Tempo'], rows }],
      };
    }

    case ExportReportType.SUPPLIER_DEBTS: {
      const invRows = ctx.supplierInvoices
        .filter((i) => i.remainingDebt > 0 || i.paymentStatus !== 'PAID')
        .map((i) => [i.invoiceDate, i.invoiceNumber, i.supplierName, i.dueDate || '-', i.totalAmount, i.paidAmount, i.remainingDebt, i.paymentStatus]);
      const payRows = ctx.supplierDebtPayments.map((p) => [p.paymentDate, p.paymentNumber, p.invoiceNumber, p.supplierName, p.paymentMethod, p.amount, p.createdBy]);
      return {
        title: 'Laporan Hutang Tempo Supplier',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [
          { sheetName: 'Hutang Aktif', headers: ['Tgl Faktur', 'No. Faktur', 'Supplier', 'Jatuh Tempo', 'Total', 'Terbayar', 'Sisa Hutang', 'Status'], rows: invRows },
          { sheetName: 'Riwayat Cicilan', headers: ['Tanggal', 'No. Bayar', 'No. Faktur', 'Supplier', 'Metode', 'Nominal', 'Petugas'], rows: payRows },
        ],
      };
    }

    case ExportReportType.SUPPLIER_RETURNS: {
      const rows = ctx.supplierReturns.map((r) => [r.returnDate, r.returnNumber, r.supplierName, r.invoiceNumber || '-', r.totalQty, r.totalAmount, r.settlementType, r.reason]);
      return {
        title: 'Laporan Retur Supplier',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Retur Supplier', headers: ['Tanggal', 'No. Retur', 'Supplier', 'Ref Faktur', 'Qty', 'Nilai Retur', 'Penyelesaian', 'Alasan'], rows }],
      };
    }

    case ExportReportType.BRANCH_CONSOLIDATED: {
      const rows = ctx.branchConsolidated.map((b) => [
        b.branchCode,
        b.branchName,
        b.clusterName,
        `${b.targetGrossMarginPercent}%`,
        b.transactionCount,
        b.totalRevenue,
        b.totalCost,
        b.grossProfit,
        b.totalExpenses,
        b.netProfit,
        b.stockAssetValue,
        b.sodEodStatus,
      ]);
      return {
        title: 'Laporan Konsolidasi Cabang',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [{ sheetName: 'Konsolidasi Cabang', headers: ['Kode', 'Cabang', 'Klaster', 'Target Margin', 'Trx', 'Omzet', 'HPP', 'Laba Kotor', 'OPEX', 'Laba Bersih', 'Aset Stok', 'Status SOD/EOD'], rows }],
      };
    }

    case ExportReportType.LOGISTICS_PO_TRANSFER: {
      const poRows = ctx.purchaseOrders.map((p) => [p.poDate, p.poNumber, p.branchName, p.poType, p.status, p.totalOrderedQty, p.totalEstimatedAmount, p.notes]);
      const trfRows = ctx.stockTransfers.map((t) => [t.transferDate, t.transferNumber, t.sourceBranchName, t.targetBranchName, t.status, t.totalQty, t.totalValue, t.notes]);
      return {
        title: 'Laporan Transfer Stok & PO (PKM)',
        subtitle: `${storeSettings.storeName} • ${periodLabel}`,
        sheets: [
          { sheetName: 'Purchase Orders', headers: ['Tanggal', 'No. PO', 'Cabang', 'Tipe', 'Status', 'Total Qty', 'Estimasi Nilai', 'Catatan'], rows: poRows },
          { sheetName: 'Transfer Stok', headers: ['Tanggal', 'No. Transfer', 'Asal', 'Tujuan', 'Status', 'Total Qty', 'Total Nilai', 'Catatan'], rows: trfRows },
        ],
      };
    }
  }
}

export function executeReportExport(ctx: ExportReportContext, format: ExportFileFormat): void {
  const { title, subtitle, sheets } = buildExportSheets(ctx);
  const slug = ctx.reportType.toLowerCase();
  const dateSuffix = FormatUtils.todayDateKey();
  const baseName = `KasirPro_${slug}_${dateSuffix}`;

  if (format === ExportFileFormat.EXCEL) {
    const wb = XLSX.utils.book_new();
    sheets.forEach((sh) => {
      const data = [sh.headers, ...sh.rows];
      const ws = XLSX.utils.aoa_to_sheet(data);
      XLSX.utils.book_append_sheet(wb, ws, (sh.sheetName || 'Sheet1').slice(0, 31));
    });
    XLSX.writeFile(wb, `${baseName}.xlsx`);
    return;
  }

  if (format === ExportFileFormat.CSV) {
    const first = sheets[0];
    const csv = [first.headers, ...first.rows]
      .map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    downloadBlob(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }), `${baseName}.csv`);
    return;
  }

  if (format === ExportFileFormat.PDF) {
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    sheets.forEach((sh, sheetIdx) => {
      if (sheetIdx > 0) pdf.addPage();
      pdf.setFontSize(14);
      pdf.text(title, 32, 34);
      pdf.setFontSize(9);
      pdf.text(`${subtitle} • ${sh.sheetName}`, 32, 50);

      let y = 74;
      const colCount = Math.max(1, sh.headers.length);
      const colW = (pdf.internal.pageSize.getWidth() - 64) / colCount;
      pdf.setFontSize(7.5);
      pdf.setFillColor(21, 27, 38);
      pdf.setTextColor(0, 255, 170);
      pdf.rect(32, y - 12, pdf.internal.pageSize.getWidth() - 64, 18, 'F');
      sh.headers.forEach((h, i) => {
        pdf.text(String(h).slice(0, 18), 35 + i * colW, y);
      });
      y += 18;
      pdf.setTextColor(30, 41, 59);
      sh.rows.forEach((row) => {
        if (y > pdf.internal.pageSize.getHeight() - 36) {
          pdf.addPage();
          y = 40;
        }
        row.forEach((cell, i) => {
          pdf.text(String(cell ?? '').slice(0, 20), 35 + i * colW, y);
        });
        y += 14;
      });
    });
    pdf.save(`${baseName}.pdf`);
    return;
  }

  if (format === ExportFileFormat.IMAGE) {
    const first = sheets[0];
    const rowLimit = Math.min(first.rows.length, 45);
    const colCount = Math.max(1, first.headers.length);
    const width = Math.max(960, colCount * 130 + 60);
    const height = 120 + (rowLimit + 1) * 28;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.fillStyle = '#0B0F19';
    g.fillRect(0, 0, width, height);
    g.fillStyle = '#00FFAA';
    g.font = 'bold 20px sans-serif';
    g.fillText(title, 28, 38);
    g.fillStyle = '#9AA5B8';
    g.font = '13px sans-serif';
    g.fillText(subtitle, 28, 60);

    const colW = (width - 56) / colCount;
    g.fillStyle = '#151B26';
    g.fillRect(28, 82, width - 56, 28);
    g.fillStyle = '#00FFAA';
    g.font = 'bold 12px monospace';
    first.headers.forEach((h, i) => g.fillText(String(h).slice(0, 16), 34 + i * colW, 100));

    g.font = '12px sans-serif';
    for (let r = 0; r < rowLimit; r++) {
      const y = 110 + r * 28;
      g.fillStyle = r % 2 === 0 ? '#101622' : '#0B0F19';
      g.fillRect(28, y, width - 56, 26);
      g.fillStyle = '#F3F6FC';
      first.rows[r].forEach((c, i) => g.fillText(String(c ?? '').slice(0, 18), 34 + i * colW, y + 17));
    }

    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${baseName}.png`);
    }, 'image/png');
  }
}
