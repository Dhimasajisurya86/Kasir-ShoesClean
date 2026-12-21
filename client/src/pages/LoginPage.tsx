import { type FormEvent, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  InputAdornment,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import RocketLaunchRoundedIcon from '@mui/icons-material/RocketLaunchRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import defaultLogoImg from '../assets/logo.png';
import { api, setAuthToken } from '../lib/api';
import type { AuthUser, BrandingInfo, ShopSummary } from '../types';

interface LoginPageProps {
  onSuccess: (user: AuthUser, shopSummary?: ShopSummary | null) => void;
}

export default function LoginPage({ onSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'trial'>('login');
  const [branding, setBranding] = useState<BrandingInfo | null>(null);

  // Login fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  // Trial registration fields
  const [shopName, setShopName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBranding()
      .then(setBranding)
      .catch(() => {});
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login({ username: username.trim(), password });
      setAuthToken(res.token);
      onSuccess(res.user, res.shopSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterTrial = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!shopName.trim() || !ownerName.trim() || !regUsername.trim() || !regPassword) {
      setError('Nama toko, nama pemilik, username, dan password wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.registerTrial({
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        username: regUsername.trim(),
        password: regPassword,
      });
      setAuthToken(res.token);
      onSuccess(res.user, res.shopSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftar trial');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
        background: 'linear-gradient(135deg, #0F172A 0%, #115E59 100%)',
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 420, borderRadius: 3 }}>
        <CardContent sx={{ p: 3.5 }}>
          <Stack spacing={2}>
            <Box sx={{ textAlign: 'center' }}>
              <Box
                sx={{
                  width: 68,
                  height: 68,
                  mx: 'auto',
                  mb: 1.5,
                  borderRadius: 3,
                  bgcolor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                <Box
                  component="img"
                  src={branding?.receiptLogoUrl || defaultLogoImg}
                  alt={branding?.shopName || 'Logo'}
                  sx={{ width: '100%', height: '100%', objectFit: 'contain', p: 0.75 }}
                />
              </Box>
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                {mode === 'login'
                  ? branding?.shopName || 'Kasir Cuci Sepatu'
                  : 'Daftar Trial Gratis 14 Hari'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {mode === 'login'
                  ? branding?.tagline || 'Masuk untuk mengakses kasir & pembukuan'
                  : 'Dapatkan ruang toko terpisah khusus untuk bisnis Anda'}
              </Typography>
            </Box>

            <Tabs
              value={mode}
              onChange={(_, v) => {
                setMode(v);
                setError('');
              }}
              variant="fullWidth"
              sx={{ bgcolor: '#F1F5F9', borderRadius: 2, p: 0.5, minHeight: 40 }}
            >
              <Tab value="login" label="Masuk" sx={{ minHeight: 36, fontWeight: 700 }} />
              <Tab value="trial" label="Coba Gratis 14 Hari" sx={{ minHeight: 36, fontWeight: 700 }} />
            </Tabs>

            {error && <Alert severity="error">{error}</Alert>}

            {mode === 'login' ? (
              <Stack spacing={2} component="form" onSubmit={handleLogin}>
                <TextField
                  label="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  fullWidth
                  autoFocus
                  autoComplete="username"
                />

                <TextField
                  label="Password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  fullWidth
                  autoComplete="current-password"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            onClick={() => setShowPass((v) => !v)}
                            edge="end"
                            aria-label="Tampilkan password"
                          >
                            {showPass ? (
                              <VisibilityOffOutlinedIcon fontSize="small" />
                            ) : (
                              <VisibilityOutlinedIcon fontSize="small" />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={loading}
                  startIcon={<LockOutlinedIcon />}
                  sx={{ py: 1.25, fontWeight: 700 }}
                >
                  {loading ? 'Memeriksa...' : 'Masuk ke Aplikasi'}
                </Button>
              </Stack>
            ) : (
              <Stack spacing={1.75} component="form" onSubmit={handleRegisterTrial}>
                <TextField
                  size="small"
                  label="Nama Bisnis / Toko Cuci Sepatu *"
                  placeholder="cth: CleanShoes Studio"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="Nama Pemilik *"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="No. WhatsApp (opsional)"
                  placeholder="cth: 081234567890"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="Username Login *"
                  placeholder="huruf kecil tanpa spasi"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="Password (min. 6 karakter) *"
                  type={showPass ? 'text' : 'password'}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  fullWidth
                />
                <Button
                  type="submit"
                  variant="contained"
                  color="success"
                  size="large"
                  fullWidth
                  disabled={loading}
                  startIcon={<RocketLaunchRoundedIcon />}
                  sx={{ py: 1.25, fontWeight: 700 }}
                >
                  {loading ? 'Menyiapkan Toko...' : 'Mulai Trial Gratis 14 Hari'}
                </Button>
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
