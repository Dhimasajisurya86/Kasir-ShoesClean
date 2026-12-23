import { useRef } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  Divider,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import PrintRoundedIcon from '@mui/icons-material/PrintRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import defaultLogoImg from '../assets/logo.png';
import type { MasterOption, Order, ShopSetting } from '../types';
import {
  buildWhatsAppOrderLink,
  formatDate,
  formatDateTime,
  formatRupiah,
  getOptionLabel,
  PAYMENT_STATUS_META,
} from '../lib/format';

interface ReceiptDialogProps {
  open: boolean;
  order: Order | null;
  shop: ShopSetting | null;
  masterOptions: MasterOption[];
  onClose: () => void;
}

export default function ReceiptDialog({
  open,
  order,
  shop,
  masterOptions,
  onClose,
}: ReceiptDialogProps) {
  const receiptRef = useRef<HTMLDivElement | null>(null);

  if (!order) return null;

  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const payMeta = PAYMENT_STATUS_META[order.paymentStatus];
  const methodLabel = getOptionLabel(masterOptions, 'PAYMENT_METHOD', order.paymentMethod);

  const showLogo = shop?.showReceiptLogo ?? true;
  const showShopName = shop?.showShopNameOnReceipt ?? true;
  const logoSrc = shop?.receiptLogoUrl ? shop.receiptLogoUrl : defaultLogoImg;
  const subtitleText = shop?.receiptSubtitle ?? '';

  const handleDownloadImage = async () => {
    const scale = 2;
    const width = 360;
    const pad = 20;

    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const logoEl = new Image();
    if (showLogo) {
      logoEl.src = logoSrc;
      await new Promise<void>((resolve) => {
        if (logoEl.complete) return resolve();
        logoEl.onload = () => resolve();
        logoEl.onerror = () => resolve();
      });
    }

    const estimatedHeight =
    520 +
      order.items.length * 52 +
      (order.discount > 0 ? 28 : 0) +
      (order.notes ? 56 : 0) +
      (shop?.footerNote ? 72 : 0) +
      (subtitleText ? 36 : 0);

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = estimatedHeight * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, estimatedHeight);
    ctx.textBaseline = 'top';

    let y = pad;

    const drawDashedLine = () => {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(width - pad, y);
      ctx.stroke();
      ctx.restore();
      y += 12;
    };

    const wrapLines = (text: string, maxWidth: number, font: string): string[] => {
      ctx.font = font;
      const words = text.split(/\s+/);
      const lines: string[] = [];
      let current = '';
      for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && current) {
          lines.push(current);
          current = word;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
      return lines.length > 0 ? lines : [''];
    };

    const drawCenteredText = (
      text: string,
      opts?: { bold?: boolean; size?: number; color?: string; yOffset?: number }
    ) => {
      const size = opts?.size ?? 12;
      const weight = opts?.bold ? 700 : 400;
      const font = `${weight} ${size}px Roboto, sans-serif`;
      ctx.font = font;
      ctx.fillStyle = opts?.color ?? '#0f172a';
      const lines = wrapLines(text, width - pad * 2, font);
      for (const line of lines) {
        const textWidth = ctx.measureText(line).width;
        const x = Math.max(pad, (width - textWidth) / 2);
        ctx.fillText(line, x, y);
        y += size + 4;
      }
      y += opts?.yOffset ?? 2;
    };

    const drawRow = (
      left: string,
      right: string,
      opts?: { bold?: boolean; size?: number; color?: string }
    ) => {
      const size = opts?.size ?? 13;
      const weight = opts?.bold ? 700 : 400;
      ctx.font = `${weight} ${size}px Roboto, sans-serif`;
      ctx.fillStyle = opts?.color ?? '#0f172a';

      ctx.fillText(left, pad, y);
      const rightWidth = ctx.measureText(right).width;
      ctx.fillText(right, width - pad - rightWidth, y);
      y += size + 8;
    };

    if (showLogo && logoEl.naturalWidth > 0) {
      const maxSize = 84;
      const ratio = Math.min(maxSize / logoEl.naturalWidth, maxSize / logoEl.naturalHeight);
      const drawW = logoEl.naturalWidth * ratio;
      const drawH = logoEl.naturalHeight * ratio;
      ctx.drawImage(logoEl, (width - drawW) / 2, y, drawW, drawH);
      y += drawH + 8;
    }

      if (showShopName && shop?.shopName) {
        drawCenteredText(shop.shopName, { bold: true, size: 16, yOffset: 4 });
      }

        if (shop?.address) {
          drawCenteredText(shop.address, { size: 11, color: '#64748b', yOffset: 4 });
        }

        if (shop?.phone) {
          drawCenteredText(`WA/Telp: ${shop.phone}`, { size: 11, color: '#64748b', yOffset: 6 });
        }

        drawDashedLine();

        drawRow('No. Nota', order.orderCode, { bold: true });
        drawRow('Tanggal', formatDateTime(order.createdAt));
        drawRow('Pelanggan', order.customer.name, { bold: true });
        drawRow('No. HP', order.customer.phone);
        drawRow('Est. Selesai', formatDate(order.estimatedDoneAt));

        drawDashedLine();

        for (const item of order.items) {
          drawRow(`${item.serviceName} x${item.qty}`, formatRupiah(item.subtotal), { bold: true });
          const hasItemPromo = Boolean(item.originalPrice && item.originalPrice > item.price);
          if (hasItemPromo && item.promoName) {
            ctx.font = '600 11px Roboto, sans-serif';
            ctx.fillStyle = '#dc2626';
            ctx.fillText(
              `Promo ${item.promoName} (Normal ${formatRupiah((item.originalPrice || 0) * item.qty)})`,
              pad,
              y
            );
            y += 16;
          }
          const meta = [item.shoeBrand, item.shoeType, item.shoeColor, item.conditionNotes]
            .filter(Boolean)
            .join(' • ');
          if (meta) {
            const metaFont = '400 11px Roboto, sans-serif';
            ctx.font = metaFont;
            ctx.fillStyle = '#64748b';
            for (const line of wrapLines(meta, width - pad * 2, metaFont)) {
              ctx.fillText(line, pad, y);
              y += 15;
            }
            y += 3;
          }
        }

        drawDashedLine();

        drawRow('Subtotal', formatRupiah(order.subtotal));
        if (order.discount > 0) {
          const discLabel = order.promoName ? `Diskon (${order.promoName})` : 'Diskon';
          drawRow(discLabel, `-${formatRupiah(order.discount)}`, { color: '#dc2626' });
        }
        drawRow('Total', formatRupiah(order.totalAmount), { bold: true, size: 15 });
        drawRow(`Dibayar (${methodLabel})`, formatRupiah(order.paidAmount));
        drawRow('Sisa Tagihan', formatRupiah(remaining), { bold: true });

        y += 6;
        drawCenteredText(`Status: ${payMeta.label}`, { bold: true, size: 12, yOffset: 8 });

        if (order.notes) {
          const noteFont = '400 11px Roboto, sans-serif';
          ctx.font = noteFont;
          ctx.fillStyle = '#64748b';
          for (const line of wrapLines(`Catatan: ${order.notes}`, width - pad * 2, noteFont)) {
            ctx.fillText(line, pad, y);
            y += 16;
          }
          y += 4;
        }

          if (shop?.footerNote || subtitleText) {
            drawDashedLine();
            if (shop?.footerNote) {
              drawCenteredText(shop.footerNote, { size: 11, color: '#64748b', yOffset: 4 });
            }
            if (subtitleText) {
              drawCenteredText(subtitleText, { bold: true, size: 12, color: '#12b1ca', yOffset: 6 });
            }
          }

          const finalHeight = Math.min(estimatedHeight, y + pad);
          const croppedCanvas = document.createElement('canvas');
          croppedCanvas.width = width * scale;
          croppedCanvas.height = finalHeight * scale;

          const croppedCtx = croppedCanvas.getContext('2d');
          if (!croppedCtx) return;

          croppedCtx.drawImage(
            canvas,
            0,
            0,
            width * scale,
            finalHeight * scale,
            0,
            0,
            width * scale,
            finalHeight * scale
          );

          const pngUrl = croppedCanvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.download = `Nota-${order.orderCode}.png`;
          link.href = pngUrl;
          link.click();
        };

        return (
          <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
            <DialogContent dividers sx={{ position: 'relative' }}>
              <IconButton
                className="no-print"
                aria-label="Tutup nota"
                onClick={onClose}
                size="small"
                sx={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  zIndex: 1,
                  bgcolor: 'background.paper',
                  '&:hover': { bgcolor: 'action.hover' },
                }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
              <Box
                ref={receiptRef}
                className="printable-receipt"
                sx={{
                  fontFamily: '"Roboto", sans-serif',
                  fontVariantNumeric: 'tabular-nums',
                  color: '#0F172A',
                  backgroundColor: '#FFFFFF',
                  px: 3,
                  p: 2,
                  '& .MuiTypography-root': { fontFamily: 'inherit' },
                }}
              >
                <Box sx={{ textAlign: 'center', mb: 1.5 }}>
                  {showLogo && (
                    <Box sx={{ mb: 1, display: 'flex', justifyContent: 'center' }}>
                      <Box
                        component="img"
                        src={logoSrc}
                        alt={shop?.shopName ? `Logo ${shop.shopName}` : 'Logo toko'}
                        sx={{ width: 90, height: 90, objectFit: 'contain' }}
                      />
                    </Box>
                  )}

                  {showShopName && shop?.shopName && (
                    <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                      {shop.shopName}
                    </Typography>
                  )}

                  {shop?.address && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {shop.address}
                    </Typography>
                  )}

                  {shop?.phone && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                WA/Telp: {shop.phone}
              </Typography>
            )}
          </Box>

          <Divider sx={{ borderStyle: 'dashed', my: 1.5 }} />

          <Stack spacing={0.5} sx={{ fontSize: 13 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>No. Nota</span>
              <strong>{order.orderCode}</strong>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Tanggal</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Pelanggan</span>
              <strong>{order.customer.name}</strong>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>No. HP</span>
              <span>{order.customer.phone}</span>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Est. Selesai</span>
              <span>{formatDate(order.estimatedDoneAt)}</span>
            </Box>
          </Stack>

          <Divider sx={{ borderStyle: 'dashed', my: 1.5 }} />

          <Stack spacing={1}>
            {order.items.map((item) => (
              <Box key={item.id}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 13 }}>
                  <span>
                    {item.serviceName} x{item.qty}
                  </span>
                  <span>
                    {item.originalPrice && item.originalPrice > item.price ? (
                      <>
                        <span
                          style={{
                            textDecoration: 'line-through',
                            color: '#94A3B8',
                            fontWeight: 400,
                            marginRight: 6,
                          }}
                        >
                          {formatRupiah(item.originalPrice * item.qty)}
                        </span>
                        {formatRupiah(item.subtotal)}
                      </>
                    ) : (
                      formatRupiah(item.subtotal)
                    )}
                  </span>
                </Box>
                {item.promoName && item.originalPrice && item.originalPrice > item.price && (
                  <Typography variant="caption" color="error.main" sx={{ display: 'block', fontWeight: 600 }}>
                    Promo: {item.promoName}
                  </Typography>
                )}
                {(item.shoeBrand || item.shoeType || item.shoeColor || item.conditionNotes) && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {[item.shoeBrand, item.shoeType, item.shoeColor, item.conditionNotes]
                      .filter(Boolean)
                      .join(' • ')}
                  </Typography>
                )}
              </Box>
            ))}
          </Stack>

          <Divider sx={{ borderStyle: 'dashed', my: 1.5 }} />

          <Stack spacing={0.5} sx={{ fontSize: 13 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span>{formatRupiah(order.subtotal)}</span>
            </Box>
            {order.discount > 0 && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', color: 'error.main' }}>
                <span>{order.promoName ? `Diskon (${order.promoName})` : 'Diskon'}</span>
                <span>-{formatRupiah(order.discount)}</span>
              </Box>
            )}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 15 }}>
              <span>Total</span>
              <span>{formatRupiah(order.totalAmount)}</span>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Dibayar ({methodLabel})</span>
              <span>{formatRupiah(order.paidAmount)}</span>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span>Sisa Tagihan</span>
              <span>{formatRupiah(remaining)}</span>
            </Box>
          </Stack>

          <Box sx={{ mt: 1.5, textAlign: 'center' }}>
            <Chip size="small" label={payMeta.label} color={payMeta.color} />
          </Box>

          {order.notes && (
                    <Typography variant="caption" sx={{ mt: 1.5, color: 'text.secondary', display: 'block' }}>
                      Catatan: {order.notes}
                    </Typography>
                  )}

                    {(shop?.footerNote || subtitleText) && (
                      <>
                        <Divider sx={{ borderStyle: 'dashed', my: 1.5 }} />
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'center' }}>
                          {shop?.footerNote}
                          {shop?.footerNote && subtitleText ? <br /> : null}
                          {subtitleText && <strong style={{ color: '#12b1ca' }}>{subtitleText}</strong>}
                        </Typography>
                      </>
                    )}
                </Box>
            </DialogContent>

            <DialogActions
              className="no-print"
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, max-content)' },
                justifyContent: { xs: 'stretch', sm: 'flex-end' },
                gap: 1,
                px: { xs: 2, sm: 2.5 },
                py: 2,
                borderTop: 1,
                borderColor: 'divider',
                '& .MuiButton-root': {
                  minWidth: 0,
                  width: { xs: '100%', sm: 'auto' },
                  whiteSpace: 'nowrap',
                },
                '& .MuiButton-root:last-child': {
                  gridColumn: { xs: '1 / -1', sm: 'auto' },
                },
              }}
            >
              <Button variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={handleDownloadImage}>
                Simpan PNG
              </Button>
              <Button variant="outlined" startIcon={<PrintRoundedIcon />} onClick={() => window.print()}>
                Print
              </Button>
              <Button
                variant="contained"
                color="success"
                startIcon={<WhatsAppIcon />}
                component="a"
                href={buildWhatsAppOrderLink(order, shop, 'receipt')}
                target="_blank"
                rel="noopener noreferrer"
              >
                Kirim WA
              </Button>
            </DialogActions>
          </Dialog>
        );
      }