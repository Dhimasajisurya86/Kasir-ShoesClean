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
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import AddAPhotoRoundedIcon from '@mui/icons-material/AddAPhotoRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { compressShoePhotos, MAX_SHOE_PHOTOS } from '../lib/image';
import {
  calculatePromoCut,
  formatRupiah,
  getMasterOptionsByGroup,
  hasMenuAccess,
} from '../lib/format';
import type {
  AuthUser,
  Customer,
  MasterOption,
  Order,
  PaymentMethod,
  Promo,
  Service,
  ShopSetting,
} from '../types';
import ReceiptDialog from '../components/ReceiptDialog';
import ShoePhotoGalleryDialog from '../components/ShoePhotoGalleryDialog';

interface CartItem {
  key: string;
  serviceId: number;
  serviceName: string;
  originalPrice: number;
  promoName: string;
  price: number;
  qty: number;
  shoeBrand: string;
  shoeType: string;
  shoeColor: string;
  conditionNotes: string;
  shoePhotos: string[];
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
  const [orderPromos, setOrderPromos] = useState<Promo[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerMode, setCustomerMode] = useState<'new' | 'existing'>('new');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedPromoId, setSelectedPromoId] = useState<number | null>(null);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [discount, setDiscount] = useState<string>('0');
  const [payOption, setPayOption] = useState<'PAID' | 'DP' | 'UNPAID'>('PAID');
  const [dpAmount, setDpAmount] = useState<string>('0');
  const [dpEdited, setDpEdited] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('');
  const [estimatedDoneAt, setEstimatedDoneAt] = useState('');
  const [estEdited, setEstEdited] = useState(false);
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitStatusText, setSubmitStatusText] = useState('');
  const [processingPhotoKey, setProcessingPhotoKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [galleryModal, setGalleryModal] = useState<{ cartKey: string; index: number } | null>(null);

  useEffect(() => {
    if (!paymentMethod && paymentMethods.length > 0) {
      setPaymentMethod(paymentMethods[0].code);
    }
  }, [paymentMethods, paymentMethod]);

  useEffect(() => {
    Promise.all([api.getServices(true), api.getCustomers(), api.getPromos(true)])
      .then(([svc, cust, promos]) => {
        setServices(svc);
        setCustomers(cust);
        setOrderPromos(promos.filter((p) => p.promoType === 'ORDER'));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat data kasir'));
  }, []);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.qty, 0),
    [cart]
  );
  const totalQty = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);

  const isPromoEligible = (p: Promo) => {
    if (cart.length === 0) return false;
    if (p.minQty > 0 && totalQty < p.minQty) return false;
    if (p.minSubtotal > 0 && subtotal < p.minSubtotal) return false;
    return true;
  };

  // Auto-clear selected order promo if cart no longer satisfies conditions
  useEffect(() => {
    if (selectedPromoId) {
      const found = orderPromos.find((p) => p.id === selectedPromoId);
      if (!found || !isPromoEligible(found)) {
        setSelectedPromoId(null);
      }
    }
  }, [subtotal, totalQty, orderPromos, selectedPromoId]);

  const selectedOrderPromo = useMemo(
    () => orderPromos.find((p) => p.id === selectedPromoId) || null,
    [orderPromos, selectedPromoId]
  );

  const promoDiscount = useMemo(() => {
    if (!selectedOrderPromo || !isPromoEligible(selectedOrderPromo)) return 0;
    return calculatePromoCut(
      subtotal,
      selectedOrderPromo.discountType,
      selectedOrderPromo.discountValue,
      selectedOrderPromo.maxDiscount
    );
  }, [selectedOrderPromo, subtotal, totalQty]);

  const manualDiscountNum = Math.max(0, Number(discount) || 0);
  const totalDiscount = Math.min(subtotal, promoDiscount + manualDiscountNum);
  const totalAmount = Math.max(0, subtotal - totalDiscount);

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
    const unitPrice = svc.promoPrice !== null && svc.promoPrice !== undefined ? svc.promoPrice : svc.price;
    setCart((prev) => [
      ...prev,
      {
        key: `${svc.id}-${Date.now()}-${Math.random()}`,
        serviceId: svc.id,
        serviceName: svc.name,
        originalPrice: svc.price,
        promoName: svc.activePromoName || '',
        price: unitPrice,
        qty: 1,
        shoeBrand: '',
        shoeType: shoeTypes[0]?.code || '',
        shoeColor: '',
        conditionNotes: '',
        shoePhotos: [],
      },
    ]);
  };

  const handleAddItemPhotos = async (key: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    const currentItem = cart.find((item) => item.key === key);
    const existingCount = currentItem?.shoePhotos.length ?? 0;
    if (existingCount >= MAX_SHOE_PHOTOS) {
      setError(`Maksimal ${MAX_SHOE_PHOTOS} foto per item sepatu.`);
      return;
    }

    setError('');
    setProcessingPhotoKey(key);
    try {
      const { photos, truncated } = await compressShoePhotos(files, existingCount, MAX_SHOE_PHOTOS);
      if (photos.length > 0) {
        setCart((prev) =>
          prev.map((item) =>
            item.key === key
              ? { ...item, shoePhotos: [...item.shoePhotos, ...photos].slice(0, MAX_SHOE_PHOTOS) }
              : item
          )
        );
      }
      if (truncated > 0) {
        setError(`Sebagian foto dilewati karena maksimal ${MAX_SHOE_PHOTOS} foto per item sepatu.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses foto sepatu');
    } finally {
      setProcessingPhotoKey(null);
    }
  };

  const handleRemoveItemPhoto = (key: string, index: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.key === key
          ? { ...item, shoePhotos: item.shoePhotos.filter((_, idx) => idx !== index) }
          : item
      )
    );
  };

  const updateCartItem = (key: string, patch: Partial<CartItem>) => {
    setCart((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const removeCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleApplyPromoCode = () => {
    setError('');
    const code = promoCodeInput.trim().toUpperCase();
    if (!code) return;
    const match = orderPromos.find((p) => p.code.toUpperCase() === code);
    if (!match) {
      setError(`Kode promo "${code}" tidak ditemukan atau sudah tidak berlaku.`);
      return;
    }
    if (!isPromoEligible(match)) {
      const reasons: string[] = [];
      if (match.minQty > 0 && totalQty < match.minQty) reasons.push(`min. ${match.minQty} pasang`);
      if (match.minSubtotal > 0 && subtotal < match.minSubtotal)
        reasons.push(`min. belanja ${formatRupiah(match.minSubtotal)}`);
      setError(`Promo "${match.name}" belum memenuhi syarat (${reasons.join(', ')}).`);
      return;
    }
    setSelectedPromoId(match.id);
    setPromoCodeInput('');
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
    setSubmitStatusText('Menyimpan order...');
    const cartSnapshot = [...cart];
    try {
      // Create the order first with zero heavy photo payload so checkout is fast and light
      const order = await api.createOrder({
        ...(customerMode === 'existing' && selectedCustomer
          ? { customerId: selectedCustomer.id }
          : { customerName: customerName.trim(), customerPhone: customerPhone.trim() }),
        items: cartSnapshot.map((c) => ({
          serviceId: c.serviceId,
          serviceName: c.serviceName,
          price: c.price,
          qty: c.qty,
          shoeBrand: c.shoeBrand,
          shoeType: c.shoeType,
          shoeColor: c.shoeColor,
          conditionNotes: c.conditionNotes,
        })),
        ...(selectedOrderPromo ? { promoId: selectedOrderPromo.id } : {}),
        discount: manualDiscountNum,
        paidAmount,
        paymentMethod: paymentMethod || paymentMethods[0]?.code || 'CASH',
        ...(estimatedDoneAt ? { estimatedDoneAt: `${estimatedDoneAt}T12:00:00` } : {}),
        notes,
      });

      const totalPhotos = cartSnapshot.reduce((sum, c) => sum + c.shoePhotos.length, 0);
      if (totalPhotos > 0) {
        let uploadedSoFar = 0;
        try {
          for (let idx = 0; idx < cartSnapshot.length; idx += 1) {
            const itemPhotos = cartSnapshot[idx].shoePhotos;
            const createdItem = order.items[idx];
            if (itemPhotos.length === 0 || !createdItem) continue;

            await api.uploadOrderItemPhotosInChunks(
              order.id,
              createdItem.id,
              itemPhotos,
              'replace',
              (doneInItem) => {
                setSubmitStatusText(
                  `Mengunggah foto (${uploadedSoFar + doneInItem}/${totalPhotos})...`
                );
              }
            );
            uploadedSoFar += itemPhotos.length;
          }
        } catch (photoErr) {
          setError(
            `Order ${order.orderCode} berhasil tersimpan, tetapi sebagian foto gagal diunggah: ${
              photoErr instanceof Error ? photoErr.message : 'kesalahan jaringan'
            }. Anda bisa melengkapinya di menu Antrean & Order.`
          );
        }
      }

      setCreatedOrder(order);
      setCart([]);
      setSelectedPromoId(null);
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
      setSubmitStatusText('');
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Kasir / Buat Order Cuci Sepatu</Typography>
        <Typography variant="body2" color="text.secondary">
          Klik layanan di kiri untuk menambahkan sepatu ke nota, lalu pilih promo & pembayaran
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
                <Stack direction="row" spacing={1}>
                  {hasMenuAccess(user, '/promos') && (
                    <Button size="small" onClick={() => navigate('/promos')}>
                      Atur Promo
                    </Button>
                  )}
                  {hasMenuAccess(user, '/services') && (
                    <Button size="small" onClick={() => navigate('/services')}>
                      Kelola Layanan
                    </Button>
                  )}
                </Stack>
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
                  {services.map((svc) => {
                    const hasPromo =
                      svc.promoPrice !== null &&
                      svc.promoPrice !== undefined &&
                      svc.promoPrice < svc.price;
                    return (
                      <Box
                        key={svc.id}
                        onClick={() => addServiceToCart(svc)}
                        sx={{
                          p: 1.75,
                          borderRadius: 2.5,
                          border: hasPromo ? '1px solid #FCA5A5' : '1px solid #E2E8F0',
                          bgcolor: hasPromo ? '#FFFDFD' : '#FFFFFF',
                          cursor: 'pointer',
                          transition: 'all 0.15s',
                          '&:hover': {
                            borderColor: 'primary.main',
                            bgcolor: 'rgba(18, 177, 202, 0.04)',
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
                            {hasPromo && svc.activePromoName && (
                              <Chip
                                size="small"
                                color="error"
                                icon={<LocalOfferRoundedIcon sx={{ fontSize: 13 }} />}
                                label={svc.activePromoName}
                                sx={{ mt: 0.75, height: 22, fontSize: 11 }}
                              />
                            )}
                          </Box>
                          <Box sx={{ textAlign: 'right' }}>
                            {hasPromo && (
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{ textDecoration: 'line-through', display: 'block' }}
                              >
                                {formatRupiah(svc.price)}
                              </Typography>
                            )}
                            <Chip
                              size="small"
                              color={hasPromo ? 'error' : 'primary'}
                              variant={hasPromo ? 'filled' : 'outlined'}
                              icon={<AddRoundedIcon />}
                              label={formatRupiah(hasPromo ? svc.promoPrice! : svc.price)}
                            />
                          </Box>
                        </Stack>
                      </Box>
                    );
                  })}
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
                        <Box>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            #{index + 1} {item.serviceName} — {formatRupiah(item.price)}
                            {item.originalPrice > item.price && (
                              <Typography
                                component="span"
                                variant="caption"
                                color="text.secondary"
                                sx={{ textDecoration: 'line-through', ml: 1 }}
                              >
                                {formatRupiah(item.originalPrice)}
                              </Typography>
                            )}
                          </Typography>
                          {item.promoName && (
                            <Typography variant="caption" color="error.main" sx={{ fontWeight: 600 }}>
                              Promo: {item.promoName}
                            </Typography>
                          )}
                        </Box>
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

                      <Stack spacing={1} sx={{ mt: 1.5 }}>
                        {item.shoePhotos.length > 0 && (
                          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                            {item.shoePhotos.map((photoUrl, photoIdx) => (
                              <Box
                                key={photoIdx}
                                sx={{
                                  position: 'relative',
                                  width: 58,
                                  height: 58,
                                  borderRadius: 1.5,
                                  overflow: 'hidden',
                                  border: '1px solid #CBD5E1',
                                  bgcolor: '#F8FAFC',
                                  flexShrink: 0,
                                }}
                              >
                                <Box
                                  component="button"
                                  type="button"
                                  title={`Lihat foto ${photoIdx + 1}`}
                                  onClick={() =>
                                    setGalleryModal({ cartKey: item.key, index: photoIdx })
                                  }
                                  sx={{
                                    width: '100%',
                                    height: '100%',
                                    p: 0,
                                    border: 0,
                                    bgcolor: 'transparent',
                                    cursor: 'pointer',
                                    display: 'block',
                                  }}
                                >
                                  <Box
                                    component="img"
                                    src={photoUrl}
                                    alt={`Foto ${photoIdx + 1} ${item.shoeBrand || item.serviceName}`}
                                    sx={{
                                      width: '100%',
                                      height: '100%',
                                      objectFit: 'cover',
                                      display: 'block',
                                    }}
                                  />
                                </Box>
                                <IconButton
                                  size="small"
                                  aria-label={`Hapus foto ${photoIdx + 1}`}
                                  onClick={() => handleRemoveItemPhoto(item.key, photoIdx)}
                                  sx={{
                                    position: 'absolute',
                                    top: 2,
                                    right: 2,
                                    width: 18,
                                    height: 18,
                                    p: 0,
                                    bgcolor: 'rgba(15, 23, 42, 0.72)',
                                    color: '#fff',
                                    '&:hover': { bgcolor: 'error.main' },
                                  }}
                                >
                                  <CloseRoundedIcon sx={{ fontSize: 13 }} />
                                </IconButton>
                              </Box>
                            ))}
                          </Stack>
                        )}

                        <Stack
                          direction="row"
                          spacing={1}
                          useFlexGap
                          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                        >
                          {item.shoePhotos.length < MAX_SHOE_PHOTOS && (
                            <Button
                              size="small"
                              variant="outlined"
                              component="label"
                              disabled={processingPhotoKey === item.key}
                              startIcon={<AddAPhotoRoundedIcon />}
                            >
                              {processingPhotoKey === item.key
                                ? 'Memproses foto...'
                                : item.shoePhotos.length > 0
                                ? `Tambah Foto (${item.shoePhotos.length}/${MAX_SHOE_PHOTOS})`
                                : 'Upload Foto Sepatu (bisa banyak)'}
                              <input
                                type="file"
                                hidden
                                accept="image/*"
                                multiple
                                onChange={(e) => {
                                  const files = e.target.files;
                                  void handleAddItemPhotos(item.key, files);
                                  e.target.value = '';
                                }}
                              />
                            </Button>
                          )}

                          {item.shoePhotos.length > 1 && (
                            <Button
                              size="small"
                              color="error"
                              onClick={() => updateCartItem(item.key, { shoePhotos: [] })}
                            >
                              Hapus Semua
                            </Button>
                          )}
                        </Stack>
                      </Stack>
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

              {orderPromos.length > 0 && (
                <Box>
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ mb: 1, fontWeight: 700, display: 'block' }}
                  >
                    Promo Nota / Bundling (1-Klik)
                  </Typography>
                  <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', mb: 1 }}>
                    {orderPromos.map((p) => {
                      const eligible = isPromoEligible(p);
                      const active = selectedPromoId === p.id;
                      const cutLabel =
                        p.discountType === 'PERCENT'
                          ? `-${p.discountValue}%`
                          : `-${formatRupiah(p.discountValue)}`;
                      return (
                        <Chip
                          key={p.id}
                          size="small"
                          icon={<LocalOfferRoundedIcon sx={{ fontSize: 14 }} />}
                          label={`${p.name} (${cutLabel})`}
                          color={active ? 'error' : eligible ? 'primary' : 'default'}
                          variant={active ? 'filled' : 'outlined'}
                          disabled={!eligible}
                          onClick={() => setSelectedPromoId(active ? null : p.id)}
                          title={
                            eligible
                              ? 'Klik untuk pasang/lepas promo'
                              : [
                                  p.minQty > 0 ? `Min. ${p.minQty} pasang` : '',
                                  p.minSubtotal > 0 ? `Min. ${formatRupiah(p.minSubtotal)}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(', ')
                          }
                        />
                      );
                    })}
                  </Stack>

                  {orderPromos.some((p) => Boolean(p.code)) && (
                    <Stack direction="row" spacing={1}>
                      <TextField
                        size="small"
                        placeholder="Punya kode voucher?"
                        value={promoCodeInput}
                        onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                        fullWidth
                      />
                      <Button size="small" variant="outlined" onClick={handleApplyPromoCode}>
                        Pakai
                      </Button>
                    </Stack>
                  )}
                </Box>
              )}

              <Stack spacing={1}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography variant="body2" color="text.secondary">
                    Subtotal ({totalQty} pasang)
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {formatRupiah(subtotal)}
                  </Typography>
                </Box>

                {promoDiscount > 0 && selectedOrderPromo && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', color: 'error.main' }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      Promo: {selectedOrderPromo.name}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      -{formatRupiah(promoDiscount)}
                    </Typography>
                  </Box>
                )}

                <TextField
                  size="small"
                  label="Diskon Tambahan Manual (Rp)"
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
                {submitting ? submitStatusText || 'Menyimpan...' : 'Simpan Order & Buat Nota'}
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

      {(() => {
        const galleryItem = galleryModal
          ? cart.find((c) => c.key === galleryModal.cartKey) || null
          : null;
        return (
          <ShoePhotoGalleryDialog
            open={Boolean(galleryItem)}
            title={
              galleryItem?.shoeBrand
                ? `${galleryItem.serviceName} — ${galleryItem.shoeBrand}`
                : galleryItem?.serviceName || 'Foto Sepatu'
            }
            photos={galleryItem?.shoePhotos || []}
            initialIndex={galleryModal?.index ?? 0}
            saving={Boolean(galleryItem && processingPhotoKey === galleryItem.key)}
            onClose={() => setGalleryModal(null)}
            onAddFiles={(files) => {
              if (galleryItem) void handleAddItemPhotos(galleryItem.key, files);
            }}
            onRemoveAt={(idx) => {
              if (galleryItem) handleRemoveItemPhoto(galleryItem.key, idx);
            }}
            onClearAll={() => {
              if (galleryItem) updateCartItem(galleryItem.key, { shoePhotos: [] });
            }}
          />
        );
      })()}
    </Stack>
  );
}
