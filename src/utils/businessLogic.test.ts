import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBranchStockAndCluster,
  buildAutoPoPreview,
  buildDailyStockMutations,
  buildOpnameLossSummary,
  buildPkmCalculations,
  calculateClusterSellPrice,
  computeSuggestedOrderQty,
  filterShiftsByDate,
} from './businessLogic';
import { BranchStock, PriceCluster, Product, Shift, ShiftDateFilter, StockLog, Supplier, Transaction } from '../types/models';
import { FormatUtils } from './formatUtils';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'PRD-1',
    sku: '8990001',
    name: 'Teh Botol 450ml',
    category: 'Minuman',
    costPrice: 3500,
    sellPrice: 5000,
    stock: 20,
    minStock: 5,
    unit: 'pcs',
    isActive: true,
    additionalUnits: [{ unitName: 'Dus', conversionFactor: 24, sellPrice: 110000, barcode: '8990001D' }],
    wholesaleTiers: [{ minQty: 5, unitPrice: 4600 }],
    masterSellPrice: 5000,
    masterAdditionalUnits: [{ unitName: 'Dus', conversionFactor: 24, sellPrice: 110000, barcode: '8990001D' }],
    masterWholesaleTiers: [{ minQty: 5, unitPrice: 4600 }],
    appliedClusterId: '',
    appliedClusterName: '',
    appliedMarginPercent: 0,
    isBkl: false,
    minorQty: 12,
    displayMinCapacity: 6,
    maxStockCapacity: 100,
    pkmQty: 30,
    inTransitQty: 0,
    leadTimeDays: 2,
    safetyStockDays: 2,
    shelfLifeDays: 180,
    pkmWindowDays: 14,
    minItemOrderQty: 12,
    skipBelowMinor: false,
    avgDailySales: 5,
    reservedQty: 0,
    badStockQty: 0,
    isActiveAtBranch: true,
    ...overrides,
  };
}

test('calculateClusterSellPrice & applyBranchStockAndCluster compute GM pricing, rounding, and scaled units', () => {
  const cluster: PriceCluster = {
    id: 'CL-URBAN',
    name: 'Cluster Kota',
    grossMarginPercent: 30,
    roundingStep: 500,
    description: '',
    isActive: true,
    createdAt: '',
    updatedAt: '',
  };

  // 3500 / (1 - 0.30) = 5000
  assert.equal(calculateClusterSellPrice(cluster, 3500, 4800), 5000);
  // 4200 / (1 - 0.30) = 6000; 4100 / 0.7 = 5857 -> rounded to nearest 500 = 6000
  assert.equal(calculateClusterSellPrice(cluster, 4100, 4800), 6000);

  const bs: BranchStock = {
    id: 'BR-1__PRD-1',
    branchId: 'BR-1',
    branchName: 'Cabang 1',
    productId: 'PRD-1',
    stock: 14,
    minStock: 8,
    displayMinCapacity: 6,
    maxStockCapacity: 90,
    pkmQty: 36,
    inTransitQty: 12,
    leadTimeDays: 2,
    safetyStockDays: 2,
    shelfLifeDays: 180,
    pkmWindowDays: 14,
    minItemOrderQty: 12,
    skipBelowMinor: false,
    avgDailySales: 4,
    pkmUpdatedAt: '',
    reservedQty: 2,
    badStockQty: 1,
    isActiveAtBranch: true,
    updatedAt: '',
  };

  const clusterHigh: PriceCluster = { ...cluster, grossMarginPercent: 50, roundingStep: 100 };
  const resolved = applyBranchStockAndCluster(makeProduct(), 'BR-1', bs, clusterHigh);
  assert.equal(resolved.stock, 14);
  assert.equal(resolved.inTransitQty, 12);
  // 3500 / 0.5 = 7000 (ratio = 1.4 over masterSell 5000)
  assert.equal(resolved.sellPrice, 7000);
  assert.equal(resolved.wholesaleTiers[0].unitPrice, 6400); // 4600 * 1.4 = 6440 -> step 100 -> 6400
  assert.equal(resolved.appliedClusterName, 'Cluster Kota');
});

test('computeSuggestedOrderQty enforces Minor multiples, minItemOrderQty, and skipBelowMinor flag', () => {
  assert.deepEqual(computeSuggestedOrderQty(0, 12, 12, true), {
    suggestedQty: 0,
    isSkipped: false,
    skipReason: '',
  });
  const skipped = computeSuggestedOrderQty(5, 12, 12, true);
  assert.equal(skipped.isSkipped, true);
  assert.equal(skipped.suggestedQty, 0);

  const roundedUp = computeSuggestedOrderQty(13, 12, 12, false);
  assert.equal(roundedUp.isSkipped, false);
  assert.equal(roundedUp.suggestedQty, 24);
});

test('buildPkmCalculations excludes isolated promo spikes and respects shelf-life ceiling', () => {
  const product = makeProduct({
    id: 'PRD-FRESH',
    name: 'Roti Tawar',
    stock: 4,
    minStock: 2,
    displayMinCapacity: 2,
    maxStockCapacity: 50,
    minorQty: 6,
    minItemOrderQty: 6,
    leadTimeDays: 2,
    safetyStockDays: 1,
    shelfLifeDays: 3,
    pkmWindowDays: 10,
  });

  const makeTx = (day: string, qty: number): Transaction => ({
    id: `TX-${day}`,
    branchId: 'BR-1',
    branchName: 'Cabang 1',
    businessDate: day,
    invoiceNumber: `INV-${day}`,
    shiftId: 'SH-1',
    cashierId: 'U-1',
    cashierName: 'Kasir',
    customerId: '',
    customerName: '',
    items: [
      {
        productId: 'PRD-FRESH',
        sku: '8990001',
        productName: 'Roti Tawar',
        unit: 'pcs',
        qty,
        price: 5000,
        costPrice: 3500,
        subtotal: qty * 5000,
        conversionFactor: 1,
        baseQty: qty,
      },
    ],
    subtotal: qty * 5000,
    discountAmount: 0,
    taxAmount: 0,
    grandTotal: qty * 5000,
    paymentMethod: 'TUNAI',
    amountPaid: qty * 5000,
    changeAmount: 0,
    status: 'COMPLETED',
    voidReason: '',
    notes: '',
    createdAt: `${day} 10:00:00`,
    isPendingSync: false,
    redeemDiscountAmount: 0,
  });

  const txs = [
    makeTx('2026-03-01', 4),
    makeTx('2026-03-02', 4),
    makeTx('2026-03-03', 4),
    makeTx('2026-03-04', 4),
    makeTx('2026-03-05', 4),
    makeTx('2026-03-06', 80), // promo spike should be excluded!
  ];

  const calcs = buildPkmCalculations(
    'BR-1',
    [product],
    {},
    txs,
    10,
    '2026-03-07'
  );

  assert.equal(calcs.length, 1);
  assert.equal(calcs[0].excludedSpikeDays, 1);
  // clean sum = 20 over 10 days -> avgDaily = 2 -> expiryCap = 2 * 3 = 6
  assert.equal(calcs[0].avgDailySales, 2);
  assert.equal(calcs[0].recommendedPkmQty, 6);
  assert.equal(calcs[0].needQty, 6);
  assert.equal(calcs[0].suggestedOrderQty, 6);
});

test('buildAutoPoPreview separates eligible vs skipped items and raises supplier minimum warnings', () => {
  const products = [
    makeProduct({ id: 'P-1', name: 'Minyak 1L', costPrice: 14000, minorQty: 12 }),
    makeProduct({ id: 'P-2', name: 'Gula 1Kg', costPrice: 13000, minorQty: 20 }),
  ];
  const suppliers: Supplier[] = [
    {
      id: 'SUP-1',
      name: 'PT Sembako Jaya',
      phone: '0812',
      address: 'Jakarta',
      notes: '',
      productIds: ['P-1'],
      minOrderAmount: 500000,
      minOrderQty: 30,
      leadTimeDays: 2,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
  ];

  const preview = buildAutoPoPreview(
    'BR-1',
    'Cabang Barat',
    products,
    [
      {
        productId: 'P-1',
        sku: '8991',
        productName: 'Minyak 1L',
        unit: 'pcs',
        currentStock: 2,
        inTransitQty: 0,
        minorQty: 12,
        leadTimeDays: 2,
        safetyStockDays: 2,
        displayMinCapacity: 6,
        maxStockCapacity: 100,
        shelfLifeDays: 180,
        windowDays: 14,
        activeSalesDays: 5,
        excludedSpikeDays: 0,
        avgDailySales: 3,
        safetyStockQty: 6,
        rawPkmQty: 12,
        previousPkmQty: 14,
        recommendedPkmQty: 14,
        minItemOrderQty: 12,
        skipBelowMinor: false,
        needQty: 12,
        suggestedOrderQty: 12,
        isSkippedBelowMinor: false,
        skipReason: '',
      },
      {
        productId: 'P-2',
        sku: '8992',
        productName: 'Gula 1Kg',
        unit: 'pcs',
        currentStock: 10,
        inTransitQty: 0,
        minorQty: 20,
        leadTimeDays: 2,
        safetyStockDays: 2,
        displayMinCapacity: 6,
        maxStockCapacity: 100,
        shelfLifeDays: 180,
        windowDays: 14,
        activeSalesDays: 5,
        excludedSpikeDays: 0,
        avgDailySales: 2,
        safetyStockQty: 4,
        rawPkmQty: 8,
        previousPkmQty: 15,
        recommendedPkmQty: 15,
        minItemOrderQty: 1,
        skipBelowMinor: true,
        needQty: 5,
        suggestedOrderQty: 0,
        isSkippedBelowMinor: true,
        skipReason: 'Kebutuhan (5) di bawah kelipatan Minor (20)',
      },
    ],
    suppliers
  );

  assert.equal(preview.eligibleItems.length, 1);
  assert.equal(preview.skippedItems.length, 1);
  assert.equal(preview.totalOrderQty, 12);
  assert.equal(preview.totalEstimatedAmount, 168000);
  assert.equal(preview.supplierMinNoteWarnings.length, 2);
});

test('buildDailyStockMutations & buildOpnameLossSummary reconcile stock movements and variance cost', () => {
  const logs: StockLog[] = [
    {
      id: 'L1',
      branchId: 'BR-1',
      branchName: 'Cabang 1',
      productId: 'P-1',
      productName: 'Teh Botol',
      sku: '8991',
      type: 'IN',
      qtyChange: 20,
      stockBefore: 10,
      stockAfter: 30,
      notes: 'Terima PO',
      createdBy: 'admin',
      createdAt: '2026-03-10 08:00:00',
    },
    {
      id: 'L2',
      branchId: 'BR-1',
      branchName: 'Cabang 1',
      productId: 'P-1',
      productName: 'Teh Botol',
      sku: '8991',
      type: 'SALE',
      qtyChange: -5,
      stockBefore: 30,
      stockAfter: 25,
      notes: 'INV-1',
      createdBy: 'kasir',
      createdAt: '2026-03-10 12:00:00',
    },
    {
      id: 'L3',
      branchId: 'BR-1',
      branchName: 'Cabang 1',
      productId: 'P-1',
      productName: 'Teh Botol',
      sku: '8991',
      type: 'OPNAME',
      qtyChange: -2,
      stockBefore: 25,
      stockAfter: 23,
      notes: 'Hilang rak',
      createdBy: 'admin',
      createdAt: '2026-03-10 21:00:00',
    },
  ];

  const mutations = buildDailyStockMutations(logs, { 'P-1': '8991' });
  assert.equal(mutations.length, 1);
  assert.equal(mutations[0].openingStock, 10);
  assert.equal(mutations[0].inQty, 20);
  assert.equal(mutations[0].saleQty, 5);
  assert.equal(mutations[0].opnameQty, -2);
  assert.equal(mutations[0].closingStock, 23);

  const loss = buildOpnameLossSummary(logs, [makeProduct({ id: 'P-1', sku: '8991', costPrice: 3500, sellPrice: 5000 })]);
  assert.equal(loss.totalRecords, 1);
  assert.equal(loss.totalShortageUnits, 2);
  assert.equal(loss.totalPotentialLossCost, 7000);
  assert.equal(loss.totalPotentialLossRevenue, 10000);
});

test('filterShiftsByDate handles TODAY and CUSTOM ranges properly', () => {
  const today = FormatUtils.todayApiDate();
  const shifts: Shift[] = [
    {
      id: 'S-TODAY',
      branchId: 'BR-1',
      branchName: 'Pusat',
      businessDate: today,
      userId: 'U-1',
      cashierName: 'Ayu',
      status: 'CLOSED',
      openingCash: 200000,
      expectedCash: 500000,
      actualCash: 500000,
      cashDifference: 0,
      totalSales: 300000,
      cashSales: 300000,
      nonCashSales: 0,
      transactionCount: 5,
      openedAt: `${today} 07:00:00`,
      closedAt: `${today} 15:00:00`,
      notes: '',
    },
    {
      id: 'S-OLD',
      branchId: 'BR-1',
      branchName: 'Pusat',
      businessDate: '2025-01-01',
      userId: 'U-2',
      cashierName: 'Budi',
      status: 'CLOSED',
      openingCash: 200000,
      expectedCash: 200000,
      actualCash: 200000,
      cashDifference: 0,
      totalSales: 0,
      cashSales: 0,
      nonCashSales: 0,
      transactionCount: 0,
      openedAt: '2025-01-01 07:00:00',
      closedAt: '2025-01-01 15:00:00',
      notes: '',
    },
  ];

  assert.equal(filterShiftsByDate(shifts, ShiftDateFilter.TODAY, '', '').length, 1);
  assert.equal(filterShiftsByDate(shifts, ShiftDateFilter.CUSTOM, '2025-01-01', '2025-01-02')[0].id, 'S-OLD');
});
