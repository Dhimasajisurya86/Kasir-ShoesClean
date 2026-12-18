import { type ChangeEvent, useEffect, useState } from 'react';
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
  Divider,
  FormControlLabel,
  FormGroup,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import DeleteSweepRoundedIcon from '@mui/icons-material/DeleteSweepRounded';
import LockResetRoundedIcon from '@mui/icons-material/LockResetRounded';
import PersonAddRoundedIcon from '@mui/icons-material/PersonAddRounded';
import defaultLogoImg from '../assets/logo.png';
import { api } from '../lib/api';
import type {
  AuthUser,
  MasterOption,
  MasterOptionGroup,
  ShopSetting,
  UserAccount,
} from '../types';

interface SettingsPageProps {
  user: AuthUser;
  shop: ShopSetting | null;
  masterOptions: MasterOption[];
  onUpdated: (s: ShopSetting) => void;
  onDataChanged: () => void;
}

const MASTER_GROUPS: Array<{ value: MasterOptionGroup; label: string; hint: string }> = [
  { value: 'SERVICE_CATEGORY', label: 'Kategori Layanan', hint: 'cth: Cuci, Repaint, Reparasi' },
  { value: 'SHOE_TYPE', label: 'Bahan / Tipe Sepatu', hint: 'cth: Sneakers, Suede, Kulit' },
  { value: 'PAYMENT_METHOD', label: 'Metode Pembayaran', hint: 'cth: Tunai, QRIS, GoPay, BCA' },
  { value: 'INCOME_CATEGORY', label: 'Kategori Pemasukan Kas', hint: 'cth: Tambahan Modal' },
  { value: 'EXPENSE_CATEGORY', label: 'Kategori Pengeluaran Kas', hint: 'cth: Sabun, Gaji, Sewa' },
];

const PLACEHOLDERS = [
  '{toko}',
  '{nota}',
  '{nama}',
  '{hp}',
  '{tanggal}',
  '{estimasi}',
  '{detail}',
  '{diskon_baris}',
  '{total}',
  '{dibayar}',
  '{sisa}',
  '{sisa_baris}',
  '{catatan_kaki}',
];

const MENU_OPTIONS: Array<{ path: string; label: string }> = [
  { path: '/pos', label: 'Kasir / Order Baru' },
  { path: '/orders', label: 'Antrean & Order' },
  { path: '/', label: 'Dashboard' },
  { path: '/cashbook', label: 'Buku Kas' },
  { path: '/debts', label: 'Catatan Piutang' },
  { path: '/services', label: 'Layanan & Harga' },
  { path: '/promos', label: 'Promo & Diskon' },
  { path: '/customers', label: 'Pelanggan' },
];

const DEFAULT_CASHIER_MENUS = ['/pos', '/orders'];

export default function SettingsPage({
  user,
  shop,
  masterOptions,
  onUpdated,
  onDataChanged,
}: SettingsPageProps) {
  const isAdmin = user.role === 'ADMIN';
  const [tab, setTab] = useState(isAdmin ? 0 : 3);

  // Shop Profile + Receipt + Templates
  const [shopName, setShopName] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoEmoji, setLogoEmoji] = useState('');
  const [receiptLogoUrl, setReceiptLogoUrl] = useState('');
  const [showReceiptLogo, setShowReceiptLogo] = useState(true);
  const [showShopNameOnReceipt, setShowShopNameOnReceipt] = useState(true);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [receiptSubtitle, setReceiptSubtitle] = useState('');
  const [defaultDpPercent, setDefaultDpPercent] = useState('50');
  const [waTemplateReceipt, setWaTemplateReceipt] = useState('');
  const [waTemplateReady, setWaTemplateReady] = useState('');
  const [waTemplateDebt, setWaTemplateDebt] = useState('');

  // Master option form
  const [selectedGroup, setSelectedGroup] = useState<MasterOptionGroup>('PAYMENT_METHOD');
  const [newOptionLabel, setNewOptionLabel] = useState('');
  const [editingOpt, setEditingOpt] = useState<MasterOption | null>(null);
  const [editOptLabel, setEditOptLabel] = useState('');

  // Account security (change own password)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // User accounts management (Admin)
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [uUsername, setUUsername] = useState('');
  const [uName, setUName] = useState('');
  const [uRole, setURole] = useState<'ADMIN' | 'CASHIER'>('CASHIER');
  const [uAllowedMenus, setUAllowedMenus] = useState<string[]>(DEFAULT_CASHIER_MENUS);
  const [uPassword, setUPassword] = useState('');
  const [uActive, setUActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (shop) {
      setShopName(shop.shopName);
      setTagline(shop.tagline);
      setLogoEmoji(shop.logoEmoji || '');
      setReceiptLogoUrl(shop.receiptLogoUrl || '');
      setShowReceiptLogo(shop.showReceiptLogo ?? true);
      setShowShopNameOnReceipt(shop.showShopNameOnReceipt ?? true);
      setAddress(shop.address);
      setPhone(shop.phone);
      setFooterNote(shop.footerNote);
      setReceiptSubtitle(shop.receiptSubtitle || '');
      setDefaultDpPercent(String(shop.defaultDpPercent ?? 50));
      setWaTemplateReceipt(shop.waTemplateReceipt);
      setWaTemplateReady(shop.waTemplateReady);
      setWaTemplateDebt(shop.waTemplateDebt);
    }
  }, [shop]);

  const loadUsers = () => {
    if (!isAdmin) return;
    api
      .getUsers()
      .then(setUsers)
      .catch(() => { });
  };

  useEffect(() => {
    loadUsers();
  }, [isAdmin]);

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Ukuran gambar logo maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptLogoUrl(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveShop = async () => {
    if (!shopName.trim()) {
      setError('Nama toko wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const updated = await api.updateSettings({
        shopName: shopName.trim(),
        tagline: tagline.trim(),
        logoEmoji: logoEmoji.trim(),
        receiptLogoUrl,
        showReceiptLogo,
        showShopNameOnReceipt,
        address: address.trim(),
        phone: phone.trim(),
        footerNote: footerNote.trim(),
        receiptSubtitle: receiptSubtitle.trim(),
        defaultDpPercent: Math.min(100, Math.max(0, Number(defaultDpPercent) || 0)),
        waTemplateReceipt,
        waTemplateReady,
        waTemplateDebt,
      });
      onUpdated(updated);
      setSuccessMsg('Pengaturan berhasil disimpan!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  };

  const handleAddOption = async () => {
    if (!newOptionLabel.trim()) {
      setError('Nama opsi baru wajib diisi.');
      return;
    }
    setError('');
    setSuccessMsg('');
    try {
      await api.createMasterOption({ group: selectedGroup, label: newOptionLabel.trim() });
      setNewOptionLabel('');
      setSuccessMsg('Opsi baru berhasil ditambahkan.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan opsi');
    }
  };

  const handleSaveEditOpt = async () => {
    if (!editingOpt) return;
    if (!editOptLabel.trim()) {
      setError('Label opsi tidak boleh kosong.');
      return;
    }
    try {
      await api.updateMasterOption(editingOpt.id, {
        label: editOptLabel.trim(),
        isActive: editingOpt.isActive,
      });
      setEditingOpt(null);
      setSuccessMsg('Opsi berhasil diperbarui.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui opsi');
    }
  };

  const handleToggleOption = async (opt: MasterOption) => {
    try {
      await api.updateMasterOption(opt.id, { label: opt.label, isActive: !opt.isActive });
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status opsi');
    }
  };

  const handleDeleteOption = async (opt: MasterOption) => {
    try {
      await api.deleteMasterOption(opt.id);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus opsi');
    }
  };

  const handleChangeMyPassword = async () => {
    setError('');
    setSuccessMsg('');
    if (!currentPassword || !newPassword) {
      setError('Password lama dan password baru wajib diisi.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setSaving(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSuccessMsg('Password Anda berhasil diubah!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah password');
    } finally {
      setSaving(false);
    }
  };

  const openCreateUser = () => {
    setEditingUser(null);
    setUUsername('');
    setUName('');
    setURole('CASHIER');
    setUAllowedMenus(DEFAULT_CASHIER_MENUS);
    setUPassword('');
    setUActive(true);
    setUserDialogOpen(true);
  };

  const openEditUser = (u: UserAccount) => {
    setEditingUser(u);
    setUUsername(u.username);
    setUName(u.name);
    setURole(u.role);
    setUAllowedMenus(
      u.role === 'ADMIN' || u.allowedMenus?.includes('*')
        ? DEFAULT_CASHIER_MENUS
        : u.allowedMenus?.length
        ? u.allowedMenus
        : DEFAULT_CASHIER_MENUS
    );
    setUPassword('');
    setUActive(u.isActive);
    setUserDialogOpen(true);
  };

  const toggleMenuAccess = (menuPath: string) => {
    setUAllowedMenus((prev) =>
      prev.includes(menuPath) ? prev.filter((p) => p !== menuPath) : [...prev, menuPath]
    );
  };

  const handleSaveUser = async () => {
    setError('');
    setSuccessMsg('');
    if (uRole === 'CASHIER' && uAllowedMenus.length === 0) {
      setError('Pilih minimal 1 menu akses untuk akun Kasir.');
      return;
    }
    try {
      if (editingUser) {
        await api.updateUser(editingUser.id, {
          name: uName,
          role: uRole,
          allowedMenus: uRole === 'ADMIN' ? ['*'] : uAllowedMenus,
          isActive: uActive,
          ...(uPassword ? { password: uPassword } : {}),
        });
        setSuccessMsg('Akun pengguna berhasil diperbarui.');
      } else {
        await api.createUser({
          username: uUsername,
          name: uName,
          role: uRole,
          allowedMenus: uRole === 'ADMIN' ? ['*'] : uAllowedMenus,
          password: uPassword,
        });
        setSuccessMsg('Akun pengguna baru berhasil dibuat.');
      }
      setUserDialogOpen(false);
      loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan akun pengguna');
    }
  };

  const handleDeleteUser = async (u: UserAccount) => {
    setError('');
    setSuccessMsg('');
    try {
      await api.deleteUser(u.id);
      setSuccessMsg('Akun pengguna dihapus.');
      loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun');
    }
  };

  const handleLoadDemo = async () => {
    setError('');
    setSuccessMsg('');
    try {
      await api.loadDemoData();
      setSuccessMsg('Data contoh (demo) berhasil dimuat.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data demo');
    }
  };

  const handleResetTx = async () => {
    setError('');
    setSuccessMsg('');
    try {
      await api.resetTransactions();
      setSuccessMsg('Semua data order, pelanggan, dan buku kas berhasil dikosongkan.');
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset transaksi');
    }
  };

  const groupItems = masterOptions.filter((o) => o.group === selectedGroup);

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 860 }}>
      <Box>
        <Typography variant="h5">Pengaturan & Keamanan</Typography>
        <Typography variant="body2" color="text.secondary">
          Kelola profil toko, logo nota, master data, template WhatsApp, serta password & akun kasir
        </Typography>
      </Box>

      <Tabs
        value={tab}
        onChange={(_, v) => {
          setTab(v);
          setError('');
          setSuccessMsg('');
        }}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ bgcolor: '#fff', borderRadius: 3, px: 1, border: '1px solid #E2E8F0' }}
      >
        {isAdmin && <Tab value={0} label="Profil Toko & Nota" />}
        {isAdmin && <Tab value={1} label="Master Data Dropdown" />}
        {isAdmin && <Tab value={2} label="Template WhatsApp" />}
        <Tab value={3} label="Akun & Keamanan" />
        {isAdmin && <Tab value={4} label="Data & Simulasi" />}
      </Tabs>

      {error && <Alert severity="error">{error}</Alert>}
      {successMsg && <Alert severity="success">{successMsg}</Alert>}

      {isAdmin && tab === 0 && (
        <Card>
          <CardContent>
            <Stack spacing={2.5}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '400px 1fr 1fr' },
                  gap: 2,
                }}
              >
                {/* <TextField
                  label="Emoji Sidebar"
                  placeholder="Kosong = Logo"
                  value={logoEmoji}
                  onChange={(e) => setLogoEmoji(e.target.value)}
                /> */}
                <TextField
                  label="Nama Bisnis Cuci Sepatu *"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                />
                <TextField
                  label="Subjudul / Tagline Sidebar"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                />
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 180px' },
                  gap: 2,
                }}
              >
                <TextField
                  label="No. WhatsApp / Telepon Toko"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <TextField
                  label="Default DP (%)"
                  type="number"
                  value={defaultDpPercent}
                  onChange={(e) => setDefaultDpPercent(e.target.value)}
                  slotProps={{ htmlInput: { min: 0, max: 100 } }}
                />
              </Box>

              <TextField
                label="Alamat Toko"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                fullWidth
              />

              <Divider />

              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Tampilan Logo & Konten Nota
                </Typography>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, mb: 2 }}>
                  <Box
                    sx={{
                      width: 84,
                      height: 84,
                      borderRadius: 2,
                      border: '1px solid #E2E8F0',
                      bgcolor: '#F8FAFC',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    <Box
                      component="img"
                      src={receiptLogoUrl || defaultLogoImg}
                      alt="Preview logo nota"
                      sx={{ width: '100%', height: '100%', objectFit: 'contain', p: 0.5 }}
                    />
                  </Box>

                  <Stack spacing={1}>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      <Button
                        variant="outlined"
                        component="label"
                        size="small"
                        startIcon={<UploadFileRoundedIcon />}
                      >
                        Upload Logo Nota
                        <input type="file" hidden accept="image/*" onChange={handleLogoFileChange} />
                      </Button>
                      {receiptLogoUrl && (
                        <Button size="small" color="inherit" onClick={() => setReceiptLogoUrl('')}>
                          Pakai Logo Default
                        </Button>
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      Format PNG/JPG/WebP (maks 2 MB). Logo ini tampil di Sidebar, Halaman Login, Nota Digital, Print, dan Simpan PNG.
                    </Typography>
                  </Stack>
                </Stack>

                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={showReceiptLogo}
                        onChange={(e) => setShowReceiptLogo(e.target.checked)}
                      />
                    }
                    label="Tampilkan Logo di Nota"
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={showShopNameOnReceipt}
                        onChange={(e) => setShowShopNameOnReceipt(e.target.checked)}
                      />
                    }
                    label="Tampilkan Nama Toko di Nota"
                  />
                </Stack>
              </Box>

              <TextField
                label="Catatan Kaki Struk / Nota"
                value={footerNote}
                onChange={(e) => setFooterNote(e.target.value)}
                fullWidth
                multiline
                rows={2}
              />

              <TextField
                label="Slogan / Subjudul Bawah Nota"
                placeholder="cth: Stay Fresh & Clean"
                value={receiptSubtitle}
                onChange={(e) => setReceiptSubtitle(e.target.value)}
                fullWidth
              />

              <Box>
                <Button
                  variant="contained"
                  startIcon={<SaveRoundedIcon />}
                  onClick={handleSaveShop}
                  disabled={saving}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Profil Toko & Nota'}
                </Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      )}

      {isAdmin && tab === 1 && (
        <Card>
          <CardContent>
            <Stack spacing={2.5}>
              <TextField
                select
                label="Pilih Grup Master Data"
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value as MasterOptionGroup)}
                fullWidth
              >
                {MASTER_GROUPS.map((g) => (
                  <MenuItem key={g.value} value={g.value}>
                    {g.label} — ({g.hint})
                  </MenuItem>
                ))}
              </TextField>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField
                  size="small"
                  fullWidth
                  label="Tambah Opsi Baru"
                  placeholder={MASTER_GROUPS.find((g) => g.value === selectedGroup)?.hint}
                  value={newOptionLabel}
                  onChange={(e) => setNewOptionLabel(e.target.value)}
                />
                <Button
                  variant="contained"
                  startIcon={<AddRoundedIcon />}
                  onClick={handleAddOption}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Tambah Opsi
                </Button>
              </Stack>

              <Divider />

              <Stack spacing={1}>
                {groupItems.map((opt) => (
                  <Box
                    key={opt.id}
                    sx={{
                      px: 2,
                      py: 1,
                      borderRadius: 2,
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1,
                    }}
                  >
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {opt.label}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Kode: {opt.code}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                      <Switch
                        size="small"
                        checked={opt.isActive}
                        onChange={() => handleToggleOption(opt)}
                      />
                      <IconButton
                        size="small"
                        onClick={() => {
                          setEditingOpt(opt);
                          setEditOptLabel(opt.label);
                        }}
                        title="Edit nama opsi"
                      >
                        <EditRoundedIcon fontSize="small" />
                      </IconButton>
                      <IconButton size="small" color="error" onClick={() => handleDeleteOption(opt)}>
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}

      {isAdmin && tab === 2 && (
        <Card>
          <CardContent>
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                  Variabel yang Tersedia (otomatis terisi data order):
                </Typography>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {PLACEHOLDERS.map((ph) => (
                    <Chip key={ph} size="small" label={ph} variant="outlined" />
                  ))}
                </Stack>
              </Box>

              <TextField
                label="Template WA — Nota Baru"
                value={waTemplateReceipt}
                onChange={(e) => setWaTemplateReceipt(e.target.value)}
                fullWidth
                multiline
                rows={6}
              />

              <TextField
                label="Template WA — Sepatu Siap Diambil"
                value={waTemplateReady}
                onChange={(e) => setWaTemplateReady(e.target.value)}
                fullWidth
                multiline
                rows={5}
              />

              <TextField
                label="Template WA — Pengingat Tagihan / Piutang"
                value={waTemplateDebt}
                onChange={(e) => setWaTemplateDebt(e.target.value)}
                fullWidth
                multiline
                rows={4}
              />

              <Box>
                <Button
                  variant="contained"
                  startIcon={<SaveRoundedIcon />}
                  onClick={handleSaveShop}
                  disabled={saving}
                >
                  {saving ? 'Menyimpan...' : 'Simpan Template WhatsApp'}
                </Button>
              </Box>
            </Stack>
          </CardContent>
        </Card>
      )}

      {tab === 3 && (
        <Stack spacing={2.5}>
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <Typography variant="h6">Ganti Password Saya ({user.username})</Typography>
                <TextField
                  type="password"
                  label="Password Lama *"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  fullWidth
                />
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 2,
                  }}
                >
                  <TextField
                    type="password"
                    label="Password Baru (min 6 karakter) *"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <TextField
                    type="password"
                    label="Ulangi Password Baru *"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </Box>
                <Box>
                  <Button
                    variant="contained"
                    startIcon={<LockResetRoundedIcon />}
                    onClick={handleChangeMyPassword}
                    disabled={saving}
                  >
                    Simpan Password Baru
                  </Button>
                </Box>
              </Stack>
            </CardContent>
          </Card>

          {isAdmin && (
            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Stack
                    direction="row"
                    sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
                  >
                    <Box>
                      <Typography variant="h6">Kelola Akun Kasir & Admin</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Buat akun terpisah untuk kasir agar tidak bisa mengubah pengaturan atau menghapus data sensitif
                      </Typography>
                    </Box>
                    <Button
                      variant="contained"
                      size="small"
                      startIcon={<PersonAddRoundedIcon />}
                      onClick={openCreateUser}
                    >
                      Tambah Akun
                    </Button>
                  </Stack>

                  <Stack spacing={1}>
                    {users.map((u) => (
                      <Box
                        key={u.id}
                        sx={{
                          px: 2,
                          py: 1.25,
                          borderRadius: 2,
                          border: '1px solid #E2E8F0',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 1,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Box>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                              {u.name}
                            </Typography>
                            <Chip
                              size="small"
                              label={u.role === 'ADMIN' ? 'Admin' : 'Kasir'}
                              color={u.role === 'ADMIN' ? 'primary' : 'default'}
                            />
                            {!u.isActive && <Chip size="small" label="Nonaktif" color="error" />}
                          </Stack>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            Username: @{u.username}
                            {u.role === 'CASHIER' &&
                              ` • Akses: ${(u.allowedMenus || DEFAULT_CASHIER_MENUS)
                                .map((p) => MENU_OPTIONS.find((m) => m.path === p)?.label || p)
                                .join(', ')}`}
                          </Typography>
                        </Box>

                        <Stack direction="row" spacing={0.5}>
                          <IconButton size="small" onClick={() => openEditUser(u)} title="Edit / Reset Password">
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                          {u.id !== user.id && (
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteUser(u)}
                              title="Hapus akun"
                            >
                              <DeleteOutlineRoundedIcon fontSize="small" />
                            </IconButton>
                          )}
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>
          )}
        </Stack>
      )}

      {isAdmin && tab === 4 && (
        <Card>
          <CardContent>
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  Simulasi & Reset Data Transaksi
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Secara bawaan aplikasi mulai dalam kondisi bersih (Rp 0) tanpa data fiktif. Anda dapat memuat data contoh untuk mencoba alur aplikasi atau mengosongkan transaksi kembali.
                </Typography>
              </Box>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Button
                  variant="outlined"
                  startIcon={<ScienceRoundedIcon />}
                  onClick={handleLoadDemo}
                >
                  Isi Data Contoh (Simulasi)
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<DeleteSweepRoundedIcon />}
                  onClick={handleResetTx}
                >
                  Kosongkan Semua Transaksi & Order
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(editingOpt)} onClose={() => setEditingOpt(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Edit Nama Opsi</DialogTitle>
        <DialogContent dividers>
          <TextField
            label="Label Opsi *"
            value={editOptLabel}
            onChange={(e) => setEditOptLabel(e.target.value)}
            fullWidth
            autoFocus
          />
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setEditingOpt(null)} color="inherit">
            Batal
          </Button>
          <Button variant="contained" onClick={handleSaveEditOpt}>
            Simpan
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={userDialogOpen} onClose={() => setUserDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editingUser ? `Edit Akun @${editingUser.username}` : 'Tambah Akun Kasir / Admin'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {!editingUser && (
              <TextField
                label="Username *"
                placeholder="cth: kasir1"
                value={uUsername}
                onChange={(e) => setUUsername(e.target.value)}
                fullWidth
              />
            )}
            <TextField
              label="Nama Lengkap *"
              value={uName}
              onChange={(e) => setUName(e.target.value)}
              fullWidth
            />
            <TextField
              select
              label="Role / Hak Akses"
              value={uRole}
              onChange={(e) => setURole(e.target.value as 'ADMIN' | 'CASHIER')}
              fullWidth
            >
              <MenuItem value="CASHIER">Kasir (Akses Terbatas)</MenuItem>
              <MenuItem value="ADMIN">Admin / Owner (Semua Akses)</MenuItem>
            </TextField>

            {uRole === 'CASHIER' && (
              <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.5 }}>
                  Menu yang Bisa Diakses Kasir:
                </Typography>
                <FormGroup>
                  {MENU_OPTIONS.map((m) => (
                    <FormControlLabel
                      key={m.path}
                      control={
                        <Checkbox
                          size="small"
                          checked={uAllowedMenus.includes(m.path)}
                          onChange={() => toggleMenuAccess(m.path)}
                        />
                      }
                      label={<Typography variant="body2">{m.label}</Typography>}
                    />
                  ))}
                </FormGroup>
              </Box>
            )}
            <TextField
              type="password"
              label={editingUser ? 'Password Baru (kosongkan jika tidak diubah)' : 'Password (min 6 karakter) *'}
              value={uPassword}
              onChange={(e) => setUPassword(e.target.value)}
              fullWidth
            />
            {editingUser && (
              <FormControlLabel
                control={<Switch checked={uActive} onChange={(e) => setUActive(e.target.checked)} />}
                label="Akun Aktif"
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setUserDialogOpen(false)} color="inherit">
            Batal
          </Button>
          <Button variant="contained" onClick={handleSaveUser}>
            Simpan
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
