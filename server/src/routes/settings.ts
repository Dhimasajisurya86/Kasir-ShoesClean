import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAdmin } from '../lib/auth';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const setting = await prisma.shopSetting.findUnique({ where: { id: shopId } });
    if (!setting) {
      res.status(404).json({ error: 'Pengaturan toko tidak ditemukan.' });
      return;
    }
    res.json(setting);
  } catch (err) {
    next(err);
  }
});

router.put('/', requireAdmin, async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const {
      shopName,
      tagline,
      logoEmoji,
      receiptLogoUrl,
      showReceiptLogo,
      showShopNameOnReceipt,
      address,
      phone,
      footerNote,
      receiptSubtitle,
      defaultDpPercent,
      waTemplateReceipt,
      waTemplateReady,
      waTemplateDebt,
    } = req.body;

    if (!shopName || !String(shopName).trim()) {
      res.status(400).json({ error: 'Nama usaha wajib diisi.' });
      return;
    }

    const dpPct = Math.min(100, Math.max(0, Number(defaultDpPercent ?? 50) || 0));

    const data = {
      shopName: String(shopName).trim(),
      tagline: String(tagline ?? 'Laundry Management System').trim(),
      logoEmoji: String(logoEmoji ?? '').trim(),
      ...(receiptLogoUrl !== undefined ? { receiptLogoUrl: String(receiptLogoUrl) } : {}),
      ...(showReceiptLogo !== undefined ? { showReceiptLogo: Boolean(showReceiptLogo) } : {}),
      ...(showShopNameOnReceipt !== undefined
        ? { showShopNameOnReceipt: Boolean(showShopNameOnReceipt) }
        : {}),
      address: String(address || '').trim(),
      phone: String(phone || '').trim(),
      footerNote: String(footerNote || '').trim(),
      ...(receiptSubtitle !== undefined ? { receiptSubtitle: String(receiptSubtitle).trim() } : {}),
      defaultDpPercent: dpPct,
      ...(waTemplateReceipt !== undefined ? { waTemplateReceipt: String(waTemplateReceipt) } : {}),
      ...(waTemplateReady !== undefined ? { waTemplateReady: String(waTemplateReady) } : {}),
      ...(waTemplateDebt !== undefined ? { waTemplateDebt: String(waTemplateDebt) } : {}),
    };

    const updated = await prisma.shopSetting.update({
      where: { id: shopId },
      data,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

export default router;
