import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Branch,
  BranchDayMonitorItem,
  BranchPerformanceItem,
  BranchReturn,
  Customer,
  DashboardSummary,
  DateRangeFilter,
  DcBadStockEntry,
  DcMasterPo,
  Expense,
  FirebaseProjectConfig,
  MainTab,
  OpnameLossSummary,
  PkmCalculationItem,
  PosOverlay,
  PriceCluster,
  Product,
  PurchaseOrder,
  SafeDrop,
  Shift,
  ShiftDateFilter,
  SodPrecheckSummary,
  StockDateFilter,
  StockLog,
  StockTransfer,
  StoreDay,
  StoreSettings,
  Supplier,
  SupplierDebtPayment,
  SupplierInvoice,
  SupplierReturn,
  ToastMessage,
  ToastType,
  Transaction,
  User,
} from '../types/models';
import { buildOpnameLossSummary, filterShiftsByDate } from '../utils/businessLogic';
import { FormatUtils } from '../utils/formatUtils';
import { ApiError, posRepository } from '../services/posRepository';

interface PosContextValue {
  isLoggedIn: boolean;
  isLoggingIn: boolean;
  loginError: string | null;
  isOnline: boolean;
  isLoading: boolean;
  isSubmitting: boolean;
  user: User | null;
  activeBranchId: string;
  storeSettings: StoreSettings;
  firebaseConfig: FirebaseProjectConfig;
  activeTab: MainTab;
  overlayStack: PosOverlay[];
  toasts: ToastMessage[];

  // Filters
  trxDateFilter: DateRangeFilter;
  trxCustomFrom: string;
  trxCustomTo: string;
  trxSearch: string;
  trxPaymentFilter: string;
  trxStatusFilter: string;
  selectedBranchFilterId: string;

  productSearch: string;
  productCategory: string;
  stockDateFilter: StockDateFilter;
  stockCustomFrom: string;
  stockCustomTo: string;
  stockProductIdFilter: string;

  reportDateFilter: DateRangeFilter;
  reportCustomFrom: string;
  reportCustomTo: string;

  shiftDateFilter: ShiftDateFilter;
  shiftCustomFrom: string;
  shiftCustomTo: string;

  // Data
  branches: Branch[];
  priceClusters: PriceCluster[];
  products: Product[];
  stockLogs: StockLog[];
  opnameLossSummary: OpnameLossSummary;
  transactions: Transaction[];
  expenses: Expense[];
  customers: Customer[];
  users: User[];
  shifts: Shift[];
  filteredShifts: Shift[];
  activeShift: Shift | null;
  storeDays: StoreDay[];
  activeStoreDay: StoreDay | null;
  sodPrecheck: SodPrecheckSummary | null;
  safeDrops: SafeDrop[];
  stockTransfers: StockTransfer[];
  purchaseOrders: PurchaseOrder[];
  pkmCalculations: PkmCalculationItem[];
  dcMasterPos: DcMasterPo[];
  branchReturns: BranchReturn[];
  dcBadStocks: DcBadStockEntry[];
  branchDayMonitors: BranchDayMonitorItem[];
  suppliers: Supplier[];
  supplierInvoices: SupplierInvoice[];
  supplierDebtPayments: SupplierDebtPayment[];
  supplierReturns: SupplierReturn[];
  dashboardSummary: DashboardSummary | null;
  branchConsolidatedReport: BranchPerformanceItem[];

  // Actions
  showToast: (message: string, type?: ToastType) => void;
  dismissToast: (id: string) => void;
  selectTab: (tab: MainTab) => void;
  pushOverlay: (overlay: PosOverlay) => void;
  popOverlay: () => void;
  replaceOverlay: (overlay: PosOverlay) => void;
  closeAllOverlays: () => void;

  login: (username: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
  applyFirebaseConfig: (cfg: FirebaseProjectConfig | null) => Promise<void>;
  switchActiveBranch: (branchId: string) => Promise<void>;
  setSelectedBranchFilterId: (id: string) => void;

  setTrxFilter: (opts: {
    dateFilter?: DateRangeFilter;
    customFrom?: string;
    customTo?: string;
    search?: string;
    paymentMethod?: string;
    status?: string;
  }) => void;
  setProductFilter: (opts: { search?: string; category?: string }) => void;
  setStockFilter: (opts: {
    dateFilter?: StockDateFilter;
    customFrom?: string;
    customTo?: string;
    productId?: string;
  }) => void;
  setReportFilter: (opts: {
    dateFilter?: DateRangeFilter;
    customFrom?: string;
    customTo?: string;
  }) => void;
  setShiftFilter: (opts: {
    dateFilter?: ShiftDateFilter;
    customFrom?: string;
    customTo?: string;
  }) => void;

  refreshAll: () => Promise<void>;
  refreshTransactions: () => Promise<void>;
  refreshProductsAndStock: () => Promise<void>;
  refreshReports: () => Promise<void>;
  refreshSuppliers: () => Promise<void>;
  refreshLogistics: () => Promise<void>;
  refreshAdminLists: () => Promise<void>;
  runAction: <T>(fn: () => Promise<T>, successMessage?: string) => Promise<T | null>;
}

const PosContext = createContext<PosContextValue | null>(null);

export function resolveDateBounds(filter: DateRangeFilter, customFrom: string, customTo: string): { from: string; to: string } {
  const today = FormatUtils.todayApiDate();
  if (filter === DateRangeFilter.TODAY) return { from: today, to: today };
  if (filter === DateRangeFilter.LAST_7_DAYS) return { from: FormatUtils.dateOffsetApiDate(6), to: today };
  if (filter === DateRangeFilter.THIS_MONTH) return { from: FormatUtils.monthStartApiDate(), to: today };
  return { from: customFrom || today, to: customTo || customFrom || today };
}

export function resolveStockBounds(filter: StockDateFilter, customFrom: string, customTo: string): { from: string; to: string } {
  const today = FormatUtils.todayApiDate();
  if (filter === StockDateFilter.ALL) return { from: '', to: '' };
  if (filter === StockDateFilter.TODAY) return { from: today, to: today };
  if (filter === StockDateFilter.LAST_7_DAYS) return { from: FormatUtils.dateOffsetApiDate(6), to: today };
  if (filter === StockDateFilter.THIS_MONTH) return { from: FormatUtils.monthStartApiDate(), to: today };
  return { from: customFrom || today, to: customTo || customFrom || today };
}

export function PosProvider({ children }: { children: React.ReactNode }) {
  const initialSession = posRepository.getCachedSession();
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => posRepository.isLoggedIn());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [user, setUser] = useState<User | null>(initialSession.user);
  const [activeBranchId, setActiveBranchId] = useState<string>(initialSession.activeBranchId);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(initialSession.storeSettings);
  const [firebaseConfig, setFirebaseConfig] = useState<FirebaseProjectConfig>(() => posRepository.getActiveConfig());
  const [activeTab, setActiveTab] = useState<MainTab>(MainTab.TRANSACTIONS);
  const [overlayStack, setOverlayStack] = useState<PosOverlay[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Filters
  const todayApi = FormatUtils.todayApiDate();
  const [trxDateFilter, setTrxDateFilter] = useState<DateRangeFilter>(DateRangeFilter.TODAY);
  const [trxCustomFrom, setTrxCustomFrom] = useState(todayApi);
  const [trxCustomTo, setTrxCustomTo] = useState(todayApi);
  const [trxSearch, setTrxSearch] = useState('');
  const [trxPaymentFilter, setTrxPaymentFilter] = useState('');
  const [trxStatusFilter, setTrxStatusFilter] = useState('');
  const [selectedBranchFilterId, setSelectedBranchFilterId] = useState('ALL');

  const [productSearch, setProductSearch] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [stockDateFilter, setStockDateFilter] = useState<StockDateFilter>(StockDateFilter.TODAY);
  const [stockCustomFrom, setStockCustomFrom] = useState(todayApi);
  const [stockCustomTo, setStockCustomTo] = useState(todayApi);
  const [stockProductIdFilter, setStockProductIdFilter] = useState('');

  const [reportDateFilter, setReportDateFilter] = useState<DateRangeFilter>(DateRangeFilter.THIS_MONTH);
  const [reportCustomFrom, setReportCustomFrom] = useState(FormatUtils.monthStartApiDate());
  const [reportCustomTo, setReportCustomTo] = useState(todayApi);

  const [shiftDateFilter, setShiftDateFilter] = useState<ShiftDateFilter>(ShiftDateFilter.TODAY);
  const [shiftCustomFrom, setShiftCustomFrom] = useState(todayApi);
  const [shiftCustomTo, setShiftCustomTo] = useState(todayApi);

  // Entities
  const [branches, setBranches] = useState<Branch[]>(initialSession.branches);
  const [priceClusters, setPriceClusters] = useState<PriceCluster[]>(initialSession.clusters);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockLogs, setStockLogs] = useState<StockLog[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [storeDays, setStoreDays] = useState<StoreDay[]>([]);
  const [activeStoreDay, setActiveStoreDay] = useState<StoreDay | null>(null);
  const [sodPrecheck, setSodPrecheck] = useState<SodPrecheckSummary | null>(null);
  const [safeDrops, setSafeDrops] = useState<SafeDrop[]>([]);
  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [pkmCalculations, setPkmCalculations] = useState<PkmCalculationItem[]>([]);
  const [dcMasterPos, setDcMasterPos] = useState<DcMasterPo[]>([]);
  const [branchReturns, setBranchReturns] = useState<BranchReturn[]>([]);
  const [dcBadStocks, setDcBadStocks] = useState<DcBadStockEntry[]>([]);
  const [branchDayMonitors, setBranchDayMonitors] = useState<BranchDayMonitorItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierInvoices, setSupplierInvoices] = useState<SupplierInvoice[]>([]);
  const [supplierDebtPayments, setSupplierDebtPayments] = useState<SupplierDebtPayment[]>([]);
  const [supplierReturns, setSupplierReturns] = useState<SupplierReturn[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);
  const [branchConsolidatedReport, setBranchConsolidatedReport] = useState<BranchPerformanceItem[]>([]);

  useEffect(() => {
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message: string, type: ToastType = ToastType.INFO) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const pushOverlay = useCallback((overlay: PosOverlay) => {
    setOverlayStack((prev) => [...prev, overlay]);
  }, []);

  const popOverlay = useCallback(() => {
    setOverlayStack((prev) => prev.slice(0, -1));
  }, []);

  const replaceOverlay = useCallback((overlay: PosOverlay) => {
    setOverlayStack((prev) => [...prev.slice(0, -1), overlay]);
  }, []);

  const closeAllOverlays = useCallback(() => setOverlayStack([]), []);

  const refreshTransactions = useCallback(async () => {
    const bounds = resolveDateBounds(trxDateFilter, trxCustomFrom, trxCustomTo);
    const list = await posRepository.getTransactions({
      dateFrom: bounds.from,
      dateTo: bounds.to,
      search: trxSearch,
      paymentMethod: trxPaymentFilter,
      status: trxStatusFilter,
      branchFilter: selectedBranchFilterId,
    });
    setTransactions(list);
  }, [trxDateFilter, trxCustomFrom, trxCustomTo, trxSearch, trxPaymentFilter, trxStatusFilter, selectedBranchFilterId]);

  const refreshProductsAndStock = useCallback(async () => {
    const bounds = resolveStockBounds(stockDateFilter, stockCustomFrom, stockCustomTo);
    const [prods, logs] = await Promise.all([
      posRepository.getProducts(productSearch, productCategory),
      posRepository.getStockLogs({
        productId: stockProductIdFilter,
        dateFrom: bounds.from,
        dateTo: bounds.to,
        branchFilter: selectedBranchFilterId,
      }),
    ]);
    setProducts(prods);
    setStockLogs(logs);
  }, [productSearch, productCategory, stockDateFilter, stockCustomFrom, stockCustomTo, stockProductIdFilter, selectedBranchFilterId]);

  const refreshSuppliers = useCallback(async () => {
    const [sups, invs, pays, rets] = await Promise.all([
      posRepository.getSuppliers(),
      posRepository.getSupplierInvoices(),
      posRepository.getSupplierDebtPayments(),
      posRepository.getSupplierReturns(),
    ]);
    setSuppliers(sups);
    setSupplierInvoices(invs);
    setSupplierDebtPayments(pays);
    setSupplierReturns(rets);
  }, []);

  const refreshReports = useCallback(async () => {
    const bounds = resolveDateBounds(reportDateFilter, reportCustomFrom, reportCustomTo);
    const [summary, exps, consolidated] = await Promise.all([
      posRepository.getDashboardSummary({
        dateFrom: bounds.from,
        dateTo: bounds.to,
        branchFilter: selectedBranchFilterId,
      }),
      posRepository.getExpenses({
        dateFrom: bounds.from,
        dateTo: bounds.to,
        branchFilter: selectedBranchFilterId,
      }),
      posRepository.getBranchConsolidatedReport(bounds.from, bounds.to).catch(() => []),
    ]);
    setDashboardSummary(summary);
    setExpenses(exps);
    setBranchConsolidatedReport(consolidated);
  }, [reportDateFilter, reportCustomFrom, reportCustomTo, selectedBranchFilterId]);

  const refreshLogistics = useCallback(async () => {
    const [days, activeDay, pre, drops, transfers, pos, pkm, masterPos, brRets, badStocks, monitors] = await Promise.all([
      posRepository.getStoreDays('', selectedBranchFilterId).catch(() => []),
      posRepository.getActiveStoreDay().catch(() => null),
      posRepository.previewStartOfDay().catch(() => null),
      posRepository.getSafeDrops('', selectedBranchFilterId).catch(() => []),
      posRepository.getStockTransfers('', selectedBranchFilterId).catch(() => []),
      posRepository.getPurchaseOrders('', selectedBranchFilterId).catch(() => []),
      posRepository.calculateBranchPkmSuggestions().catch(() => []),
      posRepository.getDcMasterPos().catch(() => []),
      posRepository.getBranchReturns('', selectedBranchFilterId).catch(() => []),
      posRepository.getDcBadStocks().catch(() => []),
      posRepository.getBranchDayMonitors().catch(() => []),
    ]);
    setStoreDays(days);
    setActiveStoreDay(activeDay);
    setSodPrecheck(pre);
    setSafeDrops(drops);
    setStockTransfers(transfers);
    setPurchaseOrders(pos);
    setPkmCalculations(pkm);
    setDcMasterPos(masterPos);
    setBranchReturns(brRets);
    setDcBadStocks(badStocks);
    setBranchDayMonitors(monitors);
  }, [selectedBranchFilterId]);

  const refreshAdminLists = useCallback(async () => {
    const [brs, cls, custs, usrs, shfs, actShf, settings] = await Promise.all([
      posRepository.getBranches().catch(() => []),
      posRepository.getPriceClusters().catch(() => []),
      posRepository.getCustomers().catch(() => []),
      posRepository.getUsers().catch(() => []),
      posRepository.getShifts('', selectedBranchFilterId).catch(() => []),
      posRepository.getActiveShift().catch(() => null),
      posRepository.getStoreSettings().catch(() => storeSettings),
    ]);
    setBranches(brs);
    setPriceClusters(cls);
    setCustomers(custs);
    setUsers(usrs);
    setShifts(shfs);
    setActiveShift(actShf);
    setStoreSettings(settings);
  }, [selectedBranchFilterId, storeSettings]);

  const refreshAll = useCallback(async () => {
    if (!posRepository.isLoggedIn()) return;
    setIsLoading(true);
    try {
      await Promise.all([
        refreshAdminLists(),
        refreshTransactions(),
        refreshProductsAndStock(),
        refreshSuppliers(),
        refreshReports(),
        refreshLogistics(),
      ]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Gagal memuat data';
      showToast(msg, ToastType.ERROR);
    } finally {
      setIsLoading(false);
    }
  }, [refreshAdminLists, refreshTransactions, refreshProductsAndStock, refreshSuppliers, refreshReports, refreshLogistics, showToast]);

  useEffect(() => {
    if (isLoggedIn) {
      void refreshAll();
    }
  }, [isLoggedIn]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLoggedIn) {
      void refreshTransactions().catch(() => {});
    }
  }, [isLoggedIn, trxDateFilter, trxCustomFrom, trxCustomTo, trxSearch, trxPaymentFilter, trxStatusFilter, selectedBranchFilterId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLoggedIn) {
      void refreshProductsAndStock().catch(() => {});
    }
  }, [isLoggedIn, productSearch, productCategory, stockDateFilter, stockCustomFrom, stockCustomTo, stockProductIdFilter, selectedBranchFilterId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLoggedIn) {
      void refreshReports().catch(() => {});
    }
  }, [isLoggedIn, reportDateFilter, reportCustomFrom, reportCustomTo, selectedBranchFilterId]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async (username: string, pin: string) => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      const res = await posRepository.login(username, pin);
      setUser(res.user);
      setBranches(res.branches);
      setStoreSettings(res.storeSettings);
      setActiveBranchId(res.activeBranchId);
      setIsLoggedIn(true);
      setActiveTab(MainTab.TRANSACTIONS);
      showToast(`Selamat datang, ${res.user.fullName || res.user.username}!`, ToastType.SUCCESS);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Gagal login';
      setLoginError(msg);
      showToast(msg, ToastType.ERROR);
    } finally {
      setIsLoggingIn(false);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    await posRepository.logout();
    setIsLoggedIn(false);
    setUser(null);
    setOverlayStack([]);
    setLoginError(null);
  }, []);

  const applyFirebaseConfig = useCallback(async (cfg: FirebaseProjectConfig | null) => {
    setIsSubmitting(true);
    try {
      const next = await posRepository.switchFirebaseConfig(cfg);
      setFirebaseConfig(next);
      setIsLoggedIn(posRepository.isLoggedIn());
      showToast(
        next.isCustom ? `Terhubung ke project Firebase ${next.projectId}` : 'Kembali ke konfigurasi Firebase default',
        ToastType.SUCCESS
      );
      popOverlay();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengganti konfigurasi Firebase', ToastType.ERROR);
    } finally {
      setIsSubmitting(false);
    }
  }, [popOverlay, showToast]);

  const switchActiveBranch = useCallback(async (branchId: string) => {
    setIsSubmitting(true);
    try {
      const res = await posRepository.switchActiveBranch(branchId);
      setActiveBranchId(res.branch.id);
      setStoreSettings(res.settings);
      showToast(`Cabang aktif dipindah ke ${res.branch.name}`, ToastType.SUCCESS);
      await refreshAll();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Gagal mengganti cabang', ToastType.ERROR);
    } finally {
      setIsSubmitting(false);
    }
  }, [refreshAll, showToast]);

  const runAction = useCallback(async <T,>(fn: () => Promise<T>, successMessage?: string): Promise<T | null> => {
    setIsSubmitting(true);
    try {
      const result = await fn();
      if (successMessage) showToast(successMessage, ToastType.SUCCESS);
      await refreshAll();
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Terjadi kesalahan.';
      showToast(msg, ToastType.ERROR);
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }, [refreshAll, showToast]);

  const opnameLossSummary = buildOpnameLossSummary(stockLogs, products);
  const filteredShifts = filterShiftsByDate(shifts, shiftDateFilter, shiftCustomFrom, shiftCustomTo);

  const value: PosContextValue = {
    isLoggedIn,
    isLoggingIn,
    loginError,
    isOnline,
    isLoading,
    isSubmitting,
    user,
    activeBranchId,
    storeSettings,
    firebaseConfig,
    activeTab,
    overlayStack,
    toasts,
    trxDateFilter,
    trxCustomFrom,
    trxCustomTo,
    trxSearch,
    trxPaymentFilter,
    trxStatusFilter,
    selectedBranchFilterId,
    productSearch,
    productCategory,
    stockDateFilter,
    stockCustomFrom,
    stockCustomTo,
    stockProductIdFilter,
    reportDateFilter,
    reportCustomFrom,
    reportCustomTo,
    shiftDateFilter,
    shiftCustomFrom,
    shiftCustomTo,
    branches,
    priceClusters,
    products,
    stockLogs,
    opnameLossSummary,
    transactions,
    expenses,
    customers,
    users,
    shifts,
    filteredShifts,
    activeShift,
    storeDays,
    activeStoreDay,
    sodPrecheck,
    safeDrops,
    stockTransfers,
    purchaseOrders,
    pkmCalculations,
    dcMasterPos,
    branchReturns,
    dcBadStocks,
    branchDayMonitors,
    suppliers,
    supplierInvoices,
    supplierDebtPayments,
    supplierReturns,
    dashboardSummary,
    branchConsolidatedReport,
    showToast,
    dismissToast,
    selectTab: setActiveTab,
    pushOverlay,
    popOverlay,
    replaceOverlay,
    closeAllOverlays,
    login,
    logout,
    applyFirebaseConfig,
    switchActiveBranch,
    setSelectedBranchFilterId,
    setTrxFilter: (opts) => {
      if (opts.dateFilter !== undefined) setTrxDateFilter(opts.dateFilter);
      if (opts.customFrom !== undefined) setTrxCustomFrom(opts.customFrom);
      if (opts.customTo !== undefined) setTrxCustomTo(opts.customTo);
      if (opts.search !== undefined) setTrxSearch(opts.search);
      if (opts.paymentMethod !== undefined) setTrxPaymentFilter(opts.paymentMethod);
      if (opts.status !== undefined) setTrxStatusFilter(opts.status);
    },
    setProductFilter: (opts) => {
      if (opts.search !== undefined) setProductSearch(opts.search);
      if (opts.category !== undefined) setProductCategory(opts.category);
    },
    setStockFilter: (opts) => {
      if (opts.dateFilter !== undefined) setStockDateFilter(opts.dateFilter);
      if (opts.customFrom !== undefined) setStockCustomFrom(opts.customFrom);
      if (opts.customTo !== undefined) setStockCustomTo(opts.customTo);
      if (opts.productId !== undefined) setStockProductIdFilter(opts.productId);
    },
    setReportFilter: (opts) => {
      if (opts.dateFilter !== undefined) setReportDateFilter(opts.dateFilter);
      if (opts.customFrom !== undefined) setReportCustomFrom(opts.customFrom);
      if (opts.customTo !== undefined) setReportCustomTo(opts.customTo);
    },
    setShiftFilter: (opts) => {
      if (opts.dateFilter !== undefined) setShiftDateFilter(opts.dateFilter);
      if (opts.customFrom !== undefined) setShiftCustomFrom(opts.customFrom);
      if (opts.customTo !== undefined) setShiftCustomTo(opts.customTo);
    },
    refreshAll,
    refreshTransactions,
    refreshProductsAndStock,
    refreshReports,
    refreshSuppliers,
    refreshLogistics,
    refreshAdminLists,
    runAction,
  };

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos(): PosContextValue {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used inside PosProvider');
  return ctx;
}
