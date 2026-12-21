import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireMenu } from '../lib/auth';
import { parsePositiveInt } from '../lib/utils';

const router = Router();
router.use(requireMenu('/cashbook'));

const VALID_TYPES = ['INCOME', 'EXPENSE'];

router.get('/', async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const type = String(req.query.type || '').trim();
    const category = String(req.query.category || '').trim();
    const startDate = String(req.query.startDate || '').trim();
    const endDate = String(req.query.endDate || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (startDate) {
      dateFilter.gte = new Date(`${startDate}T00:00:00`);
    }
    if (endDate) {
      dateFilter.lte = new Date(`${endDate}T23:59:59.999`);
    }

    const transactions = await prisma.transaction.findMany({
      where: {
        shopId,
        ...(type && type !== 'ALL' ? { type } : {}),
        ...(category && category !== 'ALL' ? { category } : {}),
        ...(startDate || endDate ? { transactionDate: dateFilter } : {}),
      },
      include: {
        order: {
          select: { id: true, orderCode: true },
        },
      },
      orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
    });

    const filtered = q
      ? transactions.filter(
          (t) =>
            t.description.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            (t.order?.orderCode.toLowerCase().includes(q) ?? false)
        )
      : transactions;

    const totalIncome = filtered
      .filter((t) => t.type === 'INCOME')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = filtered
      .filter((t) => t.type === 'EXPENSE')
      .reduce((s, t) => s + t.amount, 0);

    res.json({
      transactions: filtered,
      summary: {
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const { type, category, amount, paymentMethod, description, transactionDate } = req.body;

    if (!VALID_TYPES.includes(type)) {
      res.status(400).json({ error: 'Tipe transaksi harus INCOME atau EXPENSE.' });
      return;
    }
    const parsedAmount = parsePositiveInt(amount, 'Nominal');
    if (!description || !String(description).trim()) {
      res.status(400).json({ error: 'Keterangan transaksi wajib diisi.' });
      return;
    }

    let resolvedMethod = String(paymentMethod || '').trim();
    if (!resolvedMethod) {
      const firstMethod = await prisma.masterOption.findFirst({
        where: { shopId, group: 'PAYMENT_METHOD', isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      });
      resolvedMethod = firstMethod?.code || 'CASH';
    }

    const created = await prisma.transaction.create({
      data: {
        shopId,
        type,
        category: String(category || (type === 'INCOME' ? 'OTHER_INCOME' : 'OTHER_EXPENSE')).trim(),
        amount: parsedAmount,
        paymentMethod: resolvedMethod,
        description: String(description).trim(),
        transactionDate: transactionDate ? new Date(transactionDate) : new Date(),
      },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID transaksi');
    const existing = await prisma.transaction.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    if (existing.orderId) {
      res.status(400).json({
        error: 'Transaksi pembayaran order otomatis tidak bisa diubah langsung dari Buku Kas.',
      });
      return;
    }

    const { type, category, amount, paymentMethod, description, transactionDate } = req.body;
    if (type && !VALID_TYPES.includes(type)) {
      res.status(400).json({ error: 'Tipe transaksi harus INCOME atau EXPENSE.' });
      return;
    }
    const parsedAmount = parsePositiveInt(amount, 'Nominal');
    if (!description || !String(description).trim()) {
      res.status(400).json({ error: 'Keterangan transaksi wajib diisi.' });
      return;
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data: {
        ...(type ? { type } : {}),
        ...(category ? { category: String(category).trim() } : {}),
        amount: parsedAmount,
        ...(paymentMethod ? { paymentMethod: String(paymentMethod).trim() } : {}),
        description: String(description).trim(),
        ...(transactionDate ? { transactionDate: new Date(transactionDate) } : {}),
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID transaksi');
    const existing = await prisma.transaction.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    if (existing.orderId) {
      res.status(400).json({
        error: 'Transaksi pembayaran order tidak bisa dihapus langsung dari Buku Kas.',
      });
      return;
    }
    await prisma.transaction.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
