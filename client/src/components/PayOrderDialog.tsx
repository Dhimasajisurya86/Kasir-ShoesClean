import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { MasterOption, Order, PaymentMethod } from '../types';
import { formatRupiah, getMasterOptionsByGroup } from '../lib/format';
import { api } from '../lib/api';

interface PayOrderDialogProps {
  open: boolean;
  order: Order | null;
  masterOptions: MasterOption[];
  onClose: () => void;
  onSuccess: (updated: Order) => void;
}

export default function PayOrderDialog({
  open,
  order,
  masterOptions,
  onClose,
  onSuccess,
}: PayOrderDialogProps) {
  const paymentMethods = getMasterOptionsByGroup(masterOptions, 'PAYMENT_METHOD', true);
  const remaining = order ? Math.max(0, order.totalAmount - order.paidAmount) : 0;
  const [amount, setAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (order) {
      setAmount(String(Math.max(0, order.totalAmount - order.paidAmount)));
      setPaymentMethod(order.paymentMethod || paymentMethods[0]?.code || 'CASH');
      setError('');
    }
  }, [order]);

  if (!order) return null;

  const handleSubmit = async () => {
    const num = Number(amount);
    if (!Number.isInteger(num) || num <= 0) {
      setError('Masukkan nominal pembayaran yang valid (> 0).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const updated = await api.payOrder(order.id, { amount: num, paymentMethod });
      onSuccess(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pembayaran');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700 }}>Catat Pembayaran / Pelunasan</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            Nota <strong>{order.orderCode}</strong> — {order.customer.name}
          </Typography>
          <Typography variant="subtitle2">
            Sisa Tagihan: <strong style={{ color: '#DC2626' }}>{formatRupiah(remaining)}</strong>
          </Typography>

          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            label="Nominal Dibayar (Rp)"
            type="number"
            fullWidth
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            slotProps={{ htmlInput: { min: 1, max: remaining } }}
          />

          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" onClick={() => setAmount(String(remaining))}>
              Lunasi Semua ({formatRupiah(remaining)})
            </Button>
            {remaining >= 2000 && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => setAmount(String(Math.ceil(remaining / 2)))}
              >
                50%
              </Button>
            )}
          </Stack>

          <TextField
            select
            label="Metode Pembayaran"
            fullWidth
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            {paymentMethods.map((m) => (
              <MenuItem key={m.id} value={m.code}>
                {m.label}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={loading}>
          Batal
        </Button>
        <Button variant="contained" onClick={handleSubmit} disabled={loading}>
          {loading ? 'Menyimpan...' : 'Simpan Pembayaran'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
