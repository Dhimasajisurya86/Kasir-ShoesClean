import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAdmin, requireMenu } from '../lib/auth';
import { isPromoValidNow } from '../lib/promo';
import { parseNonNegativeInt, parsePositiveInt } from '../lib/utils';

const router = Router();

const VALID_PROMO_TYPES = ['SERVICE', 'ORDER'];
const VALID_DISCOUNT_TYPES = ['PERCENT', 'FIXED'];
const VALID_SCOPES = ['ALL', 'CATEGORY', 'SERVICES'];

function serializePromoPayload(body: Record<string, unknown>) {
  const name = String(body.name || '').trim();
  if (!name) {
    throw new Error('Nama promo wajib diisi.');
  }

  const promoType = VALID_PROMO_TYPES.includes(String(body.promoType))
    ? String(body.promoType)
    : 'SERVICE';
  const discountType = VALID_DISCOUNT_TYPES.includes(String(body.discountType))
    ? String(body.discountType)
    : 'PERCENT';
  const discountValue = parsePositiveInt(body.discountValue, 'Nilai diskon');
  if (discountType === 'PERCENT' && discountValue > 100) {
    throw new Error('Persentase diskon maksimal 100%.');
  }

  const maxDiscount = parseNonNegativeInt(body.maxDiscount ?? 0, 'Maksimal potongan');
  const targetScope = VALID_SCOPES.includes(String(body.targetScope))
    ? String(body.targetScope)
    : 'ALL';

  const targetCategories = Array.isArray(body.targetCategories)
    ? body.targetCategories.map((c) => String(c).trim()).filter(Boolean).join(',')
    : String(body.targetCategories || '').trim();

  const targetServiceIds = Array.isArray(body.targetServiceIds)
    ? body.targetServiceIds
        .map((id) => Number(id))
        .filter((n) => Number.isInteger(n) && n > 0)
        .join(',')
    : String(body.targetServiceIds || '').trim();

  if (promoType === 'SERVICE' && targetScope === 'CATEGORY' && !targetCategories) {
    throw new Error('Pilih minimal 1 kategori layanan untuk promo ini.');
  }
  if (promoType === 'SERVICE' && targetScope === 'SERVICES' && !targetServiceIds) {
    throw new Error('Pilih minimal 1 layanan untuk promo ini.');
  }

  const minQty = parseNonNegativeInt(body.minQty ?? 0, 'Minimal pasang');
  const minSubtotal = parseNonNegativeInt(body.minSubtotal ?? 0, 'Minimal belanja');

  const startDate = body.startDate ? new Date(`${String(body.startDate).slice(0, 10)}T00:00:00`) : null;
  const endDate = body.endDate ? new Date(`${String(body.endDate).slice(0, 10)}T23:59:59.999`) : null;
  if (startDate && endDate && startDate > endDate) {
    throw new Error('Tanggal mulai tidak boleh lebih besar dari tanggal berakhir.');
  }

  return {
    name,
    code: String(body.code || '').trim().toUpperCase(),
    promoType,
    discountType,
    discountValue,
    maxDiscount,
    targetScope: promoType === 'SERVICE' ? targetScope : 'ALL',
    targetCategories: promoType === 'SERVICE' && targetScope === 'CATEGORY' ? targetCategories : '',
    targetServiceIds: promoType === 'SERVICE' && targetScope === 'SERVICES' ? targetServiceIds : '',
    minQty: promoType === 'ORDER' ? minQty : 0,
    minSubtotal: promoType === 'ORDER' ? minSubtotal : 0,
    startDate,
    endDate,
    isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    description: String(body.description || '').trim(),
  };
}

router.get('/', requireMenu('/pos', '/promos'), async (req, res, next) => {
  try {
    const activeOnly = req.query.activeOnly === 'true';
    const promos = await prisma.promo.findMany({
      where: { shopId: req.user!.shopId },
      orderBy: [{ isActive: 'desc' }, { promoType: 'asc' }, { id: 'desc' }],
    });
    const now = new Date();
    const result = activeOnly ? promos.filter((p) => isPromoValidNow(p, now)) : promos;
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const data = serializePromoPayload(req.body);
    const created = await prisma.promo.create({
      data: {
        shopId: req.user!.shopId,
        ...data,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID promo');
    const existing = await prisma.promo.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Promo tidak ditemukan.' });
      return;
    }
    const data = serializePromoPayload(req.body);
    const updated = await prisma.promo.update({
      where: { id },
      data,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/toggle', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID promo');
    const existing = await prisma.promo.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Promo tidak ditemukan.' });
      return;
    }
    const updated = await prisma.promo.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID promo');
    const existing = await prisma.promo.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Promo tidak ditemukan.' });
      return;
    }
    await prisma.promo.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
