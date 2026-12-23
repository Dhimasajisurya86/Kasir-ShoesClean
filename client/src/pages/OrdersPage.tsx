import { useEffect, useState } from 'react';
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
  CircularProgress,
  InputAdornment,
  LinearProgress,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ReceiptRoundedIcon from '@mui/icons-material/ReceiptRounded';
import PaymentsRoundedIcon from '@mui/icons-material/PaymentsRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import AddAPhotoRoundedIcon from '@mui/icons-material/AddAPhotoRounded';
import { api } from '../lib/api';
import { compressShoePhotos, MAX_SHOE_PHOTOS } from '../lib/image';
import {
  buildWhatsAppOrderLink,
  formatDate,
  formatRupiah,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '../lib/format';
import type { MasterOption, Order, OrderItem, OrderStatus, ShopSetting } from '../types';
import ReceiptDialog from '../components/ReceiptDialog';
import PayOrderDialog from '../components/PayOrderDialog';
import ShoePhotoGalleryDialog from '../components/ShoePhotoGalleryDialog';

interface OrdersPageProps {
  shop: ShopSetting | null;
  masterOptions: MasterOption[];
  onDataChanged: () => void;
}

const STATUS_TABS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Semua' },
  { value: 'QUEUE', label: 'Antrean' },
  { value: 'WASHING', label: 'Dicuci' },
  { value: 'DRYING', label: 'Pengeringan' },
  { value: 'READY', label: 'Siap Diambil' },
  { value: 'COMPLETED', label: 'Selesai' },
  { value: 'CANCELLED', label: 'Dibatalkan' },
];

export default function OrdersPage({ shop, masterOptions, onDataChanged }: OrdersPageProps) {
  const [statusTab, setStatusTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [advancingOrderIds, setAdvancingOrderIds] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState('');
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [payOrder, setPayOrder] = useState<Order | null>(null);

  // Edit status/note modal
  const [editOrder, setEditOrder] = useState<Order | null>(null);
  const [editStatus, setEditStatus] = useState<OrderStatus>('QUEUE');
  const [editNotes, setEditNotes] = useState('');
  const [editEstDate, setEditEstDate] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Shoe photo gallery / lazy-load cache & upload modal
  const [photoModal, setPhotoModal] = useState<{
    orderId: number;
    itemId: number;
    index: number;
  } | null>(null);
  const [photoCache, setPhotoCache] = useState<Record<number, string[]>>({});
  const [loadingPhotoItemId, setLoadingPhotoItemId] = useState<number | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getOrders({ status: statusTab, q: search });
      setOrders(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar order');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOrders();
    }, 200);
    return () => clearTimeout(timer);
  }, [statusTab, search]);

  const handleAdvanceStatus = async (order: Order, nextStatus: OrderStatus) => {
    if (advancingOrderIds.has(order.id)) return;
    setAdvancingOrderIds((prev) => new Set(prev).add(order.id));
    setError('');
    try {
      const updated = await api.updateOrderStatus(order.id, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status');
    } finally {
      setAdvancingOrderIds((prev) => {
        const next = new Set(prev);
        next.delete(order.id);
        return next;
      });
    }
  };

  const openEditModal = (order: Order) => {
    setEditOrder(order);
    setEditStatus(order.status);
    setEditNotes(order.notes || '');
    setEditEstDate(order.estimatedDoneAt ? order.estimatedDoneAt.slice(0, 10) : '');
  };

  const handleSaveEdit = async () => {
    if (!editOrder) return;
    setSavingEdit(true);
    setError('');
    try {
      if (editStatus !== editOrder.status) {
        await api.updateOrderStatus(editOrder.id, editStatus);
      }
      const updated = await api.updateOrderDetails(editOrder.id, {
        notes: editNotes,
        ...(editEstDate ? { estimatedDoneAt: `${editEstDate}T12:00:00` } : {}),
      });
      setOrders((prev) => prev.map((o) => (o.id === editOrder.id ? updated : o)));
      setEditOrder(null);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan order');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await api.deleteOrder(deleteTarget.id);
      setOrders((prev) => prev.filter((o) => o.id !== deleteTarget.id));
      setDeleteTarget(null);
      onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus order');
    } finally {
      setDeleting(false);
    }
  };

  const updateOrderItemPhotoCount = (orderId: number, itemId: number, photoCount: number) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              items: o.items.map((it) => (it.id === itemId ? { ...it, photoCount } : it)),
            }
          : o
      )
    );
  };

  const openPhotoModal = async (orderId: number, item: OrderItem, initialIndex = 0) => {
    setPhotoModal({ orderId, itemId: item.id, index: initialIndex });
    const count = item.photoCount ?? 0;
    if (count === 0) {
      setPhotoCache((prev) => ({ ...prev, [item.id]: prev[item.id] ?? [] }));
      return;
    }
    if (photoCache[item.id] !== undefined) return;

    setLoadingPhotoItemId(item.id);
    setError('');
    try {
      const res = await api.getOrderItemPhotos(orderId, item.id);
      setPhotoCache((prev) => ({ ...prev, [item.id]: res.photos }));
      updateOrderItemPhotoCount(orderId, item.id, res.photoCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat foto sepatu');
    } finally {
      setLoadingPhotoItemId((prev) => (prev === item.id ? null : prev));
    }
  };

  const saveItemPhotos = async (orderId: number, itemId: number, nextPhotos: string[]) => {
    setSavingPhoto(true);
    setError('');
    try {
      const res = await api.updateOrderItemPhotos(orderId, itemId, nextPhotos, 'replace');
      setPhotoCache((prev) => ({ ...prev, [itemId]: res.photos }));
      updateOrderItemPhotoCount(orderId, itemId, res.photoCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan foto sepatu');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handlePhotoUpload = async (
    orderId: number,
    itemId: number,
    existingPhotos: string[],
    files: FileList | null
  ) => {
    if (!files || files.length === 0) return;
    if (existingPhotos.length >= MAX_SHOE_PHOTOS) {
      setError(`Maksimal ${MAX_SHOE_PHOTOS} foto per item sepatu.`);
      return;
    }

    setSavingPhoto(true);
    setError('');
    try {
      const { photos, truncated } = await compressShoePhotos(
        files,
        existingPhotos.length,
        MAX_SHOE_PHOTOS
      );
      if (photos.length > 0) {
        const res = await api.uploadOrderItemPhotosInChunks(
          orderId,
          itemId,
          photos,
          existingPhotos.length > 0 ? 'append' : 'replace'
        );
        setPhotoCache((prev) => ({ ...prev, [itemId]: res.photos }));
        updateOrderItemPhotoCount(orderId, itemId, res.photoCount);
      }
      if (truncated > 0) {
        setError(`Sebagian foto dilewati karena maksimal ${MAX_SHOE_PHOTOS} foto per item sepatu.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto sepatu');
    } finally {
      setSavingPhoto(false);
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
          <Typography variant="h5">Antrean & Status Cuci Sepatu</Typography>
          <Typography variant="body2" color="text.secondary">
            Pantau progres pengerjaan, kabari pelanggan via WhatsApp, ubah, atau hapus order
          </Typography>
        </Box>
        <TextField
          size="small"
          placeholder="Cari nota, nama, HP, merek..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: { xs: '100%', sm: 290 }, bgcolor: '#fff' }}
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
      </Box>

      <Tabs
        value={statusTab}
        onChange={(_, v) => setStatusTab(v)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ bgcolor: '#fff', borderRadius: 3, px: 1, border: '1px solid #E2E8F0' }}
      >
        {STATUS_TABS.map((t) => (
          <Tab key={t.value} value={t.value} label={t.label} />
        ))}
      </Tabs>

      {loading && <LinearProgress />}
      {error && <Alert severity="error">{error}</Alert>}

      {!loading && orders.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 6, textAlign: 'center' }}>
            <Typography color="text.secondary">Tidak ada order yang cocok dengan filter ini.</Typography>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={2}>
          {orders.map((order) => {
            const stMeta = ORDER_STATUS_META[order.status];
            const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
            const remaining = Math.max(0, order.totalAmount - order.paidAmount);
            const isAdvancing = advancingOrderIds.has(order.id);

            return (
              <Card key={order.id}>
                <CardContent>
                  <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    spacing={2}
                    sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' } }}
                  >
                    <Box sx={{ flexGrow: 1 }}>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ mb: 0.75, alignItems: 'center', flexWrap: 'wrap' }}
                      >
                        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                          {order.orderCode}
                        </Typography>
                        <Chip size="small" label={stMeta.label} color={stMeta.color} />
                        <Chip size="small" variant="outlined" label={payMeta.label} color={payMeta.color} />
                        {order.promoName && (
                          <Chip size="small" color="error" variant="outlined" label={order.promoName} />
                        )}
                      </Stack>

                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {order.customer.name} • {order.customer.phone}
                      </Typography>

                      <Stack spacing={0.75} sx={{ mt: 1 }}>
                        {order.items.map((item) => {
                          const cachedPhotos = photoCache[item.id];
                          const photoCount =
                            cachedPhotos !== undefined ? cachedPhotos.length : item.photoCount ?? 0;
                          const visiblePhotos =
                            cachedPhotos && cachedPhotos.length > 4
                              ? cachedPhotos.slice(0, 4)
                              : cachedPhotos || [];
                          const hiddenCount = cachedPhotos
                            ? Math.max(0, cachedPhotos.length - 4)
                            : 0;

                          return (
                            <Stack
                              key={item.id}
                              direction="row"
                              spacing={1}
                              sx={{ alignItems: 'center', flexWrap: 'wrap' }}
                              useFlexGap
                            >
                              {visiblePhotos.length > 0 && (
                                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                                  {visiblePhotos.map((photoUrl, photoIdx) => {
                                    const showMoreBadge = photoIdx === 3 && hiddenCount > 0;
                                    return (
                                      <Box
                                        key={photoIdx}
                                        component="button"
                                        type="button"
                                        title="Klik untuk melihat / mengelola foto sepatu"
                                        onClick={() => void openPhotoModal(order.id, item, photoIdx)}
                                        sx={{
                                          position: 'relative',
                                          width: 44,
                                          height: 44,
                                          p: 0,
                                          borderRadius: 1.5,
                                          overflow: 'hidden',
                                          border: '1px solid #CBD5E1',
                                          cursor: 'pointer',
                                          bgcolor: '#F8FAFC',
                                          flexShrink: 0,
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
                                        {showMoreBadge && (
                                          <Box
                                            sx={{
                                              position: 'absolute',
                                              inset: 0,
                                              bgcolor: 'rgba(15, 23, 42, 0.65)',
                                              color: '#fff',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              fontSize: 12,
                                              fontWeight: 700,
                                            }}
                                          >
                                            +{hiddenCount}
                                          </Box>
                                        )}
                                      </Box>
                                    );
                                  })}
                                </Stack>
                              )}

                              <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{ flex: 1, minWidth: 160 }}
                              >
                                • {item.serviceName} x{item.qty}
                                {item.shoeBrand ? ` — ${item.shoeBrand}` : ''}
                                {item.shoeType ? ` [${item.shoeType}]` : ''}
                                {item.shoeColor ? ` (${item.shoeColor})` : ''}
                                {item.conditionNotes ? ` • ${item.conditionNotes}` : ''}
                              </Typography>

                              <Button
                                size="small"
                                variant={photoCount > 0 ? 'outlined' : 'text'}
                                color={photoCount > 0 ? 'primary' : 'inherit'}
                                startIcon={<AddAPhotoRoundedIcon sx={{ fontSize: 15 }} />}
                                onClick={() => void openPhotoModal(order.id, item, 0)}
                                sx={{
                                  py: 0.25,
                                  px: 1,
                                  fontSize: 12,
                                  color: photoCount > 0 ? undefined : 'text.secondary',
                                }}
                              >
                                {photoCount > 0 ? `Lihat ${photoCount} Foto` : '+ Foto'}
                              </Button>
                            </Stack>
                          );
                        })}
                      </Stack>

                      <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                        Masuk: {formatDate(order.createdAt)} • Est. Selesai: {formatDate(order.estimatedDoneAt)}
                        {order.notes ? ` • Catatan: ${order.notes}` : ''}
                      </Typography>
                    </Box>

                    <Box sx={{ textAlign: { xs: 'left', md: 'right' }, minWidth: 240 }}>
                      <Typography variant="h6" color="primary.main" sx={{ fontWeight: 800 }}>
                        {formatRupiah(order.totalAmount)}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Dibayar: {formatRupiah(order.paidAmount)}
                        {remaining > 0 ? ` • Sisa: ${formatRupiah(remaining)}` : ''}
                      </Typography>

                      <Stack
                        direction="row"
                        spacing={1}
                        useFlexGap
                        sx={{
                          mt: 1.5,
                          flexWrap: 'wrap',
                          justifyContent: { xs: 'flex-start', md: 'flex-end' },
                        }}
                      >
                        {stMeta.next && (
                          <Button
                            size="small"
                            variant="contained"
                            endIcon={
                              isAdvancing ? (
                                <CircularProgress color="inherit" size={15} />
                              ) : (
                                <ArrowForwardRoundedIcon />
                              )
                            }
                            onClick={() => handleAdvanceStatus(order, stMeta.next!)}
                            disabled={isAdvancing}
                            aria-busy={isAdvancing}
                          >
                            {isAdvancing ? 'Memproses...' : stMeta.nextLabel}
                          </Button>
                        )}

                        {remaining > 0 && order.status !== 'CANCELLED' && (
                          <Button
                            size="small"
                            variant="outlined"
                            color="warning"
                            startIcon={<PaymentsRoundedIcon />}
                            onClick={() => setPayOrder(order)}
                          >
                            Bayar
                          </Button>
                        )}

                        {order.status === 'READY' && (
                          <Button
                            size="small"
                            variant="outlined"
                            color="success"
                            startIcon={<WhatsAppIcon />}
                            component="a"
                            href={buildWhatsAppOrderLink(order, shop, 'ready')}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Kabari Siap
                          </Button>
                        )}

                        <Button
                          size="small"
                          variant="outlined"
                          color="inherit"
                          startIcon={<EditRoundedIcon />}
                          onClick={() => openEditModal(order)}
                        >
                          Ubah
                        </Button>

                        <Button
                          size="small"
                          variant="outlined"
                          color="inherit"
                          startIcon={<ReceiptRoundedIcon />}
                          onClick={() => setReceiptOrder(order)}
                        >
                          Nota
                        </Button>

                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<DeleteOutlineRoundedIcon />}
                          onClick={() => setDeleteTarget(order)}
                        >
                          Hapus
                        </Button>
                      </Stack>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}

      <ReceiptDialog
        open={Boolean(receiptOrder)}
        order={receiptOrder}
        shop={shop}
        masterOptions={masterOptions}
        onClose={() => setReceiptOrder(null)}
      />

      <PayOrderDialog
        open={Boolean(payOrder)}
        order={payOrder}
        masterOptions={masterOptions}
        onClose={() => setPayOrder(null)}
        onSuccess={(updated) => {
          setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
          onDataChanged();
        }}
      />

      <Dialog open={Boolean(editOrder)} onClose={() => setEditOrder(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Ubah Order {editOrder?.orderCode}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              select
              label="Status Pengerjaan"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as OrderStatus)}
              fullWidth
            >
              {(Object.keys(ORDER_STATUS_META) as OrderStatus[]).map((st) => (
                <MenuItem key={st} value={st}>
                  {ORDER_STATUS_META[st].label}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              type="date"
              label="Estimasi Selesai"
              slotProps={{ inputLabel: { shrink: true } }}
              value={editEstDate}
              onChange={(e) => setEditEstDate(e.target.value)}
              fullWidth
            />

            <TextField
              label="Catatan Order"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              fullWidth
              multiline
              rows={2}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setEditOrder(null)} color="inherit" disabled={savingEdit}>
            Batal
          </Button>
          <Button variant="contained" onClick={handleSaveEdit} disabled={savingEdit}>
            {savingEdit ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Hapus Order {deleteTarget?.orderCode}?</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary">
            Order atas nama <strong>{deleteTarget?.customer.name}</strong> beserta catatan pembayaran terkait di Buku Kas akan dihapus permanen. Lanjutkan?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} color="inherit" disabled={deleting}>
            Batal
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmDelete}
            disabled={deleting}
          >
            {deleting ? 'Menghapus...' : 'Ya, Hapus Order'}
          </Button>
        </DialogActions>
      </Dialog>

      {(() => {
        const activeOrder = photoModal
          ? orders.find((o) => o.id === photoModal.orderId) || null
          : null;
        const activeItem = activeOrder
          ? activeOrder.items.find((it) => it.id === photoModal?.itemId) || null
          : null;
        const activePhotos = activeItem ? photoCache[activeItem.id] || [] : [];
        const isLoadingPhotos = Boolean(activeItem && loadingPhotoItemId === activeItem.id);

        return (
          <ShoePhotoGalleryDialog
            open={Boolean(activeOrder && activeItem)}
            title={`Foto Sepatu — ${activeOrder?.orderCode || ''}`}
            subtitle={
              activeItem
                ? `${activeItem.serviceName} x${activeItem.qty}${
                    activeItem.shoeBrand ? ` — ${activeItem.shoeBrand}` : ''
                  }${activeItem.shoeColor ? ` (${activeItem.shoeColor})` : ''}`
                : ''
            }
            photos={activePhotos}
            initialIndex={photoModal?.index ?? 0}
            loading={isLoadingPhotos}
            saving={savingPhoto}
            onClose={() => setPhotoModal(null)}
            onAddFiles={(files) => {
              if (activeOrder && activeItem) {
                void handlePhotoUpload(activeOrder.id, activeItem.id, activePhotos, files);
              }
            }}
            onRemoveAt={(idx) => {
              if (activeOrder && activeItem) {
                const next = activePhotos.filter((_, i) => i !== idx);
                void saveItemPhotos(activeOrder.id, activeItem.id, next);
              }
            }}
            onClearAll={() => {
              if (activeOrder && activeItem) {
                void saveItemPhotos(activeOrder.id, activeItem.id, []);
              }
            }}
          />
        );
      })()}
    </Stack>
  );
}
