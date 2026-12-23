import { Router } from 'express';
import { prisma } from '../lib/prisma';
import {
  checkShopAccess,
  hashPassword,
  parseAllowedMenus,
  requireAuth,
  signToken,
  verifyPassword,
} from '../lib/auth';
import { seedShopDefaults } from '../lib/bootstrap';

const router = Router();

const TRIAL_DAYS = 14;

// Simple in-memory rate limiters per IP
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const registerAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLimit(map: Map<string, { count: number; resetAt: number }>, ip: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = map.get(ip);
  if (!entry || entry.resetAt < now) {
    map.set(ip, { count: 0, resetAt: now + windowMs });
    return true;
  }
  return entry.count < max;
}

function recordAttempt(map: Map<string, { count: number; resetAt: number }>, ip: string, windowMs: number) {
  const now = Date.now();
  const entry = map.get(ip);
  if (!entry || entry.resetAt < now) {
    map.set(ip, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function formatShopSummary(shop: {
  id: number;
  shopName: string;
  planStatus: string;
  trialEndsAt: Date | null;
  subscriptionEndsAt: Date | null;
}) {
  const expiresAt = shop.planStatus === 'TRIAL' ? shop.trialEndsAt : shop.subscriptionEndsAt;
  const daysLeft = expiresAt
    ? Math.ceil((expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000))
    : null;
  const graceEndsAt = expiresAt ? expiresAt.getTime() + 7 * 24 * 60 * 60 * 1000 : null;
  const graceDaysLeft =
    expiresAt && Date.now() > expiresAt.getTime() && graceEndsAt !== null
      ? Math.max(0, Math.ceil((graceEndsAt - Date.now()) / 86_400_000))
      : null;
  return {
    id: shop.id,
    shopName: shop.shopName,
    planStatus: shop.planStatus,
    trialEndsAt: shop.trialEndsAt,
    subscriptionEndsAt: shop.subscriptionEndsAt,
    daysLeft,
    graceDaysLeft,
    readOnly:
      shop.planStatus !== 'LIFETIME' && graceEndsAt !== null && Date.now() > graceEndsAt,
  };
}

// Minimal public branding for login screen
router.get('/branding', async (_req, res, next) => {
  try {
    const setting = await prisma.shopSetting.findFirst({
      orderBy: { id: 'asc' },
      select: {
        shopName: true,
        tagline: true,
        logoEmoji: true,
        receiptLogoUrl: true,
      },
    });
    res.json(
      setting || {
        shopName: 'Kasir Cuci Sepatu',
        tagline: 'Laundry Management System',
        logoEmoji: '',
        receiptLogoUrl: '',
      }
    );
  } catch (err) {
    next(err);
  }
});

router.post('/register-trial', async (req, res, next) => {
  try {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const hourMs = 60 * 60 * 1000;
    if (!checkLimit(registerAttempts, ip, 6, hourMs)) {
      res.status(429).json({
        error: 'Terlalu banyak pendaftaran dari perangkat ini. Coba lagi dalam 1 jam.',
      });
      return;
    }

    const shopName = String(req.body.shopName || '').trim();
    const ownerName = String(req.body.ownerName || '').trim();
    const phone = String(req.body.phone || '').trim();
    const username = String(req.body.username || '')
      .trim()
      .toLowerCase();
    const password = String(req.body.password || '');

    if (!shopName || shopName.length < 2) {
      res.status(400).json({ error: 'Nama usaha / toko wajib diisi (minimal 2 karakter).' });
      return;
    }
    if (!ownerName) {
      res.status(400).json({ error: 'Nama pemilik wajib diisi.' });
      return;
    }
    if (!username || !/^[a-z0-9_.-]{3,30}$/.test(username)) {
      res.status(400).json({
        error: 'Username harus 3-30 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
      });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const existingUser = await prisma.user.findUnique({ where: { username } });
    if (existingUser) {
      res.status(400).json({ error: 'Username sudah digunakan. Pilih username lain.' });
      return;
    }

    recordAttempt(registerAttempts, ip, hourMs);

    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

    const result = await prisma.$transaction(async (tx) => {
      const shop = await tx.shopSetting.create({
        data: {
          shopName,
          tagline: 'Laundry Management System',
          phone,
          planStatus: 'TRIAL',
          trialEndsAt,
        },
      });

      const user = await tx.user.create({
        data: {
          shopId: shop.id,
          username,
          name: ownerName,
          role: 'ADMIN',
          isSuperAdmin: false,
          allowedMenus: '*',
          passwordHash: hashPassword(password),
          isActive: true,
        },
      });

      await seedShopDefaults(tx, shop.id);

      return { shop, user };
    });

    const authUser = {
      id: result.user.id,
      shopId: result.shop.id,
      username: result.user.username,
      name: result.user.name,
      role: 'ADMIN' as const,
      isSuperAdmin: false,
      allowedMenus: ['*'],
    };

    const token = signToken(authUser);
    res.status(201).json({
      token,
      user: authUser,
      shopSummary: formatShopSummary(result.shop),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const windowMs = 15 * 60 * 1000;
    if (!checkLimit(loginAttempts, ip, 10, windowMs)) {
      res.status(429).json({
        error: 'Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.',
      });
      return;
    }

    const username = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!username || !password) {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { username },
      include: {
        shop: {
          select: {
            id: true,
            shopName: true,
            planStatus: true,
            trialEndsAt: true,
            subscriptionEndsAt: true,
          },
        },
      },
    });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordAttempt(loginAttempts, ip, windowMs);
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Akun Anda dinonaktifkan. Hubungi Admin toko.' });
      return;
    }

    const shopCheck = checkShopAccess(user.shop, user.isSuperAdmin);
    if (!shopCheck.allowed) {
      res.status(403).json({ error: shopCheck.error, code: shopCheck.code });
      return;
    }

    loginAttempts.delete(ip);
    const role: 'ADMIN' | 'CASHIER' = user.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    const authUser = {
      id: user.id,
      shopId: user.shopId,
      username: user.username,
      name: user.name,
      role,
      isSuperAdmin: user.isSuperAdmin,
      allowedMenus: parseAllowedMenus(user.allowedMenus, role),
    };
    const token = signToken(authUser);
    res.json({
      token,
      user: authUser,
      shopSummary: formatShopSummary(user.shop),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const [activeOrderCount, unpaidOrderCount, serviceCount, customerCount, shop] =
      await Promise.all([
        prisma.order.count({
          where: { shopId, status: { in: ['QUEUE', 'WASHING', 'DRYING', 'READY'] } },
        }),
        prisma.order.count({
          where: {
            shopId,
            status: { not: 'CANCELLED' },
            paymentStatus: { in: ['UNPAID', 'DP'] },
          },
        }),
        prisma.service.count({ where: { shopId, isActive: true } }),
        prisma.customer.count({ where: { shopId } }),
        prisma.shopSetting.findUnique({
          where: { id: shopId },
          select: {
            id: true,
            shopName: true,
            planStatus: true,
            trialEndsAt: true,
            subscriptionEndsAt: true,
          },
        }),
      ]);

    res.json({
      user: req.user,
      shopSummary: shop ? formatShopSummary(shop) : null,
      stats: {
        activeOrderCount,
        unpaidOrderCount,
        serviceCount,
        customerCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Password lama dan password baru wajib diisi.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Password lama tidak sesuai.' });
      return;
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(newPassword) },
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
