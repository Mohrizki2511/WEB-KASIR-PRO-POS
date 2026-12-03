import { DocumentData, DocumentSnapshot } from 'firebase/firestore';
import {
  Branch,
  BranchReturn,
  BranchReturnItem,
  BranchStock,
  Customer,
  DcBadStockEntry,
  DcMasterPo,
  DcMasterPoItem,
  Expense,
  PriceCluster,
  Product,
  ProductUnitOption,
  PurchaseOrder,
  PurchaseOrderItem,
  SafeDrop,
  Shift,
  StockLog,
  StockTransfer,
  StockTransferItem,
  StoreDay,
  StoreDayAuditEntry,
  StoreSettings,
  Supplier,
  SupplierDebtPayment,
  SupplierInvoice,
  SupplierInvoiceItem,
  SupplierReturn,
  SupplierReturnItem,
  Transaction,
  TransactionItem,
  User,
  WholesaleTier,
} from '../types/models';
import { FormatUtils } from '../utils/formatUtils';

function str(d: DocumentData | undefined, key: string, def = ''): string {
  if (!d || d[key] === undefined || d[key] === null) return def;
  const v = d[key];
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object' && typeof (v as { toDate?: () => Date }).toDate === 'function') {
    const dt = (v as { toDate: () => Date }).toDate();
    return dt.toISOString();
  }
  return String(v);
}

function dbl(d: DocumentData | undefined, key: string, def = 0): number {
  if (!d || d[key] === undefined || d[key] === null) return def;
  return FormatUtils.parseNumber(d[key]);
}

function intVal(d: DocumentData | undefined, key: string, def = 0): number {
  if (!d || d[key] === undefined || d[key] === null) return def;
  return FormatUtils.parseIntSafe(d[key]);
}

function flag(d: DocumentData | undefined, key: string, def = false): boolean {
  if (!d || d[key] === undefined || d[key] === null) return def;
  const v = d[key];
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const clean = v.trim().toUpperCase();
    return clean === 'TRUE' || clean === '1';
  }
  if (typeof v === 'number') return v !== 0;
  return def;
}

export function boolToFlag(value: boolean): 'TRUE' | 'FALSE' {
  return value ? 'TRUE' : 'FALSE';
}

export function isSoftDeleted(doc: DocumentSnapshot): boolean {
  const data = doc.data();
  if (!data) return true;
  return flag(data, 'isDeleted', false);
}

function parseJsonArray<T = Record<string, unknown>>(raw: string): T[] {
  const clean = raw.trim();
  if (!clean.startsWith('[')) return [];
  try {
    const parsed = JSON.parse(clean);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const FirestoreMappers = {
  str,
  dbl,
  intVal,
  flag,
  boolToFlag,
  isSoftDeleted,

  toBranch(doc: DocumentSnapshot): Branch {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    return {
      id,
      code: str(d, 'code') || id,
      name: str(d, 'name'),
      address: str(d, 'address'),
      phone: str(d, 'phone'),
      receiptFooter: str(d, 'receiptFooter', 'Terima kasih atas kunjungan Anda!') || 'Terima kasih atas kunjungan Anda!',
      taxPercent: dbl(d, 'taxPercent', 0),
      clusterId: str(d, 'clusterId'),
      isHeadOffice: flag(d, 'isHeadOffice', false),
      cashToleranceAmount: dbl(d, 'cashToleranceAmount', 0),
      activeBusinessDate: str(d, 'activeBusinessDate'),
      isActive: flag(d, 'isActive', true),
      createdAt: str(d, 'createdAt'),
      updatedAt: str(d, 'updatedAt'),
    };
  },

  toPriceCluster(doc: DocumentSnapshot): PriceCluster {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    return {
      id,
      name: str(d, 'name'),
      grossMarginPercent: dbl(d, 'grossMarginPercent', 0),
      roundingStep: Math.max(0, intVal(d, 'roundingStep', 0)),
      description: str(d, 'description'),
      isActive: flag(d, 'isActive', true),
      createdAt: str(d, 'createdAt'),
      updatedAt: str(d, 'updatedAt'),
    };
  },

  toBranchStock(doc: DocumentSnapshot): BranchStock {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    return {
      id,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      productId: str(d, 'productId'),
      stock: intVal(d, 'stock', 0),
      minStock: Math.max(0, intVal(d, 'minStock', 5)),
      displayMinCapacity: Math.max(0, intVal(d, 'displayMinCapacity', 0)),
      maxStockCapacity: Math.max(0, intVal(d, 'maxStockCapacity', 0)),
      pkmQty: Math.max(0, intVal(d, 'pkmQty', 0)),
      inTransitQty: Math.max(0, intVal(d, 'inTransitQty', 0)),
      leadTimeDays: Math.max(1, intVal(d, 'leadTimeDays', 2)),
      safetyStockDays: Math.max(0, intVal(d, 'safetyStockDays', 1)),
      shelfLifeDays: Math.max(0, intVal(d, 'shelfLifeDays', 0)),
      pkmWindowDays: Math.min(90, Math.max(7, intVal(d, 'pkmWindowDays', 28))),
      minItemOrderQty: Math.max(1, intVal(d, 'minItemOrderQty', 1)),
      skipBelowMinor: flag(d, 'skipBelowMinor', false),
      avgDailySales: Math.max(0, dbl(d, 'avgDailySales', 0)),
      pkmUpdatedAt: str(d, 'pkmUpdatedAt'),
      reservedQty: Math.max(0, intVal(d, 'reservedQty', 0)),
      badStockQty: Math.max(0, intVal(d, 'badStockQty', 0)),
      isActiveAtBranch: flag(d, 'isActiveAtBranch', true),
      updatedAt: str(d, 'updatedAt'),
    };
  },

  toUser(doc: DocumentSnapshot): User {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    return {
      id,
      username: str(d, 'username') || doc.id,
      fullName: str(d, 'fullName') || str(d, 'name'),
      role: (str(d, 'role', 'kasir') || 'kasir').toLowerCase(),
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      isActive: flag(d, 'isActive', true),
    };
  },

  toStoreSettings(doc: DocumentSnapshot | null, fallbackRedeemPointValue = 100): StoreSettings {
    const d = doc?.data();
    const parsedRedeem = dbl(d, 'redeemPointValue', 0);
    const resolvedRedeem = parsedRedeem > 0 ? parsedRedeem : fallbackRedeemPointValue > 0 ? fallbackRedeemPointValue : 100;
    const ptsPerAmt = dbl(d, 'pointsPerAmount', 10000);
    return {
      storeName: str(d, 'storeName', 'KasirPro POS') || 'KasirPro POS',
      storeAddress: str(d, 'storeAddress'),
      storePhone: str(d, 'storePhone'),
      receiptFooter: str(d, 'receiptFooter', 'Terima kasih atas kunjungan Anda!') || 'Terima kasih atas kunjungan Anda!',
      taxPercent: dbl(d, 'taxPercent', 0),
      pointsPerAmount: ptsPerAmt <= 0 ? 10000 : ptsPerAmt,
      redeemPointValue: resolvedRedeem,
    };
  },

  encodeAdditionalUnitsToJson(units: ProductUnitOption[]): string {
    return JSON.stringify(
      units
        .filter((u) => u.unitName.trim() && u.conversionFactor >= 2)
        .map((u) => ({
          unitName: u.unitName.trim(),
          conversionFactor: u.conversionFactor,
          sellPrice: u.sellPrice,
          barcode: u.barcode.trim(),
        }))
    );
  },

  parseAdditionalUnits(d: DocumentData | undefined): ProductUnitOption[] {
    return parseJsonArray<Record<string, unknown>>(str(d, 'additionalUnitsJson'))
      .map((obj) => ({
        unitName: String(obj.unitName || '').trim(),
        conversionFactor: Math.max(1, FormatUtils.parseIntSafe(obj.conversionFactor)),
        sellPrice: FormatUtils.parseNumber(obj.sellPrice),
        barcode: String(obj.barcode || '').trim(),
      }))
      .filter((u) => u.unitName && u.conversionFactor >= 2);
  },

  encodeWholesaleTiersToJson(tiers: WholesaleTier[]): string {
    return JSON.stringify(
      [...tiers]
        .filter((t) => t.minQty >= 2 && t.unitPrice > 0)
        .sort((a, b) => a.minQty - b.minQty)
        .map((t) => ({ minQty: t.minQty, unitPrice: t.unitPrice }))
    );
  },

  parseWholesaleTiers(d: DocumentData | undefined): WholesaleTier[] {
    return parseJsonArray<Record<string, unknown>>(str(d, 'wholesaleTiersJson'))
      .map((obj) => ({
        minQty: FormatUtils.parseIntSafe(obj.minQty),
        unitPrice: FormatUtils.parseNumber(obj.unitPrice),
      }))
      .filter((t) => t.minQty >= 2 && t.unitPrice > 0)
      .sort((a, b) => a.minQty - b.minQty);
  },

  toProduct(doc: DocumentSnapshot): Product {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    const sellPrice = dbl(d, 'sellPrice', 0);
    const additionalUnits = FirestoreMappers.parseAdditionalUnits(d);
    const wholesaleTiers = FirestoreMappers.parseWholesaleTiers(d);
    return {
      id,
      clientId: str(d, 'clientId') || null,
      sku: str(d, 'sku'),
      name: str(d, 'name'),
      category: str(d, 'category'),
      costPrice: dbl(d, 'costPrice', 0),
      sellPrice,
      stock: intVal(d, 'stock', 0),
      minStock: intVal(d, 'minStock', 5),
      unit: str(d, 'unit', 'pcs') || 'pcs',
      isActive: flag(d, 'isActive', true),
      additionalUnits,
      wholesaleTiers,
      masterSellPrice: sellPrice,
      masterAdditionalUnits: additionalUnits,
      masterWholesaleTiers: wholesaleTiers,
      appliedClusterId: '',
      appliedClusterName: '',
      appliedMarginPercent: 0,
      isBkl: flag(d, 'isBkl', false),
      minorQty: Math.max(1, intVal(d, 'minorQty', 1)),
      displayMinCapacity: Math.max(0, intVal(d, 'displayMinCapacity', 0)),
      maxStockCapacity: Math.max(0, intVal(d, 'maxStockCapacity', 0)),
      pkmQty: Math.max(0, intVal(d, 'pkmQty', 0)),
      inTransitQty: Math.max(0, intVal(d, 'inTransitQty', 0)),
      leadTimeDays: Math.max(1, intVal(d, 'leadTimeDays', 2)),
      safetyStockDays: Math.max(0, intVal(d, 'safetyStockDays', 1)),
      shelfLifeDays: Math.max(0, intVal(d, 'shelfLifeDays', 0)),
      pkmWindowDays: Math.min(90, Math.max(7, intVal(d, 'pkmWindowDays', 28))),
      minItemOrderQty: Math.max(1, intVal(d, 'minItemOrderQty', 1)),
      skipBelowMinor: flag(d, 'skipBelowMinor', false),
      avgDailySales: Math.max(0, dbl(d, 'avgDailySales', 0)),
      reservedQty: Math.max(0, intVal(d, 'reservedQty', 0)),
      badStockQty: Math.max(0, intVal(d, 'badStockQty', 0)),
      isActiveAtBranch: flag(d, 'isActiveAtBranch', true),
    };
  },

  toStockLog(doc: DocumentSnapshot): StockLog {
    const d = doc.data();
    return {
      id: str(d, 'id') || doc.id,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      productId: str(d, 'productId'),
      productName: str(d, 'productName'),
      sku: str(d, 'sku'),
      type: str(d, 'type').toUpperCase(),
      qtyChange: intVal(d, 'qtyChange', 0),
      stockBefore: intVal(d, 'stockBefore', 0),
      stockAfter: intVal(d, 'stockAfter', 0),
      notes: str(d, 'notes'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
    };
  },

  toCustomer(doc: DocumentSnapshot): Customer {
    const d = doc.data();
    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      name: str(d, 'name'),
      phone: str(d, 'phone'),
      notes: str(d, 'notes'),
      totalSpent: dbl(d, 'totalSpent', 0),
      loyaltyPoints: intVal(d, 'points', intVal(d, 'loyaltyPoints', 0)),
      transactionCount: intVal(d, 'transactionCount', 0),
      registeredBranchId: str(d, 'registeredBranchId'),
      registeredBranchName: str(d, 'registeredBranchName'),
    };
  },

  toShift(doc: DocumentSnapshot): Shift {
    const d = doc.data();
    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      businessDate: str(d, 'businessDate'),
      userId: str(d, 'userId') || str(d, 'cashierUsername'),
      cashierName: str(d, 'cashierName') || str(d, 'cashierUsername') || str(d, 'fullName'),
      status: (str(d, 'status', 'OPEN') || 'OPEN').toUpperCase(),
      openingCash: dbl(d, 'openingCash', 0),
      expectedCash: dbl(d, 'expectedCash', 0),
      actualCash: dbl(d, 'actualCash', 0),
      cashDifference: dbl(d, 'cashDifference', 0),
      totalSales: dbl(d, 'totalSales', 0),
      cashSales: dbl(d, 'cashSales', 0),
      nonCashSales: dbl(d, 'nonCashSales', 0),
      transactionCount: intVal(d, 'transactionCount', 0),
      openedAt: str(d, 'openedAt'),
      closedAt: str(d, 'closedAt'),
      notes: str(d, 'notes'),
    };
  },

  parseTransactionItems(d: DocumentData | undefined): TransactionItem[] {
    const rawArr = Array.isArray(d?.items) ? (d?.items as Record<string, unknown>[]) : parseJsonArray<Record<string, unknown>>(str(d, 'itemsJson'));
    return rawArr.map((obj) => {
      const qty = Math.max(1, FormatUtils.parseIntSafe(obj.qty));
      const factor = Math.max(1, FormatUtils.parseIntSafe(obj.conversionFactor));
      const baseQty = FormatUtils.parseIntSafe(obj.baseQty) || qty * factor;
      const price = FormatUtils.parseNumber(obj.price ?? obj.sellPrice);
      const sub = FormatUtils.parseNumber(obj.subtotal) || price * qty;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || obj.name || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        qty,
        price,
        costPrice: FormatUtils.parseNumber(obj.costPrice),
        subtotal: sub,
        conversionFactor: factor,
        baseQty,
      };
    });
  },

  toTransaction(doc: DocumentSnapshot): Transaction {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    const items = FirestoreMappers.parseTransactionItems(d);
    const hasSnapFlag = str(d, 'hasPointSnapshot').trim().toUpperCase();
    const rawBefore =
      d && d.customerPointsBefore != null
        ? intVal(d, 'customerPointsBefore', 0)
        : d && d.pointsBefore != null
          ? intVal(d, 'pointsBefore', 0)
          : null;
    const rawRedeemed =
      d && d.customerPointsRedeemed != null
        ? intVal(d, 'customerPointsRedeemed', 0)
        : d && d.pointsRedeemed != null
          ? intVal(d, 'pointsRedeemed', 0)
          : d && d.redeemPoints != null
            ? intVal(d, 'redeemPoints', 0)
            : null;
    const rawEarned =
      d && d.customerPointsEarned != null
        ? intVal(d, 'customerPointsEarned', 0)
        : d && d.pointsEarned != null
          ? intVal(d, 'pointsEarned', 0)
          : null;
    const rawAfter =
      d && d.customerPointsAfter != null
        ? intVal(d, 'customerPointsAfter', 0)
        : d && d.pointsAfter != null
          ? intVal(d, 'pointsAfter', 0)
          : null;
    const hasSnapshotData =
      hasSnapFlag === 'FALSE'
        ? false
        : hasSnapFlag === 'TRUE'
          ? true
          : (rawBefore !== null || rawRedeemed !== null || rawEarned !== null || rawAfter !== null) &&
            !((rawBefore ?? 0) === 0 && (rawRedeemed ?? 0) === 0 && (rawEarned ?? 0) === 0 && (rawAfter ?? 0) === 0 && d && 'hasPointSnapshot' in d);

    const redeemDiscount = Math.max(0, dbl(d, 'redeemDiscountAmount', 0));
    const rawDiscount = Math.max(0, dbl(d, 'discountAmount', 0));
    const manualDiscount =
      d && d.manualDiscountAmount != null
        ? Math.max(0, dbl(d, 'manualDiscountAmount', 0))
        : Math.max(0, rawDiscount - redeemDiscount);

    return {
      id,
      clientId: str(d, 'clientId') || null,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      businessDate: str(d, 'businessDate'),
      invoiceNumber: str(d, 'invoiceNumber') || id,
      shiftId: str(d, 'shiftId'),
      cashierId: str(d, 'cashierId'),
      cashierName: str(d, 'cashierName') || str(d, 'cashierUsername'),
      customerId: str(d, 'customerId'),
      customerName: str(d, 'customerName'),
      items,
      subtotal: dbl(d, 'subtotal', 0),
      discountAmount: manualDiscount,
      taxAmount: dbl(d, 'taxAmount', 0),
      grandTotal: dbl(d, 'grandTotal', 0),
      paymentMethod: (str(d, 'paymentMethod', 'TUNAI') || 'TUNAI').toUpperCase(),
      amountPaid: dbl(d, 'amountPaid', 0),
      changeAmount: dbl(d, 'changeAmount', 0),
      status: (str(d, 'status', 'COMPLETED') || 'COMPLETED').toUpperCase(),
      voidReason: str(d, 'voidReason'),
      notes: str(d, 'notes'),
      createdAt: str(d, 'createdAt') || str(d, 'trxDate'),
      isPendingSync: doc.metadata.hasPendingWrites,
      customerPointsBefore: hasSnapshotData ? rawBefore : null,
      customerPointsRedeemed: hasSnapshotData ? rawRedeemed : null,
      redeemDiscountAmount: hasSnapshotData ? redeemDiscount : 0,
      customerPointsEarned: hasSnapshotData ? rawEarned : null,
      customerPointsAfter: hasSnapshotData ? rawAfter : null,
    };
  },

  toExpense(doc: DocumentSnapshot): Expense {
    const d = doc.data();
    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      businessDate: str(d, 'businessDate'),
      expenseDate: str(d, 'expenseDate') || str(d, 'createdAt'),
      category: str(d, 'category'),
      description: str(d, 'description'),
      amount: dbl(d, 'amount', 0),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
      isPendingSync: doc.metadata.hasPendingWrites,
    };
  },

  toSupplier(doc: DocumentSnapshot): Supplier {
    const d = doc.data();
    const id = str(d, 'id') || doc.id;
    const rawIds = parseJsonArray<unknown>(str(d, 'productIdsJson')).map((x) => String(x || '').trim()).filter(Boolean);
    return {
      id,
      clientId: str(d, 'clientId') || null,
      name: str(d, 'name'),
      phone: str(d, 'phone'),
      address: str(d, 'address'),
      notes: str(d, 'notes'),
      productIds: rawIds,
      minOrderAmount: Math.max(0, dbl(d, 'minOrderAmount', 0)),
      minOrderQty: Math.max(0, intVal(d, 'minOrderQty', 0)),
      leadTimeDays: Math.max(1, intVal(d, 'leadTimeDays', 2)),
      isActive: flag(d, 'isActive', true),
      createdAt: str(d, 'createdAt'),
      updatedAt: str(d, 'updatedAt'),
    };
  },

  encodeSupplierInvoiceItems(items: SupplierInvoiceItem[]): string {
    return JSON.stringify(
      items.map((i) => ({
        productId: i.productId,
        sku: i.sku,
        productName: i.productName,
        unit: i.unit,
        qty: i.qty,
        conversionFactor: Math.max(1, i.conversionFactor),
        baseQty: i.baseQty > 0 ? i.baseQty : i.qty * Math.max(1, i.conversionFactor),
        costPrice: i.costPrice,
        previousCostPrice: i.previousCostPrice,
        subtotal: i.subtotal,
      }))
    );
  },

  toSupplierInvoice(doc: DocumentSnapshot): SupplierInvoice {
    const d = doc.data();
    const parsedItems: SupplierInvoiceItem[] = parseJsonArray<Record<string, unknown>>(str(d, 'itemsJson')).map((obj) => {
      const qty = Math.max(0, FormatUtils.parseIntSafe(obj.qty));
      const factor = Math.max(1, FormatUtils.parseIntSafe(obj.conversionFactor));
      const costPrice = FormatUtils.parseNumber(obj.costPrice);
      const sub = FormatUtils.parseNumber(obj.subtotal) || costPrice * qty;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        qty,
        costPrice,
        previousCostPrice: FormatUtils.parseNumber(obj.previousCostPrice),
        subtotal: sub,
        conversionFactor: factor,
        baseQty: FormatUtils.parseIntSafe(obj.baseQty) || qty * factor,
      };
    });
    const totalAmount = dbl(d, 'totalAmount', parsedItems.reduce((s, i) => s + i.subtotal, 0));
    const hasStatus = d && d.paymentStatus != null;
    const paymentStatus = hasStatus ? (str(d, 'paymentStatus', 'PAID') || 'PAID').toUpperCase() : 'PAID';
    const paidAmount =
      d && d.paidAmount != null ? Math.max(0, dbl(d, 'paidAmount', 0)) : paymentStatus === 'PAID' ? totalAmount : 0;
    const remainingDebt =
      d && d.remainingDebt != null
        ? Math.max(0, dbl(d, 'remainingDebt', 0))
        : paymentStatus === 'PAID'
          ? 0
          : Math.max(0, totalAmount - paidAmount);

    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      invoiceNumber: str(d, 'invoiceNumber') || doc.id,
      invoiceDate: str(d, 'invoiceDate'),
      supplierId: str(d, 'supplierId'),
      supplierName: str(d, 'supplierName'),
      items: parsedItems,
      totalAmount,
      totalQty: intVal(d, 'totalQty', parsedItems.reduce((s, i) => s + i.qty, 0)),
      recordAsExpense: flag(d, 'recordAsExpense', false),
      expenseId: str(d, 'expenseId'),
      paymentStatus,
      paidAmount,
      remainingDebt,
      dueDate: str(d, 'dueDate'),
      notes: str(d, 'notes'),
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      isBklInvoice: flag(d, 'isBklInvoice', false),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
    };
  },

  toSupplierDebtPayment(doc: DocumentSnapshot): SupplierDebtPayment {
    const d = doc.data();
    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      paymentNumber: str(d, 'paymentNumber') || doc.id,
      paymentDate: str(d, 'paymentDate'),
      supplierId: str(d, 'supplierId'),
      supplierName: str(d, 'supplierName'),
      invoiceId: str(d, 'invoiceId'),
      invoiceNumber: str(d, 'invoiceNumber'),
      amount: dbl(d, 'amount', 0),
      paymentMethod: (str(d, 'paymentMethod', 'TUNAI') || 'TUNAI').toUpperCase(),
      recordAsExpense: flag(d, 'recordAsExpense', true),
      expenseId: str(d, 'expenseId'),
      notes: str(d, 'notes'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
    };
  },

  encodeSupplierReturnItems(items: SupplierReturnItem[]): string {
    return JSON.stringify(
      items.map((i) => ({
        productId: i.productId,
        sku: i.sku,
        productName: i.productName,
        unit: i.unit,
        qty: i.qty,
        conversionFactor: Math.max(1, i.conversionFactor),
        baseQty: i.baseQty > 0 ? i.baseQty : i.qty * Math.max(1, i.conversionFactor),
        costPrice: i.costPrice,
        subtotal: i.subtotal,
      }))
    );
  },

  toSupplierReturn(doc: DocumentSnapshot): SupplierReturn {
    const d = doc.data();
    const parsedItems: SupplierReturnItem[] = parseJsonArray<Record<string, unknown>>(str(d, 'itemsJson')).map((obj) => {
      const qty = Math.max(0, FormatUtils.parseIntSafe(obj.qty));
      const factor = Math.max(1, FormatUtils.parseIntSafe(obj.conversionFactor));
      const costPrice = FormatUtils.parseNumber(obj.costPrice);
      const sub = FormatUtils.parseNumber(obj.subtotal) || costPrice * qty;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        qty,
        costPrice,
        subtotal: sub,
        conversionFactor: factor,
        baseQty: FormatUtils.parseIntSafe(obj.baseQty) || qty * factor,
      };
    });
    const recordRefund = flag(d, 'recordAsExpenseRefund', false);
    const defaultSettlement = recordRefund ? 'CASH_REFUND' : 'STOCK_ONLY';
    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      returnNumber: str(d, 'returnNumber') || doc.id,
      returnDate: str(d, 'returnDate'),
      supplierId: str(d, 'supplierId'),
      supplierName: str(d, 'supplierName'),
      invoiceId: str(d, 'invoiceId'),
      invoiceNumber: str(d, 'invoiceNumber'),
      items: parsedItems,
      totalAmount: dbl(d, 'totalAmount', parsedItems.reduce((s, i) => s + i.subtotal, 0)),
      totalQty: intVal(d, 'totalQty', parsedItems.reduce((s, i) => s + i.qty, 0)),
      reason: str(d, 'reason'),
      notes: str(d, 'notes'),
      recordAsExpenseRefund: recordRefund,
      settlementType: (str(d, 'settlementType', defaultSettlement) || defaultSettlement).toUpperCase(),
      debtDeductionAmount: Math.max(0, dbl(d, 'debtDeductionAmount', 0)),
      expenseId: str(d, 'expenseId'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
    };
  },

  encodeAuditTrailToJson(entries: StoreDayAuditEntry[]): string {
    return JSON.stringify(entries);
  },

  toStoreDay(doc: DocumentSnapshot): StoreDay {
    const d = doc.data();
    const auditTrail = parseJsonArray<Record<string, unknown>>(str(d, 'auditTrailJson')).map((obj) => ({
      timestamp: String(obj.timestamp || ''),
      actor: String(obj.actor || ''),
      action: String(obj.action || ''),
      notes: String(obj.notes || ''),
    }));
    return {
      id: str(d, 'id') || doc.id,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      businessDate: str(d, 'businessDate'),
      sodStatus: (str(d, 'sodStatus', 'OPEN') || 'OPEN').toUpperCase(),
      eodStatus: (str(d, 'eodStatus', 'NOT_STARTED') || 'NOT_STARTED').toUpperCase(),
      openedBy: str(d, 'openedBy'),
      openedAt: str(d, 'openedAt'),
      openingSafeCash: dbl(d, 'openingSafeCash', 0),
      deviceChecked: flag(d, 'deviceChecked', false),
      stockValidated: flag(d, 'stockValidated', false),
      syncMode: (str(d, 'syncMode', 'ONLINE') || 'ONLINE').toUpperCase(),
      overrideReason: str(d, 'overrideReason'),
      briefingNotes: str(d, 'briefingNotes'),
      activeSkuCount: intVal(d, 'activeSkuCount', 0),
      lowStockSkuCount: intVal(d, 'lowStockSkuCount', 0),
      inTransitSkuCount: intVal(d, 'inTransitSkuCount', 0),
      closedBy: str(d, 'closedBy'),
      closedAt: str(d, 'closedAt'),
      totalTxCount: intVal(d, 'totalTxCount', 0),
      voidTxCount: intVal(d, 'voidTxCount', 0),
      voidTxAmount: dbl(d, 'voidTxAmount', 0),
      grossSales: dbl(d, 'grossSales', 0),
      totalDiscount: dbl(d, 'totalDiscount', 0),
      totalRedeemDiscount: dbl(d, 'totalRedeemDiscount', 0),
      totalTax: dbl(d, 'totalTax', 0),
      netSales: dbl(d, 'netSales', 0),
      totalCost: dbl(d, 'totalCost', 0),
      grossProfit: dbl(d, 'grossProfit', 0),
      cashSales: dbl(d, 'cashSales', 0),
      qrisSales: dbl(d, 'qrisSales', 0),
      transferSales: dbl(d, 'transferSales', 0),
      debitSales: dbl(d, 'debitSales', 0),
      nonCashSales: dbl(d, 'nonCashSales', 0),
      totalShiftOpeningCash: dbl(d, 'totalShiftOpeningCash', 0),
      safeDropsTotal: dbl(d, 'safeDropsTotal', 0),
      cashExpensesTotal: dbl(d, 'cashExpensesTotal', 0),
      stockMutationCount: intVal(d, 'stockMutationCount', 0),
      expectedCash: dbl(d, 'expectedCash', 0),
      actualCash: dbl(d, 'actualCash', 0),
      cashVariance: dbl(d, 'cashVariance', 0),
      cashToleranceAmount: dbl(d, 'cashToleranceAmount', 0),
      varianceReason: str(d, 'varianceReason'),
      varianceApproved: flag(d, 'varianceApproved', false),
      varianceApprovedBy: str(d, 'varianceApprovedBy'),
      actualQrisSettlement: dbl(d, 'actualQrisSettlement', 0),
      actualTransferSettlement: dbl(d, 'actualTransferSettlement', 0),
      actualDebitSettlement: dbl(d, 'actualDebitSettlement', 0),
      nonCashVariance: dbl(d, 'nonCashVariance', 0),
      isLocked: flag(d, 'isLocked', false),
      unlockedBy: str(d, 'unlockedBy'),
      unlockedAt: str(d, 'unlockedAt'),
      unlockReason: str(d, 'unlockReason'),
      notes: str(d, 'notes'),
      autoPoId: str(d, 'autoPoId'),
      autoPoNumber: str(d, 'autoPoNumber'),
      autoPoItemCount: intVal(d, 'autoPoItemCount', 0),
      auditTrail,
      isPendingSync: doc.metadata.hasPendingWrites,
      updatedAt: str(d, 'updatedAt'),
    };
  },

  toSafeDrop(doc: DocumentSnapshot): SafeDrop {
    const d = doc.data();
    return {
      id: str(d, 'id') || doc.id,
      clientId: str(d, 'clientId') || null,
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      businessDate: str(d, 'businessDate'),
      storeDayId: str(d, 'storeDayId'),
      type: (str(d, 'type', 'SAFE_DROP') || 'SAFE_DROP').toUpperCase(),
      amount: dbl(d, 'amount', 0),
      referenceNo: str(d, 'referenceNo'),
      notes: str(d, 'notes'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
      isPendingSync: doc.metadata.hasPendingWrites,
    };
  },

  encodeStockTransferItems(items: StockTransferItem[]): string {
    return JSON.stringify(items);
  },

  toStockTransfer(doc: DocumentSnapshot): StockTransfer {
    const d = doc.data();
    const items: StockTransferItem[] = parseJsonArray<Record<string, unknown>>(str(d, 'itemsJson')).map((obj) => {
      const qty = Math.max(0, FormatUtils.parseIntSafe(obj.qty));
      const costPrice = FormatUtils.parseNumber(obj.costPrice);
      const subtotal = FormatUtils.parseNumber(obj.subtotal) || costPrice * qty;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        qty,
        costPrice,
        subtotal,
      };
    });
    const receivedAt = str(d, 'receivedAt');
    const rawTs = d?.receiptTimestampMillis;
    const receiptTs =
      typeof rawTs === 'number'
        ? rawTs
        : Number(str(d, 'receiptTimestampMillis')) || Math.max(0, FormatUtils.parseTimestampMillis(receivedAt));
    return {
      id: str(d, 'id') || doc.id,
      transferNumber: str(d, 'transferNumber') || doc.id,
      transferDate: str(d, 'transferDate'),
      sourceBranchId: str(d, 'sourceBranchId'),
      sourceBranchName: str(d, 'sourceBranchName'),
      targetBranchId: str(d, 'targetBranchId'),
      targetBranchName: str(d, 'targetBranchName'),
      status: (str(d, 'status', 'IN_TRANSIT') || 'IN_TRANSIT').toUpperCase(),
      items,
      totalQty: intVal(d, 'totalQty', items.reduce((s, i) => s + i.qty, 0)),
      totalValue: dbl(d, 'totalValue', items.reduce((s, i) => s + i.subtotal, 0)),
      notes: str(d, 'notes'),
      dispatchedBy: str(d, 'dispatchedBy'),
      dispatchedAt: str(d, 'dispatchedAt'),
      receivedBy: str(d, 'receivedBy'),
      receivedAt,
      cancelledBy: str(d, 'cancelledBy'),
      cancelledAt: str(d, 'cancelledAt'),
      cancelReason: str(d, 'cancelReason'),
      transferMode: (str(d, 'transferMode', 'LEGACY') || 'LEGACY').toUpperCase(),
      transferType: (str(d, 'transferType', 'STANDARD') || 'STANDARD').toUpperCase(),
      sourcePoId: str(d, 'sourcePoId'),
      sourcePoNumber: str(d, 'sourcePoNumber'),
      receiptTimestampMillis: receiptTs,
      updatedAt: str(d, 'updatedAt'),
      isPendingSync: doc.metadata.hasPendingWrites,
    };
  },

  encodePurchaseOrderItems(items: PurchaseOrderItem[]): string {
    return JSON.stringify(items);
  },

  parsePurchaseOrderItems(rawJson: string): PurchaseOrderItem[] {
    return parseJsonArray<Record<string, unknown>>(rawJson).map((obj) => {
      const orderedQty = Math.max(0, FormatUtils.parseIntSafe(obj.orderedQty));
      const unitCostPrice = FormatUtils.parseNumber(obj.unitCostPrice);
      const estimatedSubtotal = FormatUtils.parseNumber(obj.estimatedSubtotal) || orderedQty * unitCostPrice;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        supplierId: String(obj.supplierId || ''),
        supplierName: String(obj.supplierName || ''),
        pkmQty: Math.max(0, FormatUtils.parseIntSafe(obj.pkmQty)),
        currentStock: FormatUtils.parseIntSafe(obj.currentStock),
        inTransitQty: Math.max(0, FormatUtils.parseIntSafe(obj.inTransitQty)),
        needQty: Math.max(0, FormatUtils.parseIntSafe(obj.needQty)),
        minorQty: Math.max(1, FormatUtils.parseIntSafe(obj.minorQty)),
        minItemOrderQty: Math.max(1, FormatUtils.parseIntSafe(obj.minItemOrderQty)),
        suggestedQty: Math.max(0, FormatUtils.parseIntSafe(obj.suggestedQty)),
        orderedQty,
        unitCostPrice,
        estimatedSubtotal,
        isBkl: Boolean(obj.isBkl),
        isSkippedBelowMinor: Boolean(obj.isSkippedBelowMinor),
        skipReason: String(obj.skipReason || ''),
      };
    });
  },

  toPurchaseOrder(doc: DocumentSnapshot): PurchaseOrder {
    const d = doc.data();
    const items = FirestoreMappers.parsePurchaseOrderItems(str(d, 'itemsJson'));
    const skippedItems = FirestoreMappers.parsePurchaseOrderItems(str(d, 'skippedItemsJson'));
    const poType = (str(d, 'poType', 'AUTO_EOD') || 'AUTO_EOD').toUpperCase();
    const status = (str(d, 'status', 'SUBMITTED') || 'SUBMITTED').toUpperCase();
    const isBklPo =
      flag(d, 'isBklPo', false) ||
      poType.includes('BKL') ||
      status === 'BKL_DRAFT_SUPPLIER' ||
      (items.length > 0 && items.every((i) => i.isBkl));
    return {
      id: str(d, 'id') || doc.id,
      poNumber: str(d, 'poNumber') || doc.id,
      poDate: str(d, 'poDate'),
      businessDate: str(d, 'businessDate'),
      storeDayId: str(d, 'storeDayId'),
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      supplierId: str(d, 'supplierId'),
      supplierName: str(d, 'supplierName'),
      poType,
      status,
      isBklPo,
      items,
      skippedItems,
      totalOrderedQty: intVal(d, 'totalOrderedQty', items.reduce((s, i) => s + i.orderedQty, 0)),
      totalEstimatedAmount: dbl(d, 'totalEstimatedAmount', items.reduce((s, i) => s + i.estimatedSubtotal, 0)),
      minOrderAmountRequired: dbl(d, 'minOrderAmountRequired', 0),
      minOrderQtyRequired: intVal(d, 'minOrderQtyRequired', 0),
      belowMinNoteWarning: str(d, 'belowMinNoteWarning'),
      notes: str(d, 'notes'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
      approvedBy: str(d, 'approvedBy'),
      approvedAt: str(d, 'approvedAt'),
      receivedBy: str(d, 'receivedBy'),
      receivedAt: str(d, 'receivedAt'),
      rejectedBy: str(d, 'rejectedBy'),
      rejectedAt: str(d, 'rejectedAt'),
      rejectReason: str(d, 'rejectReason'),
      masterPoId: str(d, 'masterPoId'),
      masterPoNumber: str(d, 'masterPoNumber'),
      transferId: str(d, 'transferId'),
      transferNumber: str(d, 'transferNumber'),
      updatedAt: str(d, 'updatedAt'),
      isPendingSync: doc.metadata.hasPendingWrites,
    };
  },

  encodeDcMasterPoItems(items: DcMasterPoItem[]): string {
    return JSON.stringify(items);
  },

  toDcMasterPo(doc: DocumentSnapshot): DcMasterPo {
    const d = doc.data();
    const items: DcMasterPoItem[] = parseJsonArray<Record<string, unknown>>(str(d, 'itemsJson')).map((obj) => {
      const requestedQty = Math.max(0, FormatUtils.parseIntSafe(obj.requestedQty));
      const receivedQty = Math.max(0, FormatUtils.parseIntSafe(obj.receivedQty));
      const unitCostPrice = FormatUtils.parseNumber(obj.unitCostPrice);
      const subtotal = FormatUtils.parseNumber(obj.subtotal) || receivedQty * unitCostPrice;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        requestedQty,
        receivedQty,
        unitCostPrice,
        subtotal,
        isAddedOnReceipt: Boolean(obj.isAddedOnReceipt),
        notes: String(obj.notes || ''),
      };
    });
    return {
      id: str(d, 'id') || doc.id,
      masterPoNumber: str(d, 'masterPoNumber') || doc.id,
      poDate: str(d, 'poDate'),
      dcBranchId: str(d, 'dcBranchId'),
      dcBranchName: str(d, 'dcBranchName'),
      supplierId: str(d, 'supplierId'),
      supplierName: str(d, 'supplierName'),
      poType: (str(d, 'poType', 'CONSOLIDATED') || 'CONSOLIDATED').toUpperCase(),
      status: (str(d, 'status', 'DRAFT') || 'DRAFT').toUpperCase(),
      linkedBranchPoIds: parseJsonArray<unknown>(str(d, 'linkedBranchPoIdsJson')).map(String).filter(Boolean),
      linkedBranchPoNumbers: parseJsonArray<unknown>(str(d, 'linkedBranchPoNumbersJson')).map(String).filter(Boolean),
      items,
      totalRequestedQty: intVal(d, 'totalRequestedQty', items.reduce((s, i) => s + i.requestedQty, 0)),
      totalReceivedQty: intVal(d, 'totalReceivedQty', items.reduce((s, i) => s + i.receivedQty, 0)),
      totalAmount: dbl(d, 'totalAmount', items.reduce((s, i) => s + i.subtotal, 0)),
      supplierInvoiceId: str(d, 'supplierInvoiceId'),
      supplierInvoiceNumber: str(d, 'supplierInvoiceNumber'),
      notes: str(d, 'notes'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
      sentAt: str(d, 'sentAt'),
      receivedBy: str(d, 'receivedBy'),
      receivedAt: str(d, 'receivedAt'),
      updatedAt: str(d, 'updatedAt'),
      isPendingSync: doc.metadata.hasPendingWrites,
    };
  },

  encodeBranchReturnItems(items: BranchReturnItem[]): string {
    return JSON.stringify(items);
  },

  toBranchReturn(doc: DocumentSnapshot): BranchReturn {
    const d = doc.data();
    const items: BranchReturnItem[] = parseJsonArray<Record<string, unknown>>(str(d, 'itemsJson')).map((obj) => {
      const qty = Math.max(0, FormatUtils.parseIntSafe(obj.qty));
      const unitCostPrice = FormatUtils.parseNumber(obj.unitCostPrice);
      const subtotal = FormatUtils.parseNumber(obj.subtotal) || qty * unitCostPrice;
      return {
        productId: String(obj.productId || ''),
        sku: String(obj.sku || ''),
        productName: String(obj.productName || ''),
        unit: String(obj.unit || 'pcs') || 'pcs',
        qty,
        unitCostPrice,
        subtotal,
        reason: String(obj.reason || ''),
      };
    });
    const rawTs = d?.refReceiptTimestampMillis;
    const refReceiptTimestampMillis =
      typeof rawTs === 'number' ? rawTs : Number(str(d, 'refReceiptTimestampMillis')) || 0;
    return {
      id: str(d, 'id') || doc.id,
      returnNumber: str(d, 'returnNumber') || doc.id,
      returnDate: str(d, 'returnDate'),
      branchId: str(d, 'branchId'),
      branchName: str(d, 'branchName'),
      dcBranchId: str(d, 'dcBranchId'),
      dcBranchName: str(d, 'dcBranchName'),
      returnCode: (str(d, 'returnCode', 'BTA') || 'BTA').toUpperCase(),
      blCondition: str(d, 'blCondition').toUpperCase(),
      refTransferId: str(d, 'refTransferId'),
      refTransferNumber: str(d, 'refTransferNumber'),
      refReceiptTimestampMillis,
      isOver24h: flag(d, 'isOver24h', false),
      status: (str(d, 'status', 'DRAFT_AT_DC') || 'DRAFT_AT_DC').toUpperCase(),
      items,
      totalQty: intVal(d, 'totalQty', items.reduce((s, i) => s + i.qty, 0)),
      totalCostValue: dbl(d, 'totalCostValue', items.reduce((s, i) => s + i.subtotal, 0)),
      notes: str(d, 'notes'),
      btaAuthorizedBy: str(d, 'btaAuthorizedBy'),
      btaAuthorizedAt: str(d, 'btaAuthorizedAt'),
      dcDecisionBy: str(d, 'dcDecisionBy'),
      dcDecisionAt: str(d, 'dcDecisionAt'),
      dcRejectReason: str(d, 'dcRejectReason'),
      storeDisputeReason: str(d, 'storeDisputeReason'),
      storeAcceptedAt: str(d, 'storeAcceptedAt'),
      ownerResolvedBy: str(d, 'ownerResolvedBy'),
      ownerResolvedAt: str(d, 'ownerResolvedAt'),
      ownerResolveNote: str(d, 'ownerResolveNote'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
      updatedAt: str(d, 'updatedAt'),
      isPendingSync: doc.metadata.hasPendingWrites,
    };
  },

  toDcBadStockEntry(doc: DocumentSnapshot): DcBadStockEntry {
    const d = doc.data();
    const qty = Math.max(0, intVal(d, 'qty', 0));
    const unitCostPrice = dbl(d, 'unitCostPrice', 0);
    return {
      id: str(d, 'id') || doc.id,
      dcBranchId: str(d, 'dcBranchId'),
      sourceBranchId: str(d, 'sourceBranchId'),
      sourceBranchName: str(d, 'sourceBranchName'),
      sourceReturnId: str(d, 'sourceReturnId'),
      sourceReturnNumber: str(d, 'sourceReturnNumber'),
      returnCode: (str(d, 'returnCode', 'BRP') || 'BRP').toUpperCase(),
      refTransferNumber: str(d, 'refTransferNumber'),
      productId: str(d, 'productId'),
      sku: str(d, 'sku'),
      productName: str(d, 'productName'),
      unit: str(d, 'unit', 'pcs') || 'pcs',
      qty,
      unitCostPrice,
      totalLossCost: dbl(d, 'totalLossCost', qty * unitCostPrice),
      reason: str(d, 'reason'),
      status: (str(d, 'status', 'ACTIVE') || 'ACTIVE').toUpperCase(),
      dispositionNotes: str(d, 'dispositionNotes'),
      createdBy: str(d, 'createdBy'),
      createdAt: str(d, 'createdAt'),
      resolvedBy: str(d, 'resolvedBy'),
      resolvedAt: str(d, 'resolvedAt'),
    };
  },
};
