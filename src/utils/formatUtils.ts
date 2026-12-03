import { StoreSettings, Transaction, isTransactionPointsVisible } from '../types/models';

export const APP_API_VERSION = '1.0.0';
export const VIRTUAL_EMAIL_DOMAIN = 'kasirpro.local';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Get Jakarta (UTC+7) Date components reliably in any browser timezone.
 */
function getJakartaParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const jakartaMs = date.getTime() + 7 * 60 * 60 * 1000;
  const d = new Date(jakartaMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

export const FormatUtils = {
  formatRupiah(amount: number): string {
    const rounded = Math.round(Number.isFinite(amount) ? amount : 0);
    const absVal = Math.abs(rounded);
    const formatted = absVal.toLocaleString('id-ID');
    return rounded < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
  },

  formatNumberId(value: number): string {
    const num = Number.isFinite(value) ? value : 0;
    return num.toLocaleString('id-ID');
  },

  parseNumber(raw: unknown): number {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    if (typeof raw === 'string') {
      let s = raw.trim();
      if (!s) return 0;
      s = s.replace(/Rp/gi, '').replace(/\s+/g, '');
      // Handle Indonesian dot-thousands if there's no comma, or standard decimal
      if (/^\-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
        s = s.replace(/\./g, '').replace(',', '.');
      } else if (/^\-?\d+,\d+$/.test(s)) {
        s = s.replace(',', '.');
      } else {
        s = s.replace(/,/g, '');
      }
      const n = Number(s);
      return Number.isFinite(n) ? n : 0;
    }
    return 0;
  },

  parseIntSafe(raw: unknown): number {
    if (typeof raw === 'number') return Number.isFinite(raw) ? Math.trunc(raw) : 0;
    const n = FormatUtils.parseNumber(raw);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  },

  generateClientId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  },

  nowJakartaTimestamp(): string {
    const p = getJakartaParts(new Date());
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)} ${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;
  },

  todayJakartaBusinessDate(): string {
    const p = getJakartaParts(new Date());
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
  },

  todayDateKey(): string {
    const p = getJakartaParts(new Date());
    return `${p.year}${pad2(p.month)}${pad2(p.day)}`;
  },

  todayApiDate(): string {
    const p = getJakartaParts(new Date());
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  },

  dateOffsetApiDate(daysAgo: number): string {
    const d = new Date(Date.now() - daysAgo * 86400000);
    const p = getJakartaParts(d);
    return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  },

  monthStartApiDate(): string {
    const p = getJakartaParts(new Date());
    return `${p.year}-${pad2(p.month)}-01`;
  },

  parseFlexibleDate(raw?: string | null): Date | null {
    if (!raw || !raw.trim()) return null;
    const trimmed = raw.trim();

    // YYYY-MM-DD HH:mm:ss (Jakarta UTC+7)
    const ymdHms = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(trimmed);
    if (ymdHms) {
      const [, y, m, d, hh, mm, ss] = ymdHms;
      return new Date(Date.UTC(+y, +m - 1, +d, +hh - 7, +mm, +ss));
    }

    // YYYY-MM-DD
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymd) {
      const [, y, m, d] = ymd;
      return new Date(Date.UTC(+y, +m - 1, +d, -7, 0, 0));
    }

    // DD/MM/YYYY HH:mm
    const dmyHm = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/.exec(trimmed);
    if (dmyHm) {
      const [, d, m, y, hh, mm] = dmyHm;
      return new Date(Date.UTC(+y, +m - 1, +d, +hh - 7, +mm, 0));
    }

    // DD/MM/YYYY
    const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
    if (dmy) {
      const [, d, m, y] = dmy;
      return new Date(Date.UTC(+y, +m - 1, +d, -7, 0, 0));
    }

    // ISO strings
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) return parsed;

    const numeric = Number(trimmed);
    if (Number.isFinite(numeric) && numeric > 0) return new Date(numeric);
    return null;
  },

  toComparableDateKey(raw?: string | null): string {
    if (!raw || !raw.trim()) return '';
    const clean = raw.trim().split(/[ T]/)[0] || '';
    const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean);
    if (dmy) return `${dmy[3]}${dmy[2]}${dmy[1]}`;
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (ymd) return `${ymd[1]}${ymd[2]}${ymd[3]}`;
    if (/^\d{8}$/.test(clean)) return clean;
    const d = FormatUtils.parseFlexibleDate(raw);
    if (!d) return '';
    const p = getJakartaParts(d);
    return `${p.year}${pad2(p.month)}${pad2(p.day)}`;
  },

  normalizeBusinessDate(raw?: string | null): string {
    if (!raw || !raw.trim()) return FormatUtils.todayJakartaBusinessDate();
    const clean = raw.trim().split(/[ T]/)[0] || '';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) return clean;
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
    const d = FormatUtils.parseFlexibleDate(raw);
    if (!d) return FormatUtils.todayJakartaBusinessDate();
    const p = getJakartaParts(d);
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
  },

  formatDateDisplay(raw?: string | null): string {
    const d = FormatUtils.parseFlexibleDate(raw);
    if (!d) return raw && raw.trim() ? raw : '-';
    const p = getJakartaParts(d);
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
  },

  formatDateTimeDisplay(raw?: string | null): string {
    const d = FormatUtils.parseFlexibleDate(raw);
    if (!d) return raw && raw.trim() ? raw : '-';
    const p = getJakartaParts(d);
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year} ${pad2(p.hour)}:${pad2(p.minute)}`;
  },

  formatMillisDisplay(millis: number): string {
    if (!millis) return '-';
    const p = getJakartaParts(new Date(millis));
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year} ${pad2(p.hour)}:${pad2(p.minute)}`;
  },

  apiDateToDisplay(apiDate: string): string {
    return FormatUtils.formatDateDisplay(apiDate);
  },

  toApiDateKey(raw?: string | null): string {
    const d = FormatUtils.parseFlexibleDate(raw);
    if (d) {
      const p = getJakartaParts(d);
      return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
    }
    const trimmed = (raw || '').trim();
    return trimmed.length >= 10 ? trimmed.slice(0, 10) : trimmed;
  },

  parseTimestampMillis(raw?: string | null): number {
    const d = FormatUtils.parseFlexibleDate(raw);
    return d ? d.getTime() : 0;
  },

  buildWhatsAppReceiptText(tx: Transaction, settings: StoreSettings): string {
    const lines: string[] = [];
    lines.push(`*${settings.storeName || 'KasirPro POS'}*`);
    if (settings.storeAddress) lines.push(settings.storeAddress);
    if (settings.storePhone) lines.push(`Telp: ${settings.storePhone}`);
    lines.push('--------------------------------');
    lines.push(`No. Nota : ${tx.invoiceNumber || tx.id}`);
    lines.push(`Tanggal  : ${FormatUtils.formatDateTimeDisplay(tx.createdAt)}`);
    lines.push(`Kasir    : ${tx.cashierName || '-'}`);
    if (tx.customerName) lines.push(`Pelanggan: ${tx.customerName}`);
    if (tx.status.toUpperCase() === 'VOID') {
      lines.push(`Status   : *VOID* (${tx.voidReason})`);
    }
    lines.push('--------------------------------');
    tx.items.forEach((item) => {
      lines.push(item.productName);
      lines.push(`  ${item.qty} x ${FormatUtils.formatRupiah(item.price)} = ${FormatUtils.formatRupiah(item.subtotal)}`);
    });
    lines.push('--------------------------------');
    lines.push(`Subtotal : ${FormatUtils.formatRupiah(tx.subtotal)}`);
    if (tx.discountAmount > 0) lines.push(`Diskon   : -${FormatUtils.formatRupiah(tx.discountAmount)}`);
    if (tx.taxAmount > 0) lines.push(`Pajak    : ${FormatUtils.formatRupiah(tx.taxAmount)}`);
    if (tx.redeemDiscountAmount > 0 || (tx.customerPointsRedeemed ?? 0) > 0) {
      lines.push(`Redeem (${tx.customerPointsRedeemed ?? 0} poin): -${FormatUtils.formatRupiah(tx.redeemDiscountAmount)}`);
    }
    lines.push(`*TOTAL   : ${FormatUtils.formatRupiah(tx.grandTotal)}*`);
    lines.push(`Bayar (${tx.paymentMethod}): ${FormatUtils.formatRupiah(tx.amountPaid)}`);
    lines.push(`Kembali  : ${FormatUtils.formatRupiah(tx.changeAmount)}`);
    if (isTransactionPointsVisible(tx)) {
      lines.push('--------------------------------');
      lines.push(`Jumlah Poin     : ${tx.customerPointsBefore ?? 0} poin`);
      if ((tx.customerPointsRedeemed ?? 0) > 0 || tx.redeemDiscountAmount > 0) {
        lines.push(`Poin Di-redeem  : -${tx.customerPointsRedeemed ?? 0} poin`);
        lines.push(`Potongan Redeem : -${FormatUtils.formatRupiah(tx.redeemDiscountAmount)}`);
      }
      lines.push(`Ketambahan Poin : +${tx.customerPointsEarned ?? 0} poin`);
      lines.push(`Poin Akhir      : ${tx.customerPointsAfter ?? 0} poin`);
    }
    if (tx.notes) lines.push(`Catatan  : ${tx.notes}`);
    lines.push('--------------------------------');
    lines.push(settings.receiptFooter || 'Terima kasih atas kunjungan Anda!');
    return lines.join('\n');
  },
};
