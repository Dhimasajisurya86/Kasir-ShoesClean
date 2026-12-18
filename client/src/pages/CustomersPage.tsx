import { useEffect, useState } from 'react';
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
  IconButton,
  InputAdornment,
  LinearProgress,
  Stack,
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
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { api } from '../lib/api';
import { formatRupiah } from '../lib/format';
import type { Customer } from '../types';

interface CustomersPageProps {
  onDataChanged: () => void;
}

export default function CustomersPage({ onDataChanged }: CustomersPageProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCustomers = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getCustomers(search);
      setCustomers(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pelanggan');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadCustomers, 200);
    return () => clearTimeout(t);
  }, [search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setNotes('');
    setOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone);
    setNotes(c.notes);
    setOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim() || !phone.trim()) {
      setError('Nama dan nomor HP pelanggan wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api.updateCustomer(editing.id, { name, phone, notes });
      } else {
        await api.createCustomer({ name, phone, notes });
      }
      setOpen(false);
      await loadCustomers();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pelanggan');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Customer) => {
    setError('');
    try {
      await api.deleteCustomer(c.id);
      await loadCustomers();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pelanggan');
    }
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
          <Typography variant="h5">Data Pelanggan</Typography>
          <Typography variant="body2" color="text.secondary">
            Daftar pelanggan tetap beserta riwayat total order dan sisa tagihannya
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Cari nama atau no HP..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ bgcolor: '#fff' }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreate}>
            Pelanggan Baru
          </Button>
        </Stack>
      </Box>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                <TableCell sx={{ fontWeight: 700 }}>Nama</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>No. HP / WA</TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  Total Order
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Total Belanja
                </TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Piutang
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  Aksi
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {customers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    Belum ada data pelanggan.
                  </TableCell>
                </TableRow>
              ) : (
                customers.map((c) => (
                  <TableRow key={c.id} hover>
                    <TableCell>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {c.name}
                      </Typography>
                      {c.notes && (
                        <Typography variant="caption" color="text.secondary">
                          {c.notes}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{c.phone}</TableCell>
                    <TableCell align="center">{c.totalOrders ?? 0}x</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {formatRupiah(c.totalSpent ?? 0)}
                    </TableCell>
                    <TableCell align="right">
                      {(c.totalDebt ?? 0) > 0 ? (
                        <Chip size="small" color="warning" label={formatRupiah(c.totalDebt ?? 0)} />
                      ) : (
                        <Chip size="small" color="success" variant="outlined" label="Lunas" />
                      )}
                    </TableCell>
                    <TableCell align="center">
                      <IconButton size="small" onClick={() => openEdit(c)} title="Edit">
                        <EditRoundedIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDelete(c)}
                        title="Hapus"
                      >
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? 'Edit Data Pelanggan' : 'Tambah Pelanggan'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              label="Nama Pelanggan *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              fullWidth
            />
            <TextField
              label="No. HP / WhatsApp *"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              fullWidth
            />
            <TextField
              label="Catatan Preferensi"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              fullWidth
              multiline
              rows={2}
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
