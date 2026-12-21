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
      tagline: String(tagline ?? 'Kasir & Buku Kas').trim(),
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

router.post('/demo-data', requireAdmin, async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const existingOrders = await prisma.order.count({ where: { shopId } });
    if (existingOrders > 0) {
      res.status(400).json({ error: 'Data transaksi sudah ada. Kosongkan dulu jika ingin memuat ulang demo.' });
      return;
    }

    const services = await prisma.service.findMany({ where: { shopId, isActive: true } });
    if (services.length === 0) {
      res.status(400).json({ error: 'Tambahkan minimal 1 layanan terlebih dahulu.' });
      return;
    }

    const s1 = services[0];
    const s2 = services[1] || services[0];
    const s3 = services[2] || services[0];

    const andi = await prisma.customer.create({
      data: { shopId, name: 'Andi Pratama', phone: '081298765432', notes: 'Pelanggan tetap' },
    });
    const siti = await prisma.customer.create({
      data: { shopId, name: 'Siti Rahma', phone: '085612345678', notes: '' },
    });
    const budi = await prisma.customer.create({
      data: { shopId, name: 'Budi Santoso', phone: '081355554444', notes: 'Sepatu lari' },
    });

    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

    const o1 = await prisma.order.create({
      data: {
        shopId,
        orderCode: `DEMO-${shopId}-001`,
        customerId: andi.id,
        status: 'COMPLETED',
        paymentStatus: 'PAID',
        paymentMethod: 'QRIS',
        subtotal: s2.price * 2,
        discount: 0,
        totalAmount: s2.price * 2,
        paidAmount: s2.price * 2,
        estimatedDoneAt: now,
        notes: 'Contoh order lunas',
        createdAt: twoDaysAgo,
        items: {
          create: [
            {
              serviceId: s2.id,
              serviceName: s2.name,
              shoeBrand: 'Nike Air Force 1',
              shoeType: 'Sneakers',
              shoeColor: 'Putih',
              conditionNotes: 'Midsole menguning',
              qty: 2,
              originalPrice: s2.price,
              price: s2.price,
              subtotal: s2.price * 2,
            },
          ],
        },
      },
    });

    const dpAmt = Math.round(s3.price * 0.5);
    const o2 = await prisma.order.create({
      data: {
        shopId,
        orderCode: `DEMO-${shopId}-002`,
        customerId: siti.id,
        status: 'READY',
        paymentStatus: 'DP',
        paymentMethod: 'CASH',
        subtotal: s3.price,
        discount: 0,
        totalAmount: s3.price,
        paidAmount: dpAmt,
        estimatedDoneAt: now,
        notes: 'Contoh order DP siap diambil',
        createdAt: yesterday,
        items: {
          create: [
            {
              serviceId: s3.id,
              serviceName: s3.name,
              shoeBrand: 'New Balance 574',
              shoeType: 'Suede',
              shoeColor: 'Abu-abu',
              conditionNotes: 'Noda lumpur',
              qty: 1,
              originalPrice: s3.price,
              price: s3.price,
              subtotal: s3.price,
            },
          ],
        },
      },
    });

    await prisma.order.create({
      data: {
        shopId,
        orderCode: `DEMO-${shopId}-003`,
        customerId: budi.id,
        status: 'WASHING',
        paymentStatus: 'UNPAID',
        paymentMethod: 'CASH',
        subtotal: s1.price,
        discount: 0,
        totalAmount: s1.price,
        paidAmount: 0,
        estimatedDoneAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        notes: 'Bayar saat ambil',
        createdAt: now,
        items: {
          create: [
            {
              serviceId: s1.id,
              serviceName: s1.name,
              shoeBrand: 'Adidas Ultraboost',
              shoeType: 'Running',
              shoeColor: 'Hitam',
              conditionNotes: 'Tali kotor',
              qty: 1,
              originalPrice: s1.price,
              price: s1.price,
              subtotal: s1.price,
            },
          ],
        },
      },
    });

    await prisma.transaction.createMany({
      data: [
        {
          shopId,
          type: 'INCOME',
          category: 'ORDER_PAYMENT',
          amount: s2.price * 2,
          paymentMethod: 'QRIS',
          description: `Pelunasan Order ${o1.orderCode} - ${andi.name}`,
          orderId: o1.id,
          transactionDate: twoDaysAgo,
        },
        {
          shopId,
          type: 'INCOME',
          category: 'ORDER_PAYMENT',
          amount: dpAmt,
          paymentMethod: 'CASH',
          description: `DP Order ${o2.orderCode} - ${siti.name}`,
          orderId: o2.id,
          transactionDate: yesterday,
        },
        {
          shopId,
          type: 'EXPENSE',
          category: 'SUPPLIES',
          amount: 65000,
          paymentMethod: 'CASH',
          description: 'Beli sabun cleaner 1L + sikat',
          transactionDate: yesterday,
        },
      ],
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-transactions', requireAdmin, async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    await prisma.$transaction([
      prisma.transaction.deleteMany({ where: { shopId } }),
      prisma.order.deleteMany({ where: { shopId } }),
      prisma.customer.deleteMany({ where: { shopId } }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
