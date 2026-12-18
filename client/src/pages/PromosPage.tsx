import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  IconButton,
  LinearProgress,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import { api } from '../lib/api';
import { formatDate, formatRupiah, getMasterOptionsByGroup } from '../lib/format';
import type {
  AuthUser,
  MasterOption,
  Promo,
  PromoDiscountType,
  PromoTargetScope,
  PromoType,
  Service,
} from '../types';

interface PromosPageProps {
  user: AuthUser;
  masterOptions: MasterOption[];
  onDataChanged: () => void;
}

export default function PromosPage({ user, masterOptions, onDataChanged }: PromosPageProps) {
  const isAdmin = user.role === 'ADMIN';
  const serviceCategories = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'SERVICE_CATEGORY', true),
    [masterOptions]
  );

  const [promos, setPromos] = useState<Promo[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [filterType, setFilterType] = useState<'ALL' | PromoType>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form modal
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Promo | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [promoType, setPromoType] = useState<PromoType>('SERVICE');
  const [discountType, setDiscountType] = useState<PromoDiscountType>('PERCENT');
  const [discountValue, setDiscountValue] = useState('20');
  const [maxDiscount, setMaxDiscount] = useState('0');
  const [targetScope, setTargetScope] = useState<PromoTargetScope>('ALL');
  const [targetCategories, setTargetCategories] = useState<string[]>([]);
  const [targetServiceIds, setTargetServiceIds] = useState<number[]>([]);
  const [minQty, setMinQty] = useState('0');
  const [minSubtotal, setMinSubtotal] = useState('0');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, sRes] = await Promise.all([api.getPromos(false), api.getServices(false)]);
      setPromos(pRes);
      setServices(sRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar promo');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openCreate = (defaultType: PromoType = 'SERVICE') => {
    setEditing(null);
    setName('');
    setCode('');
    setPromoType(defaultType);
    setDiscountType('PERCENT');
    setDiscountValue('20');
    setMaxDiscount('0');
    setTargetScope('ALL');
    setTargetCategories([]);
    setTargetServiceIds([]);
    setMinQty(defaultType === 'ORDER' ? '2' : '0');
    setMinSubtotal('0');
    setStartDate('');
    setEndDate('');
    setIsActive(true);
    setDescription('');
    setOpen(true);
  };

  const openEdit = (p: Promo) => {
    setEditing(p);
    setName(p.name);
    setCode(p.code);
    setPromoType(p.promoType);
    setDiscountType(p.discountType);
    setDiscountValue(String(p.discountValue));
    setMaxDiscount(String(p.maxDiscount || 0));
    setTargetScope(p.targetScope);
    setTargetCategories(
      p.targetCategories
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    setTargetServiceIds(
      p.targetServiceIds
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0)
    );
    setMinQty(String(p.minQty || 0));
    setMinSubtotal(String(p.minSubtotal || 0));
    setStartDate(p.startDate ? p.startDate.slice(0, 10) : '');
    setEndDate(p.endDate ? p.endDate.slice(0, 10) : '');
    setIsActive(p.isActive);
    setDescription(p.description || '');
    setOpen(true);
  };

  const toggleCategory = (cat: string) => {
    setTargetCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleServiceId = (id: number) => {
    setTargetServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async () => {
    setError('');
    if (!name.trim()) {
      setError('Nama promo wajib diisi.');
      return;
    }
    const val = Number(discountValue);
    if (!Number.isInteger(val) || val <= 0) {
      setError('Nilai diskon harus lebih dari 0.');
      return;
    }
    if (discountType === 'PERCENT' && val > 100) {
      setError('Diskon persen maksimal 100%.');
      return;
    }
    if (promoType === 'SERVICE' && targetScope === 'CATEGORY' && targetCategories.length === 0) {
      setError('Pilih minimal 1 kategori layanan.');
      return;
    }
    if (promoType === 'SERVICE' && targetScope === 'SERVICES' && targetServiceIds.length === 0) {
      setError('Pilih minimal 1 layanan.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        promoType,
        discountType,
        discountValue: val,
        maxDiscount: Math.max(0, Number(maxDiscount) || 0),
        targetScope,
        targetCategories,
        targetServiceIds,
        minQty: Math.max(0, Number(minQty) || 0),
        minSubtotal: Math.max(0, Number(minSubtotal) || 0),
        startDate: startDate || null,
        endDate: endDate || null,
        isActive,
        description: description.trim(),
      };

      if (editing) {
        await api.updatePromo(editing.id, payload);
      } else {
        await api.createPromo(payload);
      }
      setOpen(false);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan promo');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (p: Promo) => {
    try {
      await api.togglePromo(p.id);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status promo');
    }
  };

  const handleDelete = async (p: Promo) => {
    try {
      await api.deletePromo(p.id);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus promo');
    }
  };

  const filtered = promos.filter((p) => filterType === 'ALL' || p.promoType === filterType);

  const describeTarget = (p: Promo) => {
    if (p.promoType === 'SERVICE') {
      if (p.targetScope === 'ALL') return 'Semua Layanan';
      if (p.targetScope === 'CATEGORY') return `Kategori: ${p.targetCategories}`;
      const ids = p.targetServiceIds
        .split(',')
        .map((n) => Number(n.trim()))
        .filter(Boolean);
      const names = ids
        .map((id) => services.find((s) => s.id === id)?.name)
        .filter(Boolean)
        .join(', ');
      return `Layanan: ${names || `${ids.length} layanan`}`;
    }
    const conds: string[] = [];
    if (p.minQty > 0) conds.push(`Min. ${p.minQty} pasang`);
    if (p.minSubtotal > 0) conds.push(`Min. belanja ${formatRupiah(p.minSubtotal)}`);
    if (p.code) conds.push(`Kode: ${p.code}`);
    return conds.length > 0 ? conds.join(' • ') : 'Berlaku untuk semua nota';
  };

  return (
    <Stack spacing={2.5}>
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
          <Typography variant="h5">Promo & Diskon</Typography>
          <Typography variant="body2" color="text.secondary">
            Atur promo massal harga layanan (harga coret otomatis) & promo bundling nota sekali klik di kasir
          </Typography>
        </Box>
        {isAdmin && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              startIcon={<AddRoundedIcon />}
              onClick={() => openCreate('SERVICE')}
            >
              + Promo Layanan
            </Button>
            <Button
              variant="outlined"
              startIcon={<LocalOfferRoundedIcon />}
              onClick={() => openCreate('ORDER')}
            >
              + Promo Nota / Bundling
            </Button>
          </Stack>
        )}
      </Box>

      <Tabs
        value={filterType}
        onChange={(_, v) => setFilterType(v)}
        sx={{ bgcolor: '#fff', borderRadius: 3, px: 1, border: '1px solid #E2E8F0' }}
      >
        <Tab value="ALL" label={`Semua Promo (${promos.length})`} />
        <Tab
          value="SERVICE"
          label={`Promo Harga Layanan (${promos.filter((p) => p.promoType === 'SERVICE').length})`}
        />
        <Tab
          value="ORDER"
          label={`Promo Nota / Bundling (${promos.filter((p) => p.promoType === 'ORDER').length})`}
        />
      </Tabs>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {!loading && filtered.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <LocalOfferRoundedIcon color="primary" sx={{ fontSize: 44, mb: 1 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Belum ada promo dibuat
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Buat promo massal untuk seluruh layanan atau promo paket bundling tanpa ubah harga asli satu per satu.
            </Typography>
            {isAdmin && (
              <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => openCreate('SERVICE')}>
                Buat Promo Pertama
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={1.5}>
          {filtered.map((p) => {
            const discountLabel =
              p.discountType === 'PERCENT'
                ? `Diskon ${p.discountValue}%${p.maxDiscount > 0 ? ` (maks ${formatRupiah(p.maxDiscount)})` : ''}`
                : `Potongan ${formatRupiah(p.discountValue)}`;

            return (
              <Card key={p.id}>
                <CardContent>
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={2}
                    sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
                  >
                    <Box>
                      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.75 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                          {p.name}
                        </Typography>
                        <Chip
                          size="small"
                          color={p.promoType === 'SERVICE' ? 'primary' : 'secondary'}
                          label={p.promoType === 'SERVICE' ? 'Harga Layanan' : 'Promo Nota'}
                        />
                        <Chip size="small" color="error" variant="outlined" label={discountLabel} />
                        <Chip
                          size="small"
                          label={p.isActive ? 'Aktif' : 'Nonaktif'}
                          color={p.isActive ? 'success' : 'default'}
                        />
                      </Stack>

                      <Typography variant="body2" color="text.secondary">
                        {describeTarget(p)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        Periode:{' '}
                        {p.startDate || p.endDate
                          ? `${p.startDate ? formatDate(p.startDate) : 'Sekarang'} s/d ${p.endDate ? formatDate(p.endDate) : 'Seterusnya'}`
                          : 'Berlaku terus selama aktif'}
                        {p.description ? ` • ${p.description}` : ''}
                      </Typography>
                    </Box>

                    {isAdmin && (
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                        <Switch checked={p.isActive} onChange={() => handleToggle(p)} />
                        <IconButton size="small" onClick={() => openEdit(p)} title="Edit Promo">
                          <EditRoundedIcon fontSize="small" />
                        </IconButton>
                        <IconButton size="small" color="error" onClick={() => handleDelete(p)} title="Hapus Promo">
                          <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? `Edit Promo: ${editing.name}` : 'Buat Promo Baru'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              select
              label="Jenis Promo *"
              value={promoType}
              onChange={(e) => setPromoType(e.target.value as PromoType)}
              fullWidth
            >
              <MenuItem value="SERVICE">
                Promo Harga Layanan (Otomatis Harga Coret di Kasir)
              </MenuItem>
              <MenuItem value="ORDER">
                Promo Nota / Bundling (1-Klik di Pembayaran Kasir)
              </MenuItem>
            </TextField>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: promoType === 'ORDER' ? '2fr 1fr' : '1fr' },
                gap: 2,
              }}
            >
              <TextField
                label="Nama Promo *"
                placeholder={
                  promoType === 'SERVICE' ? 'cth: Promo Ramadhan -20%' : 'cth: Cuci 2 Pasang Hemat'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                fullWidth
              />
              {promoType === 'ORDER' && (
                <TextField
                  label="Kode Voucher (opsional)"
                  placeholder="cth: HEMAT20"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              )}
            </Box>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' },
                gap: 2,
              }}
            >
              <TextField
                select
                label="Tipe Potongan"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as PromoDiscountType)}
              >
                <MenuItem value="PERCENT">Persen (%)</MenuItem>
                <MenuItem value="FIXED">Nominal (Rp)</MenuItem>
              </TextField>

              <TextField
                label={discountType === 'PERCENT' ? 'Diskon (%)' : 'Potongan (Rp)'}
                type="number"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                slotProps={{ htmlInput: { min: 1, max: discountType === 'PERCENT' ? 100 : undefined } }}
              />

              {discountType === 'PERCENT' && (
                <TextField
                  label="Maks Potongan (Rp, 0=Bebas)"
                  type="number"
                  value={maxDiscount}
                  onChange={(e) => setMaxDiscount(e.target.value)}
                  slotProps={{ htmlInput: { min: 0 } }}
                />
              )}
            </Box>

            {promoType === 'SERVICE' ? (
              <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Stack spacing={1.5}>
                  <TextField
                    select
                    size="small"
                    label="Terapkan ke Layanan Mana?"
                    value={targetScope}
                    onChange={(e) => setTargetScope(e.target.value as PromoTargetScope)}
                    fullWidth
                  >
                    <MenuItem value="ALL">Semua Layanan Sekaligus</MenuItem>
                    <MenuItem value="CATEGORY">Berdasarkan Kategori Layanan</MenuItem>
                    <MenuItem value="SERVICES">Pilih Layanan Tertentu</MenuItem>
                  </TextField>

                  {targetScope === 'CATEGORY' && (
                    <FormGroup row>
                      {serviceCategories.map((cat) => (
                        <FormControlLabel
                          key={cat.id}
                          control={
                            <Checkbox
                              size="small"
                              checked={targetCategories.includes(cat.code)}
                              onChange={() => toggleCategory(cat.code)}
                            />
                          }
                          label={cat.label}
                        />
                      ))}
                    </FormGroup>
                  )}

                  {targetScope === 'SERVICES' && (
                    <FormGroup>
                      {services.map((svc) => (
                        <FormControlLabel
                          key={svc.id}
                          control={
                            <Checkbox
                              size="small"
                              checked={targetServiceIds.includes(svc.id)}
                              onChange={() => toggleServiceId(svc.id)}
                            />
                          }
                          label={`${svc.name} (${formatRupiah(svc.price)})`}
                        />
                      ))}
                    </FormGroup>
                  )}
                </Stack>
              </Box>
            ) : (
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  bgcolor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2,
                }}
              >
                <TextField
                  size="small"
                  label="Minimal Pasang Sepatu (0 = Bebas)"
                  type="number"
                  value={minQty}
                  onChange={(e) => setMinQty(e.target.value)}
                  slotProps={{ htmlInput: { min: 0 } }}
                />
                <TextField
                  size="small"
                  label="Minimal Total Belanja Rp (0 = Bebas)"
                  type="number"
                  value={minSubtotal}
                  onChange={(e) => setMinSubtotal(e.target.value)}
                  slotProps={{ htmlInput: { min: 0 } }}
                />
              </Box>
            )}

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2,
              }}
            >
              <TextField
                size="small"
                type="date"
                label="Mulai Berlaku (opsional)"
                slotProps={{ inputLabel: { shrink: true } }}
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
              <TextField
                size="small"
                type="date"
                label="Berakhir Tanggal (opsional)"
                slotProps={{ inputLabel: { shrink: true } }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Box>

            <TextField
              size="small"
              label="Keterangan Promo (opsional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
            />

            <FormControlLabel
              control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
              label="Aktifkan Promo Sekarang"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setOpen(false)} color="inherit" disabled={saving}>
            Batal
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Promo'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
