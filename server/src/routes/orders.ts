import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { hasMenuAccess, requireMenu } from '../lib/auth';
import {
  buildOrderCode,
  normalizePhone,
  parseNonNegativeInt,
  parsePositiveInt,
} from '../lib/utils';

const router = Router();

const VALID_STATUSES = ['QUEUE', 'WASHING', 'DRYING', 'READY', 'COMPLETED', 'CANCELLED'];

async function resolvePaymentMethod(input: unknown): Promise<string> {
  const code = String(input || '').trim();
  if (code) {
    const found = await prisma.masterOption.findFirst({
      where: { group: 'PAYMENT_METHOD', code },
    });
    if (found) return found.code;
  }
  const firstActive = await prisma.masterOption.findFirst({
    where: { group: 'PAYMENT_METHOD', isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  return firstActive?.code || code || 'CASH';
}

router.get('/', async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim();
    const paymentStatus = String(req.query.paymentStatus || '').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const allowed =
      paymentStatus === 'DEBT'
        ? hasMenuAccess(req.user, '/orders', '/debts')
        : hasMenuAccess(req.user, '/orders');
    if (!allowed) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
      return;
    }

    const orders = await prisma.order.findMany({
      where: {
        ...(status && status !== 'ALL' ? { status } : {}),
        ...(paymentStatus === 'DEBT'
          ? { paymentStatus: { in: ['UNPAID', 'DP'] }, status: { not: 'CANCELLED' } }
          : paymentStatus && paymentStatus !== 'ALL'
          ? { paymentStatus }
          : {}),
      },
      include: {
        customer: true,
        items: true,
        transactions: {
          orderBy: { transactionDate: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filtered = q
      ? orders.filter(
          (o) =>
            o.orderCode.toLowerCase().includes(q) ||
            o.customer.name.toLowerCase().includes(q) ||
            o.customer.phone.toLowerCase().includes(q) ||
            o.items.some((i) => i.shoeBrand.toLowerCase().includes(q))
        )
      : orders;

    res.json(filtered);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireMenu('/orders', '/debts'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID order');
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: true,
        items: true,
        transactions: { orderBy: { transactionDate: 'desc' } },
      },
    });
    if (!order) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
});

interface OrderItemInput {
  serviceId?: number;
  serviceName: string;
  shoeBrand?: string;
  shoeType?: string;
  shoeColor?: string;
  conditionNotes?: string;
  qty?: number;
  price: number;
}

router.post('/', requireMenu('/pos'), async (req, res, next) => {
  try {
    const {
      customerId,
      customerName,
      customerPhone,
      items,
      discount = 0,
      paidAmount = 0,
      paymentMethod,
      estimatedDoneAt,
      notes = '',
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'Minimal 1 item sepatu harus ditambahkan.' });
      return;
    }

    const parsedDiscount = parseNonNegativeInt(discount, 'Diskon');
    const parsedPaidInput = parseNonNegativeInt(paidAmount, 'Jumlah bayar');
    const method = await resolvePaymentMethod(paymentMethod);

    const serviceIds = items
      .map((i: OrderItemInput) => i.serviceId)
      .filter((id): id is number => typeof id === 'number' && id > 0);
    const dbServices = await prisma.service.findMany({
      where: { id: { in: serviceIds } },
    });
    const serviceMap = new Map(dbServices.map((s) => [s.id, s]));

    let maxDays = 1;
    const preparedItems = items.map((raw: OrderItemInput, idx: number) => {
      const qty = parsePositiveInt(raw.qty ?? 1, `Qty item #${idx + 1}`);
      const dbSvc = raw.serviceId ? serviceMap.get(Number(raw.serviceId)) : undefined;
      const price = dbSvc ? dbSvc.price : parseNonNegativeInt(raw.price, `Harga item #${idx + 1}`);
      const serviceName = dbSvc ? dbSvc.name : String(raw.serviceName || '').trim();
      if (!serviceName) {
        throw new Error(`Nama layanan item #${idx + 1} wajib diisi.`);
      }
      if (dbSvc && dbSvc.estimatedDays > maxDays) {
        maxDays = dbSvc.estimatedDays;
      }
      return {
        serviceId: dbSvc ? dbSvc.id : null,
        serviceName,
        shoeBrand: String(raw.shoeBrand || '').trim(),
        shoeType: String(raw.shoeType || '').trim(),
        shoeColor: String(raw.shoeColor || '').trim(),
        conditionNotes: String(raw.conditionNotes || '').trim(),
        qty,
        price,
        subtotal: price * qty,
      };
    });

    const subtotal = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalAmount = Math.max(0, subtotal - parsedDiscount);
    const finalPaid = Math.min(parsedPaidInput, totalAmount);

    let paymentStatus = 'UNPAID';
    if (finalPaid >= totalAmount && totalAmount > 0) {
      paymentStatus = 'PAID';
    } else if (finalPaid > 0) {
      paymentStatus = 'DP';
    } else if (totalAmount === 0) {
      paymentStatus = 'PAID';
    }

    const estDate = estimatedDoneAt
      ? new Date(estimatedDoneAt)
      : new Date(Date.now() + maxDays * 24 * 60 * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      let resolvedCustomerId: number;
      let resolvedCustomerName: string;

      if (customerId) {
        const existing = await tx.customer.findUnique({ where: { id: Number(customerId) } });
        if (!existing) {
          throw new Error('Pelanggan tidak ditemukan.');
        }
        resolvedCustomerId = existing.id;
        resolvedCustomerName = existing.name;
      } else {
        if (!customerName || !String(customerName).trim()) {
          throw new Error('Nama pelanggan wajib diisi.');
        }
        const normPhone = normalizePhone(String(customerPhone || ''));
        if (!normPhone) {
          throw new Error('Nomor HP/WhatsApp pelanggan wajib diisi.');
        }
        const existingByPhone = await tx.customer.findFirst({
          where: { phone: normPhone },
        });
        if (existingByPhone) {
          resolvedCustomerId = existingByPhone.id;
          resolvedCustomerName = existingByPhone.name;
        } else {
          const newCustomer = await tx.customer.create({
            data: {
              name: String(customerName).trim(),
              phone: normPhone,
            },
          });
          resolvedCustomerId = newCustomer.id;
          resolvedCustomerName = newCustomer.name;
        }
      }

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayCount = await tx.order.count({
        where: { createdAt: { gte: todayStart } },
      });
      let seq = todayCount + 1;
      let orderCode = buildOrderCode(seq);
      while (await tx.order.findUnique({ where: { orderCode } })) {
        seq += 1;
        orderCode = buildOrderCode(seq);
      }

      const order = await tx.order.create({
        data: {
          orderCode,
          customerId: resolvedCustomerId,
          status: 'QUEUE',
          paymentStatus,
          paymentMethod: method,
          subtotal,
          discount: parsedDiscount,
          totalAmount,
          paidAmount: finalPaid,
          estimatedDoneAt: estDate,
          notes: String(notes || '').trim(),
          items: {
            create: preparedItems,
          },
        },
        include: {
          customer: true,
          items: true,
        },
      });

      if (finalPaid > 0) {
        const label = finalPaid >= totalAmount ? 'Pelunasan' : 'DP';
        await tx.transaction.create({
          data: {
            type: 'INCOME',
            category: 'ORDER_PAYMENT',
            amount: finalPaid,
            paymentMethod: method,
            description: `${label} Order ${order.orderCode} - ${resolvedCustomerName}`,
            orderId: order.id,
          },
        });
      }

      return order;
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requireMenu('/orders'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID order');
    const { status } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      res.status(400).json({ error: 'Status order tidak valid.' });
      return;
    }

    const updated = await prisma.order.update({
      where: { id },
      data: { status },
      include: { customer: true, items: true },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireMenu('/orders'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID order');
    const { notes, estimatedDoneAt } = req.body;
    const updated = await prisma.order.update({
      where: { id },
      data: {
        ...(notes !== undefined ? { notes: String(notes).trim() } : {}),
        ...(estimatedDoneAt ? { estimatedDoneAt: new Date(estimatedDoneAt) } : {}),
      },
      include: { customer: true, items: true },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pay', requireMenu('/orders', '/debts'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID order');
    const amount = parsePositiveInt(req.body.amount, 'Nominal pembayaran');
    const method = await resolvePaymentMethod(req.body.paymentMethod);

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { customer: true },
      });
      if (!order) {
        throw new Error('Order tidak ditemukan.');
      }
      if (order.status === 'CANCELLED') {
        throw new Error('Order yang sudah dibatalkan tidak bisa dibayar.');
      }

      const remaining = Math.max(0, order.totalAmount - order.paidAmount);
      if (remaining === 0) {
        throw new Error('Order ini sudah lunas.');
      }

      const actualPay = Math.min(amount, remaining);
      const newPaid = order.paidAmount + actualPay;
      const newPaymentStatus = newPaid >= order.totalAmount ? 'PAID' : 'DP';

      const savedOrder = await tx.order.update({
        where: { id },
        data: {
          paidAmount: newPaid,
          paymentStatus: newPaymentStatus,
          paymentMethod: method,
        },
        include: { customer: true, items: true, transactions: true },
      });

      await tx.transaction.create({
        data: {
          type: 'INCOME',
          category: 'ORDER_PAYMENT',
          amount: actualPay,
          paymentMethod: method,
          description: `${newPaymentStatus === 'PAID' ? 'Pelunasan' : 'Cicilan/DP'} Order ${order.orderCode} - ${order.customer.name}`,
          orderId: order.id,
        },
      });

      return savedOrder;
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireMenu('/orders'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID order');
    const existing = await prisma.order.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }

    await prisma.$transaction([
      prisma.transaction.deleteMany({ where: { orderId: id } }),
      prisma.order.delete({ where: { id } }),
    ]);

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
