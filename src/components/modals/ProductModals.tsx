import React, { useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import {
  ImportDuplicateMode,
  ImportPreviewResult,
  Product,
  ProductUnitOption,
  ToastType,
  WholesaleTier,
  getUserRoleFlags,
} from '../../types/models';
import { calculateClusterSellPrice } from '../../utils/businessLogic';
import { FormatUtils } from '../../utils/formatUtils';
import {
  downloadImportTemplateXlsx,
  downloadProductCsvTemplate,
  downloadSupplierCsvTemplate,
  parseImportFile,
} from '../../utils/importExport';
import {
  GlassCard,
  KasirInput,
  KasirModalDialog,
  KasirSelect,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function ProductFormModal({ product }: { product: Product | null }) {
  const { user, branches, activeBranchId, priceClusters, isSubmitting, popOverlay, runAction } = usePos();
  const flags = getUserRoleFlags(user);
  const activeBranch = branches.find((b) => b.id === activeBranchId);
  const activeCluster = priceClusters.find((c) => c.id === activeBranch?.clusterId);

  const [sku, setSku] = useState(product?.sku || '');
  const [name, setName] = useState(product?.name || '');
  const [category, setCategory] = useState(product?.category || '');
  const [unit, setUnit] = useState(product?.unit || 'pcs');
  const [costPrice, setCostPrice] = useState(String(product?.costPrice ?? 0));
  const [sellPrice, setSellPrice] = useState(String(product?.masterSellPrice || product?.sellPrice || 0));
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [minStock, setMinStock] = useState(String(product?.minStock ?? 5));
  const [minorQty, setMinorQty] = useState(String(product?.minorQty ?? 1));
  const [isBkl, setIsBkl] = useState(product?.isBkl ?? false);
  const [isActive, setIsActive] = useState(product?.isActive ?? true);

  const [additionalUnits, setAdditionalUnits] = useState<ProductUnitOption[]>(
    product?.masterAdditionalUnits?.length ? product.masterAdditionalUnits : product?.additionalUnits || []
  );
  const [wholesaleTiers, setWholesaleTiers] = useState<WholesaleTier[]>(
    product?.masterWholesaleTiers?.length ? product.masterWholesaleTiers : product?.wholesaleTiers || []
  );

  const numCost = FormatUtils.parseNumber(costPrice);
  const numSell = FormatUtils.parseNumber(sellPrice);
  const clusterPreviewPrice = calculateClusterSellPrice(activeCluster, numCost, numSell);

  return (
    <KasirModalDialog
      title={product ? `Edit Produk • ${product.name}` : 'Tambah Produk Baru'}
      subtitle="Master SKU, satuan bertingkat, harga grosir & jalur BKL/DC."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>
            Batal
          </SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || !name.trim() || numSell <= 0}
            onClick={async () => {
              const res = await runAction(
                () =>
                  posRepository.saveProduct({
                    id: product?.id || '',
                    sku,
                    name,
                    category,
                    costPrice: numCost,
                    sellPrice: numSell,
                    stock: Math.max(0, FormatUtils.parseIntSafe(stock)),
                    minStock: Math.max(0, FormatUtils.parseIntSafe(minStock)),
                    unit,
                    isActive,
                    additionalUnits,
                    wholesaleTiers,
                    isBkl,
                    minorQty: Math.max(1, FormatUtils.parseIntSafe(minorQty) || 1),
                  }),
                product ? 'Produk berhasil diperbarui.' : 'Produk baru berhasil ditambahkan.'
              );
              if (res) popOverlay();
            }}
          >
            Simpan Produk
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <KasirInput label="SKU / Barcode Utama" value={sku} onChange={setSku} placeholder="8990001001" />
        <KasirInput label="Nama Produk *" value={name} onChange={setName} placeholder="Indomie Goreng Original" />
        <KasirInput label="Kategori" value={category} onChange={setCategory} placeholder="Makanan / Minuman" />
        <KasirInput label="Satuan Dasar *" value={unit} onChange={setUnit} placeholder="pcs / botol / pack" />
        <KasirInput label="Harga Modal (HPP) *" type="number" value={costPrice} onChange={setCostPrice} />
        <KasirInput label="Harga Jual Master *" type="number" value={sellPrice} onChange={setSellPrice} />
        <KasirInput label="Stok Cabang Aktif" type="number" value={stock} onChange={setStock} />
        <KasirInput label="Min Stok Alert" type="number" value={minStock} onChange={setMinStock} />
      </div>

      {activeCluster && numCost > 0 && (
        <div className="rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#38BDF8]">
              Simulasi Harga Cluster Cabang ({activeCluster.name} • Margin {activeCluster.grossMarginPercent}%)
            </span>
            <span className="font-mono font-bold text-[#00FFAA]">
              {FormatUtils.formatRupiah(clusterPreviewPrice)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#9AA5B8]">
            Harga jual efektif di cabang ini dihitung otomatis: HPP / (1 - Margin%).
          </p>
        </div>
      )}

      {/* BKL & Minor Logistics */}
      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#F3F6FC]">Pengaturan Jalur Pasok (DC / BKL) & Minor</p>
            <p className="text-[11px] text-[#9AA5B8]">
              {flags.isDcManager
                ? 'Tentukan apakah barang dipasok dari Gudang DC atau BKL langsung supplier.'
                : 'Hanya Owner / Admin DC yang dapat mengubah jalur BKL & Minor.'}
            </p>
          </div>
          <StatusChip label={isBkl ? 'BKL (Supplier Langsung)' : 'Gudang DC'} tone={isBkl ? 'purple' : 'blue'} />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
          <KasirInput
            label="Kelipatan Minor Order"
            type="number"
            min={1}
            value={minorQty}
            onChange={setMinorQty}
            disabled={!flags.isDcManager}
          />
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0F19] px-3 py-2 text-xs text-[#F3F6FC] cursor-pointer">
            <input
              type="checkbox"
              checked={isBkl}
              disabled={!flags.isDcManager}
              onChange={(e) => setIsBkl(e.target.checked)}
              className="accent-[#00FFAA]"
            />
            Aktifkan Jalur BKL
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0F19] px-3 py-2 text-xs text-[#F3F6FC] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="accent-[#00FFAA]"
            />
            Produk Aktif Dijual
          </label>
        </div>
      </div>

      {/* Additional Units */}
      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#F3F6FC]">Satuan Tambahan (Dus / Karton / Pack)</span>
          <SecondaryOutlineButton
            onClick={() =>
              setAdditionalUnits((prev) => [...prev, { unitName: 'Dus', conversionFactor: 12, sellPrice: 0, barcode: '' }])
            }
          >
            <Plus className="h-3.5 w-3.5" /> Tambah Satuan
          </SecondaryOutlineButton>
        </div>
        {additionalUnits.map((u, idx) => (
          <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
            <KasirInput
              label="Nama"
              value={u.unitName}
              onChange={(val) =>
                setAdditionalUnits((prev) => prev.map((x, i) => (i === idx ? { ...x, unitName: val } : x)))
              }
            />
            <KasirInput
              label="Isi (x)"
              type="number"
              value={String(u.conversionFactor)}
              onChange={(val) =>
                setAdditionalUnits((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, conversionFactor: Math.max(2, FormatUtils.parseIntSafe(val) || 2) } : x))
                )
              }
            />
            <KasirInput
              label="Harga Jual"
              type="number"
              value={String(u.sellPrice)}
              onChange={(val) =>
                setAdditionalUnits((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, sellPrice: FormatUtils.parseNumber(val) } : x))
                )
              }
            />
            <KasirInput
              label="Barcode"
              value={u.barcode}
              onChange={(val) =>
                setAdditionalUnits((prev) => prev.map((x, i) => (i === idx ? { ...x, barcode: val } : x)))
              }
            />
            <SecondaryOutlineButton
              onClick={() => setAdditionalUnits((prev) => prev.filter((_, i) => i !== idx))}
              className="h-9"
            >
              <Trash2 className="h-3.5 w-3.5 text-[#FF4D6D]" />
            </SecondaryOutlineButton>
          </div>
        ))}
      </div>

      {/* Wholesale Tiers */}
      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#F3F6FC]">Harga Grosir Bertingkat</span>
          <SecondaryOutlineButton
            onClick={() => setWholesaleTiers((prev) => [...prev, { minQty: 5, unitPrice: numSell }])}
          >
            <Plus className="h-3.5 w-3.5" /> Tambah Tier
          </SecondaryOutlineButton>
        </div>
        {wholesaleTiers.map((t, idx) => (
          <div key={idx} className="grid grid-cols-3 gap-2 items-end">
            <KasirInput
              label="Min Qty"
              type="number"
              value={String(t.minQty)}
              onChange={(val) =>
                setWholesaleTiers((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, minQty: Math.max(2, FormatUtils.parseIntSafe(val) || 2) } : x))
                )
              }
            />
            <KasirInput
              label="Harga / Unit"
              type="number"
              value={String(t.unitPrice)}
              onChange={(val) =>
                setWholesaleTiers((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, unitPrice: FormatUtils.parseNumber(val) } : x))
                )
              }
            />
            <SecondaryOutlineButton
              onClick={() => setWholesaleTiers((prev) => prev.filter((_, i) => i !== idx))}
              className="h-9"
            >
              <Trash2 className="h-3.5 w-3.5 text-[#FF4D6D]" /> Hapus
            </SecondaryOutlineButton>
          </div>
        ))}
      </div>
    </KasirModalDialog>
  );
}

export function AdjustStockModal({ product }: { product: Product }) {
  const { isSubmitting, popOverlay, runAction } = usePos();
  const [type, setType] = useState<'IN' | 'OUT' | 'OPNAME'>('OPNAME');
  const [qty, setQty] = useState(String(product.stock));
  const [notes, setNotes] = useState('');

  const parsedQty = Math.max(0, FormatUtils.parseIntSafe(qty));
  const previewAfter =
    type === 'IN' ? product.stock + parsedQty : type === 'OUT' ? product.stock - parsedQty : parsedQty;

  return (
    <KasirModalDialog
      title={`Penyesuaian & Opname Stok • ${product.name}`}
      subtitle={`Stok tercatat di sistem: ${product.stock} ${product.unit}`}
      onDismiss={popOverlay}
      maxWidth="max-w-lg"
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>
            Batal
          </SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || previewAfter < 0}
            onClick={async () => {
              const res = await runAction(
                () => posRepository.adjustStock({ productId: product.id, type, qty: parsedQty, notes }),
                `Stok ${product.name} berhasil diperbarui (${product.stock} -> ${previewAfter}).`
              );
              if (res) popOverlay();
            }}
          >
            Simpan Mutasi
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: 'OPNAME' as const, label: 'Stok Opname (Set Fisik)' },
          { key: 'IN' as const, label: 'Stok Masuk (+)' },
          { key: 'OUT' as const, label: 'Stok Keluar (-)' },
        ].map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => {
              setType(opt.key);
              setQty(opt.key === 'OPNAME' ? String(product.stock) : '1');
            }}
            className={`rounded-xl border px-2.5 py-2 text-xs font-bold cursor-pointer ${
              type === opt.key
                ? 'border-[#00FFAA] bg-[#00FFAA]/15 text-[#00FFAA]'
                : 'border-white/15 bg-[#151B26] text-[#9AA5B8]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <KasirInput
        label={type === 'OPNAME' ? `Jumlah Stok Fisik Aktual (${product.unit})` : `Jumlah Mutasi (${product.unit})`}
        type="number"
        min={0}
        value={qty}
        onChange={setQty}
      />

      <div className="rounded-xl border border-white/10 bg-[#151B26] p-3 text-xs flex justify-between">
        <span className="text-[#9AA5B8]">Estimasi Stok Akhir</span>
        <span className={`font-mono font-bold ${previewAfter < 0 ? 'text-[#FF4D6D]' : 'text-[#00FFAA]'}`}>
          {product.stock} -&gt; {previewAfter} {product.unit}
        </span>
      </div>

      <KasirTextArea
        label="Catatan Mutasi / Alasan Selisih"
        value={notes}
        onChange={setNotes}
        placeholder="Contoh: Opname rutin rak depan / barang rusak kedaluwarsa"
      />
    </KasirModalDialog>
  );
}

export function ImportCatalogModal() {
  const { products, suppliers, isSubmitting, popOverlay, runAction, showToast } = usePos();
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<ImportDuplicateMode>(ImportDuplicateMode.UPDATE_INFO_ONLY);
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <KasirModalDialog
      title="Impor Katalog Produk & Supplier (Excel/CSV)"
      subtitle="Unggah template .xlsx / .csv untuk membuat atau memperbarui ribuan SKU & relasi supplier sekaligus."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>
            Tutup
          </SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={isSubmitting || !preview || preview.products.length === 0 || preview.errors.length > 0}
            onClick={async () => {
              if (!preview) return;
              const res = await runAction(
                () => posRepository.importProductsAndSuppliers(preview, duplicateMode),
                'Impor katalog berhasil diselesaikan.'
              );
              if (res) popOverlay();
            }}
          >
            <UploadCloud className="h-4 w-4" />
            Proses Impor Sekarang
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="rounded-xl border border-[#00FFAA]/30 bg-[#00FFAA]/10 p-3 space-y-2">
        <p className="text-xs font-bold text-[#00FFAA]">1. Unduh Template Resmi KasirPro</p>
        <div className="flex flex-wrap gap-2">
          <SecondaryOutlineButton onClick={downloadImportTemplateXlsx}>
            <Download className="h-3.5 w-3.5 text-[#00FFAA]" /> Template Excel Multi-Sheet (.xlsx)
          </SecondaryOutlineButton>
          <SecondaryOutlineButton onClick={downloadProductCsvTemplate}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#38BDF8]" /> CSV Produk
          </SecondaryOutlineButton>
          <SecondaryOutlineButton onClick={downloadSupplierCsvTemplate}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#A78BFA]" /> CSV Supplier
          </SecondaryOutlineButton>
        </div>
      </div>

      <div className="space-y-2">
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv,.tsv"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              const res = await parseImportFile(file, products, suppliers);
              setPreview(res);
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal membaca file impor.', ToastType.ERROR);
            }
          }}
        />
        <SecondaryOutlineButton onClick={() => fileRef.current?.click()} className="w-full py-3">
          <UploadCloud className="h-4 w-4 text-[#00FFAA]" />
          Pilih File Excel / CSV untuk Pratinjau
        </SecondaryOutlineButton>
      </div>

      <KasirSelect
        label="Mode Penanganan SKU yang Sudah Ada"
        value={duplicateMode}
        onChange={(v) => setDuplicateMode(v as ImportDuplicateMode)}
        options={[
          { value: ImportDuplicateMode.UPDATE_INFO_ONLY, label: 'Perbarui Info & Harga (Pertahankan Stok Sistem)' },
          { value: ImportDuplicateMode.UPDATE_WITH_STOCK, label: 'Perbarui Info, Harga & Timpa Stok Awal' },
          { value: ImportDuplicateMode.SKIP_EXISTING, label: 'Lewati SKU Lama (Hanya Tambah Baru)' },
        ]}
      />

      {preview && (
        <GlassCard className="space-y-2">
          <p className="text-xs font-bold text-[#F3F6FC]">{preview.sourceSummary}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center font-mono text-xs">
            <div className="rounded-lg bg-[#0B0F19] p-2">
              <p className="text-[#00FFAA] font-bold">{preview.newProductCount}</p>
              <p className="font-sans text-[10px] text-[#9AA5B8]">Produk Baru</p>
            </div>
            <div className="rounded-lg bg-[#0B0F19] p-2">
              <p className="text-[#38BDF8] font-bold">{preview.existingProductCount}</p>
              <p className="font-sans text-[10px] text-[#9AA5B8]">Update Produk</p>
            </div>
            <div className="rounded-lg bg-[#0B0F19] p-2">
              <p className="text-[#A78BFA] font-bold">{preview.newSupplierCount + preview.existingSupplierCount}</p>
              <p className="font-sans text-[10px] text-[#9AA5B8]">Supplier</p>
            </div>
            <div className="rounded-lg bg-[#0B0F19] p-2">
              <p className="text-[#FFB020] font-bold">{preview.mappedRelationCount}</p>
              <p className="font-sans text-[10px] text-[#9AA5B8]">Relasi SKU</p>
            </div>
          </div>
          {preview.errors.length > 0 && (
            <div className="rounded-xl border border-[#FF4D6D]/45 bg-[#FF4D6D]/15 p-2.5 text-xs text-[#FF4D6D] space-y-1">
              {preview.errors.slice(0, 5).map((err, i) => (
                <p key={i}>• {err}</p>
              ))}
            </div>
          )}
        </GlassCard>
      )}
    </KasirModalDialog>
  );
}
