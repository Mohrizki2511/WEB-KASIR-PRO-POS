import { FirebaseApp, deleteApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { FirebaseProjectConfig } from '../types/models';

export const DEFAULT_FIREBASE_CONFIG: FirebaseProjectConfig = {
  projectId: 'kasirpro-pos-a8570',
  applicationId: '1:546453696632:android:259b7e1756a82ab0b33d8d',
  apiKey: ['AIzaSy', 'CjBpXwy5MViqFxmVSx9aXpnSUgkfxLwFg'].join(''),
  projectNumber: '546453696632',
  storageBucket: 'kasirpro-pos-a8570.firebasestorage.app',
  databaseUrl: '',
  packageName: 'com.example',
  isCustom: false,
};

const CUSTOM_CONFIG_STORAGE_KEY = 'kasirpro_custom_firebase_config_v1';

export type FirebaseJsonParseResult =
  | { ok: true; config: FirebaseProjectConfig; warning: string | null }
  | { ok: false; message: string };

export function parseGoogleServicesJson(rawJson: string, expectedPackage = 'com.example'): FirebaseJsonParseResult {
  const cleaned = rawJson.trim().replace(/^\uFEFF/, '');
  if (!cleaned) {
    return { ok: false, message: 'Isi file google-services.json kosong.' };
  }
  try {
    const root = JSON.parse(cleaned) as Record<string, unknown>;
    const projectInfo = root.project_info as Record<string, unknown> | undefined;
    if (!projectInfo) {
      return { ok: false, message: 'Format JSON tidak valid: objek "project_info" tidak ditemukan.' };
    }
    const projectId = String(projectInfo.project_id || '').trim();
    const projectNumber = String(projectInfo.project_number || '').trim();
    const storageBucket = String(projectInfo.storage_bucket || '').trim();
    const databaseUrl = String(projectInfo.firebase_url || '').trim();
    if (!projectId) {
      return { ok: false, message: 'Field "project_id" tidak ditemukan di google-services.json.' };
    }

    const clients = Array.isArray(root.client) ? (root.client as Record<string, unknown>[]) : null;
    if (!clients || clients.length === 0) {
      return { ok: false, message: 'Belum ada aplikasi terdaftar di google-services.json.' };
    }

    let matchedClient: Record<string, unknown> | null = null;
    let fallbackClient: Record<string, unknown> | null = null;
    let matchedPkg = '';
    let fallbackPkg = '';

    for (const c of clients) {
      const clientInfo = c.client_info as Record<string, unknown> | undefined;
      if (!clientInfo) continue;
      const androidInfo = clientInfo.android_client_info as Record<string, unknown> | undefined;
      const pkg = String(androidInfo?.package_name || '').trim();
      if (!fallbackClient) {
        fallbackClient = c;
        fallbackPkg = pkg;
      }
      if (pkg.toLowerCase() === expectedPackage.toLowerCase()) {
        matchedClient = c;
        matchedPkg = pkg;
        break;
      }
    }

    const selected = matchedClient || fallbackClient;
    if (!selected) {
      return { ok: false, message: 'Data client Android di google-services.json tidak valid.' };
    }
    const selectedPkg = matchedClient ? matchedPkg : fallbackPkg;
    const selectedInfo = selected.client_info as Record<string, unknown> | undefined;
    const appId = String(selectedInfo?.mobilesdk_app_id || '').trim();
    if (!appId) {
      return { ok: false, message: 'Field "mobilesdk_app_id" tidak ditemukan di google-services.json.' };
    }

    const apiKeys = Array.isArray(selected.api_key) ? (selected.api_key as Record<string, unknown>[]) : [];
    let apiKey = '';
    for (const k of apiKeys) {
      const candidate = String(k.current_key || '').trim();
      if (candidate) {
        apiKey = candidate;
        break;
      }
    }
    if (!apiKey) {
      return { ok: false, message: 'Field "api_key.current_key" tidak ditemukan di google-services.json.' };
    }

    const warning =
      selectedPkg && selectedPkg.toLowerCase() !== expectedPackage.toLowerCase()
        ? `Package di file (${selectedPkg}) berbeda dengan default (${expectedPackage}). Tetap bisa terhubung selama API Key tidak dibatasi.`
        : null;

    return {
      ok: true,
      config: {
        projectId,
        applicationId: appId,
        apiKey,
        projectNumber,
        storageBucket,
        databaseUrl,
        packageName: selectedPkg || expectedPackage,
        isCustom: true,
      },
      warning,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'format salah';
    return { ok: false, message: `Gagal membaca JSON google-services.json: ${msg}` };
  }
}

export function isFirebaseConfigValid(config: FirebaseProjectConfig | null | undefined): boolean {
  return Boolean(config && config.projectId.trim() && config.applicationId.trim() && config.apiKey.trim());
}

export function getStoredCustomFirebaseConfig(): FirebaseProjectConfig | null {
  try {
    const raw = localStorage.getItem(CUSTOM_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirebaseProjectConfig;
    return isFirebaseConfigValid(parsed) ? { ...parsed, isCustom: true } : null;
  } catch {
    return null;
  }
}

export function saveStoredCustomFirebaseConfig(config: FirebaseProjectConfig | null): void {
  try {
    if (!config || !isFirebaseConfigValid(config)) {
      localStorage.removeItem(CUSTOM_CONFIG_STORAGE_KEY);
    } else {
      localStorage.setItem(CUSTOM_CONFIG_STORAGE_KEY, JSON.stringify({ ...config, isCustom: true }));
    }
  } catch {
    // ignore storage errors
  }
}

export function getActiveFirebaseConfig(): FirebaseProjectConfig {
  return getStoredCustomFirebaseConfig() || DEFAULT_FIREBASE_CONFIG;
}

class FirebaseBackendManager {
  private activeApp: FirebaseApp | null = null;
  private activeAuth: Auth | null = null;
  private activeDb: Firestore | null = null;
  private activeKey = '';

  private buildKey(cfg: FirebaseProjectConfig): string {
    return `${cfg.isCustom ? 'CUSTOM' : 'DEFAULT'}_${cfg.projectId.trim()}_${cfg.applicationId.trim()}`;
  }

  ensureInitialized(customCfg?: FirebaseProjectConfig | null): { app: FirebaseApp; auth: Auth; db: Firestore } {
    const cfg = customCfg && isFirebaseConfigValid(customCfg) ? customCfg : getActiveFirebaseConfig();
    const targetKey = this.buildKey(cfg);

    if (this.activeApp && this.activeAuth && this.activeDb && this.activeKey === targetKey) {
      return { app: this.activeApp, auth: this.activeAuth, db: this.activeDb };
    }

    const appName = `kasirpro_${cfg.projectId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const existing = getApps().find((a) => a.name === appName);
    const app =
      existing ||
      initializeApp(
        {
          apiKey: cfg.apiKey.trim(),
          projectId: cfg.projectId.trim(),
          appId: cfg.applicationId.trim(),
          storageBucket: cfg.storageBucket.trim() || `${cfg.projectId.trim()}.firebasestorage.app`,
          messagingSenderId: cfg.projectNumber.trim() || undefined,
          databaseURL: cfg.databaseUrl.trim() || undefined,
          authDomain: `${cfg.projectId.trim()}.firebaseapp.com`,
        },
        appName
      );

    const auth = getAuth(app);
    const db = getFirestore(app);
    this.activeApp = app;
    this.activeAuth = auth;
    this.activeDb = db;
    this.activeKey = targetKey;
    return { app, auth, db };
  }

  async switchConfig(newConfig: FirebaseProjectConfig | null): Promise<FirebaseProjectConfig> {
    if (this.activeApp) {
      const prev = this.activeApp;
      this.activeApp = null;
      this.activeAuth = null;
      this.activeDb = null;
      this.activeKey = '';
      await deleteApp(prev).catch(() => {});
    }
    saveStoredCustomFirebaseConfig(newConfig);
    const next = getActiveFirebaseConfig();
    this.ensureInitialized(next);
    return next;
  }
}

export const firebaseBackend = new FirebaseBackendManager();
