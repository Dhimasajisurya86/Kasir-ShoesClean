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
  TextField,
  Typography,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import defaultLogoImg from '../assets/logo.png';
import { api, setAuthToken } from '../lib/api';
import type { AuthUser, BrandingInfo } from '../types';

interface LoginPageProps {
  onSuccess: (user: AuthUser) => void;
}

export default function LoginPage({ onSuccess }: LoginPageProps) {
  const [branding, setBranding] = useState<BrandingInfo | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBranding()
      .then(setBranding)
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: FormEvent) => {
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
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login');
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
      <Card sx={{ width: '100%', maxWidth: 400, borderRadius: 3 }}>
        <CardContent sx={{ p: 3.5 }}>
          <Stack spacing={2.5} component="form" onSubmit={handleSubmit}>
            <Box sx={{ textAlign: 'center' }}>
              <Box
                sx={{
                  width: 72,
                  height: 72,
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
                {branding?.shopName || 'Kasir Cuci Sepatu'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {branding?.tagline || 'Masuk untuk mengakses kasir & pembukuan'}
              </Typography>
            </Box>

            {error && <Alert severity="error">{error}</Alert>}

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
        </CardContent>
      </Card>
    </Box>
  );
}
