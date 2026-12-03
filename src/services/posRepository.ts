import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import { getApps, initializeApp } from 'firebase/app';
import {
  DocumentData,
  DocumentReference,
  DocumentSnapshot,
  Query,
  QuerySnapshot,
  Transaction as FsTransaction,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  firebaseBackend,
  getActiveFirebaseConfig,
} from '../config/firebaseConfig';
import {
  Branch,
  BranchDayMonitorItem,
  BranchPerformanceItem,
  BranchReturn,
  BranchReturnInputItem,
  BranchReturnItem,
  BranchSkuActivationItem,
  BranchStock,
  Customer,
  DashboardSummary,
  DatabaseTableDump,
  DcBadStockEntry,
  DcMasterPo,
  DcMasterPoItem,
  DcReceiptItemInput,
  EodPreviewSummary,
  Expense,
  FirebaseProjectConfig,
  ImportDuplicateMode,
  ImportPreviewResult,
  PkmCalculationItem,
  PriceCluster,
  Product,
  ProductUnitOption,
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderItemInput,
  SafeDrop,
  Shift,
  SodPrecheckSummary,
  StockLog,
  StockTransfer,
  StockTransferItem,
  StockTransferItemInput,
  StoreDay,
  StoreDayAuditEntry,
  StoreSettings,
  Supplier,
  SupplierDebtPayment,
  SupplierInvoice,
  SupplierInvoiceItem,
  SupplierInvoiceItemInput,
  SupplierReturn,
  SupplierReturnItem,
  SupplierReturnItemInput,
  Transaction,
  User,
  WholesaleTier,
  AutoPoPreviewSummary,
  getUserRoleFlags,
  isStockCapitalCategory,
} from '../types/models';
import {
  applyBranchStockAndCluster,
  buildAutoPoPreview,
  buildPkmCalculations,
} from '../utils/businessLogic';
import { FormatUtils, VIRTUAL_EMAIL_DOMAIN } from '../utils/formatUtils';
import { FirestoreMappers, isSoftDeleted } from './firestoreMappers';
import { PreviewSeedData, createPreviewSeedData } from './previewSeed';

export class ApiError extends Error {
  code: string;
  isNetworkError: boolean;
  constructor(message: string, code = 'ERROR', isNetworkError = false) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.isNetworkError = isNetworkError;
  }
}

export interface LoginResult {
  token: string;
  user: User;
  storeSettings: StoreSettings;
  branches: Branch[];
  activeBranchId: string;
}

export interface CloseEndOfDayResult {
  storeDay: StoreDay;
  queuedOffline: boolean;
  createdAutoPos: PurchaseOrder[];
}

export interface ImportCommitResult {
  productsCreated: number;
  productsUpdated: number;
  productsSkipped: number;
  suppliersCreated: number;
  suppliersUpdated: number;
  relationsLinked: number;
}

const SESSION_USER_KEY = 'kasirpro_session_user_v1';
const SESSION_BRANCH_KEY = 'kasirpro_active_branch_v1';
const SESSION_SETTINGS_KEY = 'kasirpro_store_settings_v1';
const SESSION_BRANCHES_KEY = 'kasirpro_cached_branches_v1';
const SESSION_CLUSTERS_KEY = 'kasirpro_cached_clusters_v1';
const SESSION_CUSTOMERS_KEY = 'kasirpro_cached_customers_v1';

function isPreviewSandbox(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
}

function mapFirebaseError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const anyErr = err as { code?: string; message?: string };
  const code = String(anyErr?.code || '');
  const rawMsg = String(anyErr?.message || 'Terjadi kesalahan pada Firebase.');
  if (code.includes('permission-denied')) {
    return new ApiError(
      'Akses Firestore ditolak. Periksa Firestore Rules atau role akun Anda.',
      'PERMISSION_DENIED',
      false
    );
  }
  if (code.includes('unauthenticated')) {
    return new ApiError('Sesi autentikasi berakhir. Silakan login ulang.', 'AUTH', false);
  }
  if (
    code.includes('unavailable') ||
    code.includes('deadline-exceeded') ||
    code.includes('network-request-failed')
  ) {
    return new ApiError('Koneksi ke server Firebase terganggu.', 'NETWORK', true);
  }
  if (
    code.includes('wrong-password') ||
    code.includes('invalid-credential') ||
    code.includes('user-not-found')
  ) {
    return new ApiError('Username atau PIN salah.', 'AUTH', false);
  }
  if (code.includes('too-many-requests')) {
    return new ApiError(
      'Terlalu banyak percobaan gagal. Coba lagi beberapa saat lagi.',
      'AUTH',
      false
    );
  }
  if (code.includes('email-already-in-use')) {
    return new ApiError('Username sudah terdaftar di Firebase Auth.', 'VALIDATION', false);
  }
  return new ApiError(rawMsg, code || 'ERROR', false);
}

class PosRepository {
  private sandboxData: PreviewSeedData | null = null;
  private cachedBranches: Branch[] = [];
  private cachedClusters: PriceCluster[] = [];
  private cachedCustomers: Customer[] = [];
  private cachedUser: User | null = null;
  private cachedBranchId = '';
  private cachedSettings: StoreSettings = {
    storeName: 'KasirPro POS',
    storeAddress: '',
    storePhone: '',
    receiptFooter: 'Terima kasih atas kunjungan Anda!',
    taxPercent: 0,
    pointsPerAmount: 10000,
    redeemPointValue: 100,
  };

  constructor() {
    this.loadSessionFromStorage();
    if (isPreviewSandbox()) {
      this.initSandboxIfEmpty();
    }
  }

  isSandboxMode(): boolean {
    return isPreviewSandbox();
  }

  private initSandboxIfEmpty(): PreviewSeedData {
    if (!this.sandboxData) {
      this.sandboxData = createPreviewSeedData();
      this.cachedUser = this.sandboxData.user;
      this.cachedBranches = this.sandboxData.branches;
      this.cachedClusters = this.sandboxData.priceClusters;
      this.cachedBranchId = this.sandboxData.branches[0]?.id || 'BR-PUSAT';
      this.cachedSettings = this.sandboxData.storeSettings;
    }
    return this.sandboxData;
  }

  private loadSessionFromStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const rawUser = localStorage.getItem(SESSION_USER_KEY);
      if (rawUser) this.cachedUser = JSON.parse(rawUser) as User;
      const rawBranch = localStorage.getItem(SESSION_BRANCH_KEY);
      if (rawBranch) this.cachedBranchId = rawBranch;
      const rawSettings = localStorage.getItem(SESSION_SETTINGS_KEY);
      if (rawSettings) this.cachedSettings = JSON.parse(rawSettings) as StoreSettings;
      const rawBranches = localStorage.getItem(SESSION_BRANCHES_KEY);
      if (rawBranches) this.cachedBranches = JSON.parse(rawBranches) as Branch[];
      const rawClusters = localStorage.getItem(SESSION_CLUSTERS_KEY);
      if (rawClusters) this.cachedClusters = JSON.parse(rawClusters) as PriceCluster[];
      const rawCust = localStorage.getItem(SESSION_CUSTOMERS_KEY);
      if (rawCust) this.cachedCustomers = JSON.parse(rawCust) as Customer[];
    } catch {
      // ignore corrupted storage
    }
  }

  private saveUserToStorage(user: User | null): void {
    this.cachedUser = user;
    if (typeof window === 'undefined') return;
    try {
      if (user) localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
      else localStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // ignore
    }
  }

  private saveActiveBranchId(branchId: string): void {
    this.cachedBranchId = branchId;
    if (typeof window === 'undefined') return;
    try {
      if (branchId) localStorage.setItem(SESSION_BRANCH_KEY, branchId);
      else localStorage.removeItem(SESSION_BRANCH_KEY);
    } catch {
      // ignore
    }
  }

  private saveSettingsToStorage(settings: StoreSettings): void {
    this.cachedSettings = settings;
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(SESSION_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }

  private saveBranchesToStorage(list: Branch[]): void {
    this.cachedBranches = list;
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(SESSION_BRANCHES_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  private saveClustersToStorage(list: PriceCluster[]): void {
    this.cachedClusters = list;
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(SESSION_CLUSTERS_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  private saveCustomersToStorage(list: Customer[]): void {
    this.cachedCustomers = list;
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(SESSION_CUSTOMERS_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  getCachedSession(): {
    user: User | null;
    activeBranchId: string;
    storeSettings: StoreSettings;
    branches: Branch[];
    clusters: PriceCluster[];
  } {
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      return {
        user: this.cachedUser || seed.user,
        activeBranchId: this.cachedBranchId || seed.branches[0]?.id || 'BR-PUSAT',
        storeSettings: this.cachedSettings || seed.storeSettings,
        branches: this.cachedBranches.length ? this.cachedBranches : seed.branches,
        clusters: this.cachedClusters.length ? this.cachedClusters : seed.priceClusters,
      };
    }
    return {
      user: this.cachedUser,
      activeBranchId: this.cachedBranchId,
      storeSettings: this.cachedSettings,
      branches: this.cachedBranches,
      clusters: this.cachedClusters,
    };
  }

  isLoggedIn(): boolean {
    if (isPreviewSandbox()) return true;
    const { auth } = firebaseBackend.ensureInitialized();
    return Boolean(auth.currentUser && this.cachedUser);
  }

  getActiveConfig(): FirebaseProjectConfig {
    return getActiveFirebaseConfig();
  }

  async switchFirebaseConfig(newConfig: FirebaseProjectConfig | null): Promise<FirebaseProjectConfig> {
    if (isPreviewSandbox()) {
      return newConfig || getActiveFirebaseConfig();
    }
    await this.logout().catch(() => {});
    return firebaseBackend.switchConfig(newConfig);
  }

  private getDb() {
    return firebaseBackend.ensureInitialized().db;
  }

  private getAuthInstance() {
    return firebaseBackend.ensureInitialized().auth;
  }

  private currentUser(): User | null {
    return this.cachedUser;
  }

  private currentUsername(): string {
    return this.cachedUser?.username?.trim() || this.cachedUser?.id || 'admin';
  }

  private isCurrentOwner(): boolean {
    return getUserRoleFlags(this.cachedUser).isOwner;
  }

  private isCurrentDcManager(): boolean {
    return getUserRoleFlags(this.cachedUser).isDcManager;
  }

  private isCurrentAdmin(): boolean {
    return getUserRoleFlags(this.cachedUser).isAdmin;
  }

  private requireOwner(): void {
    if (!this.isCurrentOwner()) {
      throw new ApiError('Fitur ini hanya dapat diakses oleh Owner.', 'FORBIDDEN');
    }
  }

  private requireDcManager(): void {
    if (!this.isCurrentDcManager()) {
      throw new ApiError('Fitur ini hanya dapat diakses oleh Owner atau Admin DC.', 'FORBIDDEN');
    }
  }

  private requireAdmin(): void {
    if (!this.isCurrentAdmin()) {
      throw new ApiError('Hanya Admin, Admin DC, atau Owner yang dapat mengakses fitur ini.', 'FORBIDDEN');
    }
  }

  private activeBranchId(): string {
    return this.cachedBranchId || this.cachedUser?.branchId || '';
  }

  private activeBranch(): Branch | null {
    const bid = this.activeBranchId();
    return this.cachedBranches.find((b) => b.id === bid) || null;
  }

  private activeBranchName(): string {
    return this.activeBranch()?.name || this.cachedUser?.branchName || '';
  }

  private branchStockDocId(branchId: string, productId: string): string {
    const bid = branchId.trim();
    return bid ? `${bid}__${productId.trim()}` : productId.trim();
  }

  private branchCodeTag(branchId: string): string {
    if (!branchId.trim()) return '';
    const b = this.cachedBranches.find((x) => x.id === branchId);
    const raw = (b?.code?.trim() || branchId).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    return raw || branchId.toUpperCase();
  }

  private scopedCounterDocId(prefix: string, branchId: string, dateKey: string): string {
    const tag = this.branchCodeTag(branchId);
    return tag ? `${prefix}_${tag}_${dateKey}` : `${prefix}_${dateKey}`;
  }

  private scopedDocId(prefix: string, branchId: string, dateKey: string, seq: number): string {
    const tag = this.branchCodeTag(branchId);
    const num = String(seq).padStart(4, '0');
    return tag ? `${prefix}-${tag}-${dateKey}-${num}` : `${prefix}-${dateKey}-${num}`;
  }

  private readCounterSeq(snap: DocumentSnapshot | null | undefined): number {
    if (!snap || !snap.exists()) return 0;
    const d = snap.data();
    return Math.max(FormatUtils.parseIntSafe(d?.count), FormatUtils.parseIntSafe(d?.seq));
  }

  private resolveEffectiveBranchFilter(requested?: string): string {
    const own = this.activeBranchId();
    if (!this.isCurrentOwner()) return own;
    const clean = (requested || '').trim();
    if (clean.toUpperCase() === 'ALL') return 'ALL';
    if (clean) return clean;
    return own;
  }

  private resolveLogisticsBranchFilter(requested?: string): string {
    const own = this.activeBranchId();
    if (!this.isCurrentDcManager()) return own;
    const clean = (requested || '').trim();
    if (clean.toUpperCase() === 'ALL') return 'ALL';
    if (clean) return clean;
    return 'ALL';
  }

  private matchesBranchFilter(docBranchId: string, filter: string): boolean {
    if (!filter.trim() || filter.toUpperCase() === 'ALL') return true;
    return docBranchId === filter;
  }

  private matchesDateRange(comparableKey: string, fromKey: string, toKey: string): boolean {
    if (!comparableKey) return true;
    if (fromKey && comparableKey < fromKey) return false;
    if (toKey && comparableKey > toKey) return false;
    return true;
  }

  private generateMasterId(prefix: string): string {
    return `${prefix}-${FormatUtils.todayDateKey()}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  private async getSmartQuery(q: Query<DocumentData>): Promise<QuerySnapshot<DocumentData>> {
    try {
      return await getDocs(q);
    } catch (e) {
      throw mapFirebaseError(e);
    }
  }

  private async getSmartDoc(ref: DocumentReference<DocumentData>): Promise<DocumentSnapshot<DocumentData>> {
    try {
      return await getDoc(ref);
    } catch (e) {
      throw mapFirebaseError(e);
    }
  }

  // ==================== AUTH ====================

  async login(username: string, pin: string): Promise<LoginResult> {
    const cleanUsername = username.trim();
    const cleanPin = pin.trim();
    if (!cleanUsername || cleanPin.length !== 6) {
      throw new ApiError('Masukkan username dan PIN 6 digit.', 'VALIDATION');
    }

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const matched =
        seed.users.find((u) => u.username.toLowerCase() === cleanUsername.toLowerCase()) || seed.user;
      if (matched.role.toLowerCase() === 'kasir') {
        throw new ApiError(
          'Fitur Kasir dinonaktifkan pada versi Web. Hanya Owner, Admin DC, dan Admin Cabang yang dapat login.',
          'FORBIDDEN'
        );
      }
      this.saveUserToStorage(matched);
      const bid = matched.branchId || seed.branches[0]?.id || 'BR-PUSAT';
      this.saveActiveBranchId(bid);
      return {
        token: 'sandbox-token',
        user: matched,
        storeSettings: seed.storeSettings,
        branches: seed.branches,
        activeBranchId: bid,
      };
    }

    const auth = this.getAuthInstance();
    const db = this.getDb();
    const usernameLower = cleanUsername.toLowerCase();
    const virtualEmail = `${usernameLower}@${VIRTUAL_EMAIL_DOMAIN}`;

    try {
      await signInWithEmailAndPassword(auth, virtualEmail, cleanPin);
    } catch (e) {
      throw mapFirebaseError(e);
    }

    let userDoc = await this.getSmartDoc(doc(db, 'users', usernameLower));
    if (!userDoc.exists()) {
      const allSnap = await this.getSmartQuery(
        query(collection(db, 'users'), where('isDeleted', '==', 'FALSE'))
      );
      const found = allSnap.docs.find((d) => {
        const u = FirestoreMappers.str(d.data(), 'username');
        return u.toLowerCase() === usernameLower || d.id.toLowerCase() === usernameLower;
      });
      if (found) userDoc = found;
    }

    if (!userDoc.exists() || isSoftDeleted(userDoc)) {
      await signOut(auth).catch(() => {});
      throw new ApiError(
        `Profil akun "${cleanUsername}" belum terdaftar di Firestore koleksi users.`,
        'AUTH'
      );
    }

    const user = FirestoreMappers.toUser(userDoc);
    if (!user.isActive) {
      await signOut(auth).catch(() => {});
      throw new ApiError('Akun ini berstatus nonaktif. Hubungi admin.', 'AUTH');
    }

    // WEB VERSION POLICY: Kasir login is disabled
    if (user.role.toLowerCase() === 'kasir') {
      await signOut(auth).catch(() => {});
      throw new ApiError(
        'Fitur Kasir dinonaktifkan pada versi Web. Hanya Owner, Admin DC, dan Admin Cabang yang dapat login.',
        'FORBIDDEN'
      );
    }

    const branches = await this.getBranches().catch(() => this.cachedBranches);
    const activeBranches = branches.filter((b) => b.isActive);
    const flags = getUserRoleFlags(user);
    const prevBranchId = this.cachedBranchId;

    let resolvedBranchId = '';
    if (flags.isOwner) {
      resolvedBranchId =
        activeBranches.find((b) => b.id === prevBranchId)?.id ||
        activeBranches.find((b) => b.isHeadOffice)?.id ||
        activeBranches[0]?.id ||
        '';
    } else if (flags.isAdminDc) {
      resolvedBranchId =
        activeBranches.find((b) => b.isHeadOffice)?.id ||
        user.branchId.trim() ||
        activeBranches[0]?.id ||
        '';
    } else {
      const assignedId = user.branchId.trim();
      if (assignedId) {
        const matched = branches.find((b) => b.id === assignedId);
        if (branches.length > 0 && matched && !matched.isActive) {
          await signOut(auth).catch(() => {});
          throw new ApiError(
            `Cabang "${matched.name || assignedId}" sedang nonaktif. Hubungi Owner.`,
            'AUTH'
          );
        }
        resolvedBranchId = assignedId;
      } else {
        resolvedBranchId =
          activeBranches.find((b) => b.isHeadOffice)?.id || activeBranches[0]?.id || '';
      }
    }

    const resolvedBranch = branches.find((b) => b.id === resolvedBranchId);
    const resolvedUser: User =
      resolvedBranch && (!user.branchName || flags.isAdminDc) && !flags.isOwner
        ? { ...user, branchId: resolvedBranch.id, branchName: resolvedBranch.name }
        : user;

    this.saveUserToStorage(resolvedUser);
    this.saveActiveBranchId(resolvedBranchId);
    const settings = await this.getStoreSettings().catch(() => this.cachedSettings);

    return {
      token: auth.currentUser?.uid || '',
      user: resolvedUser,
      storeSettings: settings,
      branches,
      activeBranchId: resolvedBranchId,
    };
  }

  async logout(): Promise<void> {
    if (!isPreviewSandbox()) {
      try {
        await signOut(this.getAuthInstance());
      } catch {
        // ignore
      }
    }
    this.saveUserToStorage(null);
    this.saveActiveBranchId('');
  }

  async changePin(oldPin: string, newPin: string): Promise<boolean> {
    if (isPreviewSandbox()) return true;
    const auth = this.getAuthInstance();
    const db = this.getDb();
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new ApiError('Sesi berakhir, silakan masuk kembali.', 'AUTH');
    }
    try {
      const cred = EmailAuthProvider.credential(fbUser.email, oldPin.trim());
      await reauthenticateWithCredential(fbUser, cred);
      await updatePassword(fbUser, newPin.trim());
    } catch (e) {
      throw mapFirebaseError(e);
    }
    const uname = fbUser.email.split('@')[0]?.toLowerCase() || '';
    if (uname) {
      await updateDoc(doc(db, 'users', uname), {
        updatedAt: FormatUtils.nowJakartaTimestamp(),
      }).catch(() => {});
    }
    return true;
  }

  // ==================== BRANCHES & CLUSTERS ====================

  async getBranches(): Promise<Branch[]> {
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      this.saveBranchesToStorage(seed.branches);
      return seed.branches;
    }
    const db = this.getDb();
    const snap = await this.getSmartQuery(collection(db, 'branches'));
    const list = snap.docs
      .filter((d) => !isSoftDeleted(d))
      .map(FirestoreMappers.toBranch)
      .sort((a, b) => Number(b.isHeadOffice) - Number(a.isHeadOffice) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    this.saveBranchesToStorage(list);
    return list;
  }

  async saveBranch(params: {
    id: string;
    code: string;
    name: string;
    address: string;
    phone: string;
    receiptFooter: string;
    taxPercent: number;
    clusterId?: string;
    isHeadOffice: boolean;
    cashToleranceAmount: number;
    isActive: boolean;
  }): Promise<Branch> {
    this.requireOwner();
    const cleanCode = params.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const cleanName = params.name.trim();
    if (cleanCode.length < 2 || cleanCode.length > 20) {
      throw new ApiError('Kode cabang wajib 2-20 karakter (huruf/angka/strip).', 'VALIDATION');
    }
    if (!cleanName || cleanName.length > 120) {
      throw new ApiError('Nama cabang wajib diisi (maksimal 120 karakter).', 'VALIDATION');
    }
    const now = FormatUtils.nowJakartaTimestamp();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const docId = params.id || `BR-${cleanCode}`;
      const existing = seed.branches.find((b) => b.id === params.id);
      if (params.isHeadOffice) {
        seed.branches = seed.branches.map((b) => (b.id !== docId ? { ...b, isHeadOffice: false } : b));
      }
      const saved: Branch = {
        id: docId,
        code: cleanCode,
        name: cleanName,
        address: params.address.trim(),
        phone: params.phone.trim(),
        receiptFooter: params.receiptFooter.trim() || 'Terima kasih atas kunjungan Anda!',
        taxPercent: Math.max(0, Math.min(100, params.taxPercent)),
        clusterId: (params.clusterId || '').trim(),
        isHeadOffice: params.isHeadOffice,
        cashToleranceAmount: Math.max(0, params.cashToleranceAmount),
        activeBusinessDate: existing?.activeBusinessDate || '',
        isActive: params.isActive,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      seed.branches = [
        ...seed.branches.filter((b) => b.id !== saved.id),
        saved,
      ].sort((a, b) => Number(b.isHeadOffice) - Number(a.isHeadOffice) || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      this.saveBranchesToStorage(seed.branches);
      return saved;
    }

    const db = this.getDb();
    const existingBranches = await this.getBranches();
    const dup = existingBranches.find((b) => b.id !== params.id && b.code.toLowerCase() === cleanCode.toLowerCase());
    if (dup) {
      throw new ApiError(`Kode cabang "${cleanCode}" sudah digunakan oleh "${dup.name}".`, 'VALIDATION');
    }
    const existing = params.id ? existingBranches.find((b) => b.id === params.id) : undefined;
    if (params.id && !existing) throw new ApiError('Cabang tidak ditemukan.', 'VALIDATION');

    const docId = existing?.id || `BR-${cleanCode}`;
    if (params.isHeadOffice) {
      for (const other of existingBranches.filter((b) => b.id !== docId && b.isHeadOffice)) {
        await updateDoc(doc(db, 'branches', other.id), { isHeadOffice: 'FALSE', updatedAt: now }).catch(() => {});
      }
    }

    const saved: Branch = {
      id: docId,
      code: cleanCode,
      name: cleanName,
      address: params.address.trim(),
      phone: params.phone.trim(),
      receiptFooter: params.receiptFooter.trim() || 'Terima kasih atas kunjungan Anda!',
      taxPercent: Math.max(0, Math.min(100, params.taxPercent)),
      clusterId: (params.clusterId || '').trim(),
      isHeadOffice: params.isHeadOffice,
      cashToleranceAmount: Math.max(0, params.cashToleranceAmount),
      activeBusinessDate: existing?.activeBusinessDate || '',
      isActive: params.isActive,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await setDoc(
      doc(db, 'branches', docId),
      {
        id: saved.id,
        code: saved.code,
        name: saved.name,
        address: saved.address,
        phone: saved.phone,
        receiptFooter: saved.receiptFooter,
        taxPercent: saved.taxPercent,
        clusterId: saved.clusterId,
        isHeadOffice: FirestoreMappers.boolToFlag(saved.isHeadOffice),
        cashToleranceAmount: saved.cashToleranceAmount,
        activeBusinessDate: saved.activeBusinessDate,
        isActive: FirestoreMappers.boolToFlag(saved.isActive),
        createdAt: saved.createdAt,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );

    const updatedList = [...existingBranches.filter((b) => b.id !== saved.id), saved].sort(
      (a, b) => Number(b.isHeadOffice) - Number(a.isHeadOffice) || a.name.toLowerCase().localeCompare(b.name.toLowerCase())
    );
    this.saveBranchesToStorage(updatedList);
    if (this.activeBranchId() === saved.id) {
      await this.getStoreSettings().catch(() => {});
    }
    return saved;
  }

  async deleteBranch(id: string): Promise<void> {
    this.requireOwner();
    if (id === this.activeBranchId()) {
      throw new ApiError('Pindahkan cabang aktif ke cabang lain sebelum menghapus cabang ini.', 'VALIDATION');
    }
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      if (seed.branches.length <= 1) throw new ApiError('Minimal harus ada 1 cabang aktif.', 'VALIDATION');
      seed.branches = seed.branches.filter((b) => b.id !== id);
      this.saveBranchesToStorage(seed.branches);
      return;
    }
    const branches = await this.getBranches();
    if (branches.length <= 1) throw new ApiError('Minimal harus ada 1 cabang aktif.', 'VALIDATION');
    const users = await this.getUsers();
    if (users.some((u) => u.isActive && u.branchId === id)) {
      throw new ApiError('Cabang masih memiliki pengguna/kasir aktif. Pindahkan staf terlebih dahulu.', 'VALIDATION');
    }
    const db = this.getDb();
    await updateDoc(doc(db, 'branches', id), {
      isDeleted: 'TRUE',
      isActive: 'FALSE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
    this.saveBranchesToStorage(branches.filter((b) => b.id !== id));
  }

  async switchActiveBranch(branchId: string): Promise<{ branch: Branch; settings: StoreSettings }> {
    this.requireOwner();
    const branches = await this.getBranches().catch(() => this.cachedBranches);
    const target = branches.find((b) => b.id === branchId);
    if (!target) throw new ApiError('Cabang tidak ditemukan.', 'VALIDATION');
    if (!target.isActive) throw new ApiError(`Cabang "${target.name}" berstatus nonaktif.`, 'VALIDATION');
    this.saveActiveBranchId(target.id);
    const settings = await this.getStoreSettings();
    return { branch: target, settings };
  }

  async getPriceClusters(): Promise<PriceCluster[]> {
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      this.saveClustersToStorage(seed.priceClusters);
      return seed.priceClusters;
    }
    const db = this.getDb();
    const snap = await this.getSmartQuery(collection(db, 'price_clusters'));
    const list = snap.docs
      .filter((d) => !isSoftDeleted(d))
      .map(FirestoreMappers.toPriceCluster)
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    this.saveClustersToStorage(list);
    return list;
  }

  async savePriceCluster(params: {
    id: string;
    name: string;
    grossMarginPercent: number;
    roundingStep: number;
    description: string;
    isActive: boolean;
  }): Promise<PriceCluster> {
    this.requireOwner();
    const cleanName = params.name.trim();
    if (!cleanName || cleanName.length > 80) {
      throw new ApiError('Nama klaster harga wajib diisi (maksimal 80 karakter).', 'VALIDATION');
    }
    if (params.grossMarginPercent < 0 || params.grossMarginPercent >= 95) {
      throw new ApiError('Target Gross Margin wajib antara 0% sampai 94,9%.', 'VALIDATION');
    }
    const now = FormatUtils.nowJakartaTimestamp();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const docId = params.id || `CLS-${cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)}-${Math.floor(100 + Math.random() * 900)}`;
      const existing = seed.priceClusters.find((c) => c.id === params.id);
      const saved: PriceCluster = {
        id: docId,
        name: cleanName,
        grossMarginPercent: params.grossMarginPercent,
        roundingStep: Math.max(0, params.roundingStep),
        description: params.description.trim(),
        isActive: params.isActive,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      seed.priceClusters = [...seed.priceClusters.filter((c) => c.id !== saved.id), saved];
      this.saveClustersToStorage(seed.priceClusters);
      return saved;
    }

    const db = this.getDb();
    const clusters = await this.getPriceClusters();
    const dup = clusters.find((c) => c.id !== params.id && c.name.toLowerCase() === cleanName.toLowerCase());
    if (dup) throw new ApiError(`Nama klaster "${cleanName}" sudah ada.`, 'VALIDATION');

    const docId = params.id || `CLS-${cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'CL'}-${Math.floor(100 + Math.random() * 900)}`;
    const existing = params.id ? clusters.find((c) => c.id === params.id) : undefined;
    const saved: PriceCluster = {
      id: docId,
      name: cleanName,
      grossMarginPercent: params.grossMarginPercent,
      roundingStep: Math.max(0, params.roundingStep),
      description: params.description.trim(),
      isActive: params.isActive,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await setDoc(
      doc(db, 'price_clusters', docId),
      {
        id: saved.id,
        name: saved.name,
        grossMarginPercent: saved.grossMarginPercent,
        roundingStep: saved.roundingStep,
        description: saved.description,
        isActive: FirestoreMappers.boolToFlag(saved.isActive),
        createdAt: saved.createdAt,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );
    this.saveClustersToStorage([...clusters.filter((c) => c.id !== saved.id), saved]);
    return saved;
  }

  async deletePriceCluster(id: string): Promise<void> {
    this.requireOwner();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.priceClusters = seed.priceClusters.filter((c) => c.id !== id);
      this.saveClustersToStorage(seed.priceClusters);
      return;
    }
    const branches = await this.getBranches();
    if (branches.some((b) => b.clusterId === id)) {
      throw new ApiError('Klaster masih digunakan oleh cabang aktif. Lepas klaster dari cabang terlebih dahulu.', 'VALIDATION');
    }
    await updateDoc(doc(this.getDb(), 'price_clusters', id), {
      isDeleted: 'TRUE',
      isActive: 'FALSE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
    this.saveClustersToStorage(this.cachedClusters.filter((c) => c.id !== id));
  }

  // ==================== USERS ====================

  async getUsers(): Promise<User[]> {
    this.requireAdmin();
    if (isPreviewSandbox()) {
      return this.initSandboxIfEmpty().users;
    }
    const db = this.getDb();
    const snap = await this.getSmartQuery(collection(db, 'users'));
    const all = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toUser);
    const filtered = this.isCurrentOwner()
      ? all
      : all.filter((u) => !u.branchId || u.branchId === this.activeBranchId());
    return filtered.sort((a, b) => a.username.toLowerCase().localeCompare(b.username.toLowerCase()));
  }

  async saveUser(params: {
    id: string;
    username: string;
    fullName: string;
    pin: string;
    role: string;
    branchId: string;
    isActive: boolean;
  }): Promise<User> {
    this.requireAdmin();
    const cleanUsername = params.username.trim();
    const cleanFullName = params.fullName.trim();
    const cleanPin = params.pin.trim();
    const role = params.role.trim().toLowerCase();
    if (!cleanUsername || !/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanUsername)) {
      throw new ApiError('Username wajib 3-30 karakter (huruf, angka, titik, strip, underscore).', 'VALIDATION');
    }
    if (!cleanFullName) throw new ApiError('Nama lengkap wajib diisi.', 'VALIDATION');
    if (!params.id && !/^\d{6}$/.test(cleanPin)) {
      throw new ApiError('PIN wajib tepat 6 digit angka untuk akun baru.', 'VALIDATION');
    }
    if (params.id && cleanPin && !/^\d{6}$/.test(cleanPin)) {
      throw new ApiError('PIN baru wajib 6 digit angka.', 'VALIDATION');
    }
    if (!['owner', 'admin_dc', 'admin', 'kasir'].includes(role)) {
      throw new ApiError('Role tidak valid.', 'VALIDATION');
    }
    if ((role === 'owner' || role === 'admin_dc') && !this.isCurrentOwner()) {
      throw new ApiError('Hanya Owner yang dapat membuat atau mengubah akun Owner / Admin DC.', 'FORBIDDEN');
    }

    const branches = this.cachedBranches.length ? this.cachedBranches : await this.getBranches();
    const targetBranchId =
      role === 'owner'
        ? ''
        : role === 'admin_dc'
          ? branches.find((b) => b.isHeadOffice)?.id || params.branchId || this.activeBranchId()
          : this.isCurrentOwner()
            ? params.branchId || this.activeBranchId()
            : this.activeBranchId();
    const targetBranchName =
      role === 'owner'
        ? 'Semua Cabang'
        : branches.find((b) => b.id === targetBranchId)?.name || targetBranchId;

    const now = FormatUtils.nowJakartaTimestamp();
    const usernameLower = cleanUsername.toLowerCase();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const uid = params.id || usernameLower;
      const saved: User = {
        id: uid,
        username: cleanUsername,
        fullName: cleanFullName,
        role,
        branchId: targetBranchId,
        branchName: targetBranchName,
        isActive: params.isActive,
      };
      seed.users = [...seed.users.filter((u) => u.id !== saved.id), saved];
      return saved;
    }

    const db = this.getDb();
    if (params.id) {
      const userSnap = await this.getSmartDoc(doc(db, 'users', params.id));
      if (!userSnap.exists() || isSoftDeleted(userSnap)) {
        throw new ApiError('Akun pengguna tidak ditemukan.', 'VALIDATION');
      }
      const existing = FirestoreMappers.toUser(userSnap);
      const isSelf = existing.username.toLowerCase() === this.currentUsername().toLowerCase();
      if (isSelf && !params.isActive) throw new ApiError('Tidak dapat menonaktifkan akun sendiri.', 'VALIDATION');
      if (isSelf && role !== existing.role.toLowerCase()) throw new ApiError('Tidak dapat mengubah role akun sendiri.', 'VALIDATION');

      if (cleanPin) {
        if (isSelf) {
          const cur = this.getAuthInstance().currentUser;
          if (cur) await updatePassword(cur, cleanPin).catch((e) => { throw mapFirebaseError(e); });
        } else {
          throw new ApiError(
            "Perubahan PIN akun lain tidak didukung langsung di aplikasi klien. Gunakan menu 'Ganti PIN Saya' pada akun terkait atau Firebase Console.",
            'VALIDATION'
          );
        }
      }

      await updateDoc(doc(db, 'users', params.id), {
        username: cleanUsername,
        fullName: cleanFullName,
        role,
        branchId: targetBranchId,
        branchName: targetBranchName,
        isActive: FirestoreMappers.boolToFlag(params.isActive),
        updatedAt: now,
      });
      return {
        ...existing,
        username: cleanUsername,
        fullName: cleanFullName,
        role,
        branchId: targetBranchId,
        branchName: targetBranchName,
        isActive: params.isActive,
      };
    }

    // New user via secondary FirebaseApp so active admin remains logged in
    const mainApp = firebaseBackend.ensureInitialized().app;
    const secondaryName = `KasirProSecondaryAuth_${mainApp.name}`;
    const secondaryApp =
      getApps().find((a) => a.name === secondaryName) ||
      initializeApp(mainApp.options, secondaryName);
    const secondaryAuth = getAuth(secondaryApp);
    const virtualEmail = `${usernameLower}@${VIRTUAL_EMAIL_DOMAIN}`;
    try {
      await createUserWithEmailAndPassword(secondaryAuth, virtualEmail, cleanPin);
      await signOut(secondaryAuth);
    } catch (e) {
      throw mapFirebaseError(e);
    }

    const docData = {
      id: usernameLower,
      username: cleanUsername,
      fullName: cleanFullName,
      role,
      branchId: targetBranchId,
      branchName: targetBranchName,
      isActive: FirestoreMappers.boolToFlag(params.isActive),
      createdAt: now,
      updatedAt: now,
      isDeleted: 'FALSE',
    };
    await setDoc(doc(db, 'users', usernameLower), docData);
    return {
      id: usernameLower,
      username: cleanUsername,
      fullName: cleanFullName,
      role,
      branchId: targetBranchId,
      branchName: targetBranchName,
      isActive: params.isActive,
    };
  }

  async deleteUser(id: string): Promise<void> {
    this.requireAdmin();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.users = seed.users.filter((u) => u.id !== id);
      return;
    }
    const db = this.getDb();
    const snap = await this.getSmartDoc(doc(db, 'users', id));
    if (!snap.exists() || isSoftDeleted(snap)) throw new ApiError('Pengguna tidak ditemukan.', 'VALIDATION');
    const target = FirestoreMappers.toUser(snap);
    if (target.username.toLowerCase() === this.currentUsername().toLowerCase()) {
      throw new ApiError('Tidak dapat menghapus akun sendiri.', 'VALIDATION');
    }
    const targetFlags = getUserRoleFlags(target);
    if ((targetFlags.isOwner || targetFlags.isAdminDc) && !this.isCurrentOwner()) {
      throw new ApiError('Hanya Owner yang dapat menghapus akun Owner / Admin DC.', 'FORBIDDEN');
    }
    await updateDoc(doc(db, 'users', id), {
      isDeleted: 'TRUE',
      isActive: 'FALSE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
  }

  // ==================== STORE SETTINGS ====================

  async getStoreSettings(): Promise<StoreSettings> {
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const b = this.activeBranch();
      const merged: StoreSettings = b
        ? {
            ...seed.storeSettings,
            storeName: b.name || seed.storeSettings.storeName,
            storeAddress: b.address || seed.storeSettings.storeAddress,
            storePhone: b.phone || seed.storeSettings.storePhone,
            receiptFooter: b.receiptFooter || seed.storeSettings.receiptFooter,
            taxPercent: b.taxPercent,
          }
        : seed.storeSettings;
      this.saveSettingsToStorage(merged);
      return merged;
    }

    const db = this.getDb();
    let dSnap = await this.getSmartDoc(doc(db, 'store_settings', 'SET-DEFAULT'));
    if (!dSnap.exists() || isSoftDeleted(dSnap)) {
      const qSnap = await this.getSmartQuery(query(collection(db, 'store_settings'), limit(10)));
      const found = qSnap.docs.find((x) => !isSoftDeleted(x));
      if (found) dSnap = found;
    }
    const base = FirestoreMappers.toStoreSettings(dSnap.exists() ? dSnap : null, this.cachedSettings.redeemPointValue);
    const branch = this.activeBranch();
    const merged: StoreSettings = branch
      ? {
          ...base,
          storeName: branch.name || base.storeName,
          storeAddress: branch.address || base.storeAddress,
          storePhone: branch.phone || base.storePhone,
          receiptFooter: branch.receiptFooter || base.receiptFooter,
          taxPercent: branch.taxPercent,
        }
      : base;
    this.saveSettingsToStorage(merged);
    return merged;
  }

  async saveStoreSettings(settings: StoreSettings): Promise<StoreSettings> {
    this.requireAdmin();
    const now = FormatUtils.nowJakartaTimestamp();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.storeSettings = settings;
      const bid = this.activeBranchId();
      seed.branches = seed.branches.map((b) =>
        b.id === bid
          ? {
              ...b,
              name: settings.storeName,
              address: settings.storeAddress,
              phone: settings.storePhone,
              receiptFooter: settings.receiptFooter,
              taxPercent: settings.taxPercent,
              updatedAt: now,
            }
          : b
      );
      this.saveBranchesToStorage(seed.branches);
      this.saveSettingsToStorage(settings);
      return settings;
    }

    const db = this.getDb();
    await setDoc(
      doc(db, 'store_settings', 'SET-DEFAULT'),
      {
        id: 'SET-DEFAULT',
        storeName: settings.storeName,
        storeAddress: settings.storeAddress,
        storePhone: settings.storePhone,
        receiptFooter: settings.receiptFooter,
        taxPercent: settings.taxPercent,
        pointsPerAmount: settings.pointsPerAmount,
        redeemPointValue: settings.redeemPointValue,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );

    const bid = this.activeBranchId();
    if (bid) {
      await updateDoc(doc(db, 'branches', bid), {
        name: settings.storeName,
        address: settings.storeAddress,
        phone: settings.storePhone,
        receiptFooter: settings.receiptFooter,
        taxPercent: settings.taxPercent,
        updatedAt: now,
      }).catch(() => {});
      await this.getBranches().catch(() => {});
    }

    this.saveSettingsToStorage(settings);
    return settings;
  }

  // ==================== PRODUCTS & STOCKS ====================

  private async resolveClusterForBranch(branch: Branch | null): Promise<PriceCluster | null> {
    if (!branch?.clusterId) return null;
    const clusters = this.cachedClusters.length ? this.cachedClusters : await this.getPriceClusters();
    return clusters.find((c) => c.id === branch.clusterId) || null;
  }

  private async resolveBranchStocksMap(branchId: string): Promise<Record<string, BranchStock>> {
    if (!branchId.trim()) return {};
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const map: Record<string, BranchStock> = {};
      seed.products.forEach((p) => {
        map[p.id] = {
          id: this.branchStockDocId(branchId, p.id),
          branchId,
          branchName: this.activeBranchName(),
          productId: p.id,
          stock: p.stock,
          minStock: p.minStock,
          displayMinCapacity: p.displayMinCapacity,
          maxStockCapacity: p.maxStockCapacity,
          pkmQty: p.pkmQty,
          inTransitQty: p.inTransitQty,
          leadTimeDays: p.leadTimeDays,
          safetyStockDays: p.safetyStockDays,
          shelfLifeDays: p.shelfLifeDays,
          pkmWindowDays: p.pkmWindowDays,
          minItemOrderQty: p.minItemOrderQty,
          skipBelowMinor: p.skipBelowMinor,
          avgDailySales: p.avgDailySales,
          pkmUpdatedAt: '',
          reservedQty: p.reservedQty,
          badStockQty: p.badStockQty,
          isActiveAtBranch: p.isActiveAtBranch,
          updatedAt: '',
        };
      });
      return map;
    }
    const db = this.getDb();
    const snap = await this.getSmartQuery(
      query(collection(db, 'branch_stocks'), where('branchId', '==', branchId))
    );
    const map: Record<string, BranchStock> = {};
    snap.docs.forEach((d) => {
      if (!isSoftDeleted(d)) {
        const bs = FirestoreMappers.toBranchStock(d);
        if (bs.productId) map[bs.productId] = bs;
      }
    });
    return map;
  }

  async getProducts(keyword = '', category = ''): Promise<Product[]> {
    const branchId = this.activeBranchId();
    const branch = this.activeBranch();
    const cluster = await this.resolveClusterForBranch(branch).catch(() => null);

    let list: Product[];
    if (isPreviewSandbox()) {
      const bsMap = await this.resolveBranchStocksMap(branchId);
      list = this.initSandboxIfEmpty().products.map((p) =>
        applyBranchStockAndCluster(p, branchId, bsMap[p.id], cluster)
      );
    } else {
      const db = this.getDb();
      const snap = await this.getSmartQuery(collection(db, 'products'));
      const masters = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toProduct);
      const bsMap = await this.resolveBranchStocksMap(branchId);
      list = masters.map((m) => applyBranchStockAndCluster(m, branchId, bsMap[m.id], cluster));
    }

    const kw = keyword.trim().toLowerCase();
    const cat = category.trim().toLowerCase();
    return list
      .filter((p) => {
        if (cat && p.category.toLowerCase() !== cat) return false;
        if (!kw) return true;
        return (
          p.name.toLowerCase().includes(kw) ||
          p.sku.toLowerCase().includes(kw) ||
          p.category.toLowerCase().includes(kw) ||
          p.additionalUnits.some((u) => u.barcode.toLowerCase().includes(kw))
        );
      })
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }

  async saveProduct(params: {
    id: string;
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
    isBkl: boolean;
    minorQty: number;
  }): Promise<Product> {
    this.requireAdmin();
    const cleanName = params.name.trim();
    const cleanSku = params.sku.trim();
    const cleanUnit = params.unit.trim() || 'pcs';
    if (!cleanName) throw new ApiError('Nama produk wajib diisi.', 'VALIDATION');
    if (params.sellPrice <= 0) throw new ApiError('Harga jual harus lebih dari 0.', 'VALIDATION');
    const cleanMinor = Math.max(1, params.minorQty);
    const cleanedUnits = params.additionalUnits
      .filter((u) => u.unitName.trim() && u.conversionFactor >= 2)
      .map((u) => ({
        unitName: u.unitName.trim(),
        conversionFactor: Math.max(2, u.conversionFactor),
        sellPrice: Math.max(0, u.sellPrice),
        barcode: u.barcode.trim(),
      }));
    const cleanedTiers = [...params.wholesaleTiers]
      .filter((t) => t.minQty >= 2 && t.unitPrice > 0)
      .sort((a, b) => a.minQty - b.minQty);

    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();
    const cluster = await this.resolveClusterForBranch(this.activeBranch()).catch(() => null);
    const now = FormatUtils.nowJakartaTimestamp();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const docId = params.id || this.generateMasterId('PRD');
      const existing = seed.products.find((p) => p.id === docId);
      const master: Product = {
        ...(existing || {
          id: docId,
          sku: cleanSku,
          name: cleanName,
          category: params.category.trim(),
          costPrice: params.costPrice,
          sellPrice: params.sellPrice,
          stock: params.stock,
          minStock: params.minStock,
          unit: cleanUnit,
          isActive: params.isActive,
          additionalUnits: cleanedUnits,
          wholesaleTiers: cleanedTiers,
          masterSellPrice: params.sellPrice,
          masterAdditionalUnits: cleanedUnits,
          masterWholesaleTiers: cleanedTiers,
          appliedClusterId: '',
          appliedClusterName: '',
          appliedMarginPercent: 0,
          isBkl: params.isBkl,
          minorQty: cleanMinor,
          displayMinCapacity: 0,
          maxStockCapacity: 0,
          pkmQty: 0,
          inTransitQty: 0,
          leadTimeDays: 2,
          safetyStockDays: 1,
          shelfLifeDays: 0,
          pkmWindowDays: 28,
          minItemOrderQty: 1,
          skipBelowMinor: false,
          avgDailySales: 0,
          reservedQty: 0,
          badStockQty: 0,
          isActiveAtBranch: true,
        }),
        sku: cleanSku,
        name: cleanName,
        category: params.category.trim(),
        costPrice: params.costPrice,
        sellPrice: params.sellPrice,
        stock: params.stock,
        minStock: params.minStock,
        unit: cleanUnit,
        isActive: params.isActive,
        additionalUnits: cleanedUnits,
        wholesaleTiers: cleanedTiers,
        masterSellPrice: params.sellPrice,
        masterAdditionalUnits: cleanedUnits,
        masterWholesaleTiers: cleanedTiers,
        isBkl: this.isCurrentDcManager() ? params.isBkl : existing?.isBkl ?? false,
        minorQty: this.isCurrentDcManager() ? cleanMinor : existing?.minorQty ?? 1,
      };
      seed.products = [...seed.products.filter((p) => p.id !== docId), master];
      const bsMap = await this.resolveBranchStocksMap(branchId);
      return applyBranchStockAndCluster(master, branchId, bsMap[master.id], cluster);
    }

    const db = this.getDb();
    const docId = params.id || this.generateMasterId('PRD');
    const dcAllowed = this.isCurrentDcManager();
    const existingSnap = params.id ? await this.getSmartDoc(doc(db, 'products', params.id)) : null;
    const existingProd = existingSnap && existingSnap.exists() ? FirestoreMappers.toProduct(existingSnap) : null;
    const effectiveBkl = dcAllowed ? params.isBkl : existingProd?.isBkl ?? false;
    const effectiveMinor = dcAllowed ? cleanMinor : existingProd?.minorQty ?? 1;

    await setDoc(
      doc(db, 'products', docId),
      {
        id: docId,
        clientId: existingProd?.clientId || FormatUtils.generateClientId(),
        sku: cleanSku,
        name: cleanName,
        category: params.category.trim(),
        costPrice: params.costPrice,
        sellPrice: params.sellPrice,
        stock: params.stock,
        minStock: params.minStock,
        unit: cleanUnit,
        additionalUnitsJson: FirestoreMappers.encodeAdditionalUnitsToJson(cleanedUnits),
        wholesaleTiersJson: FirestoreMappers.encodeWholesaleTiersToJson(cleanedTiers),
        isBkl: FirestoreMappers.boolToFlag(effectiveBkl),
        minorQty: effectiveMinor,
        isActive: FirestoreMappers.boolToFlag(params.isActive),
        createdAt: (existingSnap?.data()?.createdAt as string) || now,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );

    if (branchId) {
      const bsId = this.branchStockDocId(branchId, docId);
      await setDoc(
        doc(db, 'branch_stocks', bsId),
        {
          id: bsId,
          branchId,
          branchName,
          productId: docId,
          stock: params.stock,
          minStock: params.minStock,
          updatedAt: now,
          isDeleted: 'FALSE',
        },
        { merge: true }
      );
    }

    const all = await this.getProducts();
    return all.find((p) => p.id === docId) || applyBranchStockAndCluster({
      ...(existingProd || {
        id: docId,
        sku: cleanSku,
        name: cleanName,
        category: params.category.trim(),
        costPrice: params.costPrice,
        sellPrice: params.sellPrice,
        stock: params.stock,
        minStock: params.minStock,
        unit: cleanUnit,
        isActive: params.isActive,
        additionalUnits: cleanedUnits,
        wholesaleTiers: cleanedTiers,
        masterSellPrice: params.sellPrice,
        masterAdditionalUnits: cleanedUnits,
        masterWholesaleTiers: cleanedTiers,
        appliedClusterId: '',
        appliedClusterName: '',
        appliedMarginPercent: 0,
        isBkl: effectiveBkl,
        minorQty: effectiveMinor,
        displayMinCapacity: 0,
        maxStockCapacity: 0,
        pkmQty: 0,
        inTransitQty: 0,
        leadTimeDays: 2,
        safetyStockDays: 1,
        shelfLifeDays: 0,
        pkmWindowDays: 28,
        minItemOrderQty: 1,
        skipBelowMinor: false,
        avgDailySales: 0,
        reservedQty: 0,
        badStockQty: 0,
        isActiveAtBranch: true,
      }),
      sellPrice: params.sellPrice,
      stock: params.stock,
    }, branchId, undefined, cluster);
  }

  async deleteProduct(id: string): Promise<void> {
    this.requireAdmin();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.products = seed.products.filter((p) => p.id !== id);
      return;
    }
    await updateDoc(doc(this.getDb(), 'products', id), {
      isDeleted: 'TRUE',
      isActive: 'FALSE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
  }

  async adjustStock(params: {
    productId: string;
    type: 'IN' | 'OUT' | 'OPNAME';
    qty: number;
    notes: string;
  }): Promise<{ product: Product; log: StockLog }> {
    this.requireAdmin();
    if (params.qty < 0) throw new ApiError('Jumlah stok tidak boleh negatif.', 'VALIDATION');
    if ((params.type === 'IN' || params.type === 'OUT') && params.qty === 0) {
      throw new ApiError('Jumlah mutasi harus lebih dari 0.', 'VALIDATION');
    }

    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const cluster = await this.resolveClusterForBranch(this.activeBranch()).catch(() => null);

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const prod = seed.products.find((p) => p.id === params.productId);
      if (!prod) throw new ApiError('Produk tidak ditemukan.', 'VALIDATION');
      const before = prod.stock;
      const after =
        params.type === 'IN' ? before + params.qty : params.type === 'OUT' ? before - params.qty : params.qty;
      if (after < 0) throw new ApiError(`Stok tidak mencukupi (tersedia: ${before}).`, 'VALIDATION');
      const delta = after - before;
      const updated = { ...prod, stock: after };
      seed.products = seed.products.map((p) => (p.id === prod.id ? updated : p));
      const log: StockLog = {
        id: this.scopedDocId('STK', branchId, dateKey, seed.stockLogs.length + 1),
        branchId,
        branchName,
        productId: prod.id,
        productName: prod.name,
        sku: prod.sku,
        type: params.type,
        qtyChange: delta,
        stockBefore: before,
        stockAfter: after,
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
      };
      seed.stockLogs = [log, ...seed.stockLogs];
      const bsMap = await this.resolveBranchStocksMap(branchId);
      return { product: applyBranchStockAndCluster(updated, branchId, bsMap[updated.id], cluster), log };
    }

    const db = this.getDb();
    return runTransaction(db, async (tx: FsTransaction) => {
      const prodRef = doc(db, 'products', params.productId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists() || isSoftDeleted(prodSnap)) {
        throw new ApiError('Produk tidak ditemukan.', 'VALIDATION');
      }
      const masterProd = FirestoreMappers.toProduct(prodSnap);
      const bsId = this.branchStockDocId(branchId, params.productId);
      const bsRef = branchId ? doc(db, 'branch_stocks', bsId) : null;
      const bsSnap = bsRef ? await tx.get(bsRef) : null;
      const existingBs = bsSnap && bsSnap.exists() && !isSoftDeleted(bsSnap) ? FirestoreMappers.toBranchStock(bsSnap) : null;

      const stockBefore = existingBs ? existingBs.stock : branchId ? 0 : masterProd.stock;
      const stockAfter =
        params.type === 'IN' ? stockBefore + params.qty : params.type === 'OUT' ? stockBefore - params.qty : params.qty;
      if (stockAfter < 0) throw new ApiError(`Stok tidak mencukupi (tersedia: ${stockBefore}).`, 'VALIDATION');
      const delta = stockAfter - stockBefore;

      const counterRef = doc(db, '_counters', this.scopedCounterDocId('STK', branchId, dateKey));
      const counterSnap = await tx.get(counterRef);
      const nextSeq = this.readCounterSeq(counterSnap) + 1;
      const logId = this.scopedDocId('STK', branchId, dateKey, nextSeq);

      tx.set(counterRef, { count: nextSeq, seq: nextSeq, updatedAt: now }, { merge: true });
      if (bsRef) {
        tx.set(
          bsRef,
          {
            id: bsId,
            branchId,
            branchName,
            productId: masterProd.id,
            stock: stockAfter,
            minStock: existingBs?.minStock ?? masterProd.minStock,
            updatedAt: now,
            isDeleted: 'FALSE',
          },
          { merge: true }
        );
        tx.update(prodRef, { updatedAt: now });
      } else {
        tx.update(prodRef, { stock: stockAfter, updatedAt: now });
      }

      const logDoc = {
        id: logId,
        clientId: FormatUtils.generateClientId(),
        branchId,
        branchName,
        productId: masterProd.id,
        productName: masterProd.name,
        sku: masterProd.sku,
        type: params.type,
        qtyChange: delta,
        stockBefore,
        stockAfter,
        referenceId: '',
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
        updatedAt: now,
        isDeleted: 'FALSE',
        _dk: dateKey,
      };
      tx.set(doc(db, 'stock_logs', logId), logDoc);

      const updatedBs: BranchStock = {
        ...(existingBs || {
          id: bsId,
          branchId,
          branchName,
          productId: masterProd.id,
          stock: stockAfter,
          minStock: masterProd.minStock,
          displayMinCapacity: 0,
          maxStockCapacity: 0,
          pkmQty: 0,
          inTransitQty: 0,
          leadTimeDays: 2,
          safetyStockDays: 1,
          shelfLifeDays: 0,
          pkmWindowDays: 28,
          minItemOrderQty: 1,
          skipBelowMinor: false,
          avgDailySales: 0,
          pkmUpdatedAt: '',
          reservedQty: 0,
          badStockQty: 0,
          isActiveAtBranch: true,
          updatedAt: now,
        }),
        stock: stockAfter,
        updatedAt: now,
      };
      const log: StockLog = {
        id: logId,
        branchId,
        branchName,
        productId: masterProd.id,
        productName: masterProd.name,
        sku: masterProd.sku,
        type: params.type,
        qtyChange: delta,
        stockBefore,
        stockAfter,
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
      };
      return {
        product: applyBranchStockAndCluster(masterProd, branchId, updatedBs, cluster),
        log,
      };
    });
  }

  async getStockLogs(params: { productId?: string; dateFrom?: string; dateTo?: string; branchFilter?: string } = {}): Promise<StockLog[]> {
    const effBranch = this.resolveEffectiveBranchFilter(params.branchFilter);
    const fromKey = FormatUtils.toComparableDateKey(params.dateFrom);
    const toKey = FormatUtils.toComparableDateKey(params.dateTo);

    let logs: StockLog[];
    if (isPreviewSandbox()) {
      logs = this.initSandboxIfEmpty().stockLogs;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'stock_logs'));
      logs = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toStockLog);
    }

    return logs
      .filter((l) => {
        if (!this.matchesBranchFilter(l.branchId, effBranch)) return false;
        if (params.productId && l.productId !== params.productId) return false;
        const dk = FormatUtils.toComparableDateKey(l.createdAt);
        return this.matchesDateRange(dk, fromKey, toKey);
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  // ==================== CUSTOMERS ====================

  async getCustomers(keyword = ''): Promise<Customer[]> {
    let list: Customer[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().customers;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'customers'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toCustomer);
    }
    this.saveCustomersToStorage(list);
    const kw = keyword.trim().toLowerCase();
    return list
      .filter((c) => !kw || c.name.toLowerCase().includes(kw) || c.phone.toLowerCase().includes(kw) || c.id.toLowerCase().includes(kw))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }

  async saveCustomer(params: { id: string; name: string; phone: string; notes: string; loyaltyPoints: number }): Promise<Customer> {
    this.requireAdmin();
    const cleanName = params.name.trim();
    if (!cleanName) throw new ApiError('Nama pelanggan wajib diisi.', 'VALIDATION');
    const now = FormatUtils.nowJakartaTimestamp();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const cid = params.id || `CST-${String(seed.customers.length + 1).padStart(4, '0')}`;
      const existing = seed.customers.find((c) => c.id === cid);
      const saved: Customer = {
        id: cid,
        name: cleanName,
        phone: params.phone.trim(),
        notes: params.notes.trim(),
        totalSpent: existing?.totalSpent ?? 0,
        loyaltyPoints: Math.max(0, params.loyaltyPoints),
        transactionCount: existing?.transactionCount ?? 0,
        registeredBranchId: existing?.registeredBranchId || this.activeBranchId(),
        registeredBranchName: existing?.registeredBranchName || this.activeBranchName(),
      };
      seed.customers = [...seed.customers.filter((c) => c.id !== cid), saved];
      return saved;
    }

    const db = this.getDb();
    const cid = params.id || this.generateMasterId('CST');
    const existingSnap = params.id ? await this.getSmartDoc(doc(db, 'customers', params.id)) : null;
    const existing = existingSnap && existingSnap.exists() ? FirestoreMappers.toCustomer(existingSnap) : null;
    await setDoc(
      doc(db, 'customers', cid),
      {
        id: cid,
        clientId: existing?.clientId || FormatUtils.generateClientId(),
        name: cleanName,
        phone: params.phone.trim(),
        notes: params.notes.trim(),
        points: Math.max(0, params.loyaltyPoints),
        totalSpent: existing?.totalSpent ?? 0,
        transactionCount: existing?.transactionCount ?? 0,
        registeredBranchId: existing?.registeredBranchId || this.activeBranchId(),
        registeredBranchName: existing?.registeredBranchName || this.activeBranchName(),
        createdAt: (existingSnap?.data()?.createdAt as string) || now,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );
    return {
      id: cid,
      name: cleanName,
      phone: params.phone.trim(),
      notes: params.notes.trim(),
      totalSpent: existing?.totalSpent ?? 0,
      loyaltyPoints: Math.max(0, params.loyaltyPoints),
      transactionCount: existing?.transactionCount ?? 0,
      registeredBranchId: existing?.registeredBranchId || this.activeBranchId(),
      registeredBranchName: existing?.registeredBranchName || this.activeBranchName(),
    };
  }

  async deleteCustomer(id: string): Promise<void> {
    this.requireAdmin();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.customers = seed.customers.filter((c) => c.id !== id);
      return;
    }
    await updateDoc(doc(this.getDb(), 'customers', id), {
      isDeleted: 'TRUE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
  }

  // ==================== SHIFTS (CLOSE & HISTORY ONLY IN WEB) ====================

  async getActiveShift(): Promise<Shift | null> {
    const branchId = this.activeBranchId();
    const shifts = await this.getShifts('', branchId);
    return shifts.find((s) => s.status.toUpperCase() === 'OPEN' && (!branchId || s.branchId === branchId)) || null;
  }

  async getShifts(status = '', branchFilter = ''): Promise<Shift[]> {
    const effBranch = this.resolveEffectiveBranchFilter(branchFilter);
    let list: Shift[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().shifts;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'shifts'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toShift);
    }
    return list
      .filter((s) => {
        if (!this.matchesBranchFilter(s.branchId, effBranch)) return false;
        if (status && s.status.toUpperCase() !== status.toUpperCase()) return false;
        return true;
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.openedAt) - FormatUtils.parseTimestampMillis(a.openedAt));
  }

  async closeShift(shiftId: string, actualCash: number, notes: string): Promise<Shift> {
    this.requireAdmin();
    const now = FormatUtils.nowJakartaTimestamp();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const s = seed.shifts.find((x) => x.id === shiftId);
      if (!s) throw new ApiError('Shift tidak ditemukan.', 'VALIDATION');
      const diff = actualCash - s.expectedCash;
      const closed: Shift = {
        ...s,
        status: 'CLOSED',
        actualCash,
        cashDifference: diff,
        closedAt: now,
        notes: notes.trim() || s.notes,
      };
      seed.shifts = seed.shifts.map((x) => (x.id === shiftId ? closed : x));
      return closed;
    }

    const db = this.getDb();
    const ref = doc(db, 'shifts', shiftId);
    const snap = await this.getSmartDoc(ref);
    if (!snap.exists() || isSoftDeleted(snap)) throw new ApiError('Shift tidak ditemukan.', 'VALIDATION');
    const shift = FirestoreMappers.toShift(snap);
    const diff = actualCash - shift.expectedCash;
    await updateDoc(ref, {
      status: 'CLOSED',
      actualCash,
      cashDifference: diff,
      closedAt: now,
      notes: notes.trim() || shift.notes,
      updatedAt: now,
    });
    return { ...shift, status: 'CLOSED', actualCash, cashDifference: diff, closedAt: now, notes: notes.trim() || shift.notes };
  }

  // ==================== TRANSACTIONS ====================

  async getTransactions(params: {
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    paymentMethod?: string;
    status?: string;
    branchFilter?: string;
  } = {}): Promise<Transaction[]> {
    const effBranch = this.resolveEffectiveBranchFilter(params.branchFilter);
    const fromKey = FormatUtils.toComparableDateKey(params.dateFrom);
    const toKey = FormatUtils.toComparableDateKey(params.dateTo);
    const kw = (params.search || '').trim().toLowerCase();

    let all: Transaction[];
    if (isPreviewSandbox()) {
      all = this.initSandboxIfEmpty().transactions;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'transactions'));
      all = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toTransaction);
    }

    return all
      .filter((t) => {
        if (!this.matchesBranchFilter(t.branchId, effBranch)) return false;
        const dk = FormatUtils.toComparableDateKey(t.businessDate || t.createdAt);
        if (!this.matchesDateRange(dk, fromKey, toKey)) return false;
        if (params.paymentMethod && t.paymentMethod.toUpperCase() !== params.paymentMethod.toUpperCase()) return false;
        if (params.status && t.status.toUpperCase() !== params.status.toUpperCase()) return false;
        if (kw) {
          return (
            t.invoiceNumber.toLowerCase().includes(kw) ||
            t.id.toLowerCase().includes(kw) ||
            t.customerName.toLowerCase().includes(kw) ||
            t.cashierName.toLowerCase().includes(kw)
          );
        }
        return true;
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async voidTransaction(id: string, voidReason: string): Promise<Transaction> {
    this.requireAdmin();
    const cleanReason = voidReason.trim();
    if (!cleanReason) throw new ApiError('Alasan void transaksi wajib diisi.', 'VALIDATION');

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const tx = seed.transactions.find((t) => t.id === id);
      if (!tx) throw new ApiError('Transaksi tidak ditemukan.', 'VALIDATION');
      if (tx.status.toUpperCase() === 'VOID') throw new ApiError('Transaksi sudah di-void sebelumnya.', 'VALIDATION');
      tx.items.forEach((item) => {
        const p = seed.products.find((pr) => pr.id === item.productId);
        if (p) {
          const restore = item.baseQty > 0 ? item.baseQty : item.qty * Math.max(1, item.conversionFactor);
          const before = p.stock;
          p.stock += restore;
          seed.stockLogs.unshift({
            id: `STK-VOID-${Date.now()}`,
            branchId: tx.branchId,
            branchName: tx.branchName,
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            type: 'VOID',
            qtyChange: restore,
            stockBefore: before,
            stockAfter: p.stock,
            notes: `Void transaksi ${tx.id}: ${cleanReason}`,
            createdBy: this.currentUsername(),
            createdAt: FormatUtils.nowJakartaTimestamp(),
          });
        }
      });
      const updated = { ...tx, status: 'VOID', voidReason: cleanReason };
      seed.transactions = seed.transactions.map((t) => (t.id === id ? updated : t));
      return updated;
    }

    const db = this.getDb();
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const isOwner = this.isCurrentOwner();

    return runTransaction(db, async (tx: FsTransaction) => {
      const trxRef = doc(db, 'transactions', id);
      const trxSnap = await tx.get(trxRef);
      if (!trxSnap.exists() || isSoftDeleted(trxSnap)) {
        throw new ApiError('Transaksi tidak ditemukan.', 'VALIDATION');
      }
      const parsed = FirestoreMappers.toTransaction(trxSnap);
      if (parsed.status.toUpperCase() === 'VOID') {
        throw new ApiError('Transaksi sudah berstatus VOID.', 'VALIDATION');
      }

      const targetBranchId = parsed.branchId;
      const targetBranchName = parsed.branchName;
      const bizApiDate = FormatUtils.toApiDateKey(parsed.businessDate || parsed.createdAt);

      if (targetBranchId && bizApiDate) {
        const sdSnap = await tx.get(doc(db, 'store_days', `DAY-${this.branchCodeTag(targetBranchId) || targetBranchId}-${bizApiDate.replace(/-/g, '')}`));
        if (sdSnap.exists() && !isSoftDeleted(sdSnap)) {
          const sd = FirestoreMappers.toStoreDay(sdSnap);
          if (sd.isLocked && !isOwner) {
            throw new ApiError(
              `Hari bisnis ${FormatUtils.apiDateToDisplay(bizApiDate)} sudah dikunci EOD. Hanya Owner yang dapat membatalkan transaksi ini.`,
              'EOD_LOCKED'
            );
          }
        }
      }

      const stkCounterRef = doc(db, '_counters', this.scopedCounterDocId('STK', targetBranchId, dateKey));
      const stkCounterSnap = await tx.get(stkCounterRef);
      let seq = this.readCounterSeq(stkCounterSnap);

      for (const item of parsed.items) {
        const restoreQty = item.baseQty > 0 ? item.baseQty : item.qty * Math.max(1, item.conversionFactor);
        if (restoreQty <= 0) continue;
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists() || isSoftDeleted(prodSnap)) continue;
        const masterProd = FirestoreMappers.toProduct(prodSnap);
        const bsId = this.branchStockDocId(targetBranchId, item.productId);
        const bsRef = targetBranchId ? doc(db, 'branch_stocks', bsId) : null;
        const bsSnap = bsRef ? await tx.get(bsRef) : null;
        const bs = bsSnap && bsSnap.exists() && !isSoftDeleted(bsSnap) ? FirestoreMappers.toBranchStock(bsSnap) : null;

        const before = targetBranchId ? bs?.stock ?? 0 : masterProd.stock;
        const after = before + restoreQty;
        seq++;
        const stkId = this.scopedDocId('STK', targetBranchId, dateKey, seq);

        if (bsRef) {
          tx.set(bsRef, { id: bsId, branchId: targetBranchId, branchName: targetBranchName, productId: masterProd.id, stock: after, updatedAt: now, isDeleted: 'FALSE' }, { merge: true });
        } else {
          tx.update(prodRef, { stock: after, updatedAt: now });
        }

        tx.set(doc(db, 'stock_logs', stkId), {
          id: stkId,
          clientId: '',
          branchId: targetBranchId,
          branchName: targetBranchName,
          productId: masterProd.id,
          productName: masterProd.name,
          sku: masterProd.sku,
          type: 'VOID',
          qtyChange: restoreQty,
          stockBefore: before,
          stockAfter: after,
          referenceId: parsed.id,
          notes: `Void transaksi ${parsed.id}: ${cleanReason}`,
          createdBy: actor,
          createdAt: now,
          updatedAt: now,
          isDeleted: 'FALSE',
          _dk: dateKey,
        });
      }

      tx.set(stkCounterRef, { count: seq, seq, updatedAt: now }, { merge: true });

      if (parsed.customerId) {
        const custRef = doc(db, 'customers', parsed.customerId);
        const custSnap = await tx.get(custRef);
        if (custSnap.exists() && !isSoftDeleted(custSnap)) {
          const c = FirestoreMappers.toCustomer(custSnap);
          const earned = parsed.customerPointsEarned ?? 0;
          const redeemed = parsed.customerPointsRedeemed ?? 0;
          const nextPts = Math.max(0, c.loyaltyPoints - earned + redeemed);
          tx.update(custRef, {
            points: nextPts,
            totalSpent: Math.max(0, c.totalSpent - parsed.grandTotal),
            transactionCount: Math.max(0, c.transactionCount - 1),
            updatedAt: now,
          });
        }
      }

      tx.update(trxRef, { status: 'VOID', voidReason: cleanReason, updatedAt: now });
      return { ...parsed, status: 'VOID', voidReason: cleanReason };
    });
  }

  // ==================== EXPENSES ====================

  async getExpenses(params: { dateFrom?: string; dateTo?: string; category?: string; branchFilter?: string } = {}): Promise<Expense[]> {
    const effBranch = this.resolveEffectiveBranchFilter(params.branchFilter);
    const fromKey = FormatUtils.toComparableDateKey(params.dateFrom);
    const toKey = FormatUtils.toComparableDateKey(params.dateTo);

    let list: Expense[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().expenses;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'expenses'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toExpense);
    }

    return list
      .filter((e) => {
        if (!this.matchesBranchFilter(e.branchId, effBranch)) return false;
        const dk = FormatUtils.toComparableDateKey(e.expenseDate || e.createdAt);
        if (!this.matchesDateRange(dk, fromKey, toKey)) return false;
        if (params.category && e.category.toLowerCase() !== params.category.toLowerCase()) return false;
        return true;
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async saveExpense(params: {
    id: string;
    expenseDate: string;
    category: string;
    description: string;
    amount: number;
  }): Promise<Expense> {
    this.requireAdmin();
    if (!params.category.trim()) throw new ApiError('Kategori pengeluaran wajib diisi.', 'VALIDATION');
    if (params.amount <= 0) throw new ApiError('Nominal pengeluaran harus lebih dari 0.', 'VALIDATION');

    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();
    const now = FormatUtils.nowJakartaTimestamp();
    const cleanDate = params.expenseDate.trim() || FormatUtils.todayApiDate();
    const dateKey = FormatUtils.toComparableDateKey(cleanDate) || FormatUtils.todayDateKey();
    const actor = this.currentUsername();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const docId = params.id || `EXP-${this.branchCodeTag(branchId) || 'POS'}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
      const saved: Expense = {
        id: docId,
        branchId,
        branchName,
        businessDate: cleanDate,
        expenseDate: cleanDate,
        category: params.category.trim(),
        description: params.description.trim(),
        amount: params.amount,
        createdBy: actor,
        createdAt: now,
        isPendingSync: false,
      };
      seed.expenses = [saved, ...seed.expenses.filter((e) => e.id !== docId)];
      return saved;
    }

    const db = this.getDb();
    const docId = params.id || `EXP-${this.branchCodeTag(branchId) || 'POS'}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
    await setDoc(
      doc(db, 'expenses', docId),
      {
        id: docId,
        clientId: FormatUtils.generateClientId(),
        branchId,
        branchName,
        businessDate: cleanDate,
        expenseDate: cleanDate,
        category: params.category.trim(),
        description: params.description.trim(),
        amount: params.amount,
        createdBy: actor,
        createdAt: now,
        updatedAt: now,
        isDeleted: 'FALSE',
        _dk: dateKey,
      },
      { merge: true }
    );

    return {
      id: docId,
      branchId,
      branchName,
      businessDate: cleanDate,
      expenseDate: cleanDate,
      category: params.category.trim(),
      description: params.description.trim(),
      amount: params.amount,
      createdBy: actor,
      createdAt: now,
      isPendingSync: false,
    };
  }

  async deleteExpense(id: string): Promise<void> {
    this.requireAdmin();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.expenses = seed.expenses.filter((e) => e.id !== id);
      return;
    }
    await updateDoc(doc(this.getDb(), 'expenses', id), {
      isDeleted: 'TRUE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
  }

  // ==================== DASHBOARD & CONSOLIDATED REPORT ====================

  async getDashboardSummary(params: { dateFrom?: string; dateTo?: string; branchFilter?: string } = {}): Promise<DashboardSummary> {
    const effBranch = this.resolveEffectiveBranchFilter(params.branchFilter);
    const [txs, expenses, prods, branches, clusters, storeDays] = await Promise.all([
      this.getTransactions({ dateFrom: params.dateFrom, dateTo: params.dateTo, branchFilter: effBranch }),
      this.getExpenses({ dateFrom: params.dateFrom, dateTo: params.dateTo, branchFilter: effBranch }),
      this.getProducts(),
      this.getBranches().catch(() => this.cachedBranches),
      this.getPriceClusters().catch(() => this.cachedClusters),
      this.getStoreDays('', effBranch).catch(() => []),
    ]);

    const completedTxs = txs.filter((t) => t.status.toUpperCase() === 'COMPLETED');
    const totalRevenue = completedTxs.reduce((s, t) => s + t.grandTotal, 0);
    const totalCost = completedTxs.reduce(
      (s, t) => s + t.items.reduce((isum, i) => isum + i.costPrice * (i.baseQty > 0 ? i.baseQty : i.qty), 0),
      0
    );
    const grossProfit = totalRevenue - totalCost;
    const opexExpenses = expenses.filter((e) => !isStockCapitalCategory(e.category));
    const stockExpenses = expenses.filter((e) => isStockCapitalCategory(e.category));
    const totalExpenses = opexExpenses.reduce((s, e) => s + e.amount, 0);
    const totalStockSpend = stockExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    const transactionCount = completedTxs.length;
    const avgBasketSize = transactionCount > 0 ? totalRevenue / transactionCount : 0;

    const pmMap = new Map<string, { amount: number; count: number }>();
    ['TUNAI', 'QRIS', 'TRANSFER', 'DEBIT'].forEach((m) => pmMap.set(m, { amount: 0, count: 0 }));
    completedTxs.forEach((t) => {
      const m = t.paymentMethod.toUpperCase() || 'TUNAI';
      const cur = pmMap.get(m) || { amount: 0, count: 0 };
      pmMap.set(m, { amount: cur.amount + t.grandTotal, count: cur.count + 1 });
    });

    const prodMap = new Map<string, { name: string; qtySold: number; revenue: number; txIds: Set<string> }>();
    completedTxs.forEach((t) => {
      t.items.forEach((i) => {
        const cur = prodMap.get(i.productId) || { name: i.productName, qtySold: 0, revenue: 0, txIds: new Set() };
        cur.qtySold += i.baseQty > 0 ? i.baseQty : i.qty;
        cur.revenue += i.subtotal;
        cur.txIds.add(t.id);
        prodMap.set(i.productId, cur);
      });
    });

    const topProducts = Array.from(prodMap.entries())
      .map(([productId, v]) => ({
        productId,
        name: v.name,
        qtySold: v.qtySold,
        revenue: v.revenue,
        transactionCount: v.txIds.size,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    const lowStockProducts = prods.filter((p) => p.isActive && p.stock <= p.minStock);

    let branchBreakdown: BranchPerformanceItem[] = [];
    if (this.isCurrentOwner() && effBranch.toUpperCase() === 'ALL') {
      const todayApi = FormatUtils.todayApiDate();
      branchBreakdown = branches
        .filter((b) => b.isActive)
        .map((b) => {
          const bTxs = completedTxs.filter((t) => t.branchId === b.id);
          const bExp = opexExpenses.filter((e) => e.branchId === b.id);
          const rev = bTxs.reduce((s, t) => s + t.grandTotal, 0);
          const cost = bTxs.reduce((s, t) => s + t.items.reduce((is, i) => is + i.costPrice * (i.baseQty || i.qty), 0), 0);
          const gp = rev - cost;
          const expAmt = bExp.reduce((s, e) => s + e.amount, 0);
          const cls = clusters.find((c) => c.id === b.clusterId);
          const sd = storeDays.find((d) => d.branchId === b.id && d.businessDate === todayApi) || storeDays.find((d) => d.branchId === b.id);
          return {
            branchId: b.id,
            branchCode: b.code,
            branchName: b.name,
            clusterName: cls?.name || 'Harga Pusat',
            targetGrossMarginPercent: cls?.grossMarginPercent || 0,
            transactionCount: bTxs.length,
            totalRevenue: rev,
            totalCost: cost,
            grossProfit: gp,
            totalExpenses: expAmt,
            netProfit: gp - expAmt,
            lowStockCount: b.id === this.activeBranchId() ? lowStockProducts.length : 0,
            stockAssetValue: b.id === this.activeBranchId() ? prods.reduce((s, p) => s + p.stock * p.costPrice, 0) : 0,
            sodEodStatus: sd ? (sd.isLocked ? 'EOD SENT' : 'SOD OPEN') : 'BELUM SOD',
          };
        });
    }

    return {
      totalRevenue,
      totalCost,
      grossProfit,
      totalExpenses,
      totalStockSpend,
      netProfit,
      transactionCount,
      avgBasketSize,
      paymentBreakdown: Array.from(pmMap.entries()).map(([method, v]) => ({ method, amount: v.amount, count: v.count })),
      topProducts,
      lowStockProducts,
      branchBreakdown,
    };
  }

  async getBranchConsolidatedReport(dateFrom?: string, dateTo?: string): Promise<BranchPerformanceItem[]> {
    const summary = await this.getDashboardSummary({ dateFrom, dateTo, branchFilter: 'ALL' });
    return summary.branchBreakdown;
  }

  // ==================== SUPPLIERS, INVOICES, DEBT & RETURNS ====================

  async getSuppliers(keyword = ''): Promise<Supplier[]> {
    this.requireAdmin();
    let list: Supplier[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().suppliers;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'suppliers'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toSupplier);
    }
    const kw = keyword.trim().toLowerCase();
    return list
      .filter((s) => !kw || s.name.toLowerCase().includes(kw) || s.phone.toLowerCase().includes(kw))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  }

  async saveSupplier(params: {
    id: string;
    name: string;
    phone: string;
    address: string;
    notes: string;
    productIds: string[];
    minOrderAmount: number;
    minOrderQty: number;
    leadTimeDays: number;
    isActive: boolean;
  }): Promise<Supplier> {
    this.requireAdmin();
    const cleanName = params.name.trim();
    if (!cleanName) throw new ApiError('Nama supplier wajib diisi.', 'VALIDATION');
    const now = FormatUtils.nowJakartaTimestamp();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const sid = params.id || `SUP-${String(seed.suppliers.length + 1).padStart(3, '0')}`;
      const existing = seed.suppliers.find((s) => s.id === sid);
      const saved: Supplier = {
        id: sid,
        name: cleanName,
        phone: params.phone.trim(),
        address: params.address.trim(),
        notes: params.notes.trim(),
        productIds: params.productIds,
        minOrderAmount: Math.max(0, params.minOrderAmount),
        minOrderQty: Math.max(0, params.minOrderQty),
        leadTimeDays: Math.max(1, params.leadTimeDays),
        isActive: params.isActive,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      seed.suppliers = [...seed.suppliers.filter((s) => s.id !== sid), saved];
      return saved;
    }

    const db = this.getDb();
    const sid = params.id || this.generateMasterId('SUP');
    const existingSnap = params.id ? await this.getSmartDoc(doc(db, 'suppliers', params.id)) : null;
    await setDoc(
      doc(db, 'suppliers', sid),
      {
        id: sid,
        clientId: FormatUtils.generateClientId(),
        name: cleanName,
        phone: params.phone.trim(),
        address: params.address.trim(),
        notes: params.notes.trim(),
        productIdsJson: JSON.stringify(params.productIds),
        minOrderAmount: Math.max(0, params.minOrderAmount),
        minOrderQty: Math.max(0, params.minOrderQty),
        leadTimeDays: Math.max(1, params.leadTimeDays),
        isActive: FirestoreMappers.boolToFlag(params.isActive),
        createdAt: (existingSnap?.data()?.createdAt as string) || now,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );
    return {
      id: sid,
      name: cleanName,
      phone: params.phone.trim(),
      address: params.address.trim(),
      notes: params.notes.trim(),
      productIds: params.productIds,
      minOrderAmount: Math.max(0, params.minOrderAmount),
      minOrderQty: Math.max(0, params.minOrderQty),
      leadTimeDays: Math.max(1, params.leadTimeDays),
      isActive: params.isActive,
      createdAt: (existingSnap?.data()?.createdAt as string) || now,
      updatedAt: now,
    };
  }

  async updateSupplierProducts(supplierId: string, productIds: string[]): Promise<Supplier> {
    const list = await this.getSuppliers();
    const target = list.find((s) => s.id === supplierId);
    if (!target) throw new ApiError('Supplier tidak ditemukan.', 'VALIDATION');
    return this.saveSupplier({ ...target, productIds });
  }

  async deleteSupplier(id: string): Promise<void> {
    this.requireAdmin();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.suppliers = seed.suppliers.filter((s) => s.id !== id);
      return;
    }
    await updateDoc(doc(this.getDb(), 'suppliers', id), {
      isDeleted: 'TRUE',
      isActive: 'FALSE',
      updatedAt: FormatUtils.nowJakartaTimestamp(),
    });
  }

  async getSupplierInvoices(supplierId = '', dateFrom = '', dateTo = ''): Promise<SupplierInvoice[]> {
    this.requireAdmin();
    let list: SupplierInvoice[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().supplierInvoices;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'supplier_invoices'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toSupplierInvoice);
    }
    const fromKey = FormatUtils.toComparableDateKey(dateFrom);
    const toKey = FormatUtils.toComparableDateKey(dateTo);
    return list
      .filter((inv) => {
        if (supplierId && inv.supplierId !== supplierId) return false;
        const dk = FormatUtils.toComparableDateKey(inv.invoiceDate || inv.createdAt);
        return this.matchesDateRange(dk, fromKey, toKey);
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async receiveSupplierInvoice(params: {
    supplierId: string;
    invoiceNumber: string;
    invoiceDate: string;
    items: SupplierInvoiceItemInput[];
    recordAsExpense: boolean;
    paymentStatus: 'PAID' | 'UNPAID' | 'PARTIAL';
    paidAmount: number;
    dueDate: string;
    notes: string;
    isBklInvoice?: boolean;
  }): Promise<SupplierInvoice> {
    this.requireAdmin();
    if (!params.items.length) throw new ApiError('Pilih minimal 1 item faktur.', 'VALIDATION');
    const cleanNo = params.invoiceNumber.trim();
    if (!cleanNo) throw new ApiError('Nomor faktur supplier wajib diisi.', 'VALIDATION');

    const suppliers = await this.getSuppliers();
    const supplier = suppliers.find((s) => s.id === params.supplierId);
    if (!supplier) throw new ApiError('Supplier tidak ditemukan.', 'VALIDATION');
    const products = await this.getProducts();
    const prodMap = new Map(products.map((p) => [p.id, p]));

    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();
    const now = FormatUtils.nowJakartaTimestamp();
    const cleanInvDate = params.invoiceDate.trim() || FormatUtils.todayApiDate();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();

    const invoiceItems: SupplierInvoiceItem[] = params.items.map((it) => {
      const p = prodMap.get(it.productId);
      if (!p) throw new ApiError(`Produk ${it.productId} tidak ditemukan.`, 'VALIDATION');
      const factor = Math.max(1, it.conversionFactor ?? 1);
      const baseQty = it.qty * factor;
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        unit: it.unitName || p.unit,
        qty: it.qty,
        costPrice: it.unitCostPrice,
        previousCostPrice: p.costPrice * factor,
        subtotal: it.qty * it.unitCostPrice,
        conversionFactor: factor,
        baseQty,
      };
    });

    const totalAmount = invoiceItems.reduce((s, i) => s + i.subtotal, 0);
    const totalQty = invoiceItems.reduce((s, i) => s + i.qty, 0);
    const paidAmount = params.paymentStatus === 'PAID' ? totalAmount : Math.min(totalAmount, Math.max(0, params.paidAmount));
    const remainingDebt = Math.max(0, totalAmount - paidAmount);
    const finalStatus = remainingDebt <= 0.01 ? 'PAID' : paidAmount > 0.01 ? 'PARTIAL' : 'UNPAID';

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const docId = this.scopedDocId('FKT', branchId, dateKey, seed.supplierInvoices.length + 1);
      invoiceItems.forEach((it) => {
        const p = seed.products.find((pr) => pr.id === it.productId);
        if (p) {
          const before = p.stock;
          p.stock += it.baseQty;
          p.costPrice = Math.round(it.costPrice / it.conversionFactor);
          seed.stockLogs.unshift({
            id: `STK-FKT-${Date.now()}-${p.id}`,
            branchId,
            branchName,
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            type: 'IN',
            qtyChange: it.baseQty,
            stockBefore: before,
            stockAfter: p.stock,
            notes: `Faktur Supplier ${cleanNo} (${supplier.name})`,
            createdBy: actor,
            createdAt: now,
          });
        }
      });
      const inv: SupplierInvoice = {
        id: docId,
        invoiceNumber: cleanNo,
        invoiceDate: cleanInvDate,
        supplierId: supplier.id,
        supplierName: supplier.name,
        items: invoiceItems,
        totalAmount,
        totalQty,
        recordAsExpense: params.recordAsExpense,
        expenseId: '',
        paymentStatus: finalStatus,
        paidAmount,
        remainingDebt,
        dueDate: finalStatus === 'PAID' ? '' : params.dueDate,
        notes: params.notes.trim(),
        branchId,
        branchName,
        isBklInvoice: Boolean(params.isBklInvoice),
        createdBy: actor,
        createdAt: now,
      };
      seed.supplierInvoices = [inv, ...seed.supplierInvoices];
      return inv;
    }

    const db = this.getDb();
    return runTransaction(db, async (tx: FsTransaction) => {
      const fktCounterRef = doc(db, '_counters', this.scopedCounterDocId('FKT', branchId, dateKey));
      const stkCounterRef = doc(db, '_counters', this.scopedCounterDocId('STK', branchId, dateKey));
      const [fktSnap, stkSnap] = await Promise.all([tx.get(fktCounterRef), tx.get(stkCounterRef)]);
      const nextFktSeq = this.readCounterSeq(fktSnap) + 1;
      let stkSeq = this.readCounterSeq(stkSnap);
      const docId = this.scopedDocId('FKT', branchId, dateKey, nextFktSeq);

      const bsReads = await Promise.all(
        invoiceItems.map(async (it) => {
          const bsId = this.branchStockDocId(branchId, it.productId);
          const bsRef = doc(db, 'branch_stocks', bsId);
          const snap = await tx.get(bsRef);
          return { it, bsId, bsRef, snap };
        })
      );

      tx.set(fktCounterRef, { count: nextFktSeq, seq: nextFktSeq, updatedAt: now }, { merge: true });

      for (const { it, bsId, bsRef, snap } of bsReads) {
        const bs = snap.exists() && !isSoftDeleted(snap) ? FirestoreMappers.toBranchStock(snap) : null;
        const pMaster = prodMap.get(it.productId)!;
        const before = bs ? bs.stock : pMaster.stock;
        const after = before + it.baseQty;
        const newUnitCost = Math.round(it.costPrice / Math.max(1, it.conversionFactor));

        tx.set(
          bsRef,
          { id: bsId, branchId, branchName, productId: it.productId, stock: after, minStock: bs?.minStock ?? pMaster.minStock, updatedAt: now, isDeleted: 'FALSE' },
          { merge: true }
        );
        tx.update(doc(db, 'products', it.productId), { costPrice: newUnitCost, updatedAt: now });

        stkSeq++;
        const stkId = this.scopedDocId('STK', branchId, dateKey, stkSeq);
        tx.set(doc(db, 'stock_logs', stkId), {
          id: stkId,
          clientId: FormatUtils.generateClientId(),
          branchId,
          branchName,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          type: 'IN',
          qtyChange: it.baseQty,
          stockBefore: before,
          stockAfter: after,
          referenceId: docId,
          notes: `Faktur ${cleanNo} (${supplier.name})`,
          createdBy: actor,
          createdAt: now,
          updatedAt: now,
          isDeleted: 'FALSE',
          _dk: dateKey,
        });
      }

      tx.set(stkCounterRef, { count: stkSeq, seq: stkSeq, updatedAt: now }, { merge: true });

      const invComp = FormatUtils.toComparableDateKey(cleanInvDate) || dateKey;
      let expenseId = '';
      if (params.recordAsExpense && paidAmount > 0) {
        expenseId = `EXP-${this.branchCodeTag(branchId) || 'POS'}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
        tx.set(doc(db, 'expenses', expenseId), {
          id: expenseId,
          branchId,
          branchName,
          expenseDate: cleanInvDate,
          category: 'Pembelian Stok',
          description: `Faktur ${supplier.name} (${cleanNo})`,
          amount: paidAmount,
          referenceId: docId,
          createdBy: actor,
          createdAt: now,
          updatedAt: now,
          isDeleted: 'FALSE',
          _dk: invComp,
        });
      }

      tx.set(doc(db, 'supplier_invoices', docId), {
        id: docId,
        clientId: FormatUtils.generateClientId(),
        invoiceNumber: cleanNo,
        invoiceDate: cleanInvDate,
        supplierId: supplier.id,
        supplierName: supplier.name,
        branchId,
        branchName,
        isBklInvoice: FirestoreMappers.boolToFlag(Boolean(params.isBklInvoice)),
        itemsJson: FirestoreMappers.encodeSupplierInvoiceItems(invoiceItems),
        totalAmount,
        totalQty,
        recordAsExpense: FirestoreMappers.boolToFlag(params.recordAsExpense && paidAmount > 0),
        expenseId,
        paymentStatus: finalStatus,
        paidAmount,
        remainingDebt,
        dueDate: finalStatus === 'PAID' ? '' : params.dueDate,
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
        updatedAt: now,
        isDeleted: 'FALSE',
        _dk: invComp,
      });

      return {
        id: docId,
        invoiceNumber: cleanNo,
        invoiceDate: cleanInvDate,
        supplierId: supplier.id,
        supplierName: supplier.name,
        items: invoiceItems,
        totalAmount,
        totalQty,
        recordAsExpense: params.recordAsExpense && paidAmount > 0,
        expenseId,
        paymentStatus: finalStatus,
        paidAmount,
        remainingDebt,
        dueDate: finalStatus === 'PAID' ? '' : params.dueDate,
        notes: params.notes.trim(),
        branchId,
        branchName,
        isBklInvoice: Boolean(params.isBklInvoice),
        createdBy: actor,
        createdAt: now,
      };
    });
  }

  async getSupplierDebtPayments(invoiceId = '', supplierId = ''): Promise<SupplierDebtPayment[]> {
    this.requireAdmin();
    let list: SupplierDebtPayment[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().supplierDebtPayments;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'supplier_debt_payments'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toSupplierDebtPayment);
    }
    return list
      .filter((p) => (!invoiceId || p.invoiceId === invoiceId) && (!supplierId || p.supplierId === supplierId))
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async paySupplierInvoiceDebt(params: {
    invoiceId: string;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    recordAsExpense: boolean;
    notes: string;
  }): Promise<{ invoice: SupplierInvoice; payment: SupplierDebtPayment }> {
    this.requireAdmin();
    if (params.amount <= 0) throw new ApiError('Nominal pembayaran harus lebih dari 0.', 'VALIDATION');
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const inv = seed.supplierInvoices.find((i) => i.id === params.invoiceId);
      if (!inv) throw new ApiError('Faktur supplier tidak ditemukan.', 'VALIDATION');
      const payAmt = Math.min(inv.remainingDebt, params.amount);
      const nextPaid = inv.paidAmount + payAmt;
      const nextRem = Math.max(0, inv.totalAmount - nextPaid);
      const nextStatus = nextRem <= 0.01 ? 'PAID' : 'PARTIAL';
      const updatedInv = { ...inv, paidAmount: nextPaid, remainingDebt: nextRem, paymentStatus: nextStatus };
      seed.supplierInvoices = seed.supplierInvoices.map((i) => (i.id === inv.id ? updatedInv : i));
      const payment: SupplierDebtPayment = {
        id: `PAY-${dateKey}-${seed.supplierDebtPayments.length + 1}`,
        paymentNumber: `PAY-${dateKey}-${seed.supplierDebtPayments.length + 1}`,
        paymentDate: params.paymentDate || FormatUtils.todayApiDate(),
        supplierId: inv.supplierId,
        supplierName: inv.supplierName,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        amount: payAmt,
        paymentMethod: params.paymentMethod,
        recordAsExpense: params.recordAsExpense,
        expenseId: '',
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
      };
      seed.supplierDebtPayments = [payment, ...seed.supplierDebtPayments];
      return { invoice: updatedInv, payment };
    }

    const db = this.getDb();
    return runTransaction(db, async (tx: FsTransaction) => {
      const invRef = doc(db, 'supplier_invoices', params.invoiceId);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists() || isSoftDeleted(invSnap)) throw new ApiError('Faktur tidak ditemukan.', 'VALIDATION');
      const inv = FirestoreMappers.toSupplierInvoice(invSnap);
      if (inv.remainingDebt <= 0) throw new ApiError('Faktur ini sudah lunas.', 'VALIDATION');
      const payAmt = Math.min(inv.remainingDebt, params.amount);
      const nextPaid = inv.paidAmount + payAmt;
      const nextRem = Math.max(0, inv.totalAmount - nextPaid);
      const nextStatus = nextRem <= 0.01 ? 'PAID' : 'PARTIAL';

      const payId = `PAY-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
      const cleanDate = params.paymentDate || FormatUtils.todayApiDate();
      const compDate = FormatUtils.toComparableDateKey(cleanDate) || dateKey;
      let expenseId = '';
      if (params.recordAsExpense) {
        expenseId = `EXP-${this.branchCodeTag(branchId) || 'POS'}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
        tx.set(doc(db, 'expenses', expenseId), {
          id: expenseId,
          branchId,
          branchName,
          expenseDate: cleanDate,
          category: 'Pembayaran Hutang Supplier',
          description: `Cicilan hutang ${inv.supplierName} (${inv.invoiceNumber})`,
          amount: payAmt,
          referenceId: payId,
          createdBy: actor,
          createdAt: now,
          updatedAt: now,
          isDeleted: 'FALSE',
          _dk: compDate,
        });
      }

      tx.update(invRef, {
        paidAmount: nextPaid,
        remainingDebt: nextRem,
        paymentStatus: nextStatus,
        updatedAt: now,
      });

      const payment: SupplierDebtPayment = {
        id: payId,
        paymentNumber: payId,
        paymentDate: cleanDate,
        supplierId: inv.supplierId,
        supplierName: inv.supplierName,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        amount: payAmt,
        paymentMethod: params.paymentMethod.toUpperCase(),
        recordAsExpense: params.recordAsExpense,
        expenseId,
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
      };
      tx.set(doc(db, 'supplier_debt_payments', payId), {
        ...payment,
        clientId: FormatUtils.generateClientId(),
        recordAsExpense: FirestoreMappers.boolToFlag(params.recordAsExpense),
        updatedAt: now,
        isDeleted: 'FALSE',
        _dk: compDate,
      });

      return { invoice: { ...inv, paidAmount: nextPaid, remainingDebt: nextRem, paymentStatus: nextStatus }, payment };
    });
  }

  async getSupplierReturns(supplierId = '', dateFrom = '', dateTo = ''): Promise<SupplierReturn[]> {
    this.requireAdmin();
    let list: SupplierReturn[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().supplierReturns;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'supplier_returns'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toSupplierReturn);
    }
    const fromKey = FormatUtils.toComparableDateKey(dateFrom);
    const toKey = FormatUtils.toComparableDateKey(dateTo);
    return list
      .filter((r) => {
        if (supplierId && r.supplierId !== supplierId) return false;
        const dk = FormatUtils.toComparableDateKey(r.returnDate || r.createdAt);
        return this.matchesDateRange(dk, fromKey, toKey);
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async createSupplierReturn(params: {
    supplierId: string;
    invoiceId: string;
    returnDate: string;
    items: SupplierReturnItemInput[];
    reason: string;
    notes: string;
    settlementType: 'CASH_REFUND' | 'DEBT_DEDUCTION' | 'STOCK_ONLY';
  }): Promise<SupplierReturn> {
    this.requireAdmin();
    if (!params.items.length) throw new ApiError('Pilih minimal 1 item retur.', 'VALIDATION');
    const suppliers = await this.getSuppliers();
    const supplier = suppliers.find((s) => s.id === params.supplierId);
    if (!supplier) throw new ApiError('Supplier tidak ditemukan.', 'VALIDATION');
    const prods = await this.getProducts();
    const prodMap = new Map(prods.map((p) => [p.id, p]));

    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const cleanDate = params.returnDate || FormatUtils.todayApiDate();
    const actor = this.currentUsername();

    const retItems: SupplierReturnItem[] = params.items.map((it) => {
      const p = prodMap.get(it.productId);
      if (!p) throw new ApiError(`Produk ${it.productId} tidak ditemukan.`, 'VALIDATION');
      const factor = Math.max(1, it.conversionFactor ?? 1);
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        unit: it.unitName || p.unit,
        qty: it.qty,
        costPrice: it.unitCostPrice,
        subtotal: it.qty * it.unitCostPrice,
        conversionFactor: factor,
        baseQty: it.qty * factor,
      };
    });
    const totalAmount = retItems.reduce((s, i) => s + i.subtotal, 0);
    const totalQty = retItems.reduce((s, i) => s + i.qty, 0);

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      retItems.forEach((it) => {
        const p = seed.products.find((pr) => pr.id === it.productId);
        if (p) {
          if (p.stock < it.baseQty) throw new ApiError(`Stok "${p.name}" tidak mencukupi.`, 'VALIDATION');
          const before = p.stock;
          p.stock -= it.baseQty;
          seed.stockLogs.unshift({
            id: `STK-RET-${Date.now()}-${p.id}`,
            branchId,
            branchName,
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            type: 'OUT',
            qtyChange: -it.baseQty,
            stockBefore: before,
            stockAfter: p.stock,
            notes: `Retur ke Supplier ${supplier.name}`,
            createdBy: actor,
            createdAt: now,
          });
        }
      });
      let invNumber = '';
      let debtDeduction = 0;
      if (params.settlementType === 'DEBT_DEDUCTION' && params.invoiceId) {
        const inv = seed.supplierInvoices.find((i) => i.id === params.invoiceId);
        if (inv) {
          invNumber = inv.invoiceNumber;
          debtDeduction = Math.min(inv.remainingDebt, totalAmount);
          inv.remainingDebt = Math.max(0, inv.remainingDebt - debtDeduction);
          inv.paymentStatus = inv.remainingDebt <= 0.01 ? 'PAID' : 'PARTIAL';
        }
      }
      const ret: SupplierReturn = {
        id: this.scopedDocId('RTR', branchId, dateKey, seed.supplierReturns.length + 1),
        returnNumber: this.scopedDocId('RTR', branchId, dateKey, seed.supplierReturns.length + 1),
        returnDate: cleanDate,
        supplierId: supplier.id,
        supplierName: supplier.name,
        invoiceId: params.invoiceId,
        invoiceNumber: invNumber,
        items: retItems,
        totalAmount,
        totalQty,
        reason: params.reason.trim(),
        notes: params.notes.trim(),
        recordAsExpenseRefund: params.settlementType === 'CASH_REFUND',
        settlementType: params.settlementType,
        debtDeductionAmount: debtDeduction,
        expenseId: '',
        createdBy: actor,
        createdAt: now,
      };
      seed.supplierReturns = [ret, ...seed.supplierReturns];
      return ret;
    }

    const db = this.getDb();
    return runTransaction(db, async (tx: FsTransaction) => {
      const stkCounterRef = doc(db, '_counters', this.scopedCounterDocId('STK', branchId, dateKey));
      const stkSnap = await tx.get(stkCounterRef);
      let stkSeq = this.readCounterSeq(stkSnap);

      const invRef = params.invoiceId ? doc(db, 'supplier_invoices', params.invoiceId) : null;
      const invSnap = invRef ? await tx.get(invRef) : null;
      const inv = invSnap && invSnap.exists() ? FirestoreMappers.toSupplierInvoice(invSnap) : null;

      const bsReads = await Promise.all(
        retItems.map(async (it) => {
          const bsId = this.branchStockDocId(branchId, it.productId);
          const bsRef = doc(db, 'branch_stocks', bsId);
          const snap = await tx.get(bsRef);
          return { it, bsId, bsRef, snap };
        })
      );

      for (const { it, bsId, bsRef, snap } of bsReads) {
        const bs = snap.exists() && !isSoftDeleted(snap) ? FirestoreMappers.toBranchStock(snap) : null;
        const pMaster = prodMap.get(it.productId)!;
        const before = bs ? bs.stock : pMaster.stock;
        if (before < it.baseQty) throw new ApiError(`Stok "${it.productName}" tidak mencukupi (tersedia ${before}).`, 'VALIDATION');
        const after = before - it.baseQty;
        tx.set(bsRef, { id: bsId, branchId, branchName, productId: it.productId, stock: after, updatedAt: now, isDeleted: 'FALSE' }, { merge: true });
        stkSeq++;
        const stkId = this.scopedDocId('STK', branchId, dateKey, stkSeq);
        tx.set(doc(db, 'stock_logs', stkId), {
          id: stkId,
          clientId: FormatUtils.generateClientId(),
          branchId,
          branchName,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          type: 'OUT',
          qtyChange: -it.baseQty,
          stockBefore: before,
          stockAfter: after,
          notes: `Retur supplier ${supplier.name}: ${params.reason.trim()}`,
          createdBy: actor,
          createdAt: now,
          updatedAt: now,
          isDeleted: 'FALSE',
          _dk: dateKey,
        });
      }
      tx.set(stkCounterRef, { count: stkSeq, seq: stkSeq, updatedAt: now }, { merge: true });

      const retId = `RTR-${this.branchCodeTag(branchId) || 'POS'}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
      let debtDeduction = 0;
      if (params.settlementType === 'DEBT_DEDUCTION' && invRef && inv) {
        debtDeduction = Math.min(inv.remainingDebt, totalAmount);
        const remAfter = Math.max(0, inv.remainingDebt - debtDeduction);
        tx.update(invRef, {
          remainingDebt: remAfter,
          paymentStatus: remAfter <= 0.01 ? 'PAID' : 'PARTIAL',
          updatedAt: now,
        });
      }

      const compDate = FormatUtils.toComparableDateKey(cleanDate) || dateKey;
      const ret: SupplierReturn = {
        id: retId,
        returnNumber: retId,
        returnDate: cleanDate,
        supplierId: supplier.id,
        supplierName: supplier.name,
        invoiceId: inv?.id || '',
        invoiceNumber: inv?.invoiceNumber || '',
        items: retItems,
        totalAmount,
        totalQty,
        reason: params.reason.trim(),
        notes: params.notes.trim(),
        recordAsExpenseRefund: params.settlementType === 'CASH_REFUND',
        settlementType: params.settlementType,
        debtDeductionAmount: debtDeduction,
        expenseId: '',
        createdBy: actor,
        createdAt: now,
      };
      tx.set(doc(db, 'supplier_returns', retId), {
        ...ret,
        itemsJson: FirestoreMappers.encodeSupplierReturnItems(retItems),
        recordAsExpenseRefund: FirestoreMappers.boolToFlag(ret.recordAsExpenseRefund),
        clientId: FormatUtils.generateClientId(),
        updatedAt: now,
        isDeleted: 'FALSE',
        _dk: compDate,
      });
      return ret;
    });
  }

  async importProductsAndSuppliers(
    preview: ImportPreviewResult,
    duplicateMode: ImportDuplicateMode
  ): Promise<ImportCommitResult> {
    this.requireAdmin();
    const res: ImportCommitResult = {
      productsCreated: 0,
      productsUpdated: 0,
      productsSkipped: 0,
      suppliersCreated: 0,
      suppliersUpdated: 0,
      relationsLinked: 0,
    };
    const existingProds = await this.getProducts();
    const skuToProd = new Map(existingProds.filter((p) => p.sku).map((p) => [p.sku.toLowerCase(), p]));

    for (const item of preview.products) {
      const existing = item.sku ? skuToProd.get(item.sku.toLowerCase()) : undefined;
      if (existing && duplicateMode === ImportDuplicateMode.SKIP_EXISTING) {
        res.productsSkipped++;
        continue;
      }
      const saved = await this.saveProduct({
        id: existing?.id || '',
        sku: item.sku,
        name: item.name,
        category: item.category,
        costPrice: item.costPrice,
        sellPrice: item.sellPrice,
        stock: existing
          ? duplicateMode === ImportDuplicateMode.UPDATE_WITH_STOCK
            ? item.stock
            : existing.stock
          : item.stock,
        minStock: item.minStock,
        unit: item.unit,
        isActive: item.isActive,
        additionalUnits: item.additionalUnits,
        wholesaleTiers: item.wholesaleTiers,
        isBkl: item.isBkl,
        minorQty: item.minorQty,
      });
      if (existing) res.productsUpdated++;
      else res.productsCreated++;
      if (saved.sku) skuToProd.set(saved.sku.toLowerCase(), saved);
    }

    const existingSuppliers = await this.getSuppliers();
    const nameToSup = new Map(existingSuppliers.map((s) => [s.name.toLowerCase(), s]));
    for (const sup of preview.suppliers) {
      const existing = nameToSup.get(sup.name.toLowerCase());
      const linkedIds = sup.linkedSkus
        .map((sku) => skuToProd.get(sku.toLowerCase())?.id)
        .filter((x): x is string => Boolean(x));
      const mergedIds = Array.from(new Set([...(existing?.productIds || []), ...linkedIds]));
      await this.saveSupplier({
        id: existing?.id || '',
        name: sup.name,
        phone: sup.phone || existing?.phone || '',
        address: sup.address || existing?.address || '',
        notes: sup.notes || existing?.notes || '',
        productIds: mergedIds,
        minOrderAmount: existing?.minOrderAmount ?? 0,
        minOrderQty: existing?.minOrderQty ?? 0,
        leadTimeDays: existing?.leadTimeDays ?? 2,
        isActive: true,
      });
      if (existing) res.suppliersUpdated++;
      else res.suppliersCreated++;
      res.relationsLinked += linkedIds.length;
    }

    return res;
  }

  // ==================== SOD / EOD & SAFE DROP ====================

  async getStoreDays(statusFilter = '', branchFilter = ''): Promise<StoreDay[]> {
    const effBranch = this.resolveEffectiveBranchFilter(branchFilter);
    let list: StoreDay[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().storeDays;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'store_days'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toStoreDay);
    }
    return list
      .filter((sd) => {
        if (!this.matchesBranchFilter(sd.branchId, effBranch)) return false;
        if (statusFilter && sd.sodStatus.toUpperCase() !== statusFilter.toUpperCase()) return false;
        return true;
      })
      .sort((a, b) => b.businessDate.localeCompare(a.businessDate));
  }

  async getActiveStoreDay(branchId = this.activeBranchId()): Promise<StoreDay | null> {
    const days = await this.getStoreDays('OPEN', branchId);
    return days.find((d) => d.branchId === branchId && d.sodStatus.toUpperCase() === 'OPEN' && !d.isLocked) || null;
  }

  async getSafeDrops(businessDate = '', branchFilter = ''): Promise<SafeDrop[]> {
    const effBranch = this.resolveEffectiveBranchFilter(branchFilter);
    let list: SafeDrop[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().safeDrops;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'safe_drops'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toSafeDrop);
    }
    return list
      .filter((sd) => this.matchesBranchFilter(sd.branchId, effBranch) && (!businessDate || sd.businessDate === businessDate))
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async createSafeDrop(params: { type: 'SAFE_DROP' | 'BANK_DEPOSIT'; amount: number; referenceNo: string; notes: string }): Promise<SafeDrop> {
    this.requireAdmin();
    if (params.amount <= 0) throw new ApiError('Nominal setoran wajib lebih dari 0.', 'VALIDATION');
    const branchId = this.activeBranchId();
    const activeDay = await this.getActiveStoreDay(branchId);
    if (!activeDay) throw new ApiError('Buka Hari Operasional (SOD) terlebih dahulu sebelum mencatat Safe Drop.', 'SOD_REQUIRED');

    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const id = this.scopedDocId('SDP', branchId, dateKey, Math.floor(1 + Math.random() * 999));

    const entry: SafeDrop = {
      id,
      branchId,
      branchName: this.activeBranchName(),
      businessDate: activeDay.businessDate,
      storeDayId: activeDay.id,
      type: params.type,
      amount: params.amount,
      referenceNo: params.referenceNo.trim(),
      notes: params.notes.trim(),
      createdBy: actor,
      createdAt: now,
      isPendingSync: false,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.safeDrops = [entry, ...seed.safeDrops];
      return entry;
    }

    await setDoc(doc(this.getDb(), 'safe_drops', id), {
      ...entry,
      clientId: FormatUtils.generateClientId(),
      updatedAt: now,
      isDeleted: 'FALSE',
    });
    return entry;
  }

  async previewStartOfDay(branchId = this.activeBranchId()): Promise<SodPrecheckSummary> {
    const [days, prods, transfers] = await Promise.all([
      this.getStoreDays('', branchId),
      this.getProducts(),
      this.getStockTransfers('', branchId),
    ]);
    const todayApi = FormatUtils.todayApiDate();
    const prevOpen = days.find((d) => d.branchId === branchId && d.sodStatus.toUpperCase() === 'OPEN' && !d.isLocked && d.businessDate !== todayApi) || null;
    const todayOpened = days.find((d) => d.branchId === branchId && d.businessDate === todayApi) || null;
    const lastClosed = days.find((d) => d.branchId === branchId && d.isLocked);
    return {
      targetBusinessDate: todayApi,
      hasUnclosedPreviousDay: Boolean(prevOpen),
      previousOpenStoreDay: prevOpen,
      alreadyOpenedToday: todayOpened,
      activeSkuCount: prods.filter((p) => p.isActive).length,
      lowStockSkuCount: prods.filter((p) => p.isActive && p.stock <= p.minStock).length,
      inTransitSkuCount: transfers.filter((t) => t.targetBranchId === branchId && t.status === 'IN_TRANSIT').length,
      suggestedOpeningSafeCash: lastClosed?.actualCash ?? 0,
    };
  }

  async openStartOfDay(params: {
    targetBusinessDate: string;
    openingSafeCash: number;
    deviceChecked: boolean;
    stockValidated: boolean;
    overrideReason: string;
    briefingNotes: string;
  }): Promise<StoreDay> {
    this.requireAdmin();
    const branchId = this.activeBranchId();
    const branchName = this.activeBranchName();
    const dateKey = FormatUtils.toComparableDateKey(params.targetBusinessDate) || FormatUtils.todayDateKey();
    const dayId = `DAY-${this.branchCodeTag(branchId) || branchId}-${dateKey}`;
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const pre = await this.previewStartOfDay(branchId);

    const day: StoreDay = {
      id: dayId,
      branchId,
      branchName,
      businessDate: params.targetBusinessDate || FormatUtils.todayApiDate(),
      sodStatus: 'OPEN',
      eodStatus: 'NOT_STARTED',
      openedBy: actor,
      openedAt: now,
      openingSafeCash: Math.max(0, params.openingSafeCash),
      deviceChecked: params.deviceChecked,
      stockValidated: params.stockValidated,
      syncMode: 'ONLINE',
      overrideReason: params.overrideReason.trim(),
      briefingNotes: params.briefingNotes.trim(),
      activeSkuCount: pre.activeSkuCount,
      lowStockSkuCount: pre.lowStockSkuCount,
      inTransitSkuCount: pre.inTransitSkuCount,
      closedBy: '',
      closedAt: '',
      totalTxCount: 0,
      voidTxCount: 0,
      voidTxAmount: 0,
      grossSales: 0,
      totalDiscount: 0,
      totalRedeemDiscount: 0,
      totalTax: 0,
      netSales: 0,
      totalCost: 0,
      grossProfit: 0,
      cashSales: 0,
      qrisSales: 0,
      transferSales: 0,
      debitSales: 0,
      nonCashSales: 0,
      totalShiftOpeningCash: 0,
      safeDropsTotal: 0,
      cashExpensesTotal: 0,
      stockMutationCount: 0,
      expectedCash: Math.max(0, params.openingSafeCash),
      actualCash: 0,
      cashVariance: 0,
      cashToleranceAmount: this.activeBranch()?.cashToleranceAmount ?? 5000,
      varianceReason: '',
      varianceApproved: false,
      varianceApprovedBy: '',
      actualQrisSettlement: 0,
      actualTransferSettlement: 0,
      actualDebitSettlement: 0,
      nonCashVariance: 0,
      isLocked: false,
      unlockedBy: '',
      unlockedAt: '',
      unlockReason: '',
      notes: '',
      autoPoId: '',
      autoPoNumber: '',
      autoPoItemCount: 0,
      auditTrail: [{ timestamp: now, actor, action: 'SOD_OPEN', notes: params.briefingNotes.trim() || 'Buka hari operasional' }],
      isPendingSync: false,
      updatedAt: now,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.storeDays = [day, ...seed.storeDays.filter((d) => d.id !== dayId)];
      return day;
    }

    const db = this.getDb();
    await setDoc(doc(db, 'store_days', dayId), {
      ...day,
      deviceChecked: FirestoreMappers.boolToFlag(day.deviceChecked),
      stockValidated: FirestoreMappers.boolToFlag(day.stockValidated),
      varianceApproved: FirestoreMappers.boolToFlag(day.varianceApproved),
      isLocked: 'FALSE',
      auditTrailJson: JSON.stringify(day.auditTrail),
      isDeleted: 'FALSE',
    });
    await updateDoc(doc(db, 'branches', branchId), { activeBusinessDate: day.businessDate, updatedAt: now }).catch(() => {});
    return day;
  }

  async previewEndOfDay(storeDayId = ''): Promise<EodPreviewSummary> {
    const branchId = this.activeBranchId();
    const days = await this.getStoreDays('', branchId);
    const storeDay = (storeDayId ? days.find((d) => d.id === storeDayId) : await this.getActiveStoreDay(branchId)) || days[0];
    if (!storeDay) throw new ApiError('Belum ada StoreDay terbuka untuk EOD.', 'VALIDATION');

    const [shifts, txs, expenses, safeDrops, stockLogs, autoPoPreview] = await Promise.all([
      this.getShifts('', branchId),
      this.getTransactions({ dateFrom: storeDay.businessDate, dateTo: storeDay.businessDate, branchFilter: branchId }),
      this.getExpenses({ dateFrom: storeDay.businessDate, dateTo: storeDay.businessDate, branchFilter: branchId }),
      this.getSafeDrops(storeDay.businessDate, branchId),
      this.getStockLogs({ dateFrom: storeDay.businessDate, dateTo: storeDay.businessDate, branchFilter: branchId }),
      this.previewAutoPoForBranch(branchId).catch(() => null),
    ]);

    const openShifts = shifts.filter((s) => s.status.toUpperCase() === 'OPEN');
    const dayShifts = shifts.filter((s) => s.businessDate === storeDay.businessDate || FormatUtils.toApiDateKey(s.openedAt) === storeDay.businessDate);
    const completed = txs.filter((t) => t.status.toUpperCase() === 'COMPLETED');
    const voided = txs.filter((t) => t.status.toUpperCase() === 'VOID');

    const grossSales = completed.reduce((s, t) => s + t.subtotal, 0);
    const totalDiscount = completed.reduce((s, t) => s + t.discountAmount, 0);
    const totalRedeemDiscount = completed.reduce((s, t) => s + t.redeemDiscountAmount, 0);
    const totalTax = completed.reduce((s, t) => s + t.taxAmount, 0);
    const netSales = completed.reduce((s, t) => s + t.grandTotal, 0);
    const totalCost = completed.reduce((s, t) => s + t.items.reduce((is, i) => is + i.costPrice * (i.baseQty || i.qty), 0), 0);
    const cashSales = completed.filter((t) => t.paymentMethod === 'TUNAI').reduce((s, t) => s + t.grandTotal, 0);
    const qrisSales = completed.filter((t) => t.paymentMethod === 'QRIS').reduce((s, t) => s + t.grandTotal, 0);
    const transferSales = completed.filter((t) => t.paymentMethod === 'TRANSFER').reduce((s, t) => s + t.grandTotal, 0);
    const debitSales = completed.filter((t) => t.paymentMethod === 'DEBIT').reduce((s, t) => s + t.grandTotal, 0);
    const nonCashSales = qrisSales + transferSales + debitSales;
    const totalShiftOpeningCash = dayShifts.reduce((s, sh) => s + sh.openingCash, 0);
    const safeDropsTotal = safeDrops.reduce((s, sd) => s + sd.amount, 0);
    const cashExpensesTotal = expenses.reduce((s, e) => s + e.amount, 0);
    const expectedCash = storeDay.openingSafeCash + cashSales - safeDropsTotal - cashExpensesTotal;

    return {
      storeDay,
      openShiftCount: openShifts.length,
      openShiftCashiers: openShifts.map((s) => s.cashierName),
      totalShiftCount: dayShifts.length,
      holdBillCount: 0,
      totalTxCount: completed.length,
      voidTxCount: voided.length,
      voidTxAmount: voided.reduce((s, t) => s + t.grandTotal, 0),
      grossSales,
      totalDiscount,
      totalRedeemDiscount,
      totalTax,
      netSales,
      totalCost,
      grossProfit: netSales - totalCost,
      cashSales,
      qrisSales,
      transferSales,
      debitSales,
      nonCashSales,
      totalShiftOpeningCash,
      safeDropsTotal,
      safeDropsCount: safeDrops.length,
      cashExpensesTotal,
      stockMutationCount: stockLogs.length,
      expectedCash,
      cashToleranceAmount: storeDay.cashToleranceAmount || this.activeBranch()?.cashToleranceAmount || 5000,
      safeDrops,
      autoPoPreview,
    };
  }

  async closeEndOfDay(params: {
    storeDayId: string;
    actualCash: number;
    varianceReason: string;
    varianceApproved: boolean;
    actualQrisSettlement: number;
    actualTransferSettlement: number;
    actualDebitSettlement: number;
    notes: string;
    generateAutoPo: boolean;
  }): Promise<CloseEndOfDayResult> {
    this.requireAdmin();
    const preview = await this.previewEndOfDay(params.storeDayId);
    if (preview.openShiftCount > 0) {
      throw new ApiError(
        `Masih ada ${preview.openShiftCount} shift OPEN (${preview.openShiftCashiers.join(', ')}). Tutup semua shift kasir terlebih dahulu.`,
        'SHIFT_OPEN'
      );
    }

    const variance = params.actualCash - preview.expectedCash;
    const tolerance = preview.cashToleranceAmount;
    const exceeds = Math.abs(variance) > tolerance;
    if (exceeds && !params.varianceReason.trim()) {
      throw new ApiError('Selisih kas melebihi batas toleransi. Isi alasan selisih terlebih dahulu.', 'VARIANCE_EXCEEDED');
    }
    if (exceeds && !params.varianceApproved) {
      throw new ApiError('Centang persetujuan Supervisor / Owner untuk selisih kas di atas toleransi.', 'APPROVAL_REQUIRED');
    }

    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    let createdAutoPos: PurchaseOrder[] = [];
    if (params.generateAutoPo && preview.autoPoPreview && preview.autoPoPreview.eligibleItems.length > 0) {
      createdAutoPos = await this.createPurchaseOrdersSplit({
        branchId: preview.storeDay.branchId,
        items: preview.autoPoPreview.eligibleItems.map((i) => ({ productId: i.productId, orderedQty: i.orderedQty })),
        poType: 'AUTO_EOD',
        notes: `PO Otomatis EOD PKM (${FormatUtils.apiDateToDisplay(preview.storeDay.businessDate)})`,
        storeDayId: preview.storeDay.id,
      }).catch(() => []);
    }

    const nextAudit: StoreDayAuditEntry[] = [
      ...preview.storeDay.auditTrail,
      { timestamp: now, actor, action: 'EOD_CLOSE', notes: `EOD ditutup • Omzet ${FormatUtils.formatRupiah(preview.netSales)}` },
    ];
    if (createdAutoPos.length > 0) {
      nextAudit.push({
        timestamp: now,
        actor,
        action: 'AUTO_EOD_PO',
        notes: `PO Otomatis EOD: ${createdAutoPos.map((p) => p.poNumber).join(', ')}`,
      });
    }

    const closedDay: StoreDay = {
      ...preview.storeDay,
      sodStatus: 'CLOSED',
      eodStatus: 'SENT_TO_HO',
      closedBy: actor,
      closedAt: now,
      totalTxCount: preview.totalTxCount,
      voidTxCount: preview.voidTxCount,
      voidTxAmount: preview.voidTxAmount,
      grossSales: preview.grossSales,
      totalDiscount: preview.totalDiscount,
      totalRedeemDiscount: preview.totalRedeemDiscount,
      totalTax: preview.totalTax,
      netSales: preview.netSales,
      totalCost: preview.totalCost,
      grossProfit: preview.grossProfit,
      cashSales: preview.cashSales,
      qrisSales: preview.qrisSales,
      transferSales: preview.transferSales,
      debitSales: preview.debitSales,
      nonCashSales: preview.nonCashSales,
      totalShiftOpeningCash: preview.totalShiftOpeningCash,
      safeDropsTotal: preview.safeDropsTotal,
      cashExpensesTotal: preview.cashExpensesTotal,
      stockMutationCount: preview.stockMutationCount,
      expectedCash: preview.expectedCash,
      actualCash: params.actualCash,
      cashVariance: variance,
      cashToleranceAmount: tolerance,
      varianceReason: params.varianceReason.trim(),
      varianceApproved: exceeds ? params.varianceApproved : true,
      varianceApprovedBy: exceeds ? actor : '',
      actualQrisSettlement: params.actualQrisSettlement,
      actualTransferSettlement: params.actualTransferSettlement,
      actualDebitSettlement: params.actualDebitSettlement,
      nonCashVariance:
        params.actualQrisSettlement + params.actualTransferSettlement + params.actualDebitSettlement - preview.nonCashSales,
      isLocked: true,
      notes: params.notes.trim(),
      autoPoId: createdAutoPos[0]?.id || '',
      autoPoNumber: createdAutoPos.map((p) => p.poNumber).join(', '),
      autoPoItemCount: createdAutoPos.reduce((s, p) => s + p.items.length, 0),
      auditTrail: nextAudit,
      updatedAt: now,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.storeDays = [closedDay, ...seed.storeDays.filter((d) => d.id !== closedDay.id)];
      return { storeDay: closedDay, queuedOffline: false, createdAutoPos };
    }

    const db = this.getDb();
    await setDoc(
      doc(db, 'store_days', closedDay.id),
      {
        ...closedDay,
        deviceChecked: FirestoreMappers.boolToFlag(closedDay.deviceChecked),
        stockValidated: FirestoreMappers.boolToFlag(closedDay.stockValidated),
        varianceApproved: FirestoreMappers.boolToFlag(closedDay.varianceApproved),
        isLocked: 'TRUE',
        auditTrailJson: JSON.stringify(closedDay.auditTrail),
      },
      { merge: true }
    );
    await updateDoc(doc(db, 'branches', preview.storeDay.branchId), { activeBusinessDate: '', updatedAt: now }).catch(() => {});
    return { storeDay: closedDay, queuedOffline: false, createdAutoPos };
  }

  async reopenEndOfDay(storeDayId: string, reason: string): Promise<StoreDay> {
    this.requireOwner();
    const cleanReason = reason.trim();
    if (!cleanReason) throw new ApiError('Alasan buka ulang EOD wajib diisi.', 'VALIDATION');
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const target = seed.storeDays.find((d) => d.id === storeDayId);
      if (!target) throw new ApiError('Data EOD tidak ditemukan.', 'VALIDATION');
      const reopened: StoreDay = {
        ...target,
        sodStatus: 'OPEN',
        eodStatus: 'REOPENED',
        isLocked: false,
        unlockedBy: actor,
        unlockedAt: now,
        unlockReason: cleanReason,
        auditTrail: [...target.auditTrail, { timestamp: now, actor, action: 'EOD_UNLOCK', notes: cleanReason }],
        updatedAt: now,
      };
      seed.storeDays = seed.storeDays.map((d) => (d.id === storeDayId ? reopened : d));
      return reopened;
    }

    const db = this.getDb();
    const ref = doc(db, 'store_days', storeDayId);
    const snap = await this.getSmartDoc(ref);
    if (!snap.exists() || isSoftDeleted(snap)) throw new ApiError('Data EOD tidak ditemukan.', 'VALIDATION');
    const day = FirestoreMappers.toStoreDay(snap);
    const updatedAudit = [...day.auditTrail, { timestamp: now, actor, action: 'EOD_UNLOCK', notes: `Owner membuka ulang EOD: ${cleanReason}` }];
    const reopened: StoreDay = {
      ...day,
      sodStatus: 'OPEN',
      eodStatus: 'REOPENED',
      isLocked: false,
      unlockedBy: actor,
      unlockedAt: now,
      unlockReason: cleanReason,
      auditTrail: updatedAudit,
      updatedAt: now,
    };
    await updateDoc(ref, {
      sodStatus: 'OPEN',
      eodStatus: 'REOPENED',
      isLocked: 'FALSE',
      unlockedBy: actor,
      unlockedAt: now,
      unlockReason: cleanReason,
      auditTrailJson: JSON.stringify(updatedAudit),
      updatedAt: now,
    });
    return reopened;
  }

  async getBranchDayMonitors(): Promise<BranchDayMonitorItem[]> {
    this.requireDcManager();
    const [branches, allDays, allShifts] = await Promise.all([
      this.getBranches(),
      this.getStoreDays('', 'ALL'),
      this.getShifts('', 'ALL'),
    ]);
    const todayApi = FormatUtils.todayApiDate();

    return branches
      .filter((b) => b.isActive)
      .map((branch) => {
        const bDays = allDays.filter((d) => d.branchId === branch.id);
        const todayStoreDay = bDays.find((d) => d.businessDate === todayApi) || null;
        const latestStoreDay = bDays[0] || null;
        const unclosedPreviousDay = bDays.find((d) => d.sodStatus === 'OPEN' && !d.isLocked && d.businessDate !== todayApi) || null;
        const openShiftCount = allShifts.filter((s) => s.branchId === branch.id && s.status === 'OPEN').length;
        const alerts: string[] = [];
        if (unclosedPreviousDay) alerts.push(`Hari kemarin (${FormatUtils.apiDateToDisplay(unclosedPreviousDay.businessDate)}) belum EOD`);
        if (openShiftCount > 0) alerts.push(`${openShiftCount} shift masih OPEN`);
        const statusLabel = unclosedPreviousDay
          ? 'TUNGGAK EOD'
          : todayStoreDay
            ? todayStoreDay.isLocked
              ? 'EOD SELESAI'
              : 'OPERASIONAL AKTIF'
            : 'BELUM SOD';
        return {
          branch,
          targetDate: todayApi,
          latestStoreDay,
          todayStoreDay,
          unclosedPreviousDay,
          openShiftCount,
          statusLabel,
          alerts,
          hasAlert: alerts.length > 0,
        };
      });
  }

  // ==================== PKM & AUTO-PO ====================

  async calculateBranchPkmSuggestions(branchId = this.activeBranchId(), windowDaysOverride?: number | null): Promise<PkmCalculationItem[]> {
    const [prods, txs] = await Promise.all([
      this.getProducts(),
      this.getTransactions({ branchFilter: branchId }),
    ]);
    const bsMap = await this.resolveBranchStocksMap(branchId);
    return buildPkmCalculations(branchId, prods, bsMap, txs, windowDaysOverride);
  }

  async saveProductPkmConfig(params: {
    branchId: string;
    productId: string;
    pkmQty: number;
    minStock: number;
    displayMinCapacity: number;
    maxStockCapacity: number;
    leadTimeDays: number;
    safetyStockDays: number;
    shelfLifeDays: number;
    pkmWindowDays: number;
    minItemOrderQty: number;
    skipBelowMinor: boolean;
  }): Promise<void> {
    this.requireAdmin();
    const now = FormatUtils.nowJakartaTimestamp();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.products = seed.products.map((p) =>
        p.id === params.productId ? { ...p, ...params } : p
      );
      return;
    }
    const bsId = this.branchStockDocId(params.branchId, params.productId);
    await setDoc(
      doc(this.getDb(), 'branch_stocks', bsId),
      {
        id: bsId,
        branchId: params.branchId,
        productId: params.productId,
        pkmQty: Math.max(0, params.pkmQty),
        minStock: Math.max(0, params.minStock),
        displayMinCapacity: Math.max(0, params.displayMinCapacity),
        maxStockCapacity: Math.max(0, params.maxStockCapacity),
        leadTimeDays: Math.max(1, params.leadTimeDays),
        safetyStockDays: Math.max(0, params.safetyStockDays),
        shelfLifeDays: Math.max(0, params.shelfLifeDays),
        pkmWindowDays: Math.max(7, Math.min(90, params.pkmWindowDays)),
        minItemOrderQty: Math.max(1, params.minItemOrderQty),
        skipBelowMinor: FirestoreMappers.boolToFlag(params.skipBelowMinor),
        pkmUpdatedAt: now,
        updatedAt: now,
        isDeleted: 'FALSE',
      },
      { merge: true }
    );
  }

  async applyRecalculatedPkmForBranch(branchId = this.activeBranchId(), windowDaysOverride?: number | null): Promise<number> {
    this.requireAdmin();
    const calcs = await this.calculateBranchPkmSuggestions(branchId, windowDaysOverride);
    const now = FormatUtils.nowJakartaTimestamp();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const map = new Map(calcs.map((c) => [c.productId, c]));
      seed.products = seed.products.map((p) => {
        const c = map.get(p.id);
        return c ? { ...p, pkmQty: c.recommendedPkmQty, avgDailySales: c.avgDailySales } : p;
      });
      return calcs.length;
    }
    const db = this.getDb();
    const batch = writeBatch(db);
    calcs.forEach((c) => {
      const bsId = this.branchStockDocId(branchId, c.productId);
      batch.set(
        doc(db, 'branch_stocks', bsId),
        {
          id: bsId,
          branchId,
          productId: c.productId,
          pkmQty: c.recommendedPkmQty,
          avgDailySales: c.avgDailySales,
          pkmWindowDays: c.windowDays,
          pkmUpdatedAt: now,
          updatedAt: now,
          isDeleted: 'FALSE',
        },
        { merge: true }
      );
    });
    await batch.commit();
    return calcs.length;
  }

  async previewAutoPoForBranch(branchId = this.activeBranchId()): Promise<AutoPoPreviewSummary> {
    const [prods, calcs, suppliers] = await Promise.all([
      this.getProducts(),
      this.calculateBranchPkmSuggestions(branchId),
      this.getSuppliers().catch(() => []),
    ]);
    const branchName = this.cachedBranches.find((b) => b.id === branchId)?.name || branchId;
    return buildAutoPoPreview(branchId, branchName, prods, calcs, suppliers);
  }

  // ==================== PURCHASE ORDERS ====================

  async getPurchaseOrders(statusFilter = '', branchFilter = ''): Promise<PurchaseOrder[]> {
    this.requireAdmin();
    const effBranch = this.resolveLogisticsBranchFilter(branchFilter);
    let list: PurchaseOrder[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().purchaseOrders;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'purchase_orders'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toPurchaseOrder);
    }
    return list
      .filter((po) => this.matchesBranchFilter(po.branchId, effBranch) && (!statusFilter || po.status.toUpperCase() === statusFilter.toUpperCase()))
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async createPurchaseOrdersSplit(params: {
    branchId: string;
    items: PurchaseOrderItemInput[];
    poType?: string;
    notes: string;
    storeDayId?: string;
  }): Promise<PurchaseOrder[]> {
    this.requireAdmin();
    const valid = params.items.filter((i) => i.orderedQty > 0);
    if (!valid.length) throw new ApiError('Isi minimal 1 produk dengan Qty order > 0.', 'VALIDATION');
    const [prods, suppliers, branches] = await Promise.all([
      this.getProducts(),
      this.getSuppliers().catch(() => []),
      this.getBranches().catch(() => this.cachedBranches),
    ]);
    const prodMap = new Map(prods.map((p) => [p.id, p]));
    const branchName = branches.find((b) => b.id === params.branchId)?.name || this.activeBranchName();

    const fullItems: PurchaseOrderItem[] = valid.map((inp) => {
      const p = prodMap.get(inp.productId);
      if (!p) throw new ApiError(`Produk ${inp.productId} tidak ditemukan.`, 'VALIDATION');
      const sup = suppliers.find((s) => s.isActive && s.productIds.includes(p.id));
      const cost = inp.unitCostPrice && inp.unitCostPrice > 0 ? inp.unitCostPrice : p.costPrice;
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        unit: p.unit,
        supplierId: sup?.id || '',
        supplierName: sup?.name || '',
        pkmQty: p.pkmQty,
        currentStock: p.stock,
        inTransitQty: p.inTransitQty,
        needQty: Math.max(0, p.pkmQty - (p.stock + p.inTransitQty)),
        minorQty: p.minorQty,
        minItemOrderQty: p.minItemOrderQty,
        suggestedQty: inp.orderedQty,
        orderedQty: inp.orderedQty,
        unitCostPrice: cost,
        estimatedSubtotal: inp.orderedQty * cost,
        isBkl: p.isBkl,
        isSkippedBelowMinor: false,
        skipReason: '',
      };
    });

    const bklItems = fullItems.filter((i) => i.isBkl);
    const dcItems = fullItems.filter((i) => !i.isBkl);
    const now = FormatUtils.nowJakartaTimestamp();
    const apiDate = FormatUtils.todayApiDate();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const results: PurchaseOrder[] = [];

    const savePoChunk = async (chunkItems: PurchaseOrderItem[], isBkl: boolean, suffix: string) => {
      if (!chunkItems.length) return;
      const poId = `PO-${this.branchCodeTag(params.branchId) || params.branchId}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}${suffix}`;
      const status = isBkl ? 'BKL_DRAFT_SUPPLIER' : 'SUBMITTED';
      const poType = params.poType === 'AUTO_EOD' ? (isBkl ? 'AUTO_EOD_BKL' : 'AUTO_EOD') : isBkl ? 'MANUAL_BKL' : 'MANUAL';
      const firstSup = chunkItems.find((i) => i.supplierId);
      const po: PurchaseOrder = {
        id: poId,
        poNumber: poId,
        poDate: apiDate,
        businessDate: apiDate,
        storeDayId: params.storeDayId || '',
        branchId: params.branchId,
        branchName,
        supplierId: firstSup?.supplierId || '',
        supplierName: firstSup?.supplierName || (isBkl ? 'Supplier BKL Langsung' : 'Gudang DC'),
        poType,
        status,
        isBklPo: isBkl,
        items: chunkItems,
        skippedItems: [],
        totalOrderedQty: chunkItems.reduce((s, i) => s + i.orderedQty, 0),
        totalEstimatedAmount: chunkItems.reduce((s, i) => s + i.estimatedSubtotal, 0),
        minOrderAmountRequired: 0,
        minOrderQtyRequired: 0,
        belowMinNoteWarning: '',
        notes: params.notes.trim(),
        createdBy: actor,
        createdAt: now,
        approvedBy: '',
        approvedAt: '',
        receivedBy: '',
        receivedAt: '',
        rejectedBy: '',
        rejectedAt: '',
        rejectReason: '',
        masterPoId: '',
        masterPoNumber: '',
        transferId: '',
        transferNumber: '',
        updatedAt: now,
        isPendingSync: false,
      };
      if (isPreviewSandbox()) {
        const seed = this.initSandboxIfEmpty();
        seed.purchaseOrders = [po, ...seed.purchaseOrders];
      } else {
        await setDoc(doc(this.getDb(), 'purchase_orders', poId), {
          ...po,
          isBklPo: FirestoreMappers.boolToFlag(po.isBklPo),
          itemsJson: JSON.stringify(po.items),
          skippedItemsJson: '[]',
          isDeleted: 'FALSE',
        });
      }
      results.push(po);
    };

    await savePoChunk(dcItems, false, '');
    await savePoChunk(bklItems, true, '-BKL');
    return results;
  }

  async approvePurchaseOrder(poId: string): Promise<StockTransfer> {
    return this.dispatchBranchPoFromDcStock(poId);
  }

  async dispatchBranchPoFromDcStock(poId: string): Promise<StockTransfer> {
    this.requireDcManager();
    const pos = await this.getPurchaseOrders('', 'ALL');
    const po = pos.find((p) => p.id === poId);
    if (!po) throw new ApiError('Purchase Order tidak ditemukan.', 'VALIDATION');
    if (po.isBklPo || po.status === 'BKL_DRAFT_SUPPLIER') {
      throw new ApiError('PO BKL dikirim langsung oleh supplier ke cabang, bukan dari stok DC.', 'VALIDATION');
    }
    const dcBranch = this.cachedBranches.find((b) => b.isHeadOffice) || this.cachedBranches[0];
    if (!dcBranch) throw new ApiError('Cabang Pusat / DC belum dikonfigurasi.', 'VALIDATION');

    const transfer = await this.createAndDispatchStockTransfer({
      sourceBranchId: dcBranch.id,
      targetBranchId: po.branchId,
      items: po.items.map((i) => ({ productId: i.productId, qty: i.orderedQty })),
      notes: `Pemenuhan ${po.poNumber}`,
      transferType: 'PO_FULFILLMENT',
      sourcePoId: po.id,
      sourcePoNumber: po.poNumber,
    });

    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.purchaseOrders = seed.purchaseOrders.map((p) =>
        p.id === po.id
          ? {
              ...p,
              status: 'APPROVED_IN_TRANSIT',
              approvedBy: actor,
              approvedAt: now,
              transferId: transfer.id,
              transferNumber: transfer.transferNumber,
              updatedAt: now,
            }
          : p
      );
    } else {
      await updateDoc(doc(this.getDb(), 'purchase_orders', po.id), {
        status: 'APPROVED_IN_TRANSIT',
        approvedBy: actor,
        approvedAt: now,
        transferId: transfer.id,
        transferNumber: transfer.transferNumber,
        updatedAt: now,
      });
    }
    return transfer;
  }

  async rejectPurchaseOrder(poId: string, reason: string): Promise<PurchaseOrder> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const cleanReason = reason.trim() || 'Ditolak Admin DC / Owner';
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let out: PurchaseOrder | null = null;
      seed.purchaseOrders = seed.purchaseOrders.map((p) => {
        if (p.id === poId) {
          out = { ...p, status: 'REJECTED', rejectedBy: actor, rejectedAt: now, rejectReason: cleanReason, updatedAt: now };
          return out;
        }
        return p;
      });
      if (!out) throw new ApiError('PO tidak ditemukan.', 'VALIDATION');
      return out;
    }
    const db = this.getDb();
    await updateDoc(doc(db, 'purchase_orders', poId), {
      status: 'REJECTED',
      rejectedBy: actor,
      rejectedAt: now,
      rejectReason: cleanReason,
      updatedAt: now,
    });
    const list = await this.getPurchaseOrders('', 'ALL');
    return list.find((p) => p.id === poId)!;
  }

  async receivePurchaseOrder(poId: string): Promise<PurchaseOrder> {
    this.requireAdmin();
    const pos = await this.getPurchaseOrders('', 'ALL');
    const po = pos.find((p) => p.id === poId);
    if (!po) throw new ApiError('PO tidak ditemukan.', 'VALIDATION');

    if (po.transferId) {
      await this.receiveStockTransfer(po.transferId);
    } else if (po.isBklPo) {
      await this.receiveSupplierInvoice({
        supplierId: po.supplierId || (await this.getSuppliers())[0]?.id || '',
        invoiceNumber: `FKT-${po.poNumber}`,
        invoiceDate: FormatUtils.todayApiDate(),
        items: po.items.map((i) => ({ productId: i.productId, qty: i.orderedQty, unitCostPrice: i.unitCostPrice })),
        recordAsExpense: false,
        paymentStatus: 'UNPAID',
        paidAmount: 0,
        dueDate: FormatUtils.dateOffsetApiDate(-14),
        notes: `Penerimaan PO BKL ${po.poNumber}`,
        isBklInvoice: true,
      });
    }

    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const updated: PurchaseOrder = { ...po, status: 'RECEIVED', receivedBy: actor, receivedAt: now, updatedAt: now };
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.purchaseOrders = seed.purchaseOrders.map((p) => (p.id === poId ? updated : p));
    } else {
      await updateDoc(doc(this.getDb(), 'purchase_orders', poId), {
        status: 'RECEIVED',
        receivedBy: actor,
        receivedAt: now,
        updatedAt: now,
      });
    }
    return updated;
  }

  // ==================== STOCK TRANSFERS ====================

  async getStockTransfers(statusFilter = '', branchFilter = ''): Promise<StockTransfer[]> {
    this.requireAdmin();
    const effBranch = this.resolveLogisticsBranchFilter(branchFilter);
    let list: StockTransfer[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().stockTransfers;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'stock_transfers'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toStockTransfer);
    }
    return list
      .filter((t) => {
        if (effBranch && effBranch.toUpperCase() !== 'ALL') {
          if (t.sourceBranchId !== effBranch && t.targetBranchId !== effBranch) return false;
        }
        if (statusFilter && t.status.toUpperCase() !== statusFilter.toUpperCase()) return false;
        return true;
      })
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.dispatchedAt || b.transferDate) - FormatUtils.parseTimestampMillis(a.dispatchedAt || a.transferDate));
  }

  async createAndDispatchStockTransfer(params: {
    sourceBranchId: string;
    targetBranchId: string;
    items: StockTransferItemInput[];
    notes: string;
    transferType?: string;
    sourcePoId?: string;
    sourcePoNumber?: string;
  }): Promise<StockTransfer> {
    this.requireAdmin();
    if (params.sourceBranchId === params.targetBranchId) {
      throw new ApiError('Cabang asal dan cabang tujuan tidak boleh sama.', 'VALIDATION');
    }
    const valid = params.items.filter((i) => i.qty > 0);
    if (!valid.length) throw new ApiError('Pilih minimal 1 item transfer dengan Qty > 0.', 'VALIDATION');
    const [branches, prods] = await Promise.all([this.getBranches().catch(() => this.cachedBranches), this.getProducts()]);
    const prodMap = new Map(prods.map((p) => [p.id, p]));
    const srcName = branches.find((b) => b.id === params.sourceBranchId)?.name || params.sourceBranchId;
    const dstName = branches.find((b) => b.id === params.targetBranchId)?.name || params.targetBranchId;
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();

    const trfItems: StockTransferItem[] = valid.map((it) => {
      const p = prodMap.get(it.productId);
      if (!p) throw new ApiError(`Produk ${it.productId} tidak ditemukan.`, 'VALIDATION');
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        unit: p.unit,
        qty: it.qty,
        costPrice: p.costPrice,
        subtotal: it.qty * p.costPrice,
      };
    });

    const trfId = `TRF-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
    const trf: StockTransfer = {
      id: trfId,
      transferNumber: trfId,
      transferDate: FormatUtils.todayApiDate(),
      sourceBranchId: params.sourceBranchId,
      sourceBranchName: srcName,
      targetBranchId: params.targetBranchId,
      targetBranchName: dstName,
      status: 'IN_TRANSIT',
      items: trfItems,
      totalQty: trfItems.reduce((s, i) => s + i.qty, 0),
      totalValue: trfItems.reduce((s, i) => s + i.subtotal, 0),
      notes: params.notes.trim(),
      dispatchedBy: actor,
      dispatchedAt: now,
      receivedBy: '',
      receivedAt: '',
      cancelledBy: '',
      cancelledAt: '',
      cancelReason: '',
      transferMode: 'DRAFT_RESERVE',
      transferType: params.transferType || 'STANDARD',
      sourcePoId: params.sourcePoId || '',
      sourcePoNumber: params.sourcePoNumber || '',
      receiptTimestampMillis: 0,
      updatedAt: now,
      isPendingSync: false,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.stockTransfers = [trf, ...seed.stockTransfers];
      return trf;
    }

    const db = this.getDb();
    await runTransaction(db, async (tx: FsTransaction) => {
      for (const it of trfItems) {
        const srcBsRef = doc(db, 'branch_stocks', this.branchStockDocId(params.sourceBranchId, it.productId));
        const dstBsRef = doc(db, 'branch_stocks', this.branchStockDocId(params.targetBranchId, it.productId));
        const [srcSnap, dstSnap] = await Promise.all([tx.get(srcBsRef), tx.get(dstBsRef)]);
        const srcBs = srcSnap.exists() ? FirestoreMappers.toBranchStock(srcSnap) : null;
        const dstBs = dstSnap.exists() ? FirestoreMappers.toBranchStock(dstSnap) : null;
        tx.set(
          srcBsRef,
          { id: srcBsRef.id, branchId: params.sourceBranchId, branchName: srcName, productId: it.productId, reservedQty: (srcBs?.reservedQty ?? 0) + it.qty, updatedAt: now, isDeleted: 'FALSE' },
          { merge: true }
        );
        tx.set(
          dstBsRef,
          { id: dstBsRef.id, branchId: params.targetBranchId, branchName: dstName, productId: it.productId, inTransitQty: (dstBs?.inTransitQty ?? 0) + it.qty, updatedAt: now, isDeleted: 'FALSE' },
          { merge: true }
        );
      }
      tx.set(doc(db, 'stock_transfers', trfId), {
        ...trf,
        itemsJson: JSON.stringify(trfItems),
        isDeleted: 'FALSE',
      });
    });

    return trf;
  }

  async receiveStockTransfer(transferId: string): Promise<StockTransfer> {
    this.requireAdmin();
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const receiptTs = Date.now();

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const trf = seed.stockTransfers.find((t) => t.id === transferId);
      if (!trf) throw new ApiError('Dokumen transfer tidak ditemukan.', 'VALIDATION');
      if (trf.status !== 'IN_TRANSIT') throw new ApiError('Transfer sudah diproses.', 'VALIDATION');
      trf.items.forEach((it) => {
        const p = seed.products.find((pr) => pr.id === it.productId);
        if (p) {
          const before = p.stock;
          p.stock += it.qty;
          p.inTransitQty = Math.max(0, p.inTransitQty - it.qty);
          seed.stockLogs.unshift({
            id: `STK-TRFIN-${Date.now()}-${p.id}`,
            branchId: trf.targetBranchId,
            branchName: trf.targetBranchName,
            productId: p.id,
            productName: p.name,
            sku: p.sku,
            type: 'TRANSFER_IN',
            qtyChange: it.qty,
            stockBefore: before,
            stockAfter: p.stock,
            notes: `Terima transfer ${trf.transferNumber}`,
            createdBy: actor,
            createdAt: now,
          });
        }
      });
      const updated: StockTransfer = { ...trf, status: 'RECEIVED', receivedBy: actor, receivedAt: now, receiptTimestampMillis: receiptTs, updatedAt: now };
      seed.stockTransfers = seed.stockTransfers.map((t) => (t.id === transferId ? updated : t));
      return updated;
    }

    const db = this.getDb();
    return runTransaction(db, async (tx: FsTransaction) => {
      const ref = doc(db, 'stock_transfers', transferId);
      const snap = await tx.get(ref);
      if (!snap.exists() || isSoftDeleted(snap)) throw new ApiError('Dokumen transfer tidak ditemukan.', 'VALIDATION');
      const trf = FirestoreMappers.toStockTransfer(snap);
      if (trf.status !== 'IN_TRANSIT') throw new ApiError('Transfer sudah diproses.', 'VALIDATION');

      const srcCounterRef = doc(db, '_counters', this.scopedCounterDocId('STK', trf.sourceBranchId, dateKey));
      const dstCounterRef = doc(db, '_counters', this.scopedCounterDocId('STK', trf.targetBranchId, dateKey));
      const [srcCSnap, dstCSnap] = await Promise.all([tx.get(srcCounterRef), tx.get(dstCounterRef)]);
      let srcSeq = this.readCounterSeq(srcCSnap);
      let dstSeq = this.readCounterSeq(dstCSnap);

      for (const it of trf.items) {
        const srcBsRef = doc(db, 'branch_stocks', this.branchStockDocId(trf.sourceBranchId, it.productId));
        const dstBsRef = doc(db, 'branch_stocks', this.branchStockDocId(trf.targetBranchId, it.productId));
        const [srcSnap, dstSnap] = await Promise.all([tx.get(srcBsRef), tx.get(dstBsRef)]);
        const srcBs = srcSnap.exists() ? FirestoreMappers.toBranchStock(srcSnap) : null;
        const dstBs = dstSnap.exists() ? FirestoreMappers.toBranchStock(dstSnap) : null;

        const srcBefore = srcBs?.stock ?? 0;
        const srcAfter = Math.max(0, srcBefore - it.qty);
        const srcResAfter = Math.max(0, (srcBs?.reservedQty ?? 0) - it.qty);
        tx.set(srcBsRef, { id: srcBsRef.id, branchId: trf.sourceBranchId, productId: it.productId, stock: srcAfter, reservedQty: srcResAfter, updatedAt: now, isDeleted: 'FALSE' }, { merge: true });

        const dstBefore = dstBs?.stock ?? 0;
        const dstAfter = dstBefore + it.qty;
        const dstTransitAfter = Math.max(0, (dstBs?.inTransitQty ?? 0) - it.qty);
        tx.set(dstBsRef, { id: dstBsRef.id, branchId: trf.targetBranchId, productId: it.productId, stock: dstAfter, inTransitQty: dstTransitAfter, updatedAt: now, isDeleted: 'FALSE' }, { merge: true });

        srcSeq++;
        const sStk = this.scopedDocId('STK', trf.sourceBranchId, dateKey, srcSeq);
        tx.set(doc(db, 'stock_logs', sStk), {
          id: sStk, branchId: trf.sourceBranchId, branchName: trf.sourceBranchName, productId: it.productId, productName: it.productName, sku: it.sku,
          type: 'TRANSFER_OUT', qtyChange: -it.qty, stockBefore: srcBefore, stockAfter: srcAfter, referenceId: trf.id, notes: `Kirim transfer ${trf.transferNumber}`, createdBy: actor, createdAt: now, updatedAt: now, isDeleted: 'FALSE', _dk: dateKey,
        });

        dstSeq++;
        const dStk = this.scopedDocId('STK', trf.targetBranchId, dateKey, dstSeq);
        tx.set(doc(db, 'stock_logs', dStk), {
          id: dStk, branchId: trf.targetBranchId, branchName: trf.targetBranchName, productId: it.productId, productName: it.productName, sku: it.sku,
          type: 'TRANSFER_IN', qtyChange: it.qty, stockBefore: dstBefore, stockAfter: dstAfter, referenceId: trf.id, notes: `Terima transfer ${trf.transferNumber}`, createdBy: actor, createdAt: now, updatedAt: now, isDeleted: 'FALSE', _dk: dateKey,
        });
      }

      tx.set(srcCounterRef, { count: srcSeq, seq: srcSeq, updatedAt: now }, { merge: true });
      tx.set(dstCounterRef, { count: dstSeq, seq: dstSeq, updatedAt: now }, { merge: true });
      tx.update(ref, { status: 'RECEIVED', receivedBy: actor, receivedAt: now, receiptTimestampMillis: receiptTs, updatedAt: now });

      if (trf.sourcePoId) {
        tx.update(doc(db, 'purchase_orders', trf.sourcePoId), { status: 'RECEIVED', receivedBy: actor, receivedAt: now, updatedAt: now });
      }
      return { ...trf, status: 'RECEIVED', receivedBy: actor, receivedAt: now, receiptTimestampMillis: receiptTs, updatedAt: now };
    });
  }

  async cancelStockTransfer(transferId: string, reason: string): Promise<StockTransfer> {
    this.requireAdmin();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const cleanReason = reason.trim() || 'Dibatalkan';
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let updated: StockTransfer | null = null;
      seed.stockTransfers = seed.stockTransfers.map((t) => {
        if (t.id === transferId) {
          updated = { ...t, status: 'CANCELLED', cancelledBy: actor, cancelledAt: now, cancelReason: cleanReason, updatedAt: now };
          return updated;
        }
        return t;
      });
      if (!updated) throw new ApiError('Dokumen transfer tidak ditemukan.', 'VALIDATION');
      return updated;
    }

    const db = this.getDb();
    return runTransaction(db, async (tx: FsTransaction) => {
      const ref = doc(db, 'stock_transfers', transferId);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new ApiError('Dokumen transfer tidak ditemukan.', 'VALIDATION');
      const trf = FirestoreMappers.toStockTransfer(snap);
      if (trf.status !== 'IN_TRANSIT') throw new ApiError('Hanya transfer IN_TRANSIT yang dapat dibatalkan.', 'VALIDATION');

      for (const it of trf.items) {
        const srcRef = doc(db, 'branch_stocks', this.branchStockDocId(trf.sourceBranchId, it.productId));
        const dstRef = doc(db, 'branch_stocks', this.branchStockDocId(trf.targetBranchId, it.productId));
        const [sSnap, dSnap] = await Promise.all([tx.get(srcRef), tx.get(dstRef)]);
        const sBs = sSnap.exists() ? FirestoreMappers.toBranchStock(sSnap) : null;
        const dBs = dSnap.exists() ? FirestoreMappers.toBranchStock(dSnap) : null;
        tx.set(srcRef, { reservedQty: Math.max(0, (sBs?.reservedQty ?? 0) - it.qty), updatedAt: now }, { merge: true });
        tx.set(dstRef, { inTransitQty: Math.max(0, (dBs?.inTransitQty ?? 0) - it.qty), updatedAt: now }, { merge: true });
      }
      tx.update(ref, { status: 'CANCELLED', cancelledBy: actor, cancelledAt: now, cancelReason: cleanReason, updatedAt: now });
      return { ...trf, status: 'CANCELLED', cancelledBy: actor, cancelledAt: now, cancelReason: cleanReason, updatedAt: now };
    });
  }

  // ==================== DC HUB: MASTER PO & SKU ACTIVATION ====================

  async getBranchSkuActivationCatalog(branchId: string): Promise<BranchSkuActivationItem[]> {
    this.requireDcManager();
    const [prods, bsMap] = await Promise.all([this.getProducts(), this.resolveBranchStocksMap(branchId)]);
    return prods.map((p) => {
      const bs = bsMap[p.id];
      return {
        product: p,
        isActiveAtBranch: bs?.isActiveAtBranch ?? p.isActiveAtBranch,
        branchStock: bs?.stock ?? 0,
        pkmQty: bs?.pkmQty ?? p.pkmQty,
      };
    });
  }

  async activateBranchSkus(branchId: string, productIds: string[], active: boolean): Promise<number> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const set = new Set(productIds);
      seed.products = seed.products.map((p) => (set.has(p.id) ? { ...p, isActiveAtBranch: active } : p));
      return productIds.length;
    }
    const db = this.getDb();
    const batch = writeBatch(db);
    productIds.forEach((pid) => {
      const bsId = this.branchStockDocId(branchId, pid);
      batch.set(
        doc(db, 'branch_stocks', bsId),
        { id: bsId, branchId, productId: pid, isActiveAtBranch: FirestoreMappers.boolToFlag(active), updatedAt: now, isDeleted: 'FALSE' },
        { merge: true }
      );
    });
    await batch.commit();
    return productIds.length;
  }

  async getDcMasterPos(statusFilter = ''): Promise<DcMasterPo[]> {
    this.requireDcManager();
    let list: DcMasterPo[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().dcMasterPos;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'dc_master_pos'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toDcMasterPo);
    }
    return list
      .filter((m) => !statusFilter || m.status.toUpperCase() === statusFilter.toUpperCase())
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async consolidateBranchPosToMasterPo(branchPoIds: string[], notes = ''): Promise<DcMasterPo[]> {
    this.requireDcManager();
    if (!branchPoIds.length) throw new ApiError('Pilih minimal 1 PO cabang.', 'VALIDATION');
    const [allPos, suppliers, branches] = await Promise.all([
      this.getPurchaseOrders('', 'ALL'),
      this.getSuppliers(),
      this.getBranches(),
    ]);
    const dcBranch = branches.find((b) => b.isHeadOffice) || branches[0];
    if (!dcBranch) throw new ApiError('Cabang Pusat / DC belum ditemukan.', 'VALIDATION');
    const selectedPos = allPos.filter((po) => branchPoIds.includes(po.id) && !po.isBklPo);
    if (!selectedPos.length) throw new ApiError('Tidak ada PO reguler yang valid untuk dikonsolidasi.', 'VALIDATION');

    const bySup = new Map<string, PurchaseOrder[]>();
    selectedPos.forEach((po) => {
      const sid = po.supplierId || suppliers[0]?.id || 'UNASSIGNED';
      bySup.set(sid, [...(bySup.get(sid) || []), po]);
    });

    const now = FormatUtils.nowJakartaTimestamp();
    const apiDate = FormatUtils.todayApiDate();
    const dateKey = FormatUtils.todayDateKey();
    const actor = this.currentUsername();
    const created: DcMasterPo[] = [];

    for (const [supId, groupPos] of bySup.entries()) {
      const supName = suppliers.find((s) => s.id === supId)?.name || groupPos[0]?.supplierName || 'Supplier Umum';
      const itemMap = new Map<string, DcMasterPoItem>();
      groupPos.forEach((po) => {
        po.items.forEach((it) => {
          const cur = itemMap.get(it.productId);
          if (cur) {
            cur.requestedQty += it.orderedQty;
            cur.receivedQty += it.orderedQty;
            cur.subtotal = cur.requestedQty * cur.unitCostPrice;
          } else {
            itemMap.set(it.productId, {
              productId: it.productId,
              sku: it.sku,
              productName: it.productName,
              unit: it.unit,
              requestedQty: it.orderedQty,
              receivedQty: it.orderedQty,
              unitCostPrice: it.unitCostPrice,
              subtotal: it.orderedQty * it.unitCostPrice,
              isAddedOnReceipt: false,
              notes: '',
            });
          }
        });
      });

      const mergedItems = Array.from(itemMap.values());
      const masterId = `MPO-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
      const masterPo: DcMasterPo = {
        id: masterId,
        masterPoNumber: masterId,
        poDate: apiDate,
        dcBranchId: dcBranch.id,
        dcBranchName: dcBranch.name,
        supplierId: supId,
        supplierName: supName,
        poType: 'CONSOLIDATED',
        status: 'DRAFT',
        linkedBranchPoIds: groupPos.map((p) => p.id),
        linkedBranchPoNumbers: groupPos.map((p) => p.poNumber),
        items: mergedItems,
        totalRequestedQty: mergedItems.reduce((s, i) => s + i.requestedQty, 0),
        totalReceivedQty: mergedItems.reduce((s, i) => s + i.receivedQty, 0),
        totalAmount: mergedItems.reduce((s, i) => s + i.subtotal, 0),
        supplierInvoiceId: '',
        supplierInvoiceNumber: '',
        notes: notes.trim() || `Konsolidasi ${groupPos.length} PO cabang`,
        createdBy: actor,
        createdAt: now,
        sentAt: '',
        receivedBy: '',
        receivedAt: '',
        updatedAt: now,
        isPendingSync: false,
      };
      if (isPreviewSandbox()) {
        const seed = this.initSandboxIfEmpty();
        seed.dcMasterPos = [masterPo, ...seed.dcMasterPos];
        seed.purchaseOrders = seed.purchaseOrders.map((po) =>
          groupPos.some((g) => g.id === po.id)
            ? { ...po, status: 'CONSOLIDATED_TO_DC', masterPoId: masterId, masterPoNumber: masterId, updatedAt: now }
            : po
        );
      } else {
        const db = this.getDb();
        const batch = writeBatch(db);
        batch.set(doc(db, 'dc_master_pos', masterId), {
          ...masterPo,
          linkedBranchPoIdsJson: JSON.stringify(masterPo.linkedBranchPoIds),
          linkedBranchPoNumbersJson: JSON.stringify(masterPo.linkedBranchPoNumbers),
          itemsJson: JSON.stringify(masterPo.items),
          isDeleted: 'FALSE',
        });
        groupPos.forEach((po) => {
          batch.update(doc(db, 'purchase_orders', po.id), {
            status: 'CONSOLIDATED_TO_DC',
            masterPoId: masterId,
            masterPoNumber: masterId,
            updatedAt: now,
          });
        });
        await batch.commit();
      }
      created.push(masterPo);
    }
    return created;
  }

  async createDcBufferPo(params: { supplierId: string; items: PurchaseOrderItemInput[]; notes: string }): Promise<DcMasterPo> {
    this.requireDcManager();
    const valid = params.items.filter((i) => i.orderedQty > 0);
    if (!valid.length) throw new ApiError('Isi minimal 1 item dengan Qty > 0.', 'VALIDATION');
    const [suppliers, prods, branches] = await Promise.all([this.getSuppliers(), this.getProducts(), this.getBranches()]);
    const sup = suppliers.find((s) => s.id === params.supplierId);
    if (!sup) throw new ApiError('Supplier tidak ditemukan.', 'VALIDATION');
    const dcBranch = branches.find((b) => b.isHeadOffice) || branches[0];
    if (!dcBranch) throw new ApiError('Cabang Pusat / DC belum ditemukan.', 'VALIDATION');
    const prodMap = new Map(prods.map((p) => [p.id, p]));
    const items: DcMasterPoItem[] = valid.map((it) => {
      const p = prodMap.get(it.productId)!;
      const cost = it.unitCostPrice && it.unitCostPrice > 0 ? it.unitCostPrice : p.costPrice;
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        unit: p.unit,
        requestedQty: it.orderedQty,
        receivedQty: it.orderedQty,
        unitCostPrice: cost,
        subtotal: it.orderedQty * cost,
        isAddedOnReceipt: false,
        notes: '',
      };
    });
    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const id = `POB-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
    const masterPo: DcMasterPo = {
      id,
      masterPoNumber: id,
      poDate: FormatUtils.todayApiDate(),
      dcBranchId: dcBranch.id,
      dcBranchName: dcBranch.name,
      supplierId: sup.id,
      supplierName: sup.name,
      poType: 'BUFFER',
      status: 'DRAFT',
      linkedBranchPoIds: [],
      linkedBranchPoNumbers: [],
      items,
      totalRequestedQty: items.reduce((s, i) => s + i.requestedQty, 0),
      totalReceivedQty: items.reduce((s, i) => s + i.receivedQty, 0),
      totalAmount: items.reduce((s, i) => s + i.subtotal, 0),
      supplierInvoiceId: '',
      supplierInvoiceNumber: '',
      notes: params.notes.trim() || `PO Buffer Stok DC (${dcBranch.name})`,
      createdBy: this.currentUsername(),
      createdAt: now,
      sentAt: '',
      receivedBy: '',
      receivedAt: '',
      updatedAt: now,
      isPendingSync: false,
    };
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.dcMasterPos = [masterPo, ...seed.dcMasterPos];
    } else {
      await setDoc(doc(this.getDb(), 'dc_master_pos', id), {
        ...masterPo,
        linkedBranchPoIdsJson: '[]',
        linkedBranchPoNumbersJson: '[]',
        itemsJson: JSON.stringify(items),
        isDeleted: 'FALSE',
      });
    }
    return masterPo;
  }

  async sendDcMasterPoToSupplier(masterPoId: string): Promise<DcMasterPo> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    const list = await this.getDcMasterPos();
    const po = list.find((m) => m.id === masterPoId);
    if (!po) throw new ApiError('PO Induk DC tidak ditemukan.', 'VALIDATION');
    const updated: DcMasterPo = { ...po, status: 'SENT_TO_SUPPLIER', sentAt: now, updatedAt: now };
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.dcMasterPos = seed.dcMasterPos.map((m) => (m.id === masterPoId ? updated : m));
    } else {
      await updateDoc(doc(this.getDb(), 'dc_master_pos', masterPoId), { status: 'SENT_TO_SUPPLIER', sentAt: now, updatedAt: now });
    }
    return updated;
  }

  async receiptDcMasterPoToStock(params: {
    masterPoId: string;
    invoiceNumber: string;
    invoiceDate: string;
    adjustedItems: DcReceiptItemInput[];
    recordAsExpense: boolean;
    paymentStatus: 'PAID' | 'UNPAID' | 'PARTIAL';
    paidAmount: number;
    dueDate: string;
    notes: string;
  }): Promise<DcMasterPo> {
    this.requireDcManager();
    const list = await this.getDcMasterPos();
    const po = list.find((m) => m.id === params.masterPoId);
    if (!po) throw new ApiError('PO Induk DC tidak ditemukan.', 'VALIDATION');

    const inv = await this.receiveSupplierInvoice({
      supplierId: po.supplierId,
      invoiceNumber: params.invoiceNumber,
      invoiceDate: params.invoiceDate,
      items: params.adjustedItems.filter((i) => i.receivedQty > 0).map((i) => ({
        productId: i.productId,
        qty: i.receivedQty,
        unitCostPrice: i.unitCostPrice,
      })),
      recordAsExpense: params.recordAsExpense,
      paymentStatus: params.paymentStatus,
      paidAmount: params.paidAmount,
      dueDate: params.dueDate,
      notes: `Receipt DC Master PO ${po.masterPoNumber}. ${params.notes}`.trim(),
    });

    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const adjMap = new Map(params.adjustedItems.map((i) => [i.productId, i]));
    const updatedItems: DcMasterPoItem[] = po.items.map((it) => {
      const adj = adjMap.get(it.productId);
      const rQty = adj ? adj.receivedQty : 0;
      const cost = adj ? adj.unitCostPrice : it.unitCostPrice;
      return { ...it, receivedQty: rQty, unitCostPrice: cost, subtotal: rQty * cost, notes: adj?.notes || it.notes };
    });

    const updatedPo: DcMasterPo = {
      ...po,
      status: 'RECEIVED',
      items: updatedItems,
      totalReceivedQty: updatedItems.reduce((s, i) => s + i.receivedQty, 0),
      totalAmount: inv.totalAmount,
      supplierInvoiceId: inv.id,
      supplierInvoiceNumber: inv.invoiceNumber,
      receivedBy: actor,
      receivedAt: now,
      updatedAt: now,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.dcMasterPos = seed.dcMasterPos.map((m) => (m.id === po.id ? updatedPo : m));
      seed.purchaseOrders = seed.purchaseOrders.map((bpo) =>
        po.linkedBranchPoIds.includes(bpo.id) && bpo.status === 'CONSOLIDATED_TO_DC'
          ? { ...bpo, status: 'READY_TO_DISPATCH', updatedAt: now }
          : bpo
      );
    } else {
      const db = this.getDb();
      const batch = writeBatch(db);
      batch.update(doc(db, 'dc_master_pos', po.id), {
        status: 'RECEIVED',
        itemsJson: JSON.stringify(updatedItems),
        totalReceivedQty: updatedPo.totalReceivedQty,
        totalAmount: updatedPo.totalAmount,
        supplierInvoiceId: inv.id,
        supplierInvoiceNumber: inv.invoiceNumber,
        receivedBy: actor,
        receivedAt: now,
        updatedAt: now,
      });
      po.linkedBranchPoIds.forEach((bpoId) => {
        batch.update(doc(db, 'purchase_orders', bpoId), { status: 'READY_TO_DISPATCH', updatedAt: now });
      });
      await batch.commit();
    }
    return updatedPo;
  }

  // ==================== BRANCH RETURNS & DC BAD STOCK ====================

  async getBranchReturns(statusFilter = '', branchFilter = ''): Promise<BranchReturn[]> {
    this.requireAdmin();
    const effBranch = this.resolveLogisticsBranchFilter(branchFilter);
    let list: BranchReturn[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().branchReturns;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'branch_returns'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toBranchReturn);
    }
    return list
      .filter((r) => this.matchesBranchFilter(r.branchId, effBranch) && (!statusFilter || r.status.toUpperCase() === statusFilter.toUpperCase()))
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async createBranchReturn(params: {
    branchId: string;
    returnCode: 'BTA' | 'BRP' | 'BL' | 'BKE';
    blCondition?: 'SAVE_AT_BRANCH' | 'RETURN_TO_DC' | '';
    refTransferId?: string;
    items: BranchReturnInputItem[];
    notes: string;
  }): Promise<BranchReturn> {
    this.requireAdmin();
    const valid = params.items.filter((i) => i.qty > 0);
    if (!valid.length) throw new ApiError('Pilih minimal 1 item retur.', 'VALIDATION');
    const [branches, prods, transfers] = await Promise.all([
      this.getBranches(),
      this.getProducts(),
      this.getStockTransfers('', 'ALL'),
    ]);
    const storeBranch = branches.find((b) => b.id === params.branchId);
    const dcBranch = branches.find((b) => b.isHeadOffice) || branches[0];
    if (!storeBranch || !dcBranch) throw new ApiError('Cabang asal / DC tujuan tidak ditemukan.', 'VALIDATION');
    const refTransfer = params.refTransferId ? transfers.find((t) => t.id === params.refTransferId) : undefined;
    const isOver24h = Boolean(
      params.returnCode === 'BTA' &&
        refTransfer?.receiptTimestampMillis &&
        Date.now() - refTransfer.receiptTimestampMillis > 24 * 60 * 60 * 1000
    );
    const initialStatus = isOver24h ? 'PENDING_BTA_AUTH' : 'DRAFT_AT_DC';
    const prodMap = new Map(prods.map((p) => [p.id, p]));
    const items: BranchReturnItem[] = valid.map((it) => {
      const p = prodMap.get(it.productId)!;
      const cost = it.unitCostPrice && it.unitCostPrice > 0 ? it.unitCostPrice : p.costPrice;
      return {
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        unit: p.unit,
        qty: it.qty,
        unitCostPrice: cost,
        subtotal: it.qty * cost,
        reason: it.reason || params.returnCode,
      };
    });

    const now = FormatUtils.nowJakartaTimestamp();
    const dateKey = FormatUtils.todayDateKey();
    const id = `RTB-${this.branchCodeTag(params.branchId) || params.branchId}-${dateKey}-${Math.floor(1000 + Math.random() * 9000)}`;
    const ret: BranchReturn = {
      id,
      returnNumber: id,
      returnDate: FormatUtils.todayApiDate(),
      branchId: storeBranch.id,
      branchName: storeBranch.name,
      dcBranchId: dcBranch.id,
      dcBranchName: dcBranch.name,
      returnCode: params.returnCode,
      blCondition: params.blCondition || '',
      refTransferId: refTransfer?.id || '',
      refTransferNumber: refTransfer?.transferNumber || '',
      refReceiptTimestampMillis: refTransfer?.receiptTimestampMillis || 0,
      isOver24h,
      status: initialStatus,
      items,
      totalQty: items.reduce((s, i) => s + i.qty, 0),
      totalCostValue: items.reduce((s, i) => s + i.subtotal, 0),
      notes: params.notes.trim(),
      btaAuthorizedBy: '',
      btaAuthorizedAt: '',
      dcDecisionBy: '',
      dcDecisionAt: '',
      dcRejectReason: '',
      storeDisputeReason: '',
      storeAcceptedAt: '',
      ownerResolvedBy: '',
      ownerResolvedAt: '',
      ownerResolveNote: '',
      createdBy: this.currentUsername(),
      createdAt: now,
      updatedAt: now,
      isPendingSync: false,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.branchReturns = [ret, ...seed.branchReturns];
      return ret;
    }

    await setDoc(doc(this.getDb(), 'branch_returns', id), {
      ...ret,
      isOver24h: FirestoreMappers.boolToFlag(isOver24h),
      itemsJson: JSON.stringify(items),
      isDeleted: 'FALSE',
    });
    return ret;
  }

  async authorizeBtaOver24h(returnId: string): Promise<BranchReturn> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let updated: BranchReturn | null = null;
      seed.branchReturns = seed.branchReturns.map((r) => {
        if (r.id === returnId) {
          updated = { ...r, status: 'DRAFT_AT_DC', btaAuthorizedBy: actor, btaAuthorizedAt: now, updatedAt: now };
          return updated;
        }
        return r;
      });
      if (!updated) throw new ApiError('Retur tidak ditemukan.', 'VALIDATION');
      return updated;
    }
    const db = this.getDb();
    await updateDoc(doc(db, 'branch_returns', returnId), {
      status: 'DRAFT_AT_DC',
      btaAuthorizedBy: actor,
      btaAuthorizedAt: now,
      updatedAt: now,
    });
    const list = await this.getBranchReturns('', 'ALL');
    return list.find((r) => r.id === returnId)!;
  }

  async receiptBranchReturnByDc(returnId: string, ownerNote = ''): Promise<BranchReturn> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const list = await this.getBranchReturns('', 'ALL');
    const ret = list.find((r) => r.id === returnId);
    if (!ret) throw new ApiError('Dokumen retur cabang tidak ditemukan.', 'VALIDATION');

    const finalStatus = ownerNote ? 'RESOLVED_OWNER_DC' : 'RECEIVED_BY_DC';
    const updated: BranchReturn = {
      ...ret,
      status: finalStatus,
      dcDecisionBy: actor,
      dcDecisionAt: now,
      ownerResolvedBy: ownerNote ? actor : ret.ownerResolvedBy,
      ownerResolvedAt: ownerNote ? now : ret.ownerResolvedAt,
      ownerResolveNote: ownerNote || ret.ownerResolveNote,
      updatedAt: now,
    };

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      seed.branchReturns = seed.branchReturns.map((r) => (r.id === returnId ? updated : r));
      if (ret.returnCode === 'BRP' || ret.returnCode === 'BKE') {
        ret.items.forEach((it) => {
          seed.dcBadStocks.unshift({
            id: `BS-${Date.now()}-${it.productId}`,
            dcBranchId: ret.dcBranchId,
            sourceBranchId: ret.branchId,
            sourceBranchName: ret.branchName,
            sourceReturnId: ret.id,
            sourceReturnNumber: ret.returnNumber,
            returnCode: ret.returnCode,
            refTransferNumber: ret.refTransferNumber,
            productId: it.productId,
            sku: it.sku,
            productName: it.productName,
            unit: it.unit,
            qty: it.qty,
            unitCostPrice: it.unitCostPrice,
            totalLossCost: it.subtotal,
            reason: it.reason,
            status: 'ACTIVE',
            dispositionNotes: '',
            createdBy: actor,
            createdAt: now,
            resolvedBy: '',
            resolvedAt: '',
          });
        });
      }
      return updated;
    }

    const db = this.getDb();
    await updateDoc(doc(db, 'branch_returns', returnId), {
      status: finalStatus,
      dcDecisionBy: actor,
      dcDecisionAt: now,
      ownerResolvedBy: updated.ownerResolvedBy,
      ownerResolvedAt: updated.ownerResolvedAt,
      ownerResolveNote: updated.ownerResolveNote,
      updatedAt: now,
    });

    if (ret.returnCode === 'BRP' || ret.returnCode === 'BKE') {
      const batch = writeBatch(db);
      ret.items.forEach((it) => {
        const bsEntryId = `BAD-${FormatUtils.todayDateKey()}-${Math.floor(1000 + Math.random() * 9000)}`;
        batch.set(doc(db, 'dc_bad_stocks', bsEntryId), {
          id: bsEntryId,
          dcBranchId: ret.dcBranchId,
          sourceBranchId: ret.branchId,
          sourceBranchName: ret.branchName,
          sourceReturnId: ret.id,
          sourceReturnNumber: ret.returnNumber,
          returnCode: ret.returnCode,
          refTransferNumber: ret.refTransferNumber,
          productId: it.productId,
          sku: it.sku,
          productName: it.productName,
          unit: it.unit,
          qty: it.qty,
          unitCostPrice: it.unitCostPrice,
          totalLossCost: it.subtotal,
          reason: it.reason,
          status: 'ACTIVE',
          dispositionNotes: '',
          createdBy: actor,
          createdAt: now,
          resolvedBy: '',
          resolvedAt: '',
          isDeleted: 'FALSE',
        });
      });
      await batch.commit();
    }
    return updated;
  }

  async rejectBranchReturnByDc(returnId: string, reason: string): Promise<BranchReturn> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const cleanReason = reason.trim();
    if (!cleanReason) throw new ApiError('Alasan penolakan retur wajib diisi.', 'VALIDATION');
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let updated: BranchReturn | null = null;
      seed.branchReturns = seed.branchReturns.map((r) => {
        if (r.id === returnId) {
          updated = { ...r, status: 'REJECTED_DRAFT_TO_STORE', dcDecisionBy: actor, dcDecisionAt: now, dcRejectReason: cleanReason, updatedAt: now };
          return updated;
        }
        return r;
      });
      if (!updated) throw new ApiError('Retur tidak ditemukan.', 'VALIDATION');
      return updated;
    }
    await updateDoc(doc(this.getDb(), 'branch_returns', returnId), {
      status: 'REJECTED_DRAFT_TO_STORE',
      dcDecisionBy: actor,
      dcDecisionAt: now,
      dcRejectReason: cleanReason,
      updatedAt: now,
    });
    const list = await this.getBranchReturns('', 'ALL');
    return list.find((r) => r.id === returnId)!;
  }

  async acceptRejectedReturnByStore(returnId: string, ownerNote = ''): Promise<BranchReturn> {
    this.requireAdmin();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    const finalStatus = ownerNote ? 'RESOLVED_OWNER_STORE' : 'RESOLVED_STORE_ACCEPTED';
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let updated: BranchReturn | null = null;
      seed.branchReturns = seed.branchReturns.map((r) => {
        if (r.id === returnId) {
          updated = {
            ...r,
            status: finalStatus,
            storeAcceptedAt: now,
            ownerResolvedBy: ownerNote ? actor : r.ownerResolvedBy,
            ownerResolvedAt: ownerNote ? now : r.ownerResolvedAt,
            ownerResolveNote: ownerNote || r.ownerResolveNote,
            updatedAt: now,
          };
          return updated;
        }
        return r;
      });
      if (!updated) throw new ApiError('Retur tidak ditemukan.', 'VALIDATION');
      return updated;
    }
    await updateDoc(doc(this.getDb(), 'branch_returns', returnId), {
      status: finalStatus,
      storeAcceptedAt: now,
      ownerResolvedBy: ownerNote ? actor : '',
      ownerResolvedAt: ownerNote ? now : '',
      ownerResolveNote: ownerNote,
      updatedAt: now,
    });
    const list = await this.getBranchReturns('', 'ALL');
    return list.find((r) => r.id === returnId)!;
  }

  async disputeRejectedReturnByStore(returnId: string, reason: string): Promise<BranchReturn> {
    this.requireAdmin();
    const cleanReason = reason.trim();
    if (!cleanReason) throw new ApiError('Alasan sanggah wajib diisi.', 'VALIDATION');
    const now = FormatUtils.nowJakartaTimestamp();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let updated: BranchReturn | null = null;
      seed.branchReturns = seed.branchReturns.map((r) => {
        if (r.id === returnId) {
          updated = { ...r, status: 'DISPUTED_BACK_TO_DC', storeDisputeReason: cleanReason, updatedAt: now };
          return updated;
        }
        return r;
      });
      if (!updated) throw new ApiError('Retur tidak ditemukan.', 'VALIDATION');
      return updated;
    }
    await updateDoc(doc(this.getDb(), 'branch_returns', returnId), {
      status: 'DISPUTED_BACK_TO_DC',
      storeDisputeReason: cleanReason,
      updatedAt: now,
    });
    const list = await this.getBranchReturns('', 'ALL');
    return list.find((r) => r.id === returnId)!;
  }

  async ownerResolveBranchReturnDispute(returnId: string, winnerSide: 'STORE' | 'DC', note: string): Promise<BranchReturn> {
    this.requireOwner();
    const finalNote = note.trim() || `Keputusan final Owner (${winnerSide})`;
    if (winnerSide === 'STORE') {
      return this.receiptBranchReturnByDc(returnId, finalNote);
    }
    return this.acceptRejectedReturnByStore(returnId, finalNote);
  }

  async getDcBadStocks(statusFilter = ''): Promise<DcBadStockEntry[]> {
    this.requireDcManager();
    let list: DcBadStockEntry[];
    if (isPreviewSandbox()) {
      list = this.initSandboxIfEmpty().dcBadStocks;
    } else {
      const snap = await this.getSmartQuery(collection(this.getDb(), 'dc_bad_stocks'));
      list = snap.docs.filter((d) => !isSoftDeleted(d)).map(FirestoreMappers.toDcBadStockEntry);
    }
    return list
      .filter((e) => !statusFilter || e.status.toUpperCase() === statusFilter.toUpperCase())
      .sort((a, b) => FormatUtils.parseTimestampMillis(b.createdAt) - FormatUtils.parseTimestampMillis(a.createdAt));
  }

  async disposeDcBadStock(badStockId: string, actionStatus: 'WRITTEN_OFF' | 'CLAIMED_SUPPLIER', notes: string): Promise<DcBadStockEntry> {
    this.requireDcManager();
    const now = FormatUtils.nowJakartaTimestamp();
    const actor = this.currentUsername();
    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      let updated: DcBadStockEntry | null = null;
      seed.dcBadStocks = seed.dcBadStocks.map((e) => {
        if (e.id === badStockId) {
          updated = { ...e, status: actionStatus, dispositionNotes: notes.trim(), resolvedBy: actor, resolvedAt: now };
          return updated;
        }
        return e;
      });
      if (!updated) throw new ApiError('Bad Stock tidak ditemukan.', 'VALIDATION');
      return updated;
    }
    const db = this.getDb();
    await updateDoc(doc(db, 'dc_bad_stocks', badStockId), {
      status: actionStatus,
      dispositionNotes: notes.trim(),
      resolvedBy: actor,
      resolvedAt: now,
    });
    const list = await this.getDcBadStocks();
    return list.find((e) => e.id === badStockId)!;
  }

  // ==================== DATABASE MULTI-SHEET EXPORT ====================

  async fetchAllDatabaseTables(): Promise<DatabaseTableDump[]> {
    this.requireAdmin();
    const tableNames = [
      'branches',
      'price_clusters',
      'branch_stocks',
      'products',
      'stock_logs',
      'transactions',
      'customers',
      'shifts',
      'expenses',
      'suppliers',
      'supplier_invoices',
      'supplier_debt_payments',
      'supplier_returns',
      'store_days',
      'safe_drops',
      'stock_transfers',
      'purchase_orders',
      'dc_master_pos',
      'branch_returns',
      'dc_bad_stocks',
      'users',
      'store_settings',
    ];

    if (isPreviewSandbox()) {
      const seed = this.initSandboxIfEmpty();
      const map: Record<string, Record<string, unknown>[]> = {
        branches: seed.branches as unknown as Record<string, unknown>[],
        price_clusters: seed.priceClusters as unknown as Record<string, unknown>[],
        branch_stocks: [],
        products: seed.products as unknown as Record<string, unknown>[],
        stock_logs: seed.stockLogs as unknown as Record<string, unknown>[],
        transactions: seed.transactions as unknown as Record<string, unknown>[],
        customers: seed.customers as unknown as Record<string, unknown>[],
        shifts: seed.shifts as unknown as Record<string, unknown>[],
        expenses: seed.expenses as unknown as Record<string, unknown>[],
        suppliers: seed.suppliers as unknown as Record<string, unknown>[],
        supplier_invoices: seed.supplierInvoices as unknown as Record<string, unknown>[],
        supplier_debt_payments: seed.supplierDebtPayments as unknown as Record<string, unknown>[],
        supplier_returns: seed.supplierReturns as unknown as Record<string, unknown>[],
        store_days: seed.storeDays as unknown as Record<string, unknown>[],
        safe_drops: seed.safeDrops as unknown as Record<string, unknown>[],
        stock_transfers: seed.stockTransfers as unknown as Record<string, unknown>[],
        purchase_orders: seed.purchaseOrders as unknown as Record<string, unknown>[],
        dc_master_pos: seed.dcMasterPos as unknown as Record<string, unknown>[],
        branch_returns: seed.branchReturns as unknown as Record<string, unknown>[],
        dc_bad_stocks: seed.dcBadStocks as unknown as Record<string, unknown>[],
        users: seed.users as unknown as Record<string, unknown>[],
        store_settings: [seed.storeSettings as unknown as Record<string, unknown>],
      };
      return tableNames.map((tableName) => ({
        tableName,
        defaultColumns: Object.keys(map[tableName][0] || { id: '' }),
        documents: map[tableName] || [],
      }));
    }

    const db = this.getDb();
    const dumps: DatabaseTableDump[] = [];
    for (const tableName of tableNames) {
      try {
        const snap = await this.getSmartQuery(collection(db, tableName));
        const docs = snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
        const cols = Array.from(new Set(docs.flatMap((r) => Object.keys(r))));
        dumps.push({
          tableName,
          defaultColumns: cols.length ? cols : ['_docId'],
          documents: docs,
        });
      } catch {
        dumps.push({ tableName, defaultColumns: ['_docId'], documents: [] });
      }
    }
    return dumps;
  }
}

export const posRepository = new PosRepository();
