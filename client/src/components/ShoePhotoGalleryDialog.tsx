import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import AddAPhotoRoundedIcon from '@mui/icons-material/AddAPhotoRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import { MAX_SHOE_PHOTOS } from '../lib/image';

interface ShoePhotoGalleryDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  photos: string[];
  initialIndex?: number;
  maxPhotos?: number;
  loading?: boolean;
  saving?: boolean;
  onClose: () => void;
  onAddFiles?: (files: FileList | null) => void;
  onRemoveAt?: (index: number) => void;
  onClearAll?: () => void;
}

export default function ShoePhotoGalleryDialog({
  open,
  title,
  subtitle,
  photos,
  initialIndex = 0,
  maxPhotos = MAX_SHOE_PHOTOS,
  loading = false,
  saving = false,
  onClose,
  onAddFiles,
  onRemoveAt,
  onClearAll,
}: ShoePhotoGalleryDialogProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setActiveIndex(Math.min(Math.max(0, initialIndex), Math.max(0, photos.length - 1)));
    }
  }, [open, initialIndex]);

  useEffect(() => {
    if (activeIndex >= photos.length && photos.length > 0) {
      setActiveIndex(photos.length - 1);
    } else if (photos.length === 0) {
      setActiveIndex(0);
    }
  }, [photos.length, activeIndex]);

  const currentUrl = photos[activeIndex] || '';

  return (
    <Dialog open={open} onClose={() => !saving && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, pb: subtitle ? 0.5 : 2 }}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.5}>
          {(subtitle || photos.length > 0) && (
            <Stack
              direction="row"
              spacing={1}
              sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
              useFlexGap
            >
              {subtitle && (
                <Typography variant="body2" color="text.secondary">
                  {subtitle}
                </Typography>
              )}
              {photos.length > 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  Foto {activeIndex + 1} dari {photos.length} (maks. {maxPhotos})
                </Typography>
              )}
            </Stack>
          )}

          {currentUrl ? (
            <Box
              sx={{
                position: 'relative',
                borderRadius: 1.5,
                overflow: 'hidden',
                bgcolor: '#F8FAFC',
                border: '1px solid #E2E8F0',
              }}
            >
              <Box
                component="img"
                src={currentUrl}
                alt={`${title} - Foto ${activeIndex + 1}`}
                sx={{
                  width: '100%',
                  maxHeight: '60vh',
                  objectFit: 'contain',
                  display: 'block',
                }}
              />

              {photos.length > 1 && (
                <>
                  <IconButton
                    size="small"
                    aria-label="Foto sebelumnya"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length)
                    }
                    sx={{
                      position: 'absolute',
                      left: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      bgcolor: 'rgba(15, 23, 42, 0.65)',
                      color: '#fff',
                      '&:hover': { bgcolor: 'rgba(15, 23, 42, 0.85)' },
                    }}
                  >
                    <ChevronLeftRoundedIcon />
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label="Foto berikutnya"
                    onClick={() => setActiveIndex((prev) => (prev + 1) % photos.length)}
                    sx={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      bgcolor: 'rgba(15, 23, 42, 0.65)',
                      color: '#fff',
                      '&:hover': { bgcolor: 'rgba(15, 23, 42, 0.85)' },
                    }}
                  >
                    <ChevronRightRoundedIcon />
                  </IconButton>
                </>
              )}
            </Box>
          ) : loading ? (
            <Box
              sx={{
                py: 6,
                px: 2,
                textAlign: 'center',
                borderRadius: 1.5,
                border: '1px dashed #CBD5E1',
                bgcolor: '#F8FAFC',
              }}
            >
              <CircularProgress size={30} sx={{ mb: 1.5 }} />
              <Typography variant="body2" color="text.secondary">
                Memuat foto sepatu dari server...
              </Typography>
            </Box>
          ) : (
            <Box
              sx={{
                py: 6,
                px: 2,
                textAlign: 'center',
                borderRadius: 1.5,
                border: '1px dashed #CBD5E1',
                bgcolor: '#F8FAFC',
              }}
            >
              <Typography variant="body2" color="text.secondary">
                Belum ada foto sepatu. Anda dapat memilih beberapa foto sekaligus.
              </Typography>
            </Box>
          )}

          {photos.length > 1 && (
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ flexWrap: 'wrap', alignItems: 'center' }}
            >
              {photos.map((url, idx) => (
                <Box
                  key={idx}
                  component="button"
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  sx={{
                    width: 52,
                    height: 52,
                    p: 0,
                    borderRadius: 1.5,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    border: idx === activeIndex ? '2px solid' : '1px solid #CBD5E1',
                    borderColor: idx === activeIndex ? 'primary.main' : '#CBD5E1',
                    opacity: idx === activeIndex ? 1 : 0.72,
                    transition: 'opacity 150ms',
                    '&:hover': { opacity: 1 },
                  }}
                >
                  <Box
                    component="img"
                    src={url}
                    alt={`Thumbnail ${idx + 1}`}
                    sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </Box>
              ))}
            </Stack>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 2, flexWrap: 'wrap', gap: 1 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>
          Tutup
        </Button>

        {onClearAll && photos.length > 1 && (
          <Button
            color="error"
            onClick={onClearAll}
            disabled={saving || loading}
          >
            Hapus Semua
          </Button>
        )}

        {onRemoveAt && photos.length > 0 && (
          <Button
            color="error"
            variant="outlined"
            startIcon={<DeleteOutlineRoundedIcon />}
            disabled={saving || loading}
            onClick={() => onRemoveAt(activeIndex)}
          >
            Hapus Foto Ini
          </Button>
        )}

        {onAddFiles && photos.length < maxPhotos && (
          <Button
            variant="contained"
            component="label"
            startIcon={<AddAPhotoRoundedIcon />}
            disabled={saving || loading}
          >
            {saving ? 'Menyimpan...' : 'Tambah Foto'}
            <input
              type="file"
              hidden
              accept="image/*"
              multiple
              onChange={(e) => {
                const files = e.target.files;
                onAddFiles(files);
                e.target.value = '';
              }}
            />
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
