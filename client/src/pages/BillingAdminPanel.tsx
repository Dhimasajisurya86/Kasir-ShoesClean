import { useEffect, useState, type ChangeEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import { api } from '../lib/api';
import { formatDate, formatRupiah } from '../lib/format';
import type { BillingPaymentConfig, BillingPaymentRequest } from '../types';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

interface BillingAdminPanelProps {
  onPaymentReviewed: () => void;
}

export default function BillingAdminPanel({ onPaymentReviewed }: BillingAdminPanelProps) {
  const [config, setConfig] = useState<BillingPaymentConfig>({
    bankName: '',
    accountName: '',
    accountNumber: '',
    qrisImageData: '',
  });
  const [requests, setRequests] = useState<BillingPaymentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [nextConfig, nextRequests] = await Promise.all([
        api.getBillingPaymentConfig(),
        api.getAdminBillingRequests(),
      ]);
      setConfig(nextConfig);
      setRequests(nextRequests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pembayaran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const updateConfig = (key: keyof BillingPaymentConfig, value: string) => {
    setConfig((current) => ({ ...current, [key]: value }));
  };

  const handleQrisChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Gambar QRIS harus berupa PNG, JPG, atau WebP.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Ukuran gambar QRIS maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateConfig('qrisImageData', String(reader.result || ''));
      setError('');
    };
    reader.onerror = () => setError('Gagal membaca gambar QRIS.');
    reader.readAsDataURL(file);
  };

  const saveConfig = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const saved = await api.updateBillingPaymentConfig(config);
      setConfig(saved);
      setMessage('Informasi pembayaran berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const reviewRequest = async (request: BillingPaymentRequest, decision: 'APPROVED' | 'REJECTED') => {
    if (decision === 'APPROVED' && !window.confirm(`Setujui pembayaran ${formatRupiah(request.amount)} dari ${request.shop?.shopName || 'toko ini'}?`)) {
      return;
    }
    setReviewingId(request.id);
    setError('');
    setMessage('');
    try {
      await api.reviewBillingPaymentRequest(request.id, {
        decision,
        reviewNote: decision === 'REJECTED' ? 'Bukti pembayaran ditolak. Silakan kirim ulang atau hubungi admin.' : '',
      });
      setMessage(decision === 'APPROVED' ? 'Pembayaran disetujui dan masa langganan diperpanjang.' : 'Pembayaran ditolak.');
      await loadData();
      if (decision === 'APPROVED') onPaymentReviewed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal meninjau pembayaran.');
    } finally {
      setReviewingId(null);
    }
  };

  const pendingRequests = requests.filter((request) => request.status === 'PENDING');

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Pembayaran Langganan</Typography>
        <Typography variant="body2" color="text.secondary">
          Atur rekening/QRIS penerimaan dan verifikasi bukti pembayaran secara manual.
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}
      {message && <Alert severity="success">{message}</Alert>}
      {loading && <Typography variant="body2" color="text.secondary">Memuat data pembayaran...</Typography>}

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">Metode pembayaran</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Nama bank"
                value={config.bankName}
                onChange={(event) => updateConfig('bankName', event.target.value)}
                fullWidth
              />
              <TextField
                label="Nama pemilik rekening"
                value={config.accountName}
                onChange={(event) => updateConfig('accountName', event.target.value)}
                fullWidth
              />
              <TextField
                label="Nomor rekening"
                value={config.accountNumber}
                onChange={(event) => updateConfig('accountNumber', event.target.value)}
                fullWidth
              />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
              <Button component="label" variant="outlined" startIcon={<UploadFileRoundedIcon />}>
                Unggah gambar QRIS
                <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={handleQrisChange} />
              </Button>
              {config.qrisImageData && (
                <Button color="error" onClick={() => updateConfig('qrisImageData', '')}>Hapus QRIS</Button>
              )}
              <Typography variant="caption" color="text.secondary">PNG/JPG/WebP, maksimal 2 MB</Typography>
            </Stack>
            {config.qrisImageData && (
              <Box
                sx={{
                  width: '100%',
                  boxSizing: 'border-box',
                  display: 'flex',
                  justifyContent: 'center',
                  p: 2,
                  bgcolor: 'action.hover',
                  border: '1px dashed',
                  borderColor: 'divider',
                  borderRadius: 2,
                }}
              >
                <Box
                  component="img"
                  src={config.qrisImageData}
                  alt="Pratinjau QRIS pembayaran"
                  sx={{
                    display: 'block',
                    width: '100%',
                    maxWidth: 360,
                    maxHeight: 420,
                    objectFit: 'contain',
                    bgcolor: 'background.paper',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 1.5,
                    boxShadow: 1,
                  }}
                />
              </Box>
            )}
            <Button variant="contained" onClick={saveConfig} disabled={saving || loading} sx={{ alignSelf: 'flex-start' }}>
              {saving ? 'Menyimpan...' : 'Simpan metode pembayaran'}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6">Permintaan verifikasi ({pendingRequests.length} menunggu)</Typography>
            {requests.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Belum ada permintaan pembayaran.</Typography>
            ) : requests.map((request) => (
              <Box key={request.id} sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                <Stack spacing={1.5}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 700 }}>{request.shop?.shopName || `Toko #${request.shopId}`}</Typography>
                    <Chip size="small" label={request.status} color={request.status === 'APPROVED' ? 'success' : request.status === 'REJECTED' ? 'error' : 'warning'} />
                    <Typography variant="body2">{request.planCode === 'YEARLY' ? 'Tahunan' : 'Bulanan'} • {formatRupiah(request.amount)}</Typography>
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {request.paymentMethod === 'QRIS' ? 'QRIS' : 'Transfer bank'} • {formatDate(request.createdAt)}
                    {request.transferReference ? ` • Ref: ${request.transferReference}` : ''}
                    {request.shop?.phone ? ` • WA: ${request.shop.phone}` : ''}
                  </Typography>
                  {request.proofImageData && (
                    <Box component="img" src={request.proofImageData} alt={`Bukti pembayaran ${request.shop?.shopName || request.id}`} sx={{ maxWidth: 420, maxHeight: 320, objectFit: 'contain', borderRadius: 1.5, border: '1px solid', borderColor: 'divider', alignSelf: 'flex-start' }} />
                  )}
                  {request.reviewNote && <Typography variant="body2" color="text.secondary">Catatan: {request.reviewNote}</Typography>}
                  {request.status === 'PENDING' && (
                    <Stack direction="row" spacing={1}>
                      <Button
                        variant="contained"
                        color="success"
                        startIcon={<CheckCircleRoundedIcon />}
                        onClick={() => void reviewRequest(request, 'APPROVED')}
                        disabled={reviewingId === request.id}
                      >
                        Setujui & aktifkan
                      </Button>
                      <Button
                        variant="outlined"
                        color="error"
                        startIcon={<CloseRoundedIcon />}
                        onClick={() => void reviewRequest(request, 'REJECTED')}
                        disabled={reviewingId === request.id}
                      >
                        Tolak
                      </Button>
                    </Stack>
                  )}
                </Stack>
              </Box>
            ))}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
