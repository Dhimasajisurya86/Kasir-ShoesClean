import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from './prisma';

export const ALL_MENU_PATHS = [
  '/',
  '/pos',
  '/orders',
  '/cashbook',
  '/debts',
  '/services',
  '/promos',
  '/customers',
  '/settings',
] as const;

export interface AuthUser {
  id: number;
  shopId: number;
  username: string;
  name: string;
  role: 'ADMIN' | 'CASHIER';
  isSuperAdmin: boolean;
  allowedMenus: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function getSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  return 'local-dev-secret-change-in-production-env';
}

export function parseAllowedMenus(
  raw: string | string[] | null | undefined,
  role: 'ADMIN' | 'CASHIER'
): string[] {
  if (role === 'ADMIN') return ['*'];
  const list = Array.isArray(raw)
    ? raw
    : String(raw || '')
        .split(',')
        .map((s) => s.trim());
  const valid = Array.from(
    new Set(
      list.filter((s) => s === '*' || (ALL_MENU_PATHS as readonly string[]).includes(s))
    )
  );
  return valid.length > 0 ? valid : ['/pos', '/orders'];
}

export function serializeAllowedMenus(
  raw: string | string[] | null | undefined,
  role: 'ADMIN' | 'CASHIER'
): string {
  if (role === 'ADMIN') return '*';
  return parseAllowedMenus(raw, role).join(',');
}

export function hasMenuAccess(user: AuthUser | undefined, ...paths: string[]): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.allowedMenus.includes('*')) return true;
  return paths.some((p) => user.allowedMenus.includes(p));
}

export function requireMenu(...paths: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!hasMenuAccess(req.user, ...paths)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur ini.' });
      return;
    }
    next();
  };
}

export function checkShopAccess(
  shop: { planStatus: string; trialEndsAt: Date | null },
  isSuperAdmin: boolean
): { allowed: boolean; error?: string; code?: string } {
  if (isSuperAdmin) return { allowed: true };
  if (shop.planStatus === 'SUSPENDED') {
    return {
      allowed: false,
      code: 'SHOP_SUSPENDED',
      error: 'Toko Anda sedang dinonaktifkan. Hubungi pemilik aplikasi untuk mengaktifkan kembali.',
    };
  }
  return { allowed: true };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface TokenPayload {
  id: number;
  shopId: number;
  username: string;
  name: string;
  role: 'ADMIN' | 'CASHIER';
  exp: number;
}

export function signToken(
  user: Pick<AuthUser, 'id' | 'shopId' | 'username' | 'name' | 'role'>
): string {
  const payload: TokenPayload = {
    id: user.id,
    shopId: user.shopId,
    username: user.username,
    name: user.name,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const data = `${headerB64}.${payloadB64}`;
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sig] = parts;
  const data = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }

    const decoded = verifyToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'Sesi login sudah berakhir atau tidak valid. Silakan login ulang.' });
      return;
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        shopId: true,
        username: true,
        name: true,
        role: true,
        isSuperAdmin: true,
        allowedMenus: true,
        isActive: true,
        shop: {
          select: {
            planStatus: true,
            trialEndsAt: true,
            subscriptionEndsAt: true,
          },
        },
      },
    });

    if (!dbUser || !dbUser.isActive) {
      res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
      return;
    }

    const shopCheck = checkShopAccess(dbUser.shop, dbUser.isSuperAdmin);
    if (!shopCheck.allowed) {
      res.status(403).json({ error: shopCheck.error, code: shopCheck.code });
      return;
    }

    const role: 'ADMIN' | 'CASHIER' = dbUser.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    req.user = {
      id: dbUser.id,
      shopId: dbUser.shopId,
      username: dbUser.username,
      name: dbUser.name,
      role,
      isSuperAdmin: dbUser.isSuperAdmin,
      allowedMenus: parseAllowedMenus(dbUser.allowedMenus, role),
    };

    const expiresAt =
      dbUser.shop.planStatus === 'TRIAL'
        ? dbUser.shop.trialEndsAt
        : dbUser.shop.planStatus === 'ACTIVE'
          ? dbUser.shop.subscriptionEndsAt
          : null;
    const graceEndsAt = expiresAt
      ? expiresAt.getTime() + 7 * 24 * 60 * 60 * 1000
      : null;
    const readOnly =
      !dbUser.isSuperAdmin &&
      dbUser.shop.planStatus !== 'LIFETIME' &&
      graceEndsAt !== null &&
      Date.now() > graceEndsAt;
    const isWriteRequest = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    const isBillingRequest = req.originalUrl.split('?')[0].startsWith('/api/billing');

    if (readOnly && isWriteRequest && !isBillingRequest) {
      res.status(403).json({
        error: 'Masa tenggang paket berakhir. Perpanjang langganan untuk mengubah data.',
        code: 'SUBSCRIPTION_READ_ONLY',
      });
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'ADMIN') {
    res.status(403).json({ error: 'Akses khusus Admin toko.' });
    return;
  }
  next();
}

export function requireSuperAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || !req.user.isSuperAdmin) {
    res.status(403).json({ error: 'Akses khusus Superadmin pemilik aplikasi.' });
    return;
  }
  next();
}
