import test from 'node:test';
import assert from 'node:assert/strict';
import { FormatUtils } from './formatUtils';
import { StoreSettings, Transaction } from '../types/models';

test('FormatUtils.formatRupiah handles positive, negative, zero, and rounding', () => {
  assert.equal(FormatUtils.formatRupiah(0), 'Rp 0');
  assert.equal(FormatUtils.formatRupiah(15000), 'Rp 15.000');
  assert.equal(FormatUtils.formatRupiah(-2500.4), '-Rp 2.500');
  assert.equal(FormatUtils.formatRupiah(1234.6), 'Rp 1.235');
});

test('FormatUtils.parseNumber parses Indonesian formatted currency and decimals', () => {
  assert.equal(FormatUtils.parseNumber('Rp 25.500'), 25500);
  assert.equal(FormatUtils.parseNumber('1.250.000,75'), 1250000.75);
  assert.equal(FormatUtils.parseNumber('42,5'), 42.5);
  assert.equal(FormatUtils.parseNumber(''), 0);
  assert.equal(FormatUtils.parseNumber(null), 0);
});

test('FormatUtils parses Jakarta timestamps and normalizes business dates consistently', () => {
  const millis = FormatUtils.parseTimestampMillis('2026-03-15 14:30:00');
  assert.ok(millis > 0);
  assert.equal(FormatUtils.toApiDateKey('15/03/2026 14:30'), '2026-03-15');
  assert.equal(FormatUtils.normalizeBusinessDate('2026-03-15'), '15/03/2026');
  assert.equal(FormatUtils.normalizeBusinessDate('15/03/2026'), '15/03/2026');
  assert.equal(FormatUtils.toComparableDateKey('15/03/2026'), '20260315');
  assert.equal(FormatUtils.formatDateTimeDisplay('2026-03-15 14:30:00'), '15/03/2026 14:30');
});

test('FormatUtils.buildWhatsAppReceiptText formats items, discounts, and loyalty points', () => {
  const tx: Transaction = {
    id: 'TX-1',
    branchId: 'BR-1',
    branchName: 'Cabang Pusat',
    businessDate: '2026-03-15',
    invoiceNumber: 'INV-001',
    shiftId: 'SH-1',
    cashierId: 'U-1',
    cashierName: 'Rina',
    customerId: 'CUST-1',
    customerName: 'Budi Santoso',
    items: [
      {
        productId: 'P-1',
        sku: '899001',
        productName: 'Kopi Susu',
        unit: 'pcs',
        qty: 2,
        price: 15000,
        costPrice: 8000,
        subtotal: 30000,
        conversionFactor: 1,
        baseQty: 2,
      },
    ],
    subtotal: 30000,
    discountAmount: 2000,
    taxAmount: 0,
    grandTotal: 25000,
    paymentMethod: 'QRIS',
    amountPaid: 25000,
    changeAmount: 0,
    status: 'COMPLETED',
    voidReason: '',
    notes: 'Ambil di counter',
    createdAt: '2026-03-15 10:15:00',
    isPendingSync: false,
    customerPointsBefore: 50,
    customerPointsRedeemed: 30,
    redeemDiscountAmount: 3000,
    customerPointsEarned: 2,
    customerPointsAfter: 22,
  };
  const settings: StoreSettings = {
    storeName: 'KasirPro Flagship',
    storeAddress: 'Jl. Merdeka 10',
    storePhone: '021-5551234',
    receiptFooter: 'Sampai jumpa kembali!',
    taxPercent: 0,
    pointsPerAmount: 10000,
    redeemPointValue: 100,
  };

  const text = FormatUtils.buildWhatsAppReceiptText(tx, settings);
  assert.match(text, /\*KasirPro Flagship\*/);
  assert.match(text, /INV-001/);
  assert.match(text, /Kopi Susu/);
  assert.match(text, /Poin Akhir\s+: 22 poin/);
  assert.match(text, /Sampai jumpa kembali!/);
});
