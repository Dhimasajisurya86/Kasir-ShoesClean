import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { hasMenuAccess, requireMenu } from '../lib/auth';
import {
  calculateDiscountAmount,
  isPromoValidNow,
  resolveServicePromoPrice,
} from '../lib/promo';
import {
  buildOrderCode,
  normalizePhone,
  parseNonNegativeInt,
  parsePositiveInt,
} from '../lib/utils';

const router = Router();

const VALID_STATUSES = ['QUEUE', 'WASHING', 'DRYING', 'READY', 'COMPLETED', 'CANCELLED'];

export const ORDER_ITEM_SUMMARY_SELECT = {
  id: true,
  orderId: true,
  serviceId: true,
  serviceName: true,
  shoeBrand: true,
  shoeType: true,
  shoeColor: true,
  conditionNotes: true,
  photoCount: true,
  qty: true,
  originalPrice: true,
  promoName: true,
  price: true,
  subtotal: true,
} as const;

async function resolvePaymentMethod(shopId: number, input: unknown): Promise<string> {
  const code = String(input || '').trim();
  if (code) {
    const found = await prisma.masterOption.findFirst({
      where: { shopId, group: 'PAYMENT_METHOD', code },
    });
    if (found) return found.code;
  }
  const firstActive = await prisma.masterOption.findFirst({
    where: { shopId, group: 'PAYMENT_METHOD', isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  });
  return firstActive?.code || code || 'CASH';
}

router.get('/', async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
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
        shopId,
        ...(status && status !== 'ALL' ? { status } : {}),
        ...(paymentStatus === 'DEBT'
          ? { paymentStatus: { in: ['UNPAID', 'DP'] }, status: { not: 'CANCELLED' } }
          : paymentStatus && paymentStatus !== 'ALL'
          ? { paymentStatus }
          : {}),
      },
      include: {
        customer: true,
        items: {
          select: ORDER_ITEM_SUMMARY_SELECT,
          orderBy: { id: 'asc' },
        },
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
    const order = await prisma.order.findFirst({
      where: { id, shopId: req.user!.shopId },
      include: {
        customer: true,
        items: {
          select: ORDER_ITEM_SUMMARY_SELECT,
          orderBy: { id: 'asc' },
        },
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
  shoePhoto?: string;
  shoePhotos?: string[];
  qty?: number;
  price: number;
}

const MAX_SHOE_PHOTOS_PER_ITEM = 8;

function extractPhotoCandidates(rawSingle: unknown, rawList: unknown, label: string): string[] {
  if (rawList !== undefined) {
    if (!Array.isArray(rawList)) {
      throw new Error(`Daftar foto ${label} tidak valid.`);
    }
    return rawList.map((v) => String(v || '').trim()).filter(Boolean);
  }

  const single = String(rawSingle || '').trim();
  if (!single) return [];
  if (single.startsWith('[')) {
    try {
      const parsed = JSON.parse(single);
      if (!Array.isArray(parsed)) {
        throw new Error(`Format foto ${label} tidak valid.`);
      }
      return parsed.map((v) => String(v || '').trim()).filter(Boolean);
    } catch {
      throw new Error(`Format daftar foto ${label} tidak valid.`);
    }
  }
  return [single];
}

function serializeValidPhotos(photos: string[], label: string): { shoePhoto: string; photoCount: number } {
  if (photos.length === 0) return { shoePhoto: '', photoCount: 0 };
  if (photos.length > MAX_SHOE_PHOTOS_PER_ITEM) {
    throw new Error(`Maksimal ${MAX_SHOE_PHOTOS_PER_ITEM} foto untuk ${label}.`);
  }
  for (let i = 0; i < photos.length; i += 1) {
    const p = photos[i];
    if (!p.startsWith('data:image/')) {
      throw new Error(`Format foto ke-${i + 1} (${label}) harus berupa gambar.`);
    }
    if (p.length > 450_000) {
      throw new Error(`Ukuran foto ke-${i + 1} (${label}) terlalu besar.`);
    }
  }
  const serialized = photos.length === 1 ? photos[0] : JSON.stringify(photos);
  if (serialized.length > 2_500_000) {
    throw new Error(`Total ukuran foto ${label} melebihi batas penyimpanan item.`);
  }
  return { shoePhoto: serialized, photoCount: photos.length };
}

function normalizeShoePhotos(
  rawSingle: unknown,
  rawList: unknown,
  label: string
): { shoePhoto: string; photoCount: number } {
  const photos = extractPhotoCandidates(rawSingle, rawList, label);
  return serializeValidPhotos(photos, label);
}

router.post('/', requireMenu('/pos'), async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const {
      customerId,
      customerName,
      customerPhone,
      items,
      promoId,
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

    const parsedManualDiscount = parseNonNegativeInt(discount, 'Diskon');
    const parsedPaidInput = parseNonNegativeInt(paidAmount, 'Jumlah bayar');
    const method = await resolvePaymentMethod(shopId, paymentMethod);

    const serviceIds = items
      .map((i: OrderItemInput) => i.serviceId)
      .filter((id): id is number => typeof id === 'number' && id > 0);
    const [dbServices, allActivePromos] = await Promise.all([
      prisma.service.findMany({ where: { shopId, id: { in: serviceIds } } }),
      prisma.promo.findMany({ where: { shopId, isActive: true } }),
    ]);

    const now = new Date();
    const validPromos = allActivePromos.filter((p) => isPromoValidNow(p, now));
    const activeServicePromos = validPromos.filter((p) => p.promoType === 'SERVICE');
    const serviceMap = new Map(dbServices.map((s) => [s.id, s]));

    let maxDays = 1;
    const preparedItems = items.map((raw: OrderItemInput, idx: number) => {
      const qty = parsePositiveInt(raw.qty ?? 1, `Qty item #${idx + 1}`);
      const dbSvc = raw.serviceId ? serviceMap.get(Number(raw.serviceId)) : undefined;

      let originalPrice = 0;
      let price = 0;
      let itemPromoName = '';

      if (dbSvc) {
        const resolved = resolveServicePromoPrice(dbSvc, activeServicePromos);
        originalPrice = resolved.originalPrice;
        price = resolved.finalPrice;
        itemPromoName = resolved.finalPrice < resolved.originalPrice ? resolved.promoName : '';
      } else {
        price = parseNonNegativeInt(raw.price, `Harga item #${idx + 1}`);
        originalPrice = price;
      }

      const serviceName = dbSvc ? dbSvc.name : String(raw.serviceName || '').trim();
      if (!serviceName) {
        throw new Error(`Nama layanan item #${idx + 1} wajib diisi.`);
      }
      if (dbSvc && dbSvc.estimatedDays > maxDays) {
        maxDays = dbSvc.estimatedDays;
      }
      const photoData = normalizeShoePhotos(raw.shoePhoto, raw.shoePhotos, `item #${idx + 1}`);
      return {
        serviceId: dbSvc ? dbSvc.id : null,
        serviceName,
        shoeBrand: String(raw.shoeBrand || '').trim(),
        shoeType: String(raw.shoeType || '').trim(),
        shoeColor: String(raw.shoeColor || '').trim(),
        conditionNotes: String(raw.conditionNotes || '').trim(),
        shoePhoto: photoData.shoePhoto,
        photoCount: photoData.photoCount,
        qty,
        originalPrice,
        promoName: itemPromoName,
        price,
        subtotal: price * qty,
      };
    });

    const subtotal = preparedItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalQty = preparedItems.reduce((sum, i) => sum + i.qty, 0);

    let appliedPromoId: number | null = null;
    let appliedPromoName = '';
    let promoDiscount = 0;

    if (promoId) {
      const orderPromo = validPromos.find(
        (p) => p.id === Number(promoId) && p.promoType === 'ORDER'
      );
      if (!orderPromo) {
        res.status(400).json({ error: 'Promo nota tidak ditemukan atau sudah tidak berlaku.' });
        return;
      }
      if (orderPromo.minQty > 0 && totalQty < orderPromo.minQty) {
        res.status(400).json({
          error: `Promo "${orderPromo.name}" minimal ${orderPromo.minQty} pasang sepatu.`,
        });
        return;
      }
      if (orderPromo.minSubtotal > 0 && subtotal < orderPromo.minSubtotal) {
        res.status(400).json({
          error: `Promo "${orderPromo.name}" minimal belanja Rp ${orderPromo.minSubtotal.toLocaleString('id-ID')}.`,
        });
        return;
      }
      promoDiscount = calculateDiscountAmount(
        subtotal,
        orderPromo.discountType,
        orderPromo.discountValue,
        orderPromo.maxDiscount
      );
      appliedPromoId = orderPromo.id;
      appliedPromoName = orderPromo.name;
    }

    const totalDiscount = Math.min(subtotal, promoDiscount + parsedManualDiscount);
    const totalAmount = Math.max(0, subtotal - totalDiscount);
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
        const existing = await tx.customer.findFirst({
          where: { id: Number(customerId), shopId },
        });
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
          where: { shopId, phone: normPhone },
        });
        if (existingByPhone) {
          resolvedCustomerId = existingByPhone.id;
          resolvedCustomerName = existingByPhone.name;
        } else {
          const newCustomer = await tx.customer.create({
            data: {
              shopId,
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
        where: { shopId, createdAt: { gte: todayStart } },
      });
      let seq = todayCount + 1;
      let orderCode = buildOrderCode(seq);
      while (await tx.order.findFirst({ where: { shopId, orderCode } })) {
        seq += 1;
        orderCode = buildOrderCode(seq);
      }

      const order = await tx.order.create({
        data: {
          shopId,
          orderCode,
          customerId: resolvedCustomerId,
          status: 'QUEUE',
          paymentStatus,
          paymentMethod: method,
          subtotal,
          promoId: appliedPromoId,
          promoName: appliedPromoName,
          promoDiscount,
          discount: totalDiscount,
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
          items: {
            select: ORDER_ITEM_SUMMARY_SELECT,
            orderBy: { id: 'asc' },
          },
        },
      });

      if (finalPaid > 0) {
        const label = finalPaid >= totalAmount ? 'Pelunasan' : 'DP';
        await tx.transaction.create({
          data: {
            shopId,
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

    const existing = await prisma.order.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }

    const updated = await prisma.order.update({
      where: { id },
      data: { status },
      include: {
        customer: true,
        items: { select: ORDER_ITEM_SUMMARY_SELECT, orderBy: { id: 'asc' } },
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireMenu('/orders'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID order');
    const existing = await prisma.order.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }

    const { notes, estimatedDoneAt } = req.body;
    const updated = await prisma.order.update({
      where: { id },
      data: {
        ...(notes !== undefined ? { notes: String(notes).trim() } : {}),
        ...(estimatedDoneAt ? { estimatedDoneAt: new Date(estimatedDoneAt) } : {}),
      },
      include: {
        customer: true,
        items: { select: ORDER_ITEM_SUMMARY_SELECT, orderBy: { id: 'asc' } },
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/pay', requireMenu('/orders', '/debts'), async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const id = parsePositiveInt(req.params.id, 'ID order');
    const amount = parsePositiveInt(req.body.amount, 'Nominal pembayaran');
    const method = await resolvePaymentMethod(shopId, req.body.paymentMethod);

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, shopId },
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
        include: {
          customer: true,
          items: { select: ORDER_ITEM_SUMMARY_SELECT, orderBy: { id: 'asc' } },
          transactions: true,
        },
      });

      await tx.transaction.create({
        data: {
          shopId,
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
    const existing = await prisma.order.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }

    await prisma.$transaction([
      prisma.transaction.deleteMany({ where: { orderId: id, shopId: req.user!.shopId } }),
      prisma.order.delete({ where: { id } }),
    ]);

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/items/:itemId/photos', requireMenu('/orders', '/pos'), async (req, res, next) => {
  try {
    const orderId = parsePositiveInt(req.params.id, 'ID order');
    const itemId = parsePositiveInt(req.params.itemId, 'ID item');
    const existingOrder = await prisma.order.findFirst({
      where: { id: orderId, shopId: req.user!.shopId },
      select: { id: true },
    });
    if (!existingOrder) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }

    const item = await prisma.orderItem.findFirst({
      where: { id: itemId, orderId },
      select: { id: true, shoePhoto: true, photoCount: true },
    });
    if (!item) {
      res.status(404).json({ error: 'Item sepatu tidak ditemukan.' });
      return;
    }

    const photos = extractPhotoCandidates(item.shoePhoto, undefined, 'sepatu');
    if (item.photoCount !== photos.length) {
      await prisma.orderItem.update({
        where: { id: itemId },
        data: { photoCount: photos.length },
      });
    }

    res.json({ itemId, photoCount: photos.length, photos });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/items/:itemId/photo', requireMenu('/orders', '/pos'), async (req, res, next) => {
  try {
    const orderId = parsePositiveInt(req.params.id, 'ID order');
    const itemId = parsePositiveInt(req.params.itemId, 'ID item');
    const existingOrder = await prisma.order.findFirst({
      where: { id: orderId, shopId: req.user!.shopId },
      select: { id: true },
    });
    if (!existingOrder) {
      res.status(404).json({ error: 'Order tidak ditemukan.' });
      return;
    }

    const mode = req.body.mode === 'append' ? 'append' : 'replace';
    const existingItem =
      mode === 'append'
        ? await prisma.orderItem.findFirst({
            where: { id: itemId, orderId },
            select: { id: true, shoePhoto: true },
          })
        : await prisma.orderItem.findFirst({
            where: { id: itemId, orderId },
            select: { id: true },
          });
    if (!existingItem) {
      res.status(404).json({ error: 'Item sepatu tidak ditemukan.' });
      return;
    }

    const incoming = extractPhotoCandidates(req.body.shoePhoto, req.body.shoePhotos, 'sepatu');
    const combined =
      mode === 'append'
        ? [
            ...extractPhotoCandidates(
              'shoePhoto' in existingItem ? existingItem.shoePhoto : '',
              undefined,
              'sepatu'
            ),
            ...incoming,
          ]
        : incoming;

    const { shoePhoto, photoCount } = serializeValidPhotos(combined, 'sepatu');
    await prisma.orderItem.update({
      where: { id: itemId },
      data: { shoePhoto, photoCount },
    });

    res.json({ itemId, photoCount, photos: combined });
  } catch (err) {
    next(err);
  }
});

export default router;
