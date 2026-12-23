import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  FormControl,
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import { api } from '../lib/api';
import { formatDate, formatRupiah } from '../lib/format';
import type { BillingOverview, BillingPaymentMethod, BillingPaymentStatus, BillingPlanCode } from '../types';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const STATUS_META: Record<BillingPaymentStatus, { label: string; color: 'warning' | 'success' | 'error' }> = {
  PENDING: { label: 'Menunggu verifikasi', color: 'warning' },
  APPROVED: { label: 'Disetujui', color: 'success' },
  REJECTED: { label: 'Ditolak', color: 'error' },
};

export default function BillingPage() {
  const [billing, setBilling] = useState<BillingOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [planCode, setPlanCode] = useState<BillingPlanCode>('MONTHLY');
  const [paymentMethod, setPaymentMethod] = useState<BillingPaymentMethod>('BANK_TRANSFER');
  const [transferReference, setTransferReference] = useState('');
  const [proofImageData, setProofImageData] = useState('');
  const [proofFileName, setProofFileName] = useState('');

  const loadBilling = async () => {
    setLoading(true);
    try {
      const result = await api.getBilling();
      setBilling(result);
      if (!result.config.accountNumber && result.config.qrisImageData) {
        setPaymentMethod('QRIS');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat informasi langganan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBilling();
  }, []);

  const bankAvailable = Boolean(
    billing?.config.bankName && billing.config.accountName && billing.config.accountNumber
  );
  const qrisAvailable = Boolean(billing?.config.qrisImageData);
  const pendingRequest = useMemo(
    () => billing?.requests.find((request) => request.status === 'PENDING'),
    [billing]
  );

  const handleProofChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Bukti pembayaran harus berupa PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Ukuran bukti pembayaran maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setProofImageData(String(reader.result || ''));
      setProofFileName(file.name);
      setError('');
    };
    reader.onerror = () => setError('Gagal membaca file bukti pembayaran.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!proofImageData) {
      setError('Pilih gambar bukti pembayaran terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await api.createBillingPaymentRequest({
        planCode,
        paymentMethod,
        transferReference: transferReference.trim(),
        proofImageData,
      });
      setProofImageData('');
      setProofFileName('');
      setTransferReference('');
      setSuccess('Bukti pembayaran terkirim dan menunggu verifikasi Superadmin.');
      await loadBilling();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim bukti pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>;
  }

  if (!billing) {
    return <Alert severity="error">{error || 'Informasi langganan tidak tersedia.'}</Alert>;
  }

  const selectedPlan = billing.plans[planCode];
  const statusLabel = billing.shop.planStatus === 'LIFETIME'
    ? 'Akses lifetime'
    : billing.shop.planStatus === 'TRIAL'
      ? 'Masa trial'
      : billing.shop.planStatus === 'ACTIVE'
        ? 'Langganan aktif'
        : billing.shop.planStatus;

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 900 }}>
      <Box>
        <Typography variant="h5">Langganan CUCIVA</Typography>
        <Typography variant="body2" color="text.secondary">
          Pilih paket, bayar melalui transfer bank atau QRIS, lalu kirim bukti untuk diverifikasi.
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}
      {success && <Alert severity="success">{success}</Alert>}

      <Card>
        <CardContent>
          <Stack spacing={1}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{billing.shop.shopName}</Typography>
              <Chip size="small" label={statusLabel} color={billing.shop.readOnly ? 'error' : 'primary'} />
            </Stack>
            {billing.shop.expiresAt ? (
              <Typography variant="body2" color="text.secondary">
                Berlaku sampai {formatDate(billing.shop.expiresAt)}
                {billing.shop.daysLeft !== null && billing.shop.daysLeft >= 0
                  ? ` • ${billing.shop.daysLeft} hari tersisa`
                  : ''}
              </Typography>
            ) : billing.shop.planStatus === 'LIFETIME' || billing.shop.planStatus === 'ACTIVE' ? (
              <Typography variant="body2" color="text.secondary">Tidak ada tanggal kedaluwarsa.</Typography>
            ) : null}
            {billing.shop.readOnly ? (
              <Alert severity="error">Masa tenggang 7 hari sudah berakhir. Data tetap tersimpan dan fitur perubahan akan aktif kembali setelah pembayaran disetujui.</Alert>
            ) : billing.shop.graceDaysLeft !== null ? (
              <Alert severity="warning">Masa paket sudah berakhir. Sisa masa tenggang: {billing.shop.graceDaysLeft} hari.</Alert>
            ) : billing.shop.daysLeft !== null && billing.shop.daysLeft <= 7 ? (
              <Alert severity="warning">Paket segera berakhir. Perpanjang agar layanan tetap lancar.</Alert>
            ) : null}
          </Stack>
        </CardContent>
      </Card>

      {billing.shop.planStatus !== 'LIFETIME' && (
        <Card>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">Pilih paket</Typography>
              <RadioGroup
                value={planCode}
                onChange={(event) => setPlanCode(event.target.value as BillingPlanCode)}
              >
                {(Object.entries(billing.plans) as Array<[BillingPlanCode, (typeof billing.plans)[BillingPlanCode]]>).map(
                  ([code, plan]) => (
                    <FormControlLabel
                      key={code}
                      value={code}
                      control={<Radio />}
                      sx={{
                        m: 0,
                        px: 1.5,
                        py: 0.75,
                        border: '1px solid',
                        borderColor: planCode === code ? 'primary.main' : 'divider',
                        borderRadius: 2,
                      }}
                      label={
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <Typography sx={{ fontWeight: 700 }}>{plan.label}</Typography>
                          <Typography>{formatRupiah(plan.amount)}</Typography>
                          {code === 'YEARLY' && <Chip size="small" color="success" label="Hemat Rp200.000" />}
                        </Stack>
                      }
                    />
                  )
                )}
              </RadioGroup>

              <FormControl>
                <Typography variant="subtitle2" sx={{ mb: 0.5, fontWeight: 700 }}>Metode pembayaran</Typography>
                <RadioGroup
                  row
                  value={paymentMethod}
                  onChange={(event) => setPaymentMethod(event.target.value as BillingPaymentMethod)}
                >
                  <FormControlLabel value="BANK_TRANSFER" control={<Radio />} label="Transfer bank" disabled={!bankAvailable} />
                  <FormControlLabel value="QRIS" control={<Radio />} label="QRIS" disabled={!qrisAvailable} />
                </RadioGroup>
              </FormControl>
              <Alert severity="info">Nominal yang harus dibayar: <strong>{formatRupiah(selectedPlan.amount)}</strong></Alert>

              {!bankAvailable && !qrisAvailable ? (
                <Alert severity="info">Metode pembayaran belum disiapkan. Silakan hubungi pemilik aplikasi.</Alert>
              ) : (
                <>
                  {paymentMethod === 'BANK_TRANSFER' && bankAvailable && (
                    <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Tujuan transfer</Typography>
                      <Typography variant="body2">Bank: {billing.config.bankName}</Typography>
                      <Typography variant="body2">Nomor rekening: <strong>{billing.config.accountNumber}</strong></Typography>
                      <Typography variant="body2">Atas nama: {billing.config.accountName}</Typography>
                    </Box>
                  )}
                  {paymentMethod === 'QRIS' && qrisAvailable && (
                    <Box sx={{ textAlign: 'center' }}>
                      <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 700 }}>Scan QRIS</Typography>
                      <Box component="img" src={billing.config.qrisImageData} alt="QRIS pembayaran CUCIVA" sx={{ maxWidth: 260, width: '100%', borderRadius: 2, border: '1px solid', borderColor: 'divider' }} />
                    </Box>
                  )}
                  {paymentMethod === 'BANK_TRANSFER' && (
                    <TextField
                      label="Nomor referensi transfer (opsional)"
                      value={transferReference}
                      onChange={(event) => setTransferReference(event.target.value)}
                      fullWidth
                    />
                  )}
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                    <Button component="label" variant="outlined" startIcon={<UploadFileRoundedIcon />}>
                      Pilih bukti pembayaran
                      <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={handleProofChange} />
                    </Button>
                    <Typography variant="body2" color="text.secondary">
                      {proofFileName || 'PNG/JPG/WebP, maksimal 2 MB'}
                    </Typography>
                  </Stack>
                  {proofImageData && (
                    <Box component="img" src={proofImageData} alt="Pratinjau bukti pembayaran" sx={{ maxWidth: 320, maxHeight: 240, objectFit: 'contain', borderRadius: 2, border: '1px solid', borderColor: 'divider' }} />
                  )}
                  <Button
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={submitting || Boolean(pendingRequest)}
                    sx={{ alignSelf: 'flex-start' }}
                  >
                    {submitting ? 'Mengirim...' : `Kirim bukti • ${formatRupiah(selectedPlan.amount)}`}
                  </Button>
                  {pendingRequest && <Alert severity="info">Permintaan pembayaran #{pendingRequest.id} sedang menunggu verifikasi. Anda dapat mengirim permintaan baru setelah ditinjau.</Alert>}
                </>
              )}
            </Stack>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent>
          <Stack spacing={1.5}>
            <Typography variant="h6">Riwayat pembayaran</Typography>
            {billing.requests.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Belum ada permintaan pembayaran.</Typography>
            ) : billing.requests.map((request) => (
              <Box key={request.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap', borderBottom: '1px solid', borderColor: 'divider', pb: 1 }}>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {request.planCode === 'YEARLY' ? 'Paket Tahunan' : 'Paket Bulanan'} • {formatRupiah(request.amount)}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {request.paymentMethod === 'QRIS' ? 'QRIS' : 'Transfer bank'} • {formatDate(request.createdAt)}
                    {request.reviewNote ? ` • ${request.reviewNote}` : ''}
                  </Typography>
                </Box>
                <Chip size="small" color={STATUS_META[request.status].color} label={STATUS_META[request.status].label} />
              </Box>
            ))}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
