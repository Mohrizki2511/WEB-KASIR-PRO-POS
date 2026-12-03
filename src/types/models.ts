export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  receiptFooter: string;
  taxPercent: number;
  clusterId: string;
  isHeadOffice: boolean;
  cashToleranceAmount: number;
  activeBusinessDate: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PriceCluster {
  id: string;
  name: string;
  grossMarginPercent: number;
  roundingStep: number; // 0 = Rp 1, 50, 100, 500, 1000
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BranchStock {
  id: string;
  branchId: string;
  branchName: string;
  productId: string;
  stock: number;
  minStock: number;
  displayMinCapacity: number;
  maxStockCapacity: number;
  pkmQty: number;
  inTransitQty: number;
  leadTimeDays: number;
  safetyStockDays: number;
  shelfLifeDays: number;
  pkmWindowDays: number;
  minItemOrderQty: number;
  skipBelowMinor: boolean;
  avgDailySales: number;
  pkmUpdatedAt: string;
  reservedQty: number;
  badStockQty: number;
  isActiveAtBranch: boolean;
  updatedAt: string;
}

export type UserRole = 'owner' | 'admin_dc' | 'admin' | 'kasir';

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole | string;
  branchId: string;
  branchName: string;
  isActive: boolean;
}

export interface StoreSettings {
  storeName: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;
  taxPercent: number;
  pointsPerAmount: number;
  redeemPointValue: number;
}

export interface ProductUnitOption {
  unitName: string;
  conversionFactor: number;
  sellPrice: number;
  barcode: string;
}

export interface WholesaleTier {
  minQty: number;
  unitPrice: number;
}

export interface Product {
  id: string;
  clientId?: string | null;
  sku: string;
  name: string;
  category: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  unit: string;
  isActive: boolean;
  additionalUnits: ProductUnitOption[];
  wholesaleTiers: WholesaleTier[];
  masterSellPrice: number;
  masterAdditionalUnits: ProductUnitOption[];
  masterWholesaleTiers: WholesaleTier[];
  appliedClusterId: string;
  appliedClusterName: string;
  appliedMarginPercent: number;
  isBkl: boolean;
  minorQty: number;
  displayMinCapacity: number;
  maxStockCapacity: number;
  pkmQty: number;
  inTransitQty: number;
  leadTimeDays: number;
  safetyStockDays: number;
  shelfLifeDays: number;
  pkmWindowDays: number;
  minItemOrderQty: number;
  skipBelowMinor: boolean;
  avgDailySales: number;
  reservedQty: number;
  badStockQty: number;
  isActiveAtBranch: boolean;
}

export interface StockLog {
  id: string;
  branchId: string;
  branchName: string;
  productId: string;
  productName: string;
  sku: string;
  type: string; // IN | OUT | OPNAME | SALE | VOID | TRANSFER_IN | TRANSFER_OUT | ...
  qtyChange: number;
  stockBefore: number;
  stockAfter: number;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface DailyStockMutationRow {
  date: string;
  productId: string;
  productName: string;
  sku: string;
  openingStock: number;
  saleQty: number;
  inQty: number;
  matInQty: number;
  outQty: number;
  matOutQty: number;
  blInQty: number;
  btaOutQty: number;
  brpOutQty: number;
  bkeOutQty: number;
  inNote: string;
  outReturnNote: string;
  opnameQty: number;
  voidQty: number;
  closingStock: number;
}

export interface OpnameLossItem {
  log: StockLog;
  sku: string;
  unit: string;
  unitCost: number;
  unitSellPrice: number;
  potentialLossCost: number;
  potentialLossRevenue: number;
  surplusCostValue: number;
}

export interface OpnameLossSummary {
  items: OpnameLossItem[];
  totalRecords: number;
  shortageRecords: number;
  surplusRecords: number;
  totalShortageUnits: number;
  totalSurplusUnits: number;
  totalPotentialLossCost: number;
  totalPotentialLossRevenue: number;
  totalSurplusCost: number;
  netCostImpact: number;
}

export interface Customer {
  id: string;
  clientId?: string | null;
  name: string;
  phone: string;
  notes: string;
  totalSpent: number;
  loyaltyPoints: number;
  transactionCount: number;
  registeredBranchId: string;
  registeredBranchName: string;
}

export interface Shift {
  id: string;
  clientId?: string | null;
  branchId: string;
  branchName: string;
  businessDate: string;
  userId: string;
  cashierName: string;
  status: string; // OPEN | CLOSED
  openingCash: number;
  expectedCash: number;
  actualCash: number;
  cashDifference: number;
  totalSales: number;
  cashSales: number;
  nonCashSales: number;
  transactionCount: number;
  openedAt: string;
  closedAt: string;
  notes: string;
}

export interface TransactionItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  price: number;
  costPrice: number;
  subtotal: number;
  conversionFactor: number;
  baseQty: number;
}

export interface Transaction {
  id: string;
  clientId?: string | null;
  branchId: string;
  branchName: string;
  businessDate: string;
  invoiceNumber: string;
  shiftId: string;
  cashierId: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  items: TransactionItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  paymentMethod: string; // TUNAI | QRIS | TRANSFER | DEBIT
  amountPaid: number;
  changeAmount: number;
  status: string; // COMPLETED | VOID
  voidReason: string;
  notes: string;
  createdAt: string;
  isPendingSync: boolean;
  customerPointsBefore?: number | null;
  customerPointsRedeemed?: number | null;
  redeemDiscountAmount: number;
  customerPointsEarned?: number | null;
  customerPointsAfter?: number | null;
}

export const STOCK_CAPITAL_CATEGORIES = [
  'Pembelian Stok',
  'Pembayaran Hutang Supplier',
  'Retur Pembelian Stok',
];

export function isStockCapitalCategory(category: string): boolean {
  const clean = category.trim().toLowerCase();
  return STOCK_CAPITAL_CATEGORIES.some((c) => c.toLowerCase() === clean);
}

export interface Expense {
  id: string;
  clientId?: string | null;
  branchId: string;
  branchName: string;
  businessDate: string;
  expenseDate: string;
  category: string;
  description: string;
  amount: number;
  createdBy: string;
  createdAt: string;
  isPendingSync: boolean;
}

export interface PaymentBreakdownItem {
  method: string;
  amount: number;
  count: number;
}

export interface TopProductItem {
  productId: string;
  name: string;
  qtySold: number;
  revenue: number;
  transactionCount: number;
}

export interface BranchPerformanceItem {
  branchId: string;
  branchCode: string;
  branchName: string;
  clusterName: string;
  targetGrossMarginPercent: number;
  transactionCount: number;
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  totalExpenses: number;
  netProfit: number;
  lowStockCount: number;
  stockAssetValue: number;
  sodEodStatus: string;
}

export interface DashboardSummary {
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  totalExpenses: number;
  totalStockSpend: number;
  netProfit: number;
  transactionCount: number;
  avgBasketSize: number;
  paymentBreakdown: PaymentBreakdownItem[];
  topProducts: TopProductItem[];
  lowStockProducts: Product[];
  branchBreakdown: BranchPerformanceItem[];
}

export enum MainTab {
  TRANSACTIONS = 'TRANSACTIONS',
  PRODUCTS = 'PRODUCTS',
  REPORTS = 'REPORTS',
  MORE = 'MORE',
}

export enum DateRangeFilter {
  TODAY = 'TODAY',
  LAST_7_DAYS = 'LAST_7_DAYS',
  THIS_MONTH = 'THIS_MONTH',
  CUSTOM = 'CUSTOM',
}

export const DATE_RANGE_LABELS: Record<DateRangeFilter, string> = {
  [DateRangeFilter.TODAY]: 'Hari Ini',
  [DateRangeFilter.LAST_7_DAYS]: '7 Hari Terakhir',
  [DateRangeFilter.THIS_MONTH]: 'Bulan Ini',
  [DateRangeFilter.CUSTOM]: 'Custom',
};

export enum StockDateFilter {
  ALL = 'ALL',
  TODAY = 'TODAY',
  LAST_7_DAYS = 'LAST_7_DAYS',
  THIS_MONTH = 'THIS_MONTH',
  CUSTOM = 'CUSTOM',
}

export const STOCK_DATE_LABELS: Record<StockDateFilter, string> = {
  [StockDateFilter.ALL]: 'Semua Tanggal',
  [StockDateFilter.TODAY]: 'Hari Ini',
  [StockDateFilter.LAST_7_DAYS]: '7 Hari Terakhir',
  [StockDateFilter.THIS_MONTH]: 'Bulan Ini',
  [StockDateFilter.CUSTOM]: 'Pilih Tanggal',
};

export enum ShiftDateFilter {
  ALL = 'ALL',
  TODAY = 'TODAY',
  LAST_7_DAYS = 'LAST_7_DAYS',
  THIS_MONTH = 'THIS_MONTH',
  CUSTOM = 'CUSTOM',
}

export const SHIFT_DATE_LABELS: Record<ShiftDateFilter, string> = {
  [ShiftDateFilter.ALL]: 'Semua',
  [ShiftDateFilter.TODAY]: 'Hari Ini',
  [ShiftDateFilter.LAST_7_DAYS]: '7 Hari',
  [ShiftDateFilter.THIS_MONTH]: 'Bulan Ini',
  [ShiftDateFilter.CUSTOM]: 'Pilih Tanggal',
};

export enum ToastType {
  INFO = 'INFO',
  SUCCESS = 'SUCCESS',
  WARNING = 'WARNING',
  ERROR = 'ERROR',
}

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
}

export enum PaymentMethod {
  TUNAI = 'TUNAI',
  QRIS = 'QRIS',
  TRANSFER = 'TRANSFER',
  DEBIT = 'DEBIT',
}

export enum ExportReportType {
  SALES_DETAIL = 'SALES_DETAIL',
  FINANCIAL = 'FINANCIAL',
  GROSS_MARGIN = 'GROSS_MARGIN',
  DAILY_PERFORMANCE = 'DAILY_PERFORMANCE',
  TAX_DISCOUNT_EROSION = 'TAX_DISCOUNT_EROSION',
  TRANSACTIONS = 'TRANSACTIONS',
  CASHIER_SALES = 'CASHIER_SALES',
  STOCK_MUTATION = 'STOCK_MUTATION',
  OPNAME_LOSS = 'OPNAME_LOSS',
  PRODUCT_STOCK = 'PRODUCT_STOCK',
  EXPENSES = 'EXPENSES',
  SUPPLIER_PURCHASES = 'SUPPLIER_PURCHASES',
  SUPPLIER_DEBTS = 'SUPPLIER_DEBTS',
  SUPPLIER_RETURNS = 'SUPPLIER_RETURNS',
  BRANCH_CONSOLIDATED = 'BRANCH_CONSOLIDATED',
  LOGISTICS_PO_TRANSFER = 'LOGISTICS_PO_TRANSFER',
  DATABASE_TABLES = 'DATABASE_TABLES',
}

export interface ExportReportMeta {
  type: ExportReportType;
  title: string;
  subtitle: string;
  usesDateRange: boolean;
  excelOnly?: boolean;
}

export const EXPORT_REPORT_METAS: ExportReportMeta[] = [
  { type: ExportReportType.SALES_DETAIL, title: 'Laporan Detail Penjualan', subtitle: 'Rincian item produk terjual, qty, HPP & laba per nota', usesDateRange: true },
  { type: ExportReportType.FINANCIAL, title: 'Laporan Keuangan', subtitle: 'Omzet, HPP, laba kotor/bersih, metode bayar & pengeluaran', usesDateRange: true },
  { type: ExportReportType.GROSS_MARGIN, title: 'Laporan Gross Margin', subtitle: 'Omzet, HPP, laba kotor (Rp) & margin (%) per produk & kategori', usesDateRange: true },
  { type: ExportReportType.DAILY_PERFORMANCE, title: 'Laporan Daily Performance', subtitle: 'Sales harian (Qty x Jual), jml struk, rata-rata belanja, HPP & margin', usesDateRange: true },
  { type: ExportReportType.TAX_DISCOUNT_EROSION, title: 'Laporan Pajak, Diskon & Erosi Margin', subtitle: 'Rekap PPN, diskon struk, potongan poin & persentase margin tergerus', usesDateRange: true },
  { type: ExportReportType.TRANSACTIONS, title: 'Laporan Transaksi', subtitle: 'Daftar nota transaksi, diskon, pajak, metode bayar & status', usesDateRange: true },
  { type: ExportReportType.CASHIER_SALES, title: 'Laporan Penjualan Kasir', subtitle: 'Rekap omzet per kasir dan rincian shift kasir', usesDateRange: true },
  { type: ExportReportType.STOCK_MUTATION, title: 'Laporan Mutasi Stok Harian', subtitle: 'Saldo awal, penjualan, masuk, keluar, opname & saldo akhir', usesDateRange: true },
  { type: ExportReportType.OPNAME_LOSS, title: 'Laporan Opname & Potensi Kerugian', subtitle: 'Riwayat stok opname, selisih unit & potensi kerugian HPP/omzet', usesDateRange: true },
  { type: ExportReportType.PRODUCT_STOCK, title: 'Laporan Stok & Aset Produk', subtitle: 'Daftar produk, harga modal/jual, stok & nilai aset', usesDateRange: false },
  { type: ExportReportType.EXPENSES, title: 'Laporan Pengeluaran', subtitle: 'Daftar biaya operasional dan total pengeluaran', usesDateRange: true },
  { type: ExportReportType.SUPPLIER_PURCHASES, title: 'Laporan Pembelian Supplier', subtitle: 'Riwayat faktur masuk, status lunas/tempo, HPP beli & rekap supplier', usesDateRange: true },
  { type: ExportReportType.SUPPLIER_DEBTS, title: 'Laporan Hutang Tempo Supplier', subtitle: 'Daftar faktur tempo, jatuh tempo, sisa hutang & riwayat cicilan', usesDateRange: true },
  { type: ExportReportType.SUPPLIER_RETURNS, title: 'Laporan Retur Supplier', subtitle: 'Riwayat retur barang ke supplier, nilai refund & rekap per supplier', usesDateRange: true },
  { type: ExportReportType.BRANCH_CONSOLIDATED, title: 'Laporan Konsolidasi Cabang', subtitle: 'Perbandingan omzet, HPP, margin, OPEX, laba bersih, aset stok & status SOD/EOD antar cabang', usesDateRange: true },
  { type: ExportReportType.LOGISTICS_PO_TRANSFER, title: 'Laporan Transfer Stok & PO (PKM)', subtitle: 'Rekap & rincian transfer stok antar cabang dan Purchase Order (termasuk Auto-PO EOD)', usesDateRange: true },
  { type: ExportReportType.DATABASE_TABLES, title: 'Tarik Data Database (Excel Multi-Sheet)', subtitle: 'Tarik seluruh data database Firestore, dipisah per sheet sesuai nama tabel untuk analisa Microsoft Excel', usesDateRange: false, excelOnly: true },
];

export enum ExportFileFormat {
  EXCEL = 'EXCEL',
  PDF = 'PDF',
  CSV = 'CSV',
  IMAGE = 'IMAGE',
}

export const EXPORT_FORMAT_META: Record<ExportFileFormat, { label: string; extension: string }> = {
  [ExportFileFormat.EXCEL]: { label: 'Excel (.xlsx)', extension: 'xlsx' },
  [ExportFileFormat.PDF]: { label: 'PDF (.pdf)', extension: 'pdf' },
  [ExportFileFormat.CSV]: { label: 'CSV (.csv)', extension: 'csv' },
  [ExportFileFormat.IMAGE]: { label: 'Gambar (.png)', extension: 'png' },
};

export interface Supplier {
  id: string;
  clientId?: string | null;
  name: string;
  phone: string;
  address: string;
  notes: string;
  productIds: string[];
  minOrderAmount: number;
  minOrderQty: number;
  leadTimeDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierInvoiceItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  costPrice: number;
  previousCostPrice: number;
  subtotal: number;
  conversionFactor: number;
  baseQty: number;
}

export interface SupplierInvoice {
  id: string;
  clientId?: string | null;
  invoiceNumber: string;
  invoiceDate: string;
  supplierId: string;
  supplierName: string;
  items: SupplierInvoiceItem[];
  totalAmount: number;
  totalQty: number;
  recordAsExpense: boolean;
  expenseId: string;
  paymentStatus: string; // PAID | PARTIAL | UNPAID
  paidAmount: number;
  remainingDebt: number;
  dueDate: string;
  notes: string;
  branchId: string;
  branchName: string;
  isBklInvoice: boolean;
  createdBy: string;
  createdAt: string;
}

export interface SupplierInvoiceItemInput {
  productId: string;
  qty: number;
  unitCostPrice: number;
  unitName?: string;
  conversionFactor?: number;
}

export interface SupplierDebtPayment {
  id: string;
  clientId?: string | null;
  paymentNumber: string;
  paymentDate: string;
  supplierId: string;
  supplierName: string;
  invoiceId: string;
  invoiceNumber: string;
  amount: number;
  paymentMethod: string;
  recordAsExpense: boolean;
  expenseId: string;
  notes: string;
  createdBy: string;
  createdAt: string;
}

export interface SupplierReturnItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  costPrice: number;
  subtotal: number;
  conversionFactor: number;
  baseQty: number;
}

export interface SupplierReturn {
  id: string;
  clientId?: string | null;
  returnNumber: string;
  returnDate: string;
  supplierId: string;
  supplierName: string;
  invoiceId: string;
  invoiceNumber: string;
  items: SupplierReturnItem[];
  totalAmount: number;
  totalQty: number;
  reason: string;
  notes: string;
  recordAsExpenseRefund: boolean;
  settlementType: string; // CASH_REFUND | DEBT_DEDUCTION | STOCK_ONLY
  debtDeductionAmount: number;
  expenseId: string;
  createdBy: string;
  createdAt: string;
}

export interface SupplierReturnItemInput {
  productId: string;
  qty: number;
  unitCostPrice: number;
  unitName?: string;
  conversionFactor?: number;
}

export interface StoreDayAuditEntry {
  timestamp: string;
  actor: string;
  action: string;
  notes: string;
}

export interface StoreDay {
  id: string;
  branchId: string;
  branchName: string;
  businessDate: string;
  sodStatus: string; // OPEN | CLOSED
  eodStatus: string; // NOT_STARTED | PENDING_SYNC | SENT_TO_HO | REOPENED | CLOSED
  openedBy: string;
  openedAt: string;
  openingSafeCash: number;
  deviceChecked: boolean;
  stockValidated: boolean;
  syncMode: string;
  overrideReason: string;
  briefingNotes: string;
  activeSkuCount: number;
  lowStockSkuCount: number;
  inTransitSkuCount: number;
  closedBy: string;
  closedAt: string;
  totalTxCount: number;
  voidTxCount: number;
  voidTxAmount: number;
  grossSales: number;
  totalDiscount: number;
  totalRedeemDiscount: number;
  totalTax: number;
  netSales: number;
  totalCost: number;
  grossProfit: number;
  cashSales: number;
  qrisSales: number;
  transferSales: number;
  debitSales: number;
  nonCashSales: number;
  totalShiftOpeningCash: number;
  safeDropsTotal: number;
  cashExpensesTotal: number;
  stockMutationCount: number;
  expectedCash: number;
  actualCash: number;
  cashVariance: number;
  cashToleranceAmount: number;
  varianceReason: string;
  varianceApproved: boolean;
  varianceApprovedBy: string;
  actualQrisSettlement: number;
  actualTransferSettlement: number;
  actualDebitSettlement: number;
  nonCashVariance: number;
  isLocked: boolean;
  unlockedBy: string;
  unlockedAt: string;
  unlockReason: string;
  notes: string;
  autoPoId: string;
  autoPoNumber: string;
  autoPoItemCount: number;
  auditTrail: StoreDayAuditEntry[];
  isPendingSync: boolean;
  updatedAt: string;
}

export interface SafeDrop {
  id: string;
  clientId?: string | null;
  branchId: string;
  branchName: string;
  businessDate: string;
  storeDayId: string;
  type: string; // SAFE_DROP | BANK_DEPOSIT
  amount: number;
  referenceNo: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  isPendingSync: boolean;
}

export interface SodPrecheckSummary {
  targetBusinessDate: string;
  hasUnclosedPreviousDay: boolean;
  previousOpenStoreDay: StoreDay | null;
  alreadyOpenedToday: StoreDay | null;
  activeSkuCount: number;
  lowStockSkuCount: number;
  inTransitSkuCount: number;
  suggestedOpeningSafeCash: number;
}

export interface AutoPoPreviewSummary {
  branchId: string;
  branchName: string;
  eligibleItems: PurchaseOrderItem[];
  skippedItems: PurchaseOrderItem[];
  totalOrderQty: number;
  totalEstimatedAmount: number;
  supplierMinNoteWarnings: string[];
}

export interface EodPreviewSummary {
  storeDay: StoreDay;
  openShiftCount: number;
  openShiftCashiers: string[];
  totalShiftCount: number;
  holdBillCount: number;
  totalTxCount: number;
  voidTxCount: number;
  voidTxAmount: number;
  grossSales: number;
  totalDiscount: number;
  totalRedeemDiscount: number;
  totalTax: number;
  netSales: number;
  totalCost: number;
  grossProfit: number;
  cashSales: number;
  qrisSales: number;
  transferSales: number;
  debitSales: number;
  nonCashSales: number;
  totalShiftOpeningCash: number;
  safeDropsTotal: number;
  safeDropsCount: number;
  cashExpensesTotal: number;
  stockMutationCount: number;
  expectedCash: number;
  cashToleranceAmount: number;
  safeDrops: SafeDrop[];
  autoPoPreview: AutoPoPreviewSummary | null;
}

export interface BranchDayMonitorItem {
  branch: Branch;
  targetDate: string;
  latestStoreDay: StoreDay | null;
  todayStoreDay: StoreDay | null;
  unclosedPreviousDay: StoreDay | null;
  openShiftCount: number;
  statusLabel: string;
  alerts: string[];
  hasAlert: boolean;
}

export interface StockTransferItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  costPrice: number;
  subtotal: number;
}

export interface StockTransferItemInput {
  productId: string;
  qty: number;
}

export interface StockTransfer {
  id: string;
  transferNumber: string;
  transferDate: string;
  sourceBranchId: string;
  sourceBranchName: string;
  targetBranchId: string;
  targetBranchName: string;
  status: string; // IN_TRANSIT | RECEIVED | CANCELLED
  items: StockTransferItem[];
  totalQty: number;
  totalValue: number;
  notes: string;
  dispatchedBy: string;
  dispatchedAt: string;
  receivedBy: string;
  receivedAt: string;
  cancelledBy: string;
  cancelledAt: string;
  cancelReason: string;
  transferMode: string; // LEGACY | DRAFT_RESERVE
  transferType: string; // STANDARD | BRANCH_INIT | PO_FULFILLMENT
  sourcePoId: string;
  sourcePoNumber: string;
  receiptTimestampMillis: number;
  updatedAt: string;
  isPendingSync: boolean;
}

export interface PurchaseOrderItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  supplierId: string;
  supplierName: string;
  pkmQty: number;
  currentStock: number;
  inTransitQty: number;
  needQty: number;
  minorQty: number;
  minItemOrderQty: number;
  suggestedQty: number;
  orderedQty: number;
  unitCostPrice: number;
  estimatedSubtotal: number;
  isBkl: boolean;
  isSkippedBelowMinor: boolean;
  skipReason: string;
}

export interface PurchaseOrderItemInput {
  productId: string;
  orderedQty: number;
  unitCostPrice?: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  poDate: string;
  businessDate: string;
  storeDayId: string;
  branchId: string;
  branchName: string;
  supplierId: string;
  supplierName: string;
  poType: string; // AUTO_EOD | AUTO_EOD_BKL | MANUAL | MANUAL_BKL
  status: string; // SUBMITTED | BKL_DRAFT_SUPPLIER | CONSOLIDATED_TO_DC | READY_TO_DISPATCH | APPROVED_IN_TRANSIT | RECEIVED | REJECTED
  isBklPo: boolean;
  items: PurchaseOrderItem[];
  skippedItems: PurchaseOrderItem[];
  totalOrderedQty: number;
  totalEstimatedAmount: number;
  minOrderAmountRequired: number;
  minOrderQtyRequired: number;
  belowMinNoteWarning: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  approvedBy: string;
  approvedAt: string;
  receivedBy: string;
  receivedAt: string;
  rejectedBy: string;
  rejectedAt: string;
  rejectReason: string;
  masterPoId: string;
  masterPoNumber: string;
  transferId: string;
  transferNumber: string;
  updatedAt: string;
  isPendingSync: boolean;
}

export interface PkmCalculationItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  currentStock: number;
  inTransitQty: number;
  minorQty: number;
  leadTimeDays: number;
  safetyStockDays: number;
  displayMinCapacity: number;
  maxStockCapacity: number;
  shelfLifeDays: number;
  windowDays: number;
  activeSalesDays: number;
  excludedSpikeDays: number;
  avgDailySales: number;
  safetyStockQty: number;
  rawPkmQty: number;
  previousPkmQty: number;
  recommendedPkmQty: number;
  minItemOrderQty: number;
  skipBelowMinor: boolean;
  needQty: number;
  suggestedOrderQty: number;
  isSkippedBelowMinor: boolean;
  skipReason: string;
}

export interface DcMasterPoItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  requestedQty: number;
  receivedQty: number;
  unitCostPrice: number;
  subtotal: number;
  isAddedOnReceipt: boolean;
  notes: string;
}

export interface DcReceiptItemInput {
  productId: string;
  receivedQty: number;
  unitCostPrice: number;
  notes?: string;
}

export interface DcMasterPo {
  id: string;
  masterPoNumber: string;
  poDate: string;
  dcBranchId: string;
  dcBranchName: string;
  supplierId: string;
  supplierName: string;
  poType: string; // CONSOLIDATED | BUFFER
  status: string; // DRAFT | SENT_TO_SUPPLIER | RECEIVED | CANCELLED
  linkedBranchPoIds: string[];
  linkedBranchPoNumbers: string[];
  items: DcMasterPoItem[];
  totalRequestedQty: number;
  totalReceivedQty: number;
  totalAmount: number;
  supplierInvoiceId: string;
  supplierInvoiceNumber: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  sentAt: string;
  receivedBy: string;
  receivedAt: string;
  updatedAt: string;
  isPendingSync: boolean;
}

export interface BranchReturnItem {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  unitCostPrice: number;
  subtotal: number;
  reason: string;
}

export interface BranchReturnInputItem {
  productId: string;
  qty: number;
  unitCostPrice?: number;
  reason?: string;
}

export interface BranchReturn {
  id: string;
  returnNumber: string;
  returnDate: string;
  branchId: string;
  branchName: string;
  dcBranchId: string;
  dcBranchName: string;
  returnCode: string; // BTA | BRP | BL | BKE
  blCondition: string; // "" | SAVE_AT_BRANCH | RETURN_TO_DC
  refTransferId: string;
  refTransferNumber: string;
  refReceiptTimestampMillis: number;
  isOver24h: boolean;
  status: string;
  items: BranchReturnItem[];
  totalQty: number;
  totalCostValue: number;
  notes: string;
  btaAuthorizedBy: string;
  btaAuthorizedAt: string;
  dcDecisionBy: string;
  dcDecisionAt: string;
  dcRejectReason: string;
  storeDisputeReason: string;
  storeAcceptedAt: string;
  ownerResolvedBy: string;
  ownerResolvedAt: string;
  ownerResolveNote: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  isPendingSync: boolean;
}

export interface DcBadStockEntry {
  id: string;
  dcBranchId: string;
  sourceBranchId: string;
  sourceBranchName: string;
  sourceReturnId: string;
  sourceReturnNumber: string;
  returnCode: string; // BRP | BKE
  refTransferNumber: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  unitCostPrice: number;
  totalLossCost: number;
  reason: string;
  status: string; // ACTIVE | WRITTEN_OFF | CLAIMED_SUPPLIER
  dispositionNotes: string;
  createdBy: string;
  createdAt: string;
  resolvedBy: string;
  resolvedAt: string;
}

export interface BranchSkuActivationItem {
  product: Product;
  isActiveAtBranch: boolean;
  branchStock: number;
  pkmQty: number;
}

export interface FirebaseProjectConfig {
  projectId: string;
  applicationId: string;
  apiKey: string;
  projectNumber: string;
  storageBucket: string;
  databaseUrl: string;
  packageName: string;
  isCustom: boolean;
}

export enum ImportDuplicateMode {
  SKIP_EXISTING = 'SKIP_EXISTING',
  UPDATE_INFO_ONLY = 'UPDATE_INFO_ONLY',
  UPDATE_WITH_STOCK = 'UPDATE_WITH_STOCK',
}

export interface ImportProductPayload {
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  isActive: boolean;
  supplierName: string;
  additionalUnits: ProductUnitOption[];
  wholesaleTiers: WholesaleTier[];
  isBkl: boolean;
  minorQty: number;
  displayMinCapacity: number;
  maxStockCapacity: number;
  pkmQty: number;
  leadTimeDays: number;
  safetyStockDays: number;
  shelfLifeDays: number;
  pkmWindowDays: number;
  minItemOrderQty: number;
  skipBelowMinor: boolean;
}

export interface ImportSupplierPayload {
  name: string;
  phone: string;
  address: string;
  notes: string;
  linkedSkus: string[];
}

export interface ImportPreviewResult {
  products: ImportProductPayload[];
  suppliers: ImportSupplierPayload[];
  newProductCount: number;
  existingProductCount: number;
  newSupplierCount: number;
  existingSupplierCount: number;
  mappedRelationCount: number;
  errors: string[];
  warnings: string[];
  sourceSummary: string;
}

export interface DatabaseTableDump {
  tableName: string;
  defaultColumns: string[];
  documents: Record<string, unknown>[];
}

export type DocumentPrintTarget =
  | { kind: 'StoreDayDoc'; storeDay: StoreDay }
  | { kind: 'PurchaseOrderDoc'; po: PurchaseOrder }
  | { kind: 'StockTransferDoc'; transfer: StockTransfer }
  | { kind: 'DcMasterPoDoc'; masterPo: DcMasterPo }
  | { kind: 'BranchReturnDoc'; branchReturn: BranchReturn }
  | { kind: 'SupplierInvoiceDoc'; invoice: SupplierInvoice; supplier?: Supplier | null }
  | { kind: 'SupplierReturnDoc'; supplierReturn: SupplierReturn; supplier?: Supplier | null };

export type PosOverlay =
  | { type: 'CloseShiftModal'; shift: Shift }
  | { type: 'ShiftDetailModal'; shift: Shift }
  | { type: 'ShiftHistoryModal' }
  | { type: 'ReceiptModal'; transaction: Transaction }
  | { type: 'TransactionDetailSheet'; transaction: Transaction }
  | { type: 'VoidTransactionModal'; transaction: Transaction }
  | { type: 'StockLogsBarcodeScannerModal' }
  | { type: 'ProductFormModal'; product: Product | null }
  | { type: 'AdjustStockModal'; product: Product }
  | { type: 'CustomerFormModal'; customer: Customer | null }
  | { type: 'CustomerBarcodeModal'; customer: Customer }
  | { type: 'ExpenseFormModal'; expense: Expense | null }
  | { type: 'UserFormModal'; user: User | null }
  | { type: 'StoreSettingsModal' }
  | { type: 'ChangePinModal' }
  | { type: 'LogoutConfirmModal' }
  | { type: 'DeleteProductConfirm'; product: Product }
  | { type: 'DeleteCustomerConfirm'; customer: Customer }
  | { type: 'DeleteExpenseConfirm'; expense: Expense }
  | { type: 'DeleteUserConfirm'; user: User }
  | { type: 'ManageUsersSheet' }
  | { type: 'ManageBranchesSheet' }
  | { type: 'BranchFormModal'; branch: Branch | null }
  | { type: 'DeleteBranchConfirm'; branch: Branch }
  | { type: 'BranchSwitcherModal' }
  | { type: 'ManagePriceClustersSheet' }
  | { type: 'PriceClusterFormModal'; cluster: PriceCluster | null }
  | { type: 'DeletePriceClusterConfirm'; cluster: PriceCluster }
  | { type: 'ExportReportsModal'; initialReportType?: ExportReportType }
  | { type: 'FirebaseGuideModal' }
  | { type: 'AppUserGuideModal' }
  | { type: 'FirebaseConfigModal' }
  | { type: 'SupplierFormModal'; supplier: Supplier | null }
  | { type: 'SupplierProductsModal'; supplier: Supplier }
  | { type: 'ReceiveSupplierInvoiceModal'; preselectedSupplier: Supplier | null }
  | { type: 'SupplierInvoiceDetailModal'; invoice: SupplierInvoice }
  | { type: 'PaySupplierDebtModal'; invoice: SupplierInvoice }
  | { type: 'CreateSupplierReturnModal'; preselectedSupplier?: Supplier | null; preselectedInvoice?: SupplierInvoice | null }
  | { type: 'SupplierReturnDetailModal'; supplierReturn: SupplierReturn }
  | { type: 'DeleteSupplierConfirm'; supplier: Supplier }
  | { type: 'ImportCatalogModal' }
  | { type: 'StartOfDayModal' }
  | { type: 'EndOfDayModal' }
  | { type: 'StoreDaySummaryModal'; storeDay: StoreDay }
  | { type: 'SafeDropModal' }
  | { type: 'StoreDayHistoryModal' }
  | { type: 'BranchDayMonitorModal' }
  | { type: 'ReopenEodModal'; storeDay: StoreDay }
  | { type: 'StockTransferListModal' }
  | { type: 'CreateStockTransferModal' }
  | { type: 'StockTransferDetailModal'; transfer: StockTransfer }
  | { type: 'PkmManagerModal' }
  | { type: 'EditPkmConfigModal'; product: Product; branchId: string }
  | { type: 'PurchaseOrderListModal' }
  | { type: 'CreatePurchaseOrderModal' }
  | { type: 'PurchaseOrderDetailModal'; po: PurchaseOrder }
  | { type: 'DcHubModal' }
  | { type: 'ConsolidateMasterPoModal' }
  | { type: 'CreateDcBufferPoModal' }
  | { type: 'DcMasterPoDetailModal'; masterPo: DcMasterPo }
  | { type: 'DcMasterPoReceiptModal'; masterPo: DcMasterPo }
  | { type: 'BranchSkuActivationModal'; initialBranchId?: string }
  | { type: 'BranchReturnListModal' }
  | { type: 'CreateBranchReturnModal' }
  | { type: 'BranchReturnDetailModal'; branchReturn: BranchReturn }
  | { type: 'DcBadStockModal' }
  | { type: 'DocumentPrintPromptModal'; heading: string; subtitle: string; targets: DocumentPrintTarget[] };

export function getUserRoleFlags(user: User | null | undefined) {
  const role = (user?.role || '').toLowerCase();
  const isOwner = role === 'owner';
  const isAdminDc = role === 'admin_dc';
  const isDcManager = isOwner || isAdminDc;
  const isAdmin = isOwner || isAdminDc || role === 'admin';
  const roleLabel = isOwner
    ? 'Owner'
    : isAdminDc
      ? 'Admin DC'
      : role === 'admin'
        ? 'Admin Cabang'
        : 'Kasir';
  return { isOwner, isAdminDc, isDcManager, isAdmin, roleLabel };
}

export function isTransactionPointsVisible(tx: Transaction): boolean {
  return (
    (tx.customerName.trim().length > 0 || tx.customerId.trim().length > 0) &&
    (tx.customerPointsAfter != null ||
      tx.customerPointsEarned != null ||
      tx.customerPointsRedeemed != null ||
      tx.customerPointsBefore != null)
  );
}
