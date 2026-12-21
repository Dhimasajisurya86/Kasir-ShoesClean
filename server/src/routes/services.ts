import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAdmin, requireMenu } from '../lib/auth';
import { isPromoValidNow, resolveServicePromoPrice } from '../lib/promo';
import { parseNonNegativeInt, parsePositiveInt } from '../lib/utils';

const router = Router();

router.get('/', requireMenu('/pos', '/services', '/promos'), async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const activeOnly = req.query.activeOnly === 'true';
    const [services, promos] = await Promise.all([
      prisma.service.findMany({
        where: {
          shopId,
          ...(activeOnly ? { isActive: true } : {}),
        },
        orderBy: [{ isActive: 'desc' }, { category: 'asc' }, { price: 'asc' }],
      }),
      prisma.promo.findMany({
        where: { shopId, isActive: true, promoType: 'SERVICE' },
      }),
    ]);

    const now = new Date();
    const activeServicePromos = promos.filter((p) => isPromoValidNow(p, now));

    const enriched = services.map((svc) => {
      const resolved = resolveServicePromoPrice(svc, activeServicePromos);
      return {
        ...svc,
        promoPrice: resolved.finalPrice < svc.price ? resolved.finalPrice : null,
        activePromoName: resolved.finalPrice < svc.price ? resolved.promoName : '',
      };
    });

    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const { name, category, price, estimatedDays, description, isActive } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Nama layanan wajib diisi.' });
      return;
    }
    const parsedPrice = parseNonNegativeInt(price, 'Harga');
    const parsedDays = parsePositiveInt(estimatedDays ?? 2, 'Estimasi hari');

    const service = await prisma.service.create({
      data: {
        shopId: req.user!.shopId,
        name: name.trim(),
        category: String(category || 'Cuci').trim(),
        price: parsedPrice,
        estimatedDays: parsedDays,
        description: String(description || '').trim(),
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
    });
    res.status(201).json(service);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID layanan');
    const existing = await prisma.service.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Layanan tidak ditemukan.' });
      return;
    }

    const { name, category, price, estimatedDays, description, isActive } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Nama layanan wajib diisi.' });
      return;
    }
    const parsedPrice = parseNonNegativeInt(price, 'Harga');
    const parsedDays = parsePositiveInt(estimatedDays ?? 2, 'Estimasi hari');

    const service = await prisma.service.update({
      where: { id },
      data: {
        name: name.trim(),
        category: String(category || 'Cuci').trim(),
        price: parsedPrice,
        estimatedDays: parsedDays,
        description: String(description || '').trim(),
        isActive: isActive !== undefined ? Boolean(isActive) : true,
      },
    });
    res.json(service);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID layanan');
    const existing = await prisma.service.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Layanan tidak ditemukan.' });
      return;
    }

    const usageCount = await prisma.orderItem.count({ where: { serviceId: id } });
    if (usageCount > 0) {
      const updated = await prisma.service.update({
        where: { id },
        data: { isActive: false },
      });
      res.json({ archived: true, service: updated });
      return;
    }
    await prisma.service.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
