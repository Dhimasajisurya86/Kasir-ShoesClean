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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { formatDate, formatRupiah, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../lib/format';
import type { DashboardData } from '../types';

export default function DashboardPage() {
  const [period, setPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const load = async (p: 'today' | 'week' | 'month' | 'all') => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getDashboard(p);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(period);
  }, [period]);

  const maxChart = data
    ? Math.max(1, ...data.dailyChart.flatMap((d) => [d.income, d.expense]))
    : 1;

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h5">Ringkasan Bisnis</Typography>
          <Typography variant="body2" color="text.secondary">
            Pantau omzet kasir, pengeluaran, laba bersih, dan antrean cuci sepatu secara real-time
          </Typography>
        </Box>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={period}
          onChange={(_, val) => val && setPeriod(val)}
          sx={{ bgcolor: '#fff' }}
        >
          <ToggleButton value="today">Hari Ini</ToggleButton>
          <ToggleButton value="week">7 Hari</ToggleButton>
          <ToggleButton value="month">Bulan Ini</ToggleButton>
          <ToggleButton value="all">Semua</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {data && (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            <Card>
              <CardContent>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Pemasukan (Kas Masuk)
                  </Typography>
                  <TrendingUpRoundedIcon color="success" />
                </Stack>
                <Typography variant="h5" sx={{ mt: 1, color: 'success.dark' }}>
                  {formatRupiah(data.summary.income)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Saldo kas total: {formatRupiah(data.summary.allTimeBalance)}
                </Typography>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Pengeluaran
                  </Typography>
                  <TrendingDownRoundedIcon color="error" />
                </Stack>
                <Typography variant="h5" sx={{ mt: 1, color: 'error.dark' }}>
                  {formatRupiah(data.summary.expense)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Operasional periode terpilih
                </Typography>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Laba / Selisih Bersih
                  </Typography>
                  <AccountBalanceWalletRoundedIcon color="primary" />
                </Stack>
                <Typography
                  variant="h5"
                  sx={{
                    mt: 1,
                    color: data.summary.netProfit >= 0 ? 'primary.main' : 'error.main',
                  }}
                >
                  {formatRupiah(data.summary.netProfit)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Periode terpilih
                </Typography>
              </CardContent>
            </Card>

            <Card
              onClick={() => navigate('/debts')}
              sx={{ cursor: 'pointer', '&:hover': { borderColor: 'warning.main' } }}
            >
              <CardContent>
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Piutang / Belum Lunas
                  </Typography>
                  <ReceiptLongRoundedIcon color="warning" />
                </Stack>
                <Typography variant="h5" sx={{ mt: 1, color: 'warning.dark' }}>
                  {formatRupiah(data.summary.totalReceivable)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {data.summary.unpaidOrderCount} nota menunggu pelunasan
                </Typography>
              </CardContent>
            </Card>
          </Box>

          <Card>
            <CardContent>
              <Stack
                direction="row"
                sx={{ mb: 2, justifyContent: 'space-between', alignItems: 'center' }}
              >
                <Typography variant="h6">Status Pengerjaan Sepatu</Typography>
                <Button
                  size="small"
                  endIcon={<ArrowForwardRoundedIcon />}
                  onClick={() => navigate('/orders')}
                >
                  Kelola Order
                </Button>
              </Stack>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(5, 1fr)' },
                  gap: 1.5,
                }}
              >
                {(['QUEUE', 'WASHING', 'DRYING', 'READY', 'COMPLETED'] as const).map((st) => (
                  <Box
                    key={st}
                    onClick={() => navigate('/orders')}
                    sx={{
                      p: 2,
                      borderRadius: 2.5,
                      bgcolor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      cursor: 'pointer',
                      '&:hover': { bgcolor: '#F1F5F9' },
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                      {ORDER_STATUS_META[st].label}
                    </Typography>
                    <Typography variant="h4" sx={{ mt: 0.5 }}>
                      {data.statusCounts[st] || 0}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '5fr 7fr' },
              gap: 2.5,
            }}
          >
            <Card>
              <CardContent>
                <Typography variant="h6" sx={{ mb: 0.5 }}>
                  Arus Kas {data.dailyChart.length} Hari Terakhir
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 2, display: 'block' }}>
                  Hijau = Pemasukan • Merah = Pengeluaran
                </Typography>

                <Stack spacing={1.5}>
                  {data.dailyChart.map((d) => (
                    <Box key={d.date}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.4 }}>
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          {d.label}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          +{formatRupiah(d.income)} / -{formatRupiah(d.expense)}
                        </Typography>
                      </Box>
                      <Stack spacing={0.4}>
                        <Box
                          sx={{
                            height: 8,
                            borderRadius: 4,
                            bgcolor: '#DCFCE7',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              height: '100%',
                              width: `${Math.round((d.income / maxChart) * 100)}%`,
                              bgcolor: '#16A34A',
                              borderRadius: 4,
                            }}
                          />
                        </Box>
                        <Box
                          sx={{
                            height: 6,
                            borderRadius: 4,
                            bgcolor: '#FEE2E2',
                            overflow: 'hidden',
                          }}
                        >
                          <Box
                            sx={{
                              height: '100%',
                              width: `${Math.round((d.expense / maxChart) * 100)}%`,
                              bgcolor: '#DC2626',
                              borderRadius: 4,
                            }}
                          />
                        </Box>
                      </Stack>
                    </Box>
                  ))}
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardContent>
                <Stack
                  direction="row"
                  sx={{ mb: 2, justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Typography variant="h6">Order Aktif Terbaru</Typography>
                  <Button size="small" onClick={() => navigate('/pos')}>
                    + Order Baru
                  </Button>
                </Stack>

                {data.activeOrders.length === 0 ? (
                  <Box sx={{ py: 5, textAlign: 'center' }}>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Belum ada order aktif. Buat order baru dari halaman Kasir.
                    </Typography>
                    <Button variant="contained" size="small" onClick={() => navigate('/pos')}>
                      Buat Order Pertama
                    </Button>
                  </Box>
                ) : (
                  <Stack spacing={1.5}>
                    {data.activeOrders.map((order) => {
                      const stMeta = ORDER_STATUS_META[order.status];
                      const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
                      return (
                        <Box
                          key={order.id}
                          onClick={() => navigate('/orders')}
                          sx={{
                            p: 1.5,
                            borderRadius: 2.5,
                            border: '1px solid #E2E8F0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 1.5,
                            flexWrap: 'wrap',
                            cursor: 'pointer',
                            '&:hover': { bgcolor: '#F8FAFC' },
                          }}
                        >
                          <Box>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                              {order.orderCode} • {order.customer.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {order.items
                                .map((i) => `${i.serviceName} (${i.shoeBrand || 'Sepatu'})`)
                                .join(', ')}{' '}
                              • Est. {formatDate(order.estimatedDoneAt)}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Chip size="small" label={stMeta.label} color={stMeta.color} />
                            <Chip size="small" variant="outlined" label={payMeta.label} color={payMeta.color} />
                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                              {formatRupiah(order.totalAmount)}
                            </Typography>
                          </Stack>
                        </Box>
                      );
                    })}
                  </Stack>
                )}
              </CardContent>
            </Card>
          </Box>
        </>
      )}
    </Stack>
  );
}
