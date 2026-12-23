import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireSuperAdmin } from '../lib/auth';
import { parsePositiveInt } from '../lib/utils';

const router = Router();
router.use(requireSuperAdmin);

const VALID_PLANS = ['LIFETIME', 'ACTIVE', 'TRIAL', 'SUSPENDED'];

router.get('/shops', async (_req, res, next) => {
  try {
    const shops = await prisma.shopSetting.findMany({
      include: {
        users: {
          where: { role: 'ADMIN' },
          select: { id: true, username: true, name: true, isSuperAdmin: true },
          orderBy: { id: 'asc' },
        },
        _count: {
          select: { users: true, orders: true, customers: true, services: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    res.json(
      shops.map((s) => ({
        id: s.id,
        shopName: s.shopName,
        phone: s.phone,
        planStatus: s.planStatus,
        trialEndsAt: s.trialEndsAt,
        subscriptionEndsAt: s.subscriptionEndsAt,
        createdAt: s.createdAt,
        owner: s.users[0] || null,
        counts: s._count,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.patch('/shops/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID toko');
    const existing = await prisma.shopSetting.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Toko tidak ditemukan.' });
      return;
    }

    const { planStatus, extendDays } = req.body;
    const data: { planStatus?: string; trialEndsAt?: Date | null } = {};

    if (planStatus !== undefined) {
      if (!VALID_PLANS.includes(String(planStatus))) {
        res.status(400).json({ error: 'Status paket tidak valid.' });
        return;
      }
      if (id === req.user!.shopId && planStatus === 'SUSPENDED') {
        res.status(400).json({ error: 'Tidak dapat menonaktifkan toko utama Anda sendiri.' });
        return;
      }
      data.planStatus = String(planStatus);
      if (planStatus === 'LIFETIME' || planStatus === 'ACTIVE') {
        data.trialEndsAt = null;
      } else if (planStatus === 'TRIAL' && !existing.trialEndsAt && !extendDays) {
        data.trialEndsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      }
    }

    if (extendDays !== undefined) {
      const days = parsePositiveInt(extendDays, 'Jumlah hari perpanjangan');
      const baseTime =
        existing.trialEndsAt && existing.trialEndsAt.getTime() > Date.now()
          ? existing.trialEndsAt.getTime()
          : Date.now();
      data.planStatus = 'TRIAL';
      data.trialEndsAt = new Date(baseTime + days * 24 * 60 * 60 * 1000);
    }

    const updated = await prisma.shopSetting.update({
      where: { id },
      data,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/shops/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID toko');
    if (id === req.user!.shopId || id === 1) {
      res.status(400).json({ error: 'Toko utama tidak dapat dihapus.' });
      return;
    }

    await prisma.$transaction([
      prisma.transaction.deleteMany({ where: { shopId: id } }),
      prisma.order.deleteMany({ where: { shopId: id } }),
      prisma.customer.deleteMany({ where: { shopId: id } }),
      prisma.promo.deleteMany({ where: { shopId: id } }),
      prisma.service.deleteMany({ where: { shopId: id } }),
      prisma.masterOption.deleteMany({ where: { shopId: id } }),
      prisma.user.deleteMany({ where: { shopId: id } }),
      prisma.shopSetting.delete({ where: { id } }),
    ]);

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
