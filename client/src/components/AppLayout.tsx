import React, { useState } from 'react';
import {
  AppBar,
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import PointOfSaleRoundedIcon from '@mui/icons-material/PointOfSaleRounded';
import LocalLaundryServiceRoundedIcon from '@mui/icons-material/LocalLaundryServiceRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import CleaningServicesRoundedIcon from '@mui/icons-material/CleaningServicesRounded';
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import CreditCardRoundedIcon from '@mui/icons-material/CreditCardRounded';
import { useLocation, useNavigate } from 'react-router-dom';
import { hasMenuAccess } from '../lib/format';
import type { AuthUser, HealthStatus, ShopSetting, ShopSummary } from '../types';

const DRAWER_WIDTH = 264;

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  badgeKey?: 'activeOrderCount' | 'unpaidOrderCount';
  superAdminOnly?: boolean;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: <DashboardRoundedIcon /> },
  { label: 'Kasir / Order Baru', path: '/pos', icon: <PointOfSaleRoundedIcon /> },
  {
    label: 'Antrean & Order',
    path: '/orders',
    icon: <LocalLaundryServiceRoundedIcon />,
    badgeKey: 'activeOrderCount',
  },
  { label: 'Buku Kas', path: '/cashbook', icon: <AccountBalanceWalletRoundedIcon /> },
  {
    label: 'Catatan Piutang',
    path: '/debts',
    icon: <ReceiptLongRoundedIcon />,
    badgeKey: 'unpaidOrderCount',
  },
  { label: 'Layanan & Harga', path: '/services', icon: <CleaningServicesRoundedIcon /> },
  { label: 'Promo & Diskon', path: '/promos', icon: <LocalOfferRoundedIcon /> },
  { label: 'Pelanggan', path: '/customers', icon: <PeopleAltRoundedIcon /> },
  { label: 'Pengaturan Toko', path: '/settings', icon: <SettingsRoundedIcon /> },
  { label: 'Berlangganan', path: '/billing', icon: <CreditCardRoundedIcon />, adminOnly: true },
  {
    label: 'Superadmin',
    path: '/superadmin',
    icon: <AdminPanelSettingsRoundedIcon />,
    superAdminOnly: true,
  },
];

interface AppLayoutProps {
  shop: ShopSetting | null;
  shopSummary: ShopSummary | null;
  health: HealthStatus | null;
  user: AuthUser;
  onLogout: () => void;
  children: React.ReactNode;
}

  export default function AppLayout({ shop, shopSummary, health, user, onLogout, children }: AppLayoutProps) {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const [mobileOpen, setMobileOpen] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();

    const visibleNavItems = NAV_ITEMS.filter((item) => {
      if (item.superAdminOnly) return Boolean(user.isSuperAdmin);
      if (item.adminOnly && user.role !== 'ADMIN') return false;
      return hasMenuAccess(user, item.path);
    });
    const canPos = hasMenuAccess(user, '/pos');

    const currentTitle =
      visibleNavItems.find((item) => item.path === location.pathname)?.label || shop?.shopName || '';
    const showBillingNotice =
      user.role === 'ADMIN' &&
      shopSummary?.planStatus !== 'LIFETIME' &&
      (Boolean(shopSummary?.readOnly) ||
        (shopSummary?.graceDaysLeft !== null && shopSummary?.graceDaysLeft !== undefined) ||
        (shopSummary?.daysLeft !== null && shopSummary?.daysLeft !== undefined &&
          shopSummary.daysLeft >= 0 && shopSummary.daysLeft <= 7));

    const handleNav = (path: string) => {
      navigate(path);
      if (isMobile) setMobileOpen(false);
    };

    const drawerContent = (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          bgcolor: '#0F172A',
          color: '#F8FAFC',
        }}
      >
        <Box sx={{ px: 1.5, py: 2.5, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box
            component="img"
            src="/logoapk.png"
            alt="Logo CUCIVA"
            sx={{ width: 48, height: 48, objectFit: 'contain', flexShrink: 0 }}
          />
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography variant="subtitle1" noWrap sx={{ color: '#FFFFFF', fontWeight: 800 }}>
              CUCIVA
            </Typography>
            <Typography
              variant="caption"
              noWrap
              sx={{
                color: '#94A3B8',
                display: 'block',
                fontSize: 10,
                letterSpacing: '-0.2px',
                lineHeight: 1.2,
              }}
            >
              Laundry Management System
            </Typography>
          </Box>
        </Box>

        {canPos && (
          <Box sx={{ px: 2, pb: 2 }}>
            <Button
              fullWidth
              variant="contained"
              color="primary"
              startIcon={<AddRoundedIcon />}
              onClick={() => handleNav('/pos')}
              sx={{
                py: 1.1,
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(18, 177, 202, 0.35)',
              }}
            >
              Order Cuci Baru
            </Button>
          </Box>
        )}

        <Divider sx={{ borderColor: 'rgba(148, 163, 184, 0.16)' }} />

        <List sx={{ px: 1.5, py: 1.5, flexGrow: 1 }}>
          {visibleNavItems.map((item) => {
            const active = location.pathname === item.path;
            const badgeVal = item.badgeKey && health?.stats ? health.stats[item.badgeKey] : 0;
            return (
              <ListItemButton
                key={item.path}
                selected={active}
                onClick={() => handleNav(item.path)}
                sx={{
                  borderRadius: 2.5,
                  mb: 0.5,
                  color: active ? '#FFFFFF' : '#CBD5E1',
                  bgcolor: active ? 'rgba(18, 177, 202, 0.2)' : 'transparent',
                  '&:hover': {
                    bgcolor: active ? 'rgba(18, 177, 202, 0.28)' : 'rgba(255, 255, 255, 0.06)',
                  },
                  '&.Mui-selected': {
                    bgcolor: 'primary.main',
                    color: '#FFFFFF',
                    '&:hover': { bgcolor: 'primary.dark' },
                  },
                }}
              >
                <ListItemIcon sx={{ color: 'inherit', minWidth: 38 }}>{item.icon}</ListItemIcon>
                <ListItemText
                  primary={item.label}
                  slotProps={{ primary: { sx: { fontSize: 14, fontWeight: active ? 700 : 500 } } }}
                />
                {badgeVal > 0 && (
                  <Badge
                    badgeContent={badgeVal}
                    color={item.badgeKey === 'unpaidOrderCount' ? 'warning' : 'info'}
                    sx={{ mr: 1 }}
                  />
                )}
              </ListItemButton>
            );
          })}
        </List>

        <Box sx={{ p: 2, borderTop: '1px solid rgba(148, 163, 184, 0.16)' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, gap: 1 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" noWrap sx={{ color: '#FFFFFF', fontWeight: 700 }}>
                {user.name}
              </Typography>
              <Typography variant="caption" sx={{ color: '#94A3B8' }}>
                @{user.username} • {user.role === 'ADMIN' ? 'Admin' : 'Kasir'}
              </Typography>
            </Box>
            <IconButton
              size="small"
              onClick={onLogout}
              title="Keluar (Logout)"
              sx={{ color: '#CBD5E1', '&:hover': { color: '#F87171', bgcolor: 'rgba(248,113,113,0.12)' } }}
            >
              <LogoutRoundedIcon fontSize="small" />
            </IconButton>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <FiberManualRecordIcon
              sx={{ fontSize: 10, color: health?.ok ? '#22C55E' : '#EF4444' }}
            />
            <Typography variant="caption" sx={{ color: '#CBD5E1', display: 'block' }}>
              {health?.ok
                ? `Terhubung • ${health.stats.serviceCount} layanan • ${health.stats.customerCount} pelanggan`
                : 'Menunggu koneksi server API...'}
            </Typography>
          </Box>
        </Box>
      </Box>
    );

    return (
      <Box sx={{ display: 'flex', minHeight: '100vh' }}>
        <AppBar
          position="fixed"
          elevation={0}
          sx={{
            width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
            ml: { md: `${DRAWER_WIDTH}px` },
            bgcolor: '#FFFFFF',
            color: 'text.primary',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          <Toolbar sx={{ justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {isMobile && (
                <IconButton edge="start" onClick={() => setMobileOpen(true)} aria-label="Buka menu">
                  <MenuIcon />
                </IconButton>
              )}
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                {currentTitle}
              </Typography>
            </Box>
            {canPos && location.pathname !== '/pos' && (
              <Button
                variant="contained"
                size="small"
                startIcon={<AddRoundedIcon />}
                onClick={() => navigate('/pos')}
              >
                Buat Nota
              </Button>
            )}
          </Toolbar>
        </AppBar>

        <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
          <Drawer
            variant={isMobile ? 'temporary' : 'permanent'}
            open={isMobile ? mobileOpen : true}
            onClose={() => setMobileOpen(false)}
            ModalProps={{ keepMounted: true }}
            sx={{
              '& .MuiDrawer-paper': {
                width: DRAWER_WIDTH,
                boxSizing: 'border-box',
                borderRight: 'none',
              },
            }}
          >
            {drawerContent}
          </Drawer>
        </Box>

        <Box
          component="main"
          sx={{
            flexGrow: 1,
            p: { xs: 2, sm: 3 },
            mt: '64px',
            width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
            maxWidth: 1400,
            mx: 'auto',
          }}
        >
          {showBillingNotice && (
            <Alert
              severity={shopSummary?.readOnly ? 'error' : 'warning'}
              action={
                <Button color="inherit" size="small" onClick={() => navigate('/billing')}>
                  Lihat paket
                </Button>
              }
              sx={{ mb: 2, alignItems: 'center' }}
            >
              {shopSummary?.readOnly
                ? 'Masa tenggang berakhir. Aplikasi menjadi hanya-baca; data Anda tetap aman.'
                : shopSummary?.graceDaysLeft !== null && shopSummary?.graceDaysLeft !== undefined
                  ? `Paket sudah berakhir. Sisa masa tenggang ${shopSummary.graceDaysLeft} hari.`
                  : `Paket akan berakhir dalam ${shopSummary?.daysLeft} hari.`}
            </Alert>
          )}
          {children}
        </Box>
      </Box>
    );
  }
