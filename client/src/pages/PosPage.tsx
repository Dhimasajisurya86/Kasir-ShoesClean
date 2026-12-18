import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { formatRupiah, getMasterOptionsByGroup, hasMenuAccess } from '../lib/format';
import type { AuthUser, Customer, MasterOption, Order, PaymentMethod, Service, ShopSetting } from '../types';
import ReceiptDialog from '../components/ReceiptDialog';

interface CartItem {
  key: string;
  serviceId: number;
  serviceName: string;
  price: number;
  qty: number;
  shoeBrand: string;
  shoeType: string;
  shoeColor: string;
  conditionNotes: string;
}

interface PosPageProps {
  user: AuthUser;
  shop: ShopSetting | null;
  masterOptions: MasterOption[];
  onDataChanged: () => void;
}

export default function PosPage({ user, shop, masterOptions, onDataChanged }: PosPageProps) {
  const navigate = useNavigate();
  const shoeTypes = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'SHOE_TYPE', true),
    [masterOptions]
  );
  const paymentMethods = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'PAYMENT_METHOD', true),
    [masterOptions]
  );

  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerMode, setCustomerMode] = useState<'new' | 'existing'>('new');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState<string>('0');
  const [payOption, setPayOption] = useState<'PAID' | 'DP' | 'UNPAID'>('PAID');
  const [dpAmount, setDpAmount] = useState<string>('0');
  const [dpEdited, setDpEdited] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('');
  const [estimatedDoneAt, setEstimatedDoneAt] = useState('');
  const [estEdited, setEstEdited] = useState(false);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!paymentMethod && paymentMethods.length > 0) {
      setPaymentMethod(paymentMethods[0].code);
    }
  }, [paymentMethods, paymentMethod]);

  useEffect(() => {
    Promise.all([api.getServices(true), api.getCustomers()])
      .then(([svc, cust]) => {
        setServices(svc);
        setCustomers(cust);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat data kasir'));
  }, []);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  );
  const discountNum = Math.max(0, Number(discount) || 0);
  const totalAmount = Math.max(0, subtotal - discountNum);

  useEffect(() => {
    if (!dpEdited) {
      const pct = shop?.defaultDpPercent ?? 50;
      setDpAmount(String(Math.round((totalAmount * pct) / 100)));
    }
  }, [totalAmount, shop?.defaultDpPercent, dpEdited]);

  useEffect(() => {
    if (!estEdited) {
      const maxDays = cart.reduce((max, item) => {
        const svc = services.find((s) => s.id === item.serviceId);
        return Math.max(max, svc?.estimatedDays ?? 1);
      }, 1);
      const d = new Date(Date.now() + maxDays * 24 * 60 * 60 * 1000);
      setEstimatedDoneAt(d.toISOString().slice(0, 10));
    }
  }, [cart, services, estEdited]);

  const paidAmount = useMemo(() => {
    if (payOption === 'PAID') return totalAmount;
    if (payOption === 'UNPAID') return 0;
    return Math.min(totalAmount, Math.max(0, Number(dpAmount) || 0));
  }, [payOption, totalAmount, dpAmount]);

  const addServiceToCart = (svc: Service) => {
    setCart((prev) => [
      ...prev,
      {
        key: `${svc.id}-${Date.now()}-${Math.random()}`,
        serviceId: svc.id,
        serviceName: svc.name,
        price: svc.price,
        qty: 1,
        shoeBrand: '',
        shoeType: shoeTypes[0]?.code || '',
        shoeColor: '',
        conditionNotes: '',
      },
    ]);
  };

  const updateCartItem = (key: string, patch: Partial<CartItem>) => {
    setCart((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const removeCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleSubmit = async () => {
    setError('');
    if (cart.length === 0) {
      setError('Pilih minimal 1 layanan cuci sepatu terlebih dahulu.');
      return;
    }
    if (customerMode === 'existing' && !selectedCustomer) {
      setError('Pilih pelanggan terlebih dahulu atau pindah ke mode Pelanggan Baru.');
      return;
    }
    if (customerMode === 'new' && (!customerName.trim() || !customerPhone.trim())) {
      setError('Nama dan No. HP/WhatsApp pelanggan wajib diisi.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await api.createOrder({
        ...(customerMode === 'existing' && selectedCustomer
          ? { customerId: selectedCustomer.id }
          : { customerName: customerName.trim(), customerPhone: customerPhone.trim() }),
        items: cart.map((c) => ({
          serviceId: c.serviceId,
          serviceName: c.serviceName,
          price: c.price,
          qty: c.qty,
          shoeBrand: c.shoeBrand,
          shoeType: c.shoeType,
          shoeColor: c.shoeColor,
          conditionNotes: c.conditionNotes,
        })),
        discount: discountNum,
        paidAmount,
        paymentMethod: paymentMethod || paymentMethods[0]?.code || 'CASH',
        ...(estimatedDoneAt ? { estimatedDoneAt: `${estimatedDoneAt}T12:00:00` } : {}),
        notes,
      });

      setCreatedOrder(order);
      setCart([]);
      setDiscount('0');
      setDpEdited(false);
      setEstEdited(false);
      setNotes('');
      setCustomerName('');
      setCustomerPhone('');
      setSelectedCustomer(null);
      api.getCustomers().then(setCustomers).catch(() => {});
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Kasir / Buat Order Cuci Sepatu</Typography>
        <Typography variant="body2" color="text.secondary">
          Klik layanan di kiri untuk menambahkan sepatu ke nota, lalu pilih pembayaran
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '7fr 5fr' },
          gap: 2.5,
          alignItems: 'start',
        }}
      >
        <Stack spacing={2.5}>
          <Card>
            <CardContent>
              <Stack direction="row" sx={{ mb: 1.5, justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="h6">1. Pilih Layanan Cuci / Perawatan</Typography>
                {hasMenuAccess(user, '/services') && (
                  <Button size="small" onClick={() => navigate('/services')}>
                    Kelola Layanan
                  </Button>
                )}
              </Stack>

              {services.length === 0 ? (
                <Alert severity="info">
                  Belum ada layanan aktif. Tambahkan layanan di menu Layanan & Harga terlebih dahulu.
                </Alert>
              ) : (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.5,
                  }}
                >
                  {services.map((svc) => (
                    <Box
                      key={svc.id}
                      onClick={() => addServiceToCart(svc)}
                      sx={{
                        p: 1.75,
                        borderRadius: 2.5,
                        border: '1px solid #E2E8F0',
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        '&:hover': {
                          borderColor: 'primary.main',
                          bgcolor: 'rgba(15, 118, 110, 0.04)',
                        },
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}
                      >
                        <Box>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            {svc.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {svc.category} • Est. {svc.estimatedDays} hari
                          </Typography>
                        </Box>
                        <Chip
                          size="small"
                          color="primary"
                          variant="outlined"
                          icon={<AddRoundedIcon />}
                          label={formatRupiah(svc.price)}
                        />
                      </Stack>
                    </Box>
                  ))}
                </Box>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1.5 }}>
                2. Detail Sepatu dalam Nota ({cart.length} item)
              </Typography>

              {cart.length === 0 ? (
                <Box sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
                  <Typography variant="body2">
                    Belum ada layanan dipilih. Klik salah satu kartu layanan di atas.
                  </Typography>
                </Box>
              ) : (
                <Stack spacing={2}>
                  {cart.map((item, index) => (
                    <Box
                      key={item.key}
                      sx={{
                        p: 2,
                        borderRadius: 2.5,
                        bgcolor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      <Stack
                        direction="row"
                        sx={{ mb: 1.5, justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          #{index + 1} {item.serviceName} — {formatRupiah(item.price)}
                        </Typography>
                        <IconButton size="small" color="error" onClick={() => removeCartItem(item.key)}>
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </Stack>

                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr 80px' },
                          gap: 1.5,
                        }}
                      >
                        <TextField
                          size="small"
                          label="Merek / Model Sepatu"
                          placeholder="cth: Nike Air Force 1"
                          value={item.shoeBrand}
                          onChange={(e) => updateCartItem(item.key, { shoeBrand: e.target.value })}
                        />
                        <TextField
                          size="small"
                          select
                          label="Bahan/Tipe"
                          value={item.shoeType}
                          onChange={(e) => updateCartItem(item.key, { shoeType: e.target.value })}
                        >
                          {shoeTypes.map((st) => (
                            <MenuItem key={st.id} value={st.code}>
                              {st.label}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          size="small"
                          label="Warna"
                          placeholder="Putih"
                          value={item.shoeColor}
                          onChange={(e) => updateCartItem(item.key, { shoeColor: e.target.value })}
                        />
                        <TextField
                          size="small"
                          type="number"
                          label="Pasang"
                          value={item.qty}
                          onChange={(e) =>
                            updateCartItem(item.key, { qty: Math.max(1, Number(e.target.value) || 1) })
                          }
                          slotProps={{ htmlInput: { min: 1 } }}
                        />
                      </Box>

                      <TextField
                        size="small"
                        fullWidth
                        sx={{ mt: 1.5 }}
                        label="Catatan Kondisi Awal (opsional)"
                        placeholder="cth: Sol menguning, tali kotor, lecet bagian kiri"
                        value={item.conditionNotes}
                        onChange={(e) => updateCartItem(item.key, { conditionNotes: e.target.value })}
                      />
                    </Box>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Stack>

        <Card sx={{ position: { lg: 'sticky' }, top: { lg: 84 } }}>
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="h6">3. Pelanggan & Pembayaran</Typography>

              <ToggleButtonGroup
                size="small"
                exclusive
                fullWidth
                value={customerMode}
                onChange={(_, val) => val && setCustomerMode(val)}
              >
                <ToggleButton value="new">Pelanggan Baru / Ketik</ToggleButton>
                <ToggleButton value="existing">Pelanggan Terdaftar</ToggleButton>
              </ToggleButtonGroup>

              {customerMode === 'new' ? (
                <Stack spacing={1.5}>
                  <TextField
                    size="small"
                    label="Nama Pelanggan *"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                  <TextField
                    size="small"
                    label="No. HP / WhatsApp *"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </Stack>
              ) : (
                <Autocomplete
                  options={customers}
                  getOptionLabel={(c) => `${c.name} (${c.phone})`}
                  value={selectedCustomer}
                  onChange={(_, val) => setSelectedCustomer(val)}
                  renderInput={(params) => (
                    <TextField {...params} size="small" label="Cari Nama / No. HP Pelanggan" />
                  )}
                />
              )}

              <Divider />

              <Stack spacing={1}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Subtotal
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {formatRupiah(subtotal)}
                  </Typography>
                </Box>

                <TextField
                  size="small"
                  label="Diskon (Rp)"
                  type="number"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  slotProps={{ htmlInput: { min: 0 } }}
                />

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 0.5 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    Total Tagihan
                  </Typography>
                  <Typography variant="h5" color="primary.main" sx={{ fontWeight: 800 }}>
                    {formatRupiah(totalAmount)}
                  </Typography>
                </Box>
              </Stack>

              <Divider />

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 1, fontWeight: 700, display: 'block' }}>
                  Status Pembayaran
                </Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  fullWidth
                  value={payOption}
                  onChange={(_, val) => val && setPayOption(val)}
                >
                  <ToggleButton value="PAID">Lunas</ToggleButton>
                  <ToggleButton value="DP">Bayar DP</ToggleButton>
                  <ToggleButton value="UNPAID">Bayar Nanti</ToggleButton>
                </ToggleButtonGroup>
              </Box>

              {payOption === 'DP' && (
                <TextField
                  size="small"
                  label={`Nominal DP (Default ${shop?.defaultDpPercent ?? 50}%)`}
                  type="number"
                  value={dpAmount}
                  onChange={(e) => {
                    setDpEdited(true);
                    setDpAmount(e.target.value);
                  }}
                  slotProps={{ htmlInput: { min: 1, max: totalAmount } }}
                />
              )}

              {payOption !== 'UNPAID' && (
                <TextField
                  size="small"
                  select
                  label="Metode Pembayaran"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  {paymentMethods.map((m) => (
                    <MenuItem key={m.id} value={m.code}>
                      {m.label}
                    </MenuItem>
                  ))}
                </TextField>
              )}

              <TextField
                size="small"
                type="date"
                label="Estimasi Selesai"
                slotProps={{ inputLabel: { shrink: true } }}
                value={estimatedDoneAt}
                onChange={(e) => {
                  setEstEdited(true);
                  setEstimatedDoneAt(e.target.value);
                }}
              />

              <TextField
                size="small"
                label="Catatan Nota (opsional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="caption" color="text.secondary">
                    Masuk Buku Kas Sekarang
                  </Typography>
                  <Typography variant="caption" color="success.dark" sx={{ fontWeight: 700 }}>
                    {formatRupiah(paidAmount)}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="caption" color="text.secondary">
                    Sisa (Piutang)
                  </Typography>
                  <Typography variant="caption" color="warning.dark" sx={{ fontWeight: 700 }}>
                    {formatRupiah(Math.max(0, totalAmount - paidAmount))}
                  </Typography>
                </Box>
              </Box>

              <Button
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting || cart.length === 0}
                startIcon={<CheckCircleRoundedIcon />}
                onClick={handleSubmit}
                sx={{ py: 1.3, fontWeight: 700 }}
              >
                {submitting ? 'Menyimpan...' : 'Simpan Order & Buat Nota'}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Box>

      <ReceiptDialog
        open={Boolean(createdOrder)}
        order={createdOrder}
        shop={shop}
        masterOptions={masterOptions}
        onClose={() => setCreatedOrder(null)}
      />
    </Stack>
  );
}
