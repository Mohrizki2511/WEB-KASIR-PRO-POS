import React from 'react';
import { usePos } from '../../context/PosContext';
import { posRepository } from '../../services/posRepository';
import { PosOverlay } from '../../types/models';
import {
  AppUserGuideModal,
  FirebaseConfigModal,
  FirebaseGuideModal,
} from '../auth/FirebaseModals';
import { ConfirmDeleteModal } from '../ui/GlassUI';
import {
  BranchFormModal,
  BranchSwitcherModal,
  ChangePinModal,
  CloseShiftModal,
  CustomerBarcodeModal,
  CustomerFormModal,
  LogoutConfirmModal,
  ManageBranchesSheet,
  ManagePriceClustersSheet,
  ManageUsersSheet,
  PriceClusterFormModal,
  ShiftDetailModal,
  ShiftHistoryModal,
  StoreSettingsModal,
  UserFormModal,
} from './AdminSettingsModals';
import {
  DocumentPrintPromptModal,
  ExpenseFormModal,
  ExportReportsModal,
} from './ExpenseAndExportModals';
import {
  BranchReturnDetailModal,
  BranchReturnListModal,
  BranchSkuActivationModal,
  ConsolidateMasterPoModal,
  CreateBranchReturnModal,
  CreateDcBufferPoModal,
  CreatePurchaseOrderModal,
  CreateStockTransferModal,
  DcBadStockModal,
  DcHubModal,
  DcMasterPoDetailModal,
  DcMasterPoReceiptModal,
  EditPkmConfigModal,
  PkmManagerModal,
  PurchaseOrderDetailModal,
  PurchaseOrderListModal,
  StockTransferDetailModal,
  StockTransferListModal,
} from './LogisticsModals';
import {
  AdjustStockModal,
  ImportCatalogModal,
  ProductFormModal,
} from './ProductModals';
import {
  BranchDayMonitorModal,
  EndOfDayModal,
  ReopenEodModal,
  SafeDropModal,
  StartOfDayModal,
  StoreDayHistoryModal,
  StoreDaySummaryModal,
} from './StoreDayModals';
import {
  CreateSupplierReturnModal,
  PaySupplierDebtModal,
  ReceiveSupplierInvoiceModal,
  SupplierFormModal,
  SupplierInvoiceDetailModal,
  SupplierProductsModal,
  SupplierReturnDetailModal,
} from './SupplierModals';
import {
  ReceiptModal,
  StockLogsBarcodeScannerModal,
  TransactionDetailSheet,
  VoidTransactionModal,
} from './TransactionModals';

function renderSingleOverlay(
  overlay: PosOverlay,
  deps: {
    popOverlay: () => void;
    isSubmitting: boolean;
    runAction: <T>(fn: () => Promise<T>, successMessage?: string) => Promise<T | null>;
  }
) {
  const { popOverlay, isSubmitting, runAction } = deps;

  switch (overlay.type) {
    case 'FirebaseConfigModal':
      return <FirebaseConfigModal />;
    case 'FirebaseGuideModal':
      return <FirebaseGuideModal />;
    case 'AppUserGuideModal':
      return <AppUserGuideModal />;

    case 'TransactionDetailSheet':
      return <TransactionDetailSheet transaction={overlay.transaction} />;
    case 'ReceiptModal':
      return <ReceiptModal transaction={overlay.transaction} />;
    case 'VoidTransactionModal':
      return <VoidTransactionModal transaction={overlay.transaction} />;
    case 'StockLogsBarcodeScannerModal':
      return <StockLogsBarcodeScannerModal />;

    case 'ProductFormModal':
      return <ProductFormModal product={overlay.product} />;
    case 'AdjustStockModal':
      return <AdjustStockModal product={overlay.product} />;
    case 'ImportCatalogModal':
      return <ImportCatalogModal />;

    case 'SupplierFormModal':
      return <SupplierFormModal supplier={overlay.supplier} />;
    case 'SupplierProductsModal':
      return <SupplierProductsModal supplier={overlay.supplier} />;
    case 'ReceiveSupplierInvoiceModal':
      return <ReceiveSupplierInvoiceModal preselectedSupplier={overlay.preselectedSupplier} />;
    case 'SupplierInvoiceDetailModal':
      return <SupplierInvoiceDetailModal invoice={overlay.invoice} />;
    case 'PaySupplierDebtModal':
      return <PaySupplierDebtModal invoice={overlay.invoice} />;
    case 'CreateSupplierReturnModal':
      return (
        <CreateSupplierReturnModal
          preselectedSupplier={overlay.preselectedSupplier}
          preselectedInvoice={overlay.preselectedInvoice}
        />
      );
    case 'SupplierReturnDetailModal':
      return <SupplierReturnDetailModal supplierReturn={overlay.supplierReturn} />;

    case 'ExpenseFormModal':
      return <ExpenseFormModal expense={overlay.expense} />;
    case 'ExportReportsModal':
      return <ExportReportsModal initialReportType={overlay.initialReportType} />;
    case 'DocumentPrintPromptModal':
      return (
        <DocumentPrintPromptModal
          heading={overlay.heading}
          subtitle={overlay.subtitle}
          targets={overlay.targets}
        />
      );

    case 'StartOfDayModal':
      return <StartOfDayModal />;
    case 'SafeDropModal':
      return <SafeDropModal />;
    case 'EndOfDayModal':
      return <EndOfDayModal />;
    case 'StoreDayHistoryModal':
      return <StoreDayHistoryModal />;
    case 'StoreDaySummaryModal':
      return <StoreDaySummaryModal storeDay={overlay.storeDay} />;
    case 'BranchDayMonitorModal':
      return <BranchDayMonitorModal />;
    case 'ReopenEodModal':
      return <ReopenEodModal storeDay={overlay.storeDay} />;

    case 'PkmManagerModal':
      return <PkmManagerModal />;
    case 'EditPkmConfigModal':
      return <EditPkmConfigModal product={overlay.product} branchId={overlay.branchId} />;
    case 'PurchaseOrderListModal':
      return <PurchaseOrderListModal />;
    case 'CreatePurchaseOrderModal':
      return <CreatePurchaseOrderModal />;
    case 'PurchaseOrderDetailModal':
      return <PurchaseOrderDetailModal po={overlay.po} />;
    case 'StockTransferListModal':
      return <StockTransferListModal />;
    case 'CreateStockTransferModal':
      return <CreateStockTransferModal />;
    case 'StockTransferDetailModal':
      return <StockTransferDetailModal transfer={overlay.transfer} />;
    case 'DcHubModal':
      return <DcHubModal />;
    case 'ConsolidateMasterPoModal':
      return <ConsolidateMasterPoModal />;
    case 'CreateDcBufferPoModal':
      return <CreateDcBufferPoModal />;
    case 'DcMasterPoDetailModal':
      return <DcMasterPoDetailModal masterPo={overlay.masterPo} />;
    case 'DcMasterPoReceiptModal':
      return <DcMasterPoReceiptModal masterPo={overlay.masterPo} />;
    case 'BranchSkuActivationModal':
      return <BranchSkuActivationModal initialBranchId={overlay.initialBranchId} />;
    case 'BranchReturnListModal':
      return <BranchReturnListModal />;
    case 'CreateBranchReturnModal':
      return <CreateBranchReturnModal />;
    case 'BranchReturnDetailModal':
      return <BranchReturnDetailModal branchReturn={overlay.branchReturn} />;
    case 'DcBadStockModal':
      return <DcBadStockModal />;

    case 'ManageBranchesSheet':
      return <ManageBranchesSheet />;
    case 'BranchFormModal':
      return <BranchFormModal branch={overlay.branch} />;
    case 'BranchSwitcherModal':
      return <BranchSwitcherModal />;
    case 'ManagePriceClustersSheet':
      return <ManagePriceClustersSheet />;
    case 'PriceClusterFormModal':
      return <PriceClusterFormModal cluster={overlay.cluster} />;
    case 'ManageUsersSheet':
      return <ManageUsersSheet />;
    case 'UserFormModal':
      return <UserFormModal targetUser={overlay.user} />;
    case 'StoreSettingsModal':
      return <StoreSettingsModal />;
    case 'ChangePinModal':
      return <ChangePinModal />;
    case 'CustomerFormModal':
      return <CustomerFormModal customer={overlay.customer} />;
    case 'CustomerBarcodeModal':
      return <CustomerBarcodeModal customer={overlay.customer} />;
    case 'ShiftHistoryModal':
      return <ShiftHistoryModal />;
    case 'ShiftDetailModal':
      return <ShiftDetailModal shift={overlay.shift} />;
    case 'CloseShiftModal':
      return <CloseShiftModal shift={overlay.shift} />;
    case 'LogoutConfirmModal':
      return <LogoutConfirmModal />;

    case 'DeleteProductConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Produk?"
          message={`Produk "${overlay.product.name}" (${overlay.product.sku}) akan dinonaktifkan/dihapus dari katalog.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deleteProduct(overlay.product.id), 'Produk dihapus.');
            popOverlay();
          }}
        />
      );
    case 'DeleteCustomerConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Pelanggan?"
          message={`Data member "${overlay.customer.name}" akan dihapus dari sistem CRM.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deleteCustomer(overlay.customer.id), 'Pelanggan dihapus.');
            popOverlay();
          }}
        />
      );
    case 'DeleteExpenseConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Pengeluaran?"
          message={`Catatan "${overlay.expense.category}" akan dihapus dari laporan keuangan.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deleteExpense(overlay.expense.id), 'Catatan pengeluaran dihapus.');
            popOverlay();
          }}
        />
      );
    case 'DeleteUserConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Pengguna?"
          message={`Akun "@${overlay.user.username}" (${overlay.user.fullName}) akan dinonaktifkan.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deleteUser(overlay.user.id), 'Akun pengguna dihapus.');
            popOverlay();
          }}
        />
      );
    case 'DeleteBranchConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Cabang?"
          message={`Cabang "${overlay.branch.name}" (${overlay.branch.code}) akan dinonaktifkan.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deleteBranch(overlay.branch.id), 'Cabang dihapus.');
            popOverlay();
          }}
        />
      );
    case 'DeletePriceClusterConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Klaster Harga?"
          message={`Klaster "${overlay.cluster.name}" akan dihapus.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deletePriceCluster(overlay.cluster.id), 'Klaster harga dihapus.');
            popOverlay();
          }}
        />
      );
    case 'DeleteSupplierConfirm':
      return (
        <ConfirmDeleteModal
          title="Hapus Supplier?"
          message={`Supplier "${overlay.supplier.name}" akan dinonaktifkan dari daftar mitra.`}
          isSubmitting={isSubmitting}
          onDismiss={popOverlay}
          onConfirm={async () => {
            await runAction(() => posRepository.deleteSupplier(overlay.supplier.id), 'Supplier dihapus.');
            popOverlay();
          }}
        />
      );
  }
}

export function OverlayRenderer() {
  const { overlayStack, popOverlay, isSubmitting, runAction } = usePos();
  if (overlayStack.length === 0) return null;

  return (
    <>
      {overlayStack.map((overlay, idx) => (
        <React.Fragment key={`${overlay.type}-${idx}`}>
          {renderSingleOverlay(overlay, { popOverlay, isSubmitting, runAction })}
        </React.Fragment>
      ))}
    </>
  );
}
