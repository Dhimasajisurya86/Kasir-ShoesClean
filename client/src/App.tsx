import { useCallback, useEffect, useState } from 'react';
import { Box, CircularProgress, CssBaseline, ThemeProvider } from '@mui/material';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { theme } from './theme';
import { api, getAuthToken, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { getDefaultHomePath, hasMenuAccess } from './lib/format';
import type { AuthUser, HealthStatus, MasterOption, ShopSetting, ShopSummary } from './types';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PosPage from './pages/PosPage';
import OrdersPage from './pages/OrdersPage';
import CashbookPage from './pages/CashbookPage';
import DebtsPage from './pages/DebtsPage';
import ServicesPage from './pages/ServicesPage';
import PromosPage from './pages/PromosPage';
import CustomersPage from './pages/CustomersPage';
import SettingsPage from './pages/SettingsPage';
import SuperadminPage from './pages/SuperadminPage';
import BillingPage from './pages/BillingPage';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [shopSummary, setShopSummary] = useState<ShopSummary | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [shop, setShop] = useState<ShopSetting | null>(null);
  const [masterOptions, setMasterOptions] = useState<MasterOption[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setShopSummary(null);
    setShop(null);
    setMasterOptions([]);
    setHealth(null);
  }, []);

  const refreshAll = useCallback(() => {
    api.getSettings().then(setShop).catch(() => {});
    api.getMasterOptions().then(setMasterOptions).catch(() => {});
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setShopSummary(res.shopSummary);
        setHealth({ ok: true, service: 'kasir-cuci-sepatu-api', stats: res.stats });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(handleLogout);
    const token = getAuthToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    api
      .getMe()
      .then((res) => {
        setUser(res.user);
        setShopSummary(res.shopSummary);
        setHealth({ ok: true, service: 'kasir-cuci-sepatu-api', stats: res.stats });
        api.getSettings().then(setShop).catch(() => {});
        api.getMasterOptions().then(setMasterOptions).catch(() => {});
      })
      .catch(() => {
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, [handleLogout]);

  const handleLoginSuccess = (loggedInUser: AuthUser, summary?: ShopSummary | null) => {
    setUser(loggedInUser);
    if (summary) setShopSummary(summary);
    refreshAll();
  };

  const defaultHome = getDefaultHomePath(user);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {checkingAuth ? (
        <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress />
        </Box>
      ) : !user ? (
        <LoginPage onSuccess={handleLoginSuccess} />
      ) : (
        <BrowserRouter>
          <AppLayout
            shop={shop}
            shopSummary={shopSummary}
            health={health}
            user={user}
            onLogout={handleLogout}
          >
            <Routes>
              <Route
                path="/"
                element={
                  hasMenuAccess(user, '/') ? (
                    <DashboardPage />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/pos"
                element={
                  hasMenuAccess(user, '/pos') ? (
                    <PosPage
                      user={user}
                      shop={shop}
                      masterOptions={masterOptions}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/orders"
                element={
                  hasMenuAccess(user, '/orders') ? (
                    <OrdersPage
                      shop={shop}
                      masterOptions={masterOptions}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/cashbook"
                element={
                  hasMenuAccess(user, '/cashbook') ? (
                    <CashbookPage
                      masterOptions={masterOptions}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/debts"
                element={
                  hasMenuAccess(user, '/debts') ? (
                    <DebtsPage
                      shop={shop}
                      masterOptions={masterOptions}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/services"
                element={
                  hasMenuAccess(user, '/services') ? (
                    <ServicesPage
                      user={user}
                      masterOptions={masterOptions}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/promos"
                element={
                  hasMenuAccess(user, '/promos') ? (
                    <PromosPage
                      user={user}
                      masterOptions={masterOptions}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/customers"
                element={
                  hasMenuAccess(user, '/customers') ? (
                    <CustomersPage onDataChanged={refreshAll} />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/settings"
                element={
                  hasMenuAccess(user, '/settings') ? (
                    <SettingsPage
                      user={user}
                      shop={shop}
                      masterOptions={masterOptions}
                      onUpdated={(s) => {
                        setShop(s);
                        refreshAll();
                      }}
                      onDataChanged={refreshAll}
                    />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/superadmin"
                element={
                  user.isSuperAdmin ? (
                    <SuperadminPage />
                  ) : (
                    <Navigate to={defaultHome} replace />
                  )
                }
              />
              <Route
                path="/billing"
                element={user.role === 'ADMIN' ? <BillingPage /> : <Navigate to={defaultHome} replace />}
              />
              <Route path="*" element={<Navigate to={defaultHome} replace />} />
            </Routes>
          </AppLayout>
        </BrowserRouter>
      )}
    </ThemeProvider>
  );
}
