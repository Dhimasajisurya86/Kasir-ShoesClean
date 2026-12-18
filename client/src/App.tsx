import { useCallback, useEffect, useState } from 'react';
import { Box, CircularProgress, CssBaseline, ThemeProvider } from '@mui/material';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { theme } from './theme';
import { api, getAuthToken, setAuthToken, setUnauthorizedHandler } from './lib/api';
import type { AuthUser, HealthStatus, MasterOption, ShopSetting } from './types';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PosPage from './pages/PosPage';
import OrdersPage from './pages/OrdersPage';
import CashbookPage from './pages/CashbookPage';
import DebtsPage from './pages/DebtsPage';
import ServicesPage from './pages/ServicesPage';
import CustomersPage from './pages/CustomersPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [shop, setShop] = useState<ShopSetting | null>(null);
  const [masterOptions, setMasterOptions] = useState<MasterOption[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const handleLogout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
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

  const handleLoginSuccess = (loggedInUser: AuthUser) => {
    setUser(loggedInUser);
    refreshAll();
  };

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
          <AppLayout shop={shop} health={health} user={user} onLogout={handleLogout}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route
                path="/pos"
                element={
                  <PosPage
                    shop={shop}
                    masterOptions={masterOptions}
                    onDataChanged={refreshAll}
                  />
                }
              />
              <Route
                path="/orders"
                element={
                  <OrdersPage
                    shop={shop}
                    masterOptions={masterOptions}
                    onDataChanged={refreshAll}
                  />
                }
              />
              <Route
                path="/cashbook"
                element={
                  <CashbookPage
                    masterOptions={masterOptions}
                    onDataChanged={refreshAll}
                  />
                }
              />
              <Route
                path="/debts"
                element={
                  <DebtsPage
                    shop={shop}
                    masterOptions={masterOptions}
                    onDataChanged={refreshAll}
                  />
                }
              />
              <Route
                path="/services"
                element={
                  <ServicesPage
                    user={user}
                    masterOptions={masterOptions}
                    onDataChanged={refreshAll}
                  />
                }
              />
              <Route
                path="/customers"
                element={<CustomersPage onDataChanged={refreshAll} />}
              />
              <Route
                path="/settings"
                element={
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
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
        </BrowserRouter>
      )}
    </ThemeProvider>
  );
}
