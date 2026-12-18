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
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import CheckCircleOutlineRoundedIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import { api } from '../lib/api';
import {
  buildWhatsAppOrderLink,
  formatDate,
  formatRupiah,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '../lib/format';
import type { MasterOption, Order, ShopSetting } from '../types';
import PayOrderDialog from '../components/PayOrderDialog';

interface DebtsPageProps {
  shop: ShopSetting | null;
  masterOptions: MasterOption[];
  onDataChanged: () => void;
}

export default function DebtsPage({ shop, masterOptions, onDataChanged }: DebtsPageProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payOrder, setPayOrder] = useState<Order | null>(null);

  const loadDebts = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getOrders({ paymentStatus: 'DEBT' });
      setOrders(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat catatan piutang');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDebts();
  }, []);

  const totalDebt = orders.reduce(
    (sum, o) => sum + Math.max(0, o.totalAmount - o.paidAmount),
    0
  );

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Catatan Piutang Pelanggan</Typography>
        <Typography variant="body2" color="text.secondary">
          Daftar nota yang baru dibayar DP atau bayar saat ambil (ala fitur Hutang BukuWarung)
        </Typography>
      </Box>

      <Card sx={{ bgcolor: '#FFFBEB', borderColor: '#FDE68A' }}>
        <CardContent>
          <Typography variant="caption" color="warning.dark" sx={{ fontWeight: 700 }}>
            TOTAL PIUTANG BELUM LUNAS ({orders.length} NOTA)
          </Typography>
          <Typography variant="h4" color="warning.dark" sx={{ mt: 0.5 }}>
            {formatRupiah(totalDebt)}
          </Typography>
        </CardContent>
      </Card>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {!loading && orders.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <CheckCircleOutlineRoundedIcon color="success" sx={{ fontSize: 44, mb: 1 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Semua nota sudah lunas!
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Tidak ada pelanggan yang memiliki sisa tagihan saat ini.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={2}>
          {orders.map((order) => {
            const remaining = Math.max(0, order.totalAmount - order.paidAmount);
            const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
            const stMeta = ORDER_STATUS_META[order.status];

            return (
              <Card key={order.id}>
                <CardContent>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={2}
                    sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
                  >
                    <Box>
                      <Stack direction="row" spacing={1} sx={{ mb: 0.5, alignItems: 'center' }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                          {order.customer.name}
                        </Typography>
                        <Chip size="small" label={payMeta.label} color={payMeta.color} />
                        <Chip size="small" variant="outlined" label={stMeta.label} color={stMeta.color} />
                      </Stack>
                      <Typography variant="body2" color="text.secondary">
                        Nota {order.orderCode} • {order.customer.phone} • Tgl {formatDate(order.createdAt)}
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        Total {formatRupiah(order.totalAmount)} • Sudah dibayar{' '}
                        {formatRupiah(order.paidAmount)}
                      </Typography>
                    </Box>

                    <Box sx={{ textAlign: { xs: 'left', sm: 'right' } }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Sisa Tagihan
                      </Typography>
                      <Typography variant="h6" color="error.main" sx={{ fontWeight: 800 }}>
                        {formatRupiah(remaining)}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="success"
                          startIcon={<WhatsAppIcon />}
                          component="a"
                          href={buildWhatsAppOrderLink(order, shop, 'debt')}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Tagih WA
                        </Button>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={<PaymentsRoundedIcon />}
                          onClick={() => setPayOrder(order)}
                        >
                          Lunasi
                        </Button>
                      </Stack>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}

      <PayOrderDialog
        open={Boolean(payOrder)}
        order={payOrder}
        masterOptions={masterOptions}
        onClose={() => setPayOrder(null)}
        onSuccess={() => {
          loadDebts();
          onDataChanged();
        }}
      />
    </Stack>
  );
}
