import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  LinearProgress,
  MenuItem,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { api } from '../lib/api';
import { formatRupiah, getMasterOptionsByGroup } from '../lib/format';
import type { AuthUser, MasterOption, Service } from '../types';

interface ServicesPageProps {
  user: AuthUser;
  masterOptions: MasterOption[];
  onDataChanged: () => void;
}

export default function ServicesPage({ user, masterOptions, onDataChanged }: ServicesPageProps) {
  const isAdmin = user.role === 'ADMIN';
  const categories = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'SERVICE_CATEGORY', true),
    [masterOptions]
  );

  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [estimatedDays, setEstimatedDays] = useState('2');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadServices = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getServices(false);
      setServices(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat layanan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadServices();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory(categories[0]?.code || 'Cuci');
    setPrice('0');
    setEstimatedDays('2');
    setDescription('');
    setIsActive(true);
    setOpen(true);
  };

  const openEdit = (svc: Service) => {
    setEditing(svc);
    setName(svc.name);
    setCategory(svc.category);
    setPrice(String(svc.price));
    setEstimatedDays(String(svc.estimatedDays));
    setDescription(svc.description);
    setIsActive(svc.isActive);
    setOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Nama layanan wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: name.trim(),
        category,
        price: Number(price) || 0,
        estimatedDays: Math.max(1, Number(estimatedDays) || 1),
        description: description.trim(),
        isActive,
      };
      if (editing) {
        await api.updateService(editing.id, payload);
      } else {
        await api.createService(payload);
      }
      setOpen(false);
      await loadServices();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan layanan');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (svc: Service) => {
    try {
      await api.deleteService(svc.id);
      await loadServices();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus layanan');
    }
  };

  return (
    <Stack spacing={2.5}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="h5">Daftar Layanan & Harga</Typography>
          <Typography variant="body2" color="text.secondary">
            Atur paket cuci sepatu, treatment khusus, dan estimasi lama pengerjaan
          </Typography>
        </Box>
        {isAdmin && (
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreate}>
            Tambah Layanan
          </Button>
        )}
      </Box>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                <TableCell sx={{ fontWeight: 700 }}>Layanan</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Kategori</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Estimasi</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Harga
                </TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                {isAdmin && (
                  <TableCell align="center" sx={{ fontWeight: 700 }}>
                    Aksi
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {services.map((svc) => (
                <TableRow key={svc.id} hover>
                  <TableCell>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {svc.name}
                    </Typography>
                    {svc.description && (
                      <Typography variant="caption" color="text.secondary">
                        {svc.description}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{svc.category}</TableCell>
                  <TableCell>{svc.estimatedDays} hari</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>
                    {formatRupiah(svc.price)}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={svc.isActive ? 'Aktif' : 'Nonaktif'}
                      color={svc.isActive ? 'success' : 'default'}
                    />
                  </TableCell>
                  {isAdmin && (
                    <TableCell align="center">
                      <IconButton size="small" onClick={() => openEdit(svc)} title="Edit">
                        <EditRoundedIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDelete(svc)}
                        title="Hapus / Nonaktifkan"
                      >
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? 'Edit Layanan' : 'Tambah Layanan Baru'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              label="Nama Layanan *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              fullWidth
            />
            <TextField
              select
              label="Kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              fullWidth
            >
              {categories.map((cat) => (
                <MenuItem key={cat.id} value={cat.code}>
                  {cat.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Harga (Rp)"
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { min: 0 } }}
            />
            <TextField
              label="Estimasi Lama (Hari)"
              type="number"
              value={estimatedDays}
              onChange={(e) => setEstimatedDays(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { min: 1 } }}
            />
            <TextField
              label="Deskripsi Singkat"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
              multiline
              rows={2}
            />
            <FormControlLabel
              control={<Switch checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />}
              label="Tampilkan di Kasir"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setOpen(false)} color="inherit" disabled={saving}>
            Batal
          </Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
