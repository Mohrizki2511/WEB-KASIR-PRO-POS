import React from 'react';
import { LoginScreen } from './components/auth/LoginScreen';
import { AdminShell } from './components/layout/AdminShell';
import { OverlayRenderer } from './components/modals/OverlayRenderer';
import { MoreScreen } from './components/screens/MoreScreen';
import { ProductsScreen } from './components/screens/ProductsScreen';
import { ReportsScreen } from './components/screens/ReportsScreen';
import { TransactionsScreen } from './components/screens/TransactionsScreen';
import { ToastHost } from './components/ui/GlassUI';
import { PosProvider, usePos } from './context/PosContext';
import { MainTab } from './types/models';

function AppRoot() {
  const { isLoggedIn, activeTab, toasts, dismissToast } = usePos();

  return (
    <>
      {!isLoggedIn ? (
        <LoginScreen />
      ) : (
        <AdminShell>
          {activeTab === MainTab.TRANSACTIONS && <TransactionsScreen />}
          {activeTab === MainTab.PRODUCTS && <ProductsScreen />}
          {activeTab === MainTab.REPORTS && <ReportsScreen />}
          {activeTab === MainTab.MORE && <MoreScreen />}
        </AdminShell>
      )}
      <OverlayRenderer />
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <PosProvider>
      <AppRoot />
    </PosProvider>
  );
}
