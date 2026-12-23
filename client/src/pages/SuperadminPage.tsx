import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { api } from '../lib/api';
import { formatDate } from '../lib/format';
import type { SuperadminShop } from '../types';
import BillingAdminPanel from './BillingAdminPanel';

const PLAN_META: Record<
  string,
  { label: string; color: 'success' | 'primary' | 'warning' | 'error' }
> = {
  LIFETIME: { label: 'Lifetime (Utama)', color: 'primary' },
  ACTIVE: { label: 'Aktif (Berlangganan)', color: 'success' },
  TRIAL: { label: 'Trial', color: 'warning' },
  SUSPENDED: { label: 'Dinonaktifkan', color: 'error' },
};

export default function SuperadminPage() {
  const [shops, setShops] = useState<SuperadminShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const loadShops = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSuperadminShops();
      setShops(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar toko');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShops();
  }, []);

  const handleUpdate = async (
    id: number,
    payload: { planStatus?: string; extendDays?: number },
    label: string
  ) => {
    setError('');
    setMsg('');
    try {
      await api.updateSuperadminShop(id, payload);
      setMsg(label);
      await loadShops();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui toko');
    }
  };

  const handleDelete = async (shop: SuperadminShop) => {
    setError('');
    setMsg('');
    try {
      await api.deleteSuperadminShop(shop.id);
      setMsg(`Toko "${shop.shopName}" berhasil dihapus.`);
      await loadShops();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus toko');
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Panel Superadmin — Daftar Semua Toko</Typography>
        <Typography variant="body2" color="text.secondary">
          Pantau seluruh toko pendaftar trial 14 hari, perpanjang masa trial, aktifkan paket, atau nonaktifkan toko
        </Typography>
      </Box>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}
      {msg && <Alert severity="success">{msg}</Alert>}

      <Stack spacing={2}>
        {shops.map((s) => {
          const meta = PLAN_META[s.planStatus] || { label: s.planStatus, color: 'warning' };
          const daysLeft =
            s.planStatus === 'TRIAL' && s.trialEndsAt
              ? Math.max(
                  0,
                  Math.ceil((new Date(s.trialEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
                )
              : null;

          return (
            <Card key={s.id}>
              <CardContent>
                <Stack
                  direction={{ xs: 'column', md: 'row' }}
                  spacing={2}
                  sx={{ justifyContent: 'space-between', alignItems: { md: 'center' } }}
                >
                  <Box>
                    <Stack
                      direction="row"
                      spacing={1}
                      useFlexGap
                      sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}
                    >
                      <StorefrontRoundedIcon fontSize="small" color="primary" />
                      <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                        {s.shopName}
                      </Typography>
                      <Chip size="small" label={meta.label} color={meta.color} />
                      {daysLeft !== null && (
                        <Chip
                          size="small"
                          variant="outlined"
                          color={daysLeft <= 3 ? 'error' : 'warning'}
                          label={daysLeft > 0 ? `Sisa ${daysLeft} hari` : 'Expired'}
                        />
                      )}
                    </Stack>

                    <Typography variant="body2" color="text.secondary">
                      Pemilik: <strong>{s.owner?.name || '-'}</strong> (@{s.owner?.username || '-'})
                      {s.phone ? ` • WA: ${s.phone}` : ''}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      Daftar: {formatDate(s.createdAt)}
                      {s.trialEndsAt ? ` • Trial s/d: ${formatDate(s.trialEndsAt)}` : ''}
                      {s.subscriptionEndsAt ? ` • Langganan s/d: ${formatDate(s.subscriptionEndsAt)}` : ''} •{' '}
                      {s.counts.orders} order • {s.counts.customers} pelanggan • {s.counts.services} layanan •{' '}
                      {s.counts.users} user
                    </Typography>
                  </Box>

                  {s.id !== 1 && (
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() =>
                          handleUpdate(s.id, { extendDays: 14 }, `Trial "${s.shopName}" diperpanjang +14 hari.`)
                        }
                      >
                        +14 Hari Trial
                      </Button>
                      {s.planStatus !== 'ACTIVE' && (
                        <Button
                          size="small"
                          variant="contained"
                          color="success"
                          onClick={() =>
                            handleUpdate(s.id, { planStatus: 'ACTIVE' }, `Toko "${s.shopName}" diaktifkan penuh.`)
                          }
                        >
                          Aktifkan Penuh
                        </Button>
                      )}
                      {s.planStatus !== 'SUSPENDED' && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          onClick={() =>
                            handleUpdate(
                              s.id,
                              { planStatus: 'SUSPENDED' },
                              `Toko "${s.shopName}" dinonaktifkan.`
                            )
                          }
                        >
                          Suspend
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<DeleteOutlineRoundedIcon />}
                        onClick={() => handleDelete(s)}
                      >
                        Hapus
                      </Button>
                    </Stack>
                  )}
                </Stack>
              </CardContent>
            </Card>
          );
        })}
      </Stack>

      <BillingAdminPanel onPaymentReviewed={() => void loadShops()} />
    </Stack>
  );
}
