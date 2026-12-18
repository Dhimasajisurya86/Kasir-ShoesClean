import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { hashPassword, parseAllowedMenus, requireAuth, signToken, verifyPassword } from '../lib/auth';

const router = Router();

// Simple in-memory login rate limiter per IP
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 0, resetAt: now + WINDOW_MS });
    return true;
  }
  return entry.count < MAX_ATTEMPTS;
}

function recordFailedAttempt(ip: string) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(ip: string) {
  loginAttempts.delete(ip);
}

// Minimal public branding for login screen (no sensitive business data)
router.get('/branding', async (_req, res, next) => {
  try {
    const setting = await prisma.shopSetting.findUnique({
      where: { id: 1 },
      select: {
        shopName: true,
        tagline: true,
        logoEmoji: true,
        receiptLogoUrl: true,
      },
    });
    res.json(
      setting || {
        shopName: 'KickVibe Laundry',
        tagline: 'Kasir & Buku Kas',
        logoEmoji: '',
        receiptLogoUrl: '',
      }
    );
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip)) {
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

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: 'Akun Anda dinonaktifkan. Hubungi Admin.' });
      return;
    }

    clearAttempts(ip);
    const role: 'ADMIN' | 'CASHIER' = user.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    const authUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      role,
      allowedMenus: parseAllowedMenus(user.allowedMenus, role),
    };
    const token = signToken(authUser);
    res.json({ token, user: authUser });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [activeOrderCount, unpaidOrderCount, serviceCount, customerCount] = await Promise.all([
      prisma.order.count({
        where: { status: { in: ['QUEUE', 'WASHING', 'DRYING', 'READY'] } },
      }),
      prisma.order.count({
        where: {
          status: { not: 'CANCELLED' },
          paymentStatus: { in: ['UNPAID', 'DP'] },
        },
      }),
      prisma.service.count({ where: { isActive: true } }),
      prisma.customer.count(),
    ]);

    res.json({
      user: req.user,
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
