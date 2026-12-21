import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireMenu } from '../lib/auth';
import { normalizePhone, parsePositiveInt } from '../lib/utils';

const router = Router();

router.get('/', requireMenu('/pos', '/customers'), async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const q = String(req.query.q || '').trim().toLowerCase();
    const customers = await prisma.customer.findMany({
      where: { shopId },
      include: {
        orders: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, totalAmount: true, paidAmount: true, createdAt: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const mapped = customers
      .filter((c) => {
        if (!q) return true;
        return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
      })
      .map((c) => {
        const totalOrders = c.orders.length;
        const totalSpent = c.orders.reduce((s, o) => s + o.totalAmount, 0);
        const totalDebt = c.orders.reduce(
          (s, o) => s + Math.max(0, o.totalAmount - o.paidAmount),
          0
        );
        return {
          id: c.id,
          name: c.name,
          phone: c.phone,
          notes: c.notes,
          createdAt: c.createdAt,
          totalOrders,
          totalSpent,
          totalDebt,
        };
      });

    res.json(mapped);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireMenu('/customers'), async (req, res, next) => {
  try {
    const { name, phone, notes } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
      return;
    }
    if (!phone || typeof phone !== 'string' || !normalizePhone(phone)) {
      res.status(400).json({ error: 'Nomor HP/WhatsApp wajib diisi.' });
      return;
    }
    const customer = await prisma.customer.create({
      data: {
        shopId: req.user!.shopId,
        name: name.trim(),
        phone: normalizePhone(phone),
        notes: String(notes || '').trim(),
      },
    });
    res.status(201).json(customer);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireMenu('/customers'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID pelanggan');
    const existing = await prisma.customer.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
      return;
    }

    const { name, phone, notes } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
      return;
    }
    if (!phone || typeof phone !== 'string' || !normalizePhone(phone)) {
      res.status(400).json({ error: 'Nomor HP/WhatsApp wajib diisi.' });
      return;
    }
    const customer = await prisma.customer.update({
      where: { id },
      data: {
        name: name.trim(),
        phone: normalizePhone(phone),
        notes: String(notes || '').trim(),
      },
    });
    res.json(customer);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireMenu('/customers'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID pelanggan');
    const existing = await prisma.customer.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
      return;
    }
    const orderCount = await prisma.order.count({ where: { customerId: id } });
    if (orderCount > 0) {
      res.status(400).json({
        error: 'Pelanggan yang masih memiliki riwayat order tidak dapat dihapus. Hapus order terkait terlebih dahulu.',
      });
      return;
    }
    await prisma.customer.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
