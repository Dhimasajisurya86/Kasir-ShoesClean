import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  MenuItem,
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
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import { api } from '../lib/api';
import {
  formatDateTime,
  formatRupiah,
  getMasterOptionsByGroup,
  getOptionLabel,
  getTransactionCategoryLabel,
} from '../lib/format';
import type { MasterOption, PaymentMethod, Transaction, TransactionType } from '../types';

interface CashbookPageProps {
  masterOptions: MasterOption[];
  onDataChanged: () => void;
}

export default function CashbookPage({ masterOptions, onDataChanged }: CashbookPageProps) {
  const incomeCategories = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'INCOME_CATEGORY', true),
    [masterOptions]
  );
  const expenseCategories = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'EXPENSE_CATEGORY', true),
    [masterOptions]
  );
  const allCategories = useMemo(
    () => [...incomeCategories, ...expenseCategories],
    [incomeCategories, expenseCategories]
  );
  const paymentMethods = useMemo(
    () => getMasterOptionsByGroup(masterOptions, 'PAYMENT_METHOD', true),
    [masterOptions]
  );

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState({ totalIncome: 0, totalExpense: 0, netBalance: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<TransactionType>('EXPENSE');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('');
  const [description, setDescription] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTransactions({
        type: typeFilter,
        category: categoryFilter,
        startDate,
        endDate,
        q: search,
      });
      setTransactions(res.transactions);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat buku kas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [typeFilter, categoryFilter, startDate, endDate, search]);

  const openModal = (type: TransactionType) => {
    setEditingTx(null);
    setTxType(type);
    const list = type === 'INCOME' ? incomeCategories : expenseCategories;
    setCategory(list[0]?.code || '');
    setAmount('');
    setDescription('');
    setPaymentMethod(paymentMethods[0]?.code || 'CASH');
    setTxDate(new Date().toISOString().slice(0, 10));
    setDialogOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setCategory(tx.category);
    setAmount(String(tx.amount));
    setDescription(tx.description);
    setPaymentMethod(tx.paymentMethod);
    setTxDate(tx.transactionDate ? tx.transactionDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const num = Number(amount);
    if (!Number.isInteger(num) || num <= 0) {
      setError('Nominal transaksi harus berupa angka > 0.');
      return;
    }
    if (!description.trim()) {
      setError('Keterangan transaksi wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        type: txType,
        category,
        amount: num,
        paymentMethod,
        description: description.trim(),
        transactionDate: txDate ? `${txDate}T12:00:00` : undefined,
      };
      if (editingTx) {
        await api.updateTransaction(editingTx.id, payload);
      } else {
        await api.createTransaction(payload);
      }
      setDialogOpen(false);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteTransaction(id);
      await loadData();
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus transaksi');
    }
  };

  const getExportData = () => {
    const headers = ['Tanggal', 'Tipe', 'Kategori', 'Metode', 'Keterangan', 'Nominal'];
    const rows: Array<Array<string | number>> = transactions.map((t) => [
      formatDateTime(t.transactionDate),
      t.type === 'INCOME' ? 'Pemasukan' : 'Pengeluaran',
      getTransactionCategoryLabel(masterOptions, t.category),
      getOptionLabel(masterOptions, 'PAYMENT_METHOD', t.paymentMethod),
      t.description,
      t.amount,
    ]);
    return { headers, rows };
  };

  const exportCsv = () => {
    const delimiter = ';';
    const escapeCsvField = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const { headers, rows } = getExportData();
    const csv = [
      headers.map(escapeCsvField).join(delimiter),
      ...rows.map((row) => row.map(escapeCsvField).join(delimiter)),
    ].join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `buku-kas-cuci-sepatu-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportExcel = async () => {
    const XLSX = await import('@e965/xlsx');
    const { headers, rows } = getExportData();
    const tableData = [headers, ...rows];
    const worksheet = XLSX.utils.aoa_to_sheet(tableData);
    worksheet['!cols'] = headers.map((_, columnIndex) => {
      const maxLength = tableData.reduce(
        (max, row) => Math.max(max, String(row[columnIndex] ?? '').length),
        0
      );
      return { wch: Math.min(Math.max(maxLength + 2, 12), 60) };
    });
    worksheet['!autofilter'] = { ref: worksheet['!ref'] || 'A1:F1' };

    const amountColumn = headers.length - 1;
    rows.forEach((_, rowIndex) => {
      const cellAddress = XLSX.utils.encode_cell({ r: rowIndex + 1, c: amountColumn });
      const cell = worksheet[cellAddress];
      if (cell) cell.z = '#,##0';
    });

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Buku Kas');
    XLSX.writeFile(workbook, `buku-kas-cuci-sepatu-${new Date().toISOString().slice(0, 10)}.xlsx`);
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
          <Typography variant="h5">Buku Kas (Ala BukuWarung)</Typography>
          <Typography variant="body2" color="text.secondary">
            Semua uang masuk dari kasir otomatis tercatat di sini; catat pengeluaran toko dengan cepat
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            color="success"
            startIcon={<AddRoundedIcon />}
            onClick={() => openModal('INCOME')}
          >
            Pemasukan
          </Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<RemoveRoundedIcon />}
            onClick={() => openModal('EXPENSE')}
          >
            Pengeluaran
          </Button>
          <Button variant="contained" startIcon={<DownloadRoundedIcon />} onClick={exportExcel}>
            Export Excel Rapi
          </Button>
          <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={exportCsv}>
            Export CSV
          </Button>
        </Stack>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
          gap: 2,
        }}
      >
        <Card>
          <CardContent>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Total Uang Masuk
            </Typography>
            <Typography variant="h5" color="success.dark" sx={{ mt: 0.5 }}>
              +{formatRupiah(summary.totalIncome)}
            </Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Total Uang Keluar
            </Typography>
            <Typography variant="h5" color="error.dark" sx={{ mt: 0.5 }}>
              -{formatRupiah(summary.totalExpense)}
            </Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
              Selisih / Saldo Periode Ini
            </Typography>
            <Typography
              variant="h5"
              color={summary.netBalance >= 0 ? 'primary.main' : 'error.main'}
              sx={{ mt: 0.5 }}
            >
              {formatRupiah(summary.netBalance)}
            </Typography>
          </CardContent>
        </Card>
      </Box>

      <Card>
        <CardContent>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr 1fr 2fr' },
              gap: 1.5,
            }}
          >
            <TextField
              size="small"
              select
              label="Jenis"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <MenuItem value="ALL">Semua Mutasi</MenuItem>
              <MenuItem value="INCOME">Pemasukan Saja</MenuItem>
              <MenuItem value="EXPENSE">Pengeluaran Saja</MenuItem>
            </TextField>
            <TextField
              size="small"
              select
              label="Kategori"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <MenuItem value="ALL">Semua Kategori</MenuItem>
              {allCategories.map((c) => (
                <MenuItem key={c.id} value={c.code}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              type="date"
              label="Dari Tanggal"
              slotProps={{ inputLabel: { shrink: true } }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <TextField
              size="small"
              type="date"
              label="Sampai Tanggal"
              slotProps={{ inputLabel: { shrink: true } }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
            <TextField
              size="small"
              label="Cari keterangan / kode nota"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </Box>
        </CardContent>
      </Card>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                <TableCell sx={{ fontWeight: 700 }}>Tanggal</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Keterangan</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Kategori</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Metode</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  Nominal
                </TableCell>
                <TableCell align="center" sx={{ fontWeight: 700 }}>
                  Aksi
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    Belum ada catatan kas pada filter ini.
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((tx) => (
                  <TableRow key={tx.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {formatDateTime(tx.transactionDate)}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {tx.description}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={getTransactionCategoryLabel(masterOptions, tx.category)}
                        color={tx.type === 'INCOME' ? 'success' : 'default'}
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell>
                      {getOptionLabel(masterOptions, 'PAYMENT_METHOD', tx.paymentMethod)}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontWeight: 700,
                        color: tx.type === 'INCOME' ? 'success.dark' : 'error.dark',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatRupiah(tx.amount)}
                    </TableCell>
                    <TableCell align="center">
                      {!tx.orderId ? (
                        <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center' }}>
                          <IconButton
                            size="small"
                            onClick={() => openEditModal(tx)}
                            title="Edit catatan"
                          >
                            <EditRoundedIcon fontSize="small" />
                          </IconButton>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDelete(tx.id)}
                            title="Hapus catatan"
                          >
                            <DeleteOutlineRoundedIcon fontSize="small" />
                          </IconButton>
                        </Stack>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          Auto
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editingTx
            ? 'Edit Catatan Kas'
            : txType === 'INCOME'
            ? 'Catat Pemasukan Kas'
            : 'Catat Pengeluaran Kas'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              select
              label="Kategori"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              fullWidth
            >
              {(txType === 'INCOME' ? incomeCategories : expenseCategories).map((c) => (
                <MenuItem key={c.id} value={c.code}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Nominal (Rp)"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { min: 1 } }}
            />

            <TextField
              label="Keterangan"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
            />

            <TextField
              select
              label="Metode"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              fullWidth
            >
              {paymentMethods.map((m) => (
                <MenuItem key={m.id} value={m.code}>
                  {m.label}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              type="date"
              label="Tanggal Transaksi"
              slotProps={{ inputLabel: { shrink: true } }}
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setDialogOpen(false)} color="inherit" disabled={saving}>
            Batal
          </Button>
          <Button
            variant="contained"
            color={txType === 'INCOME' ? 'success' : 'error'}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
