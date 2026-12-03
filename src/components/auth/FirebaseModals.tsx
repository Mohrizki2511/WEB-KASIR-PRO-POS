import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Copy,
  FileCode2,
  FileText,
  FolderOpen,
  RotateCcw,
  Save,
} from 'lucide-react';
import { parseGoogleServicesJson } from '../../config/firebaseConfig';
import { usePos } from '../../context/PosContext';
import { ToastType } from '../../types/models';
import {
  ADMIN_JSON_TEMPLATE,
  FIRESTORE_RULES_TEMPLATE,
  downloadAppUserGuidePdf,
  downloadFirebaseGuidePdf,
} from '../../utils/printDocs';
import {
  DangerButton,
  KasirInput,
  KasirModalDialog,
  KasirTextArea,
  NeonPrimaryButton,
  SecondaryOutlineButton,
  StatusChip,
} from '../ui/GlassUI';

export function FirebaseConfigModal() {
  const { firebaseConfig, isSubmitting, applyFirebaseConfig, pushOverlay, popOverlay, showToast } = usePos();
  const [projectId, setProjectId] = useState(firebaseConfig.isCustom ? firebaseConfig.projectId : '');
  const [applicationId, setApplicationId] = useState(firebaseConfig.isCustom ? firebaseConfig.applicationId : '');
  const [apiKey, setApiKey] = useState(firebaseConfig.isCustom ? firebaseConfig.apiKey : '');
  const [projectNumber, setProjectNumber] = useState(firebaseConfig.isCustom ? firebaseConfig.projectNumber : '');
  const [storageBucket, setStorageBucket] = useState(firebaseConfig.isCustom ? firebaseConfig.storageBucket : '');
  const [databaseUrl, setDatabaseUrl] = useState(firebaseConfig.isCustom ? firebaseConfig.databaseUrl : '');
  const [packageName, setPackageName] = useState(firebaseConfig.isCustom ? firebaseConfig.packageName : 'com.example');
  const [showPasteJson, setShowPasteJson] = useState(false);
  const [rawJson, setRawJson] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseWarning, setParseWarning] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const applyJsonText = (raw: string) => {
    const res = parseGoogleServicesJson(raw);
    if (!res.ok) {
      setParseError(res.message);
      setParseWarning(null);
      return;
    }
    setProjectId(res.config.projectId);
    setApplicationId(res.config.applicationId);
    setApiKey(res.config.apiKey);
    setProjectNumber(res.config.projectNumber);
    setStorageBucket(res.config.storageBucket);
    setDatabaseUrl(res.config.databaseUrl);
    setPackageName(res.config.packageName);
    setParseError(null);
    setParseWarning(res.warning);
    setShowPasteJson(false);
    showToast(`File google-services.json terbaca (${res.config.projectId}).`, ToastType.SUCCESS);
  };

  const canSave = Boolean(projectId.trim() && applicationId.trim() && apiKey.trim() && !isSubmitting);

  return (
    <KasirModalDialog
      title="Koneksi Firebase"
      subtitle="Hubungkan aplikasi ke project Firebase Anda sendiri dengan mengimpor google-services.json."
      onDismiss={popOverlay}
      footer={
        <>
          {firebaseConfig.isCustom && (
            <DangerButton
              onClick={() => void applyFirebaseConfig(null)}
              disabled={isSubmitting}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </DangerButton>
          )}
          <SecondaryOutlineButton onClick={popOverlay} disabled={isSubmitting}>
            Tutup
          </SecondaryOutlineButton>
          <NeonPrimaryButton
            disabled={!canSave}
            onClick={() =>
              void applyFirebaseConfig({
                projectId: projectId.trim(),
                applicationId: applicationId.trim(),
                apiKey: apiKey.trim(),
                projectNumber: projectNumber.trim(),
                storageBucket: storageBucket.trim(),
                databaseUrl: databaseUrl.trim(),
                packageName: packageName.trim() || 'com.example',
                isCustom: true,
              })
            }
          >
            <Save className="h-4 w-4" />
            Simpan & Hubungkan
          </NeonPrimaryButton>
        </>
      }
    >
      <div
        className={`rounded-xl border p-3.5 ${
          firebaseConfig.isCustom
            ? 'border-[#38BDF8]/40 bg-[#38BDF8]/10'
            : 'border-[#00FFAA]/35 bg-[#00FFAA]/10'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-[#00FFAA]" />
            <span className="text-xs font-bold text-[#F3F6FC]">Project Firebase Aktif</span>
          </div>
          <StatusChip
            label={firebaseConfig.isCustom ? 'Custom Project' : 'Default KasirPro'}
            tone={firebaseConfig.isCustom ? 'blue' : 'green'}
          />
        </div>
        <p className="mt-1 font-mono text-xs text-[#9AA5B8]">
          {firebaseConfig.projectId} • {firebaseConfig.applicationId}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const text = await file.text();
            applyJsonText(text);
          }}
        />
        <SecondaryOutlineButton onClick={() => fileRef.current?.click()}>
          <FolderOpen className="h-3.5 w-3.5 text-[#00FFAA]" />
          Pilih File google-services.json
        </SecondaryOutlineButton>
        <SecondaryOutlineButton onClick={() => setShowPasteJson((v) => !v)}>
          <FileCode2 className="h-3.5 w-3.5 text-[#38BDF8]" />
          {showPasteJson ? 'Tutup Paste JSON' : 'Paste Isi JSON'}
        </SecondaryOutlineButton>
        <SecondaryOutlineButton onClick={() => pushOverlay({ type: 'FirebaseGuideModal' })}>
          <FileText className="h-3.5 w-3.5 text-[#FFB020]" />
          Panduan Setup Firebase
        </SecondaryOutlineButton>
      </div>

      {showPasteJson && (
        <div className="space-y-2 rounded-xl border border-white/15 bg-[#151B26] p-3">
          <KasirTextArea
            label="Tempel isi google-services.json"
            value={rawJson}
            onChange={setRawJson}
            placeholder='{ "project_info": { "project_id": "..." }, "client": [...] }'
            rows={5}
          />
          <NeonPrimaryButton onClick={() => applyJsonText(rawJson)} className="w-full py-2 text-xs">
            Parse JSON Sekarang
          </NeonPrimaryButton>
        </div>
      )}

      {parseError && (
        <div className="rounded-xl border border-[#FF4D6D]/45 bg-[#FF4D6D]/15 p-3 text-xs text-[#FF4D6D]">
          {parseError}
        </div>
      )}
      {parseWarning && (
        <div className="rounded-xl border border-[#FFB020]/45 bg-[#FFB020]/15 p-3 text-xs text-[#FFB020]">
          {parseWarning}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <KasirInput label="Project ID *" value={projectId} onChange={setProjectId} placeholder="kasirpro-pos-xxxx" />
        <KasirInput label="Application ID (mobilesdk_app_id) *" value={applicationId} onChange={setApplicationId} placeholder="1:xxxx:android:xxxx" />
        <KasirInput label="API Key (current_key) *" value={apiKey} onChange={setApiKey} placeholder="AIzaSy..." />
        <KasirInput label="Project Number (Sender ID)" value={projectNumber} onChange={setProjectNumber} placeholder="546453696632" />
        <KasirInput label="Storage Bucket" value={storageBucket} onChange={setStorageBucket} placeholder="project.firebasestorage.app" />
        <KasirInput label="Database URL (Opsional)" value={databaseUrl} onChange={setDatabaseUrl} placeholder="https://..." />
      </div>
    </KasirModalDialog>
  );
}

export function FirebaseGuideModal() {
  const { popOverlay, showToast } = usePos();
  const steps = [
    'Buat project baru di Firebase Console (Spark Plan gratis).',
    'Aktifkan Authentication -> Sign-in method -> Email/Password.',
    'Tambahkan user owner pertama di Authentication: admin@kasirpro.local dengan PIN 6 digit (misal: 123456).',
    'Aktifkan Cloud Firestore Database di region terdekat (asia-southeast2 / asia-southeast1).',
    'Buat dokumen awal koleksi users/admin & store_settings/SET-DEFAULT serta cabang BR-PUSAT.',
    'Pasang Firestore Security Rules siap pakai agar hanya user login yang dapat membaca/menulis data.',
    'Download google-services.json dan muat melalui menu "Koneksi Firebase".',
  ];

  const copyText = async (txt: string, label: string) => {
    await navigator.clipboard.writeText(txt).catch(() => {});
    showToast(`${label} berhasil disalin ke clipboard.`, ToastType.SUCCESS);
  };

  return (
    <KasirModalDialog
      title="Panduan Instalasi Firebase"
      subtitle="Langkah lengkap menyiapkan Authentication & Firestore untuk KasirPro POS."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
          <NeonPrimaryButton onClick={() => downloadFirebaseGuidePdf()}>
            <FileText className="h-4 w-4" />
            Unduh Panduan PDF
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="space-y-2">
        {steps.map((s, idx) => (
          <div key={idx} className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-[#151B26] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#00FFAA]/15 font-mono text-xs font-bold text-[#00FFAA]">
              {idx + 1}
            </span>
            <p className="text-xs text-[#F3F6FC] leading-relaxed">{s}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B0F19] p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#00FFAA]">Template Dokumen users/admin</span>
          <SecondaryOutlineButton onClick={() => void copyText(ADMIN_JSON_TEMPLATE, 'Template users/admin')}>
            <Copy className="h-3.5 w-3.5" /> Salin
          </SecondaryOutlineButton>
        </div>
        <pre className="overflow-x-auto font-mono text-[11px] text-[#9AA5B8]">{ADMIN_JSON_TEMPLATE}</pre>
      </div>

      <div className="space-y-2 rounded-xl border border-white/10 bg-[#0B0F19] p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#38BDF8]">Firestore Security Rules</span>
          <SecondaryOutlineButton onClick={() => void copyText(FIRESTORE_RULES_TEMPLATE, 'Firestore Rules')}>
            <Copy className="h-3.5 w-3.5" /> Salin Rules
          </SecondaryOutlineButton>
        </div>
        <pre className="overflow-x-auto font-mono text-[11px] text-[#9AA5B8]">{FIRESTORE_RULES_TEMPLATE}</pre>
      </div>
    </KasirModalDialog>
  );
}

export function AppUserGuideModal() {
  const { popOverlay } = usePos();
  const sections = [
    {
      num: '1',
      title: 'Peran Web Admin (Owner, Admin DC, Admin Cabang)',
      desc: 'Versi web ini dikhususkan untuk pengawasan admin: manajemen produk, stok cabang, supplier, laporan konsolidasi, SOD/EOD, PKM Auto-PO, dan logistik DC Hub. Modul Kasir POS dinonaktifkan.',
    },
    {
      num: '2',
      title: 'Cluster Harga (Rumus Gross Margin)',
      desc: 'Owner mengatur % Gross Margin pada Klaster Harga lalu menempelkannya ke cabang. Rumus: Harga Jual = HPP / (1 - Margin%).',
    },
    {
      num: '3',
      title: 'Produk, BKL & Parameter PKM-Minor',
      desc: 'Aktifkan BKL untuk barang kirim langsung ke cabang. Atur Minor Order, Min Display, Max Rak, Lead Time & Safety Stock untuk Auto-PO.',
    },
    {
      num: '4',
      title: 'Siklus Harian: SOD -> Shift -> Safe Drop -> EOD',
      desc: 'Mulai hari dengan Start of Day (SOD). Catat Safe Drop saat setoran brankas. Tutup End of Day (EOD) untuk mengunci kas dan generate PO PKM otomatis.',
    },
    {
      num: '5',
      title: 'Hub DC, Transfer Stok & Retur 2 Arah',
      desc: 'Konsolidasi PO cabang ke PO Induk DC, terima faktur, kirim surat jalan transfer IN_TRANSIT, dan kelola retur BTA/BRP/BL/BKE beserta Bad Stock DC.',
    },
  ];

  return (
    <KasirModalDialog
      title="Panduan Penggunaan Aplikasi"
      subtitle="Alur kerja lengkap Web Admin KasirPro POS — Retail & Logistik DC Multi-Cabang."
      onDismiss={popOverlay}
      footer={
        <>
          <SecondaryOutlineButton onClick={popOverlay}>Tutup</SecondaryOutlineButton>
          <NeonPrimaryButton onClick={() => downloadAppUserGuidePdf()}>
            <BookOpen className="h-4 w-4" />
            Unduh Buku Panduan PDF
          </NeonPrimaryButton>
        </>
      }
    >
      <div className="space-y-2.5">
        {sections.map((s) => (
          <div key={s.num} className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#151B26] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#38BDF8]/15 font-mono text-xs font-bold text-[#38BDF8]">
              {s.num}
            </span>
            <div>
              <h4 className="text-xs font-bold text-[#F3F6FC]">{s.title}</h4>
              <p className="mt-0.5 text-xs text-[#9AA5B8] leading-relaxed">{s.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </KasirModalDialog>
  );
}
