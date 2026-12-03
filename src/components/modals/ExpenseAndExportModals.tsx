import React, { useMemo, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Printer,
  Table2,
} from 'lucide-react';
import { resolveDateBounds, usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import {
  DATE_RANGE_LABELS,
  DateRangeFilter,
  DocumentPrintTarget,
  EXPORT_FORMAT_META,
  EXPORT_REPORT_METAS,
  Expense,
  ExportFileFormat,
  ExportReportType,
  ToastType,
  getUserRoleFlags,
} from '../../types/models';
import { FormatUtils } from '../../utils/formatUtils';
import { executeReportExport } from '../../utils/importExport';
import { printLogisticsDocument } from '../../utils/printDocs';
import {
  KasirInput,
  KasirModalDialog,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
} from '../ui/GlassUI';

const PRESET_EXPENSE_CATEGORIES = [
  'Listrik & Air',
  'Plastik & Kemasan',
  'Gaji Karyawan',
  'Transportasi',
  'Perawatan Toko',
  'Lain-lain',
];

export function ExpenseFormModal({ expense }: { expense: Expense | null }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [category, setCategory] = useState(expense?.category || PRESET_EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState(expense ? String(Math.round(expense.amount)) : '');
  const [expenseDate, setExpenseDate] = useState(expense?.expenseDate || FormatUtils.todayApiDate());
  const [description, setDescription] = useState(expense?.description || '');

  const parsedAmount = Number(amount.replace(/[^0-9.]/g, '')) || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await runAction(
      () =>
        posRepository.saveExpense({
          id: expense?.id || '',
          category: category.trim(),
          amount: parsedAmount,
          description: description.trim(),
          expenseDate: expenseDate.trim() || FormatUtils.todayApiDate(),
        }),
      expense ? 'Catatan pengeluaran diperbarui.' : 'Pengeluaran baru berhasil dicatat.'
    );
    if (res) popOverlay();
  };

  return (
    <KasirModalDialog
      title={expense ? 'Edit Pengeluaran' : 'Catat Pengeluaran Toko'}
      subtitle="Biaya operasional harian (OPEX) akan masuk ke laporan laba rugi"
      onDismiss={popOverlay}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className="text-xs font-medium text-[#94A3B8] mb-2">Kategori Cepat</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_EXPENSE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  category === cat
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B] hover:text-[#F3F7FF]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <KasirInput
          label="Kategori Pengeluaran *"
          value={category}
          onChange={setCategory}
          placeholder="Contoh: Listrik & Air"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <KasirInput
            label="Nominal (Rp) *"
            type="number"
            min={1}
            value={amount}
            onChange={setAmount}
            placeholder="0"
            required
          />
          <KasirInput
            label="Tanggal *"
            type="date"
            value={expenseDate}
            onChange={setExpenseDate}
            required
          />
        </div>
        <p className="text-xs font-mono text-[#00FFAA]">
          Terbaca: {FormatUtils.formatRupiah(parsedAmount)}
        </p>

        <KasirTextArea
          label="Keterangan / Detail"
          value={description}
          onChange={setDescription}
          placeholder="Contoh: Pembayaran token listrik bulan ini"
          rows={2}
        />

        <div className="flex items-center justify-end gap-2 pt-2">
          <SecondaryOutlineButton onClick={popOverlay}>Batal</SecondaryOutlineButton>
          <NeonPrimaryButton type="submit" disabled={isSubmitting || parsedAmount <= 0 || !category.trim()}>
            {isSubmitting ? 'Menyimpan...' : 'Simpan Pengeluaran'}
          </NeonPrimaryButton>
        </div>
      </form>
    </KasirModalDialog>
  );
}

export function ExportReportsModal({ initialReportType }: { initialReportType?: ExportReportType }) {
  const {
    user,
    branches,
    activeBranchId,
    selectedBranchFilterId,
    storeSettings,
    reportDateFilter,
    reportCustomFrom,
    reportCustomTo,
    popOverlay,
    showToast,
  } = usePos();

  const { isOwner } = getUserRoleFlags(user);
  const [selectedType, setSelectedType] = useState<ExportReportType>(
    initialReportType || ExportReportType.FINANCIAL
  );
  const [selectedDateFilter, setSelectedDateFilter] = useState<DateRangeFilter>(reportDateFilter);
  const [customFrom, setCustomFrom] = useState(reportCustomFrom || FormatUtils.monthStartApiDate());
  const [customTo, setCustomTo] = useState(reportCustomTo || FormatUtils.todayApiDate());
  const [selectedFormat, setSelectedFormat] = useState<ExportFileFormat>(ExportFileFormat.EXCEL);
  const [isExporting, setIsExporting] = useState(false);

  const selectedMeta = useMemo(
    () => EXPORT_REPORT_METAS.find((m) => m.type === selectedType) || EXPORT_REPORT_METAS[0],
    [selectedType]
  );

  const effectiveFormat = selectedMeta.excelOnly ? ExportFileFormat.EXCEL : selectedFormat;

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const bounds = resolveDateBounds(selectedDateFilter, customFrom, customTo);
      const branchScope = isOwner ? selectedBranchFilterId || 'ALL' : activeBranchId;
      const scopeLabel =
        isOwner && branchScope.toUpperCase() === 'ALL'
          ? 'Semua Cabang (Konsolidasi)'
          : branches.find((b) => b.id === branchScope)?.name || storeSettings.storeName;

      const [
        summary,
        transactions,
        products,
        stockLogs,
        expenses,
        shifts,
        suppliers,
        supplierInvoices,
        supplierDebtPayments,
        supplierReturns,
        branchConsolidated,
        purchaseOrders,
        stockTransfers,
        branchReturns,
        databaseTables,
      ] = await Promise.all([
        posRepository.getDashboardSummary({ dateFrom: bounds.from, dateTo: bounds.to, branchFilter: branchScope }),
        posRepository.getTransactions({ dateFrom: bounds.from, dateTo: bounds.to, branchFilter: branchScope }),
        posRepository.getProducts(),
        posRepository.getStockLogs({ dateFrom: bounds.from, dateTo: bounds.to, branchFilter: branchScope }),
        posRepository.getExpenses({ dateFrom: bounds.from, dateTo: bounds.to, branchFilter: branchScope }),
        posRepository.getShifts('', branchScope),
        posRepository.getSuppliers(),
        posRepository.getSupplierInvoices('', bounds.from, bounds.to),
        posRepository.getSupplierDebtPayments(),
        posRepository.getSupplierReturns('', bounds.from, bounds.to),
        posRepository.getBranchConsolidatedReport(bounds.from, bounds.to).catch(() => []),
        posRepository.getPurchaseOrders('', branchScope).catch(() => []),
        posRepository.getStockTransfers('', branchScope).catch(() => []),
        posRepository.getBranchReturns('', branchScope).catch(() => []),
        selectedType === ExportReportType.DATABASE_TABLES
          ? posRepository.fetchAllDatabaseTables()
          : Promise.resolve(undefined),
      ]);

      executeReportExport(
        {
          reportType: selectedType,
          dateFrom: bounds.from,
          dateTo: bounds.to,
          periodLabel: `${FormatUtils.apiDateToDisplay(bounds.from)} - ${FormatUtils.apiDateToDisplay(bounds.to)} (${scopeLabel})`,
          storeSettings,
          transactions,
          products,
          stockLogs,
          expenses,
          shifts,
          suppliers,
          supplierInvoices,
          supplierDebtPayments,
          supplierReturns,
          dashboardSummary: summary,
          branchConsolidated,
          purchaseOrders,
          stockTransfers,
          branchReturns,
          databaseTables,
        },
        effectiveFormat
      );

      showToast(`Laporan "${selectedMeta.title}" berhasil diunduh.`, ToastType.SUCCESS);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat file export.', ToastType.ERROR);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <KasirModalDialog
      title="Export & Download Laporan"
      subtitle="Pilih jenis laporan, periode tanggal, dan format file"
      onDismiss={popOverlay}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div>
          <p className="text-xs font-bold text-[#F3F7FF] mb-2">1. Pilih Jenis Laporan</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
            {EXPORT_REPORT_METAS.map((meta) => {
              const active = meta.type === selectedType;
              return (
                <button
                  key={meta.type}
                  type="button"
                  onClick={() => setSelectedType(meta.type)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#00FFAA]/12 border-[#00FFAA]/60 text-[#F3F7FF]'
                      : 'bg-[#101622] border-[#1E293B] text-[#94A3B8] hover:text-[#F3F7FF]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#F3F7FF]">{meta.title}</span>
                    {active && <Check className="w-4 h-4 text-[#00FFAA] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1 line-clamp-2">{meta.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        {selectedMeta.usesDateRange && (
          <div>
            <p className="text-xs font-bold text-[#F3F7FF] mb-2">2. Periode Data</p>
            <div className="flex flex-wrap gap-2">
              {(Object.values(DateRangeFilter) as DateRangeFilter[]).map((df) => (
                <button
                  key={df}
                  type="button"
                  onClick={() => setSelectedDateFilter(df)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    selectedDateFilter === df
                      ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                      : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                  }`}
                >
                  {DATE_RANGE_LABELS[df]}
                </button>
              ))}
            </div>
            {selectedDateFilter === DateRangeFilter.CUSTOM && (
              <div className="grid grid-cols-2 gap-3 mt-2.5">
                <KasirInput label="Dari Tanggal" type="date" value={customFrom} onChange={setCustomFrom} />
                <KasirInput label="Sampai Tanggal" type="date" value={customTo} onChange={setCustomTo} />
              </div>
            )}
          </div>
        )}

        {selectedMeta.excelOnly && (
          <div className="p-3 rounded-xl bg-[#38BDF8]/10 border border-[#38BDF8]/30 flex items-start gap-2.5">
            <Database className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
            <p className="text-xs text-[#E2E8F0]">
              Export database lengkap mencakup 22 sheet koleksi Firestore (branches, products, stock_logs,
              transactions, store_days, purchase_orders, stock_transfers, dc_master_pos, branch_returns, dll)
              dengan header siap analisa Microsoft Excel.
            </p>
          </div>
        )}

        <div>
          <p className="text-xs font-bold text-[#F3F7FF] mb-2">
            {selectedMeta.usesDateRange ? '3. Format File' : '2. Format File'}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(Object.values(ExportFileFormat) as ExportFileFormat[]).map((fmt) => {
              const supported = !selectedMeta.excelOnly || fmt === ExportFileFormat.EXCEL;
              const active = effectiveFormat === fmt;
              const IconComp =
                fmt === ExportFileFormat.EXCEL
                  ? FileSpreadsheet
                  : fmt === ExportFileFormat.PDF
                    ? FileText
                    : fmt === ExportFileFormat.CSV
                      ? Table2
                      : ImageIcon;
              return (
                <button
                  key={fmt}
                  type="button"
                  disabled={!supported || isExporting}
                  onClick={() => setSelectedFormat(fmt)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                      : !supported
                        ? 'bg-[#101622]/40 text-[#64748B]/40 border-[#1E293B]/40 cursor-not-allowed'
                        : 'bg-[#101622] text-[#94A3B8] border-[#1E293B] hover:text-[#F3F7FF]'
                  }`}
                >
                  <IconComp className="w-4 h-4" />
                  <span>{EXPORT_FORMAT_META[fmt].label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
          <NeonPrimaryButton onClick={() => void handleExport()} disabled={isExporting}>
            <Download className="w-4 h-4" />
            {isExporting ? 'Menyiapkan File...' : 'Download File Laporan'}
          </NeonPrimaryButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}

export function DocumentPrintPromptModal({
  heading,
  subtitle,
  targets,
}: {
  heading: string;
  subtitle: string;
  targets: DocumentPrintTarget[];
}) {
  const { popOverlay } = usePos();
  const [paperSize, setPaperSize] = useState<'A4' | '80mm' | '58mm'>('A4');

  const describeTarget = (t: DocumentPrintTarget): string => {
    switch (t.kind) {
      case 'StoreDayDoc':
        return `Laporan EOD / StoreDay ${FormatUtils.apiDateToDisplay(t.storeDay.businessDate)} (${t.storeDay.branchName})`;
      case 'PurchaseOrderDoc':
        return `Purchase Order ${t.po.poNumber} (${t.po.branchName})`;
      case 'StockTransferDoc':
        return `Surat Jalan Transfer ${t.transfer.transferNumber}`;
      case 'DcMasterPoDoc':
        return `PO Master DC ${t.masterPo.masterPoNumber} (${t.masterPo.supplierName})`;
      case 'BranchReturnDoc':
        return `Dokumen Retur ${t.branchReturn.returnNumber} (${t.branchReturn.returnCode})`;
      case 'SupplierInvoiceDoc':
        return `Faktur Pembelian ${t.invoice.invoiceNumber}`;
      case 'SupplierReturnDoc':
        return `Retur Supplier ${t.supplierReturn.returnNumber}`;
    }
  };

  const mapMode = (sz: 'A4' | '80mm' | '58mm'): 'A4' | 'THERMAL_80' | 'THERMAL_58' =>
    sz === 'A4' ? 'A4' : sz === '80mm' ? 'THERMAL_80' : 'THERMAL_58';

  return (
    <KasirModalDialog title={heading} subtitle={subtitle} onDismiss={popOverlay}>
      <div className="space-y-4">
        <div>
          <p className="text-xs font-bold text-[#F3F7FF] mb-2">Ukuran Kertas Cetak Browser</p>
          <div className="grid grid-cols-3 gap-2">
            {(['A4', '80mm', '58mm'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPaperSize(sz)}
                className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  paperSize === sz
                    ? 'bg-[#00FFAA]/15 text-[#00FFAA] border-[#00FFAA]/50'
                    : 'bg-[#101622] text-[#94A3B8] border-[#1E293B]'
                }`}
              >
                {sz === 'A4' ? 'A4 Resmi' : `Termal ${sz}`}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {targets.map((target, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#0B0F19] border border-[#1E293B]"
            >
              <span className="text-xs font-semibold text-[#F3F7FF]">{describeTarget(target)}</span>
              <NeonPrimaryButton onClick={() => printLogisticsDocument(target, mapMode(paperSize))}>
                <Printer className="w-3.5 h-3.5" />
                Cetak
              </NeonPrimaryButton>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
        </div>
      </div>
    </KasirModalDialog>
  );
}
