import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAdmin, requireSuperAdmin } from '../lib/auth';
import { parsePositiveInt } from '../lib/utils';

const router = Router();
const GRACE_PERIOD_DAYS = 7;
const MAX_IMAGE_DATA_LENGTH = 3_000_000;

const BILLING_PLANS = {
  MONTHLY: { label: 'Bulanan', months: 1, amount: 100_000 },
  YEARLY: { label: 'Tahunan', months: 12, amount: 1_000_000 },
} as const;

async function getOrCreatePaymentConfig() {
  return prisma.paymentConfig.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
}

function addMonths(date: Date, months: number) {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function isImageData(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_IMAGE_DATA_LENGTH &&
    /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(value)
  );
}

router.get('/', requireAdmin, async (req, res, next) => {
  try {
    const [shop, config, requests] = await Promise.all([
      prisma.shopSetting.findUnique({
        where: { id: req.user!.shopId },
        select: {
          id: true,
          shopName: true,
          planStatus: true,
          trialEndsAt: true,
          subscriptionEndsAt: true,
        },
      }),
      getOrCreatePaymentConfig(),
      prisma.paymentRequest.findMany({
        where: { shopId: req.user!.shopId },
        select: {
          id: true,
          shopId: true,
          planCode: true,
          planMonths: true,
          amount: true,
          paymentMethod: true,
          transferReference: true,
          status: true,
          reviewNote: true,
          reviewedById: true,
          reviewedAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    if (!shop) {
      res.status(404).json({ error: 'Toko tidak ditemukan.' });
      return;
    }

    const now = Date.now();
    const expiresAt = shop.planStatus === 'TRIAL' ? shop.trialEndsAt : shop.subscriptionEndsAt;
    const graceEndsAt = expiresAt ? expiresAt.getTime() + GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000 : null;
    const daysLeft = expiresAt ? Math.ceil((expiresAt.getTime() - now) / 86_400_000) : null;
    const graceDaysLeft =
      expiresAt && now > expiresAt.getTime() && graceEndsAt !== null
        ? Math.max(0, Math.ceil((graceEndsAt - now) / 86_400_000))
        : null;
    const readOnly = graceEndsAt !== null && now > graceEndsAt && shop.planStatus !== 'LIFETIME';

    res.json({
      shop: {
        ...shop,
        expiresAt,
        daysLeft,
        graceDaysLeft,
        readOnly,
      },
      config: {
        bankName: config.bankName,
        accountName: config.accountName,
        accountNumber: config.accountNumber,
        qrisImageData: config.qrisImageData,
      },
      plans: BILLING_PLANS,
      requests,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/requests', requireAdmin, async (req, res, next) => {
  try {
    const planCode = String(req.body.planCode || '').toUpperCase() as keyof typeof BILLING_PLANS;
    const plan = BILLING_PLANS[planCode];
    const paymentMethod = String(req.body.paymentMethod || '').toUpperCase();
    const proofImageData = req.body.proofImageData;
    const transferReference = String(req.body.transferReference || '').trim().slice(0, 120);

    if (!plan) {
      res.status(400).json({ error: 'Paket berlangganan tidak valid.' });
      return;
    }
    if (!['BANK_TRANSFER', 'QRIS'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
      return;
    }
    if (!isImageData(proofImageData)) {
      res.status(400).json({ error: 'Unggah bukti pembayaran berupa PNG, JPG, atau WebP (maksimal 2 MB).' });
      return;
    }

    const config = await getOrCreatePaymentConfig();
    const methodConfigured =
      paymentMethod === 'BANK_TRANSFER'
        ? Boolean(config.bankName && config.accountName && config.accountNumber)
        : Boolean(config.qrisImageData);
    if (!methodConfigured) {
      res.status(400).json({ error: 'Metode pembayaran ini belum disiapkan pemilik aplikasi.' });
      return;
    }

    const pending = await prisma.paymentRequest.findFirst({
      where: { shopId: req.user!.shopId, status: 'PENDING' },
      select: { id: true },
    });
    if (pending) {
      res.status(409).json({ error: 'Masih ada pembayaran yang menunggu verifikasi.' });
      return;
    }

    const paymentRequest = await prisma.paymentRequest.create({
      data: {
        shopId: req.user!.shopId,
        planCode,
        planMonths: plan.months,
        amount: plan.amount,
        paymentMethod,
        transferReference,
        proofImageData,
      },
    });

    res.status(201).json(paymentRequest);
  } catch (err) {
    next(err);
  }
});

router.get('/admin/config', requireSuperAdmin, async (_req, res, next) => {
  try {
    const config = await getOrCreatePaymentConfig();
    res.json(config);
  } catch (err) {
    next(err);
  }
});

router.put('/admin/config', requireSuperAdmin, async (req, res, next) => {
  try {
    const bankName = String(req.body.bankName || '').trim().slice(0, 80);
    const accountName = String(req.body.accountName || '').trim().slice(0, 120);
    const accountNumber = String(req.body.accountNumber || '').trim().slice(0, 60);
    const qrisImageData = req.body.qrisImageData ?? '';

    if (qrisImageData !== '' && !isImageData(qrisImageData)) {
      res.status(400).json({ error: 'QRIS harus berupa PNG, JPG, atau WebP dengan ukuran maksimal 2 MB.' });
      return;
    }

    const config = await prisma.paymentConfig.upsert({
      where: { id: 1 },
      create: { id: 1, bankName, accountName, accountNumber, qrisImageData },
      update: { bankName, accountName, accountNumber, qrisImageData },
    });
    res.json(config);
  } catch (err) {
    next(err);
  }
});

router.get('/admin/requests', requireSuperAdmin, async (_req, res, next) => {
  try {
    const requests = await prisma.paymentRequest.findMany({
      include: {
        shop: {
          select: { id: true, shopName: true, phone: true, planStatus: true, subscriptionEndsAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(requests);
  } catch (err) {
    next(err);
  }
});

router.patch('/admin/requests/:id', requireSuperAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID pembayaran');
    const decision = String(req.body.decision || '').toUpperCase();
    const reviewNote = String(req.body.reviewNote || '').trim().slice(0, 500);

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'Keputusan pembayaran tidak valid.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const paymentRequest = await tx.paymentRequest.findUnique({
        where: { id },
        include: { shop: true },
      });
      if (!paymentRequest) throw new Error('Permintaan pembayaran tidak ditemukan.');
      if (paymentRequest.status !== 'PENDING') throw new Error('Pembayaran ini sudah ditinjau.');

      const reviewedAt = new Date();
      const updatedRequest = await tx.paymentRequest.update({
        where: { id },
        data: {
          status: decision,
          reviewNote,
          reviewedById: req.user!.id,
          reviewedAt,
        },
      });

      if (decision === 'APPROVED') {
        const now = new Date();
        const currentPaidUntil = paymentRequest.shop.subscriptionEndsAt;
        const currentTrialUntil =
          paymentRequest.shop.planStatus === 'TRIAL' ? paymentRequest.shop.trialEndsAt : null;
        const startAt = [now, currentPaidUntil, currentTrialUntil]
          .filter((date): date is Date => date !== null)
          .reduce((latest, date) => (date > latest ? date : latest), now);
        const subscriptionEndsAt = addMonths(startAt, paymentRequest.planMonths);

        await tx.shopSetting.update({
          where: { id: paymentRequest.shopId },
          data: { planStatus: 'ACTIVE', trialEndsAt: null, subscriptionEndsAt },
        });
      }

      return updatedRequest;
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
