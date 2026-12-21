import { Router } from 'express';
import { prisma } from '../lib/prisma';
import {
  hashPassword,
  parseAllowedMenus,
  requireAdmin,
  serializeAllowedMenus,
} from '../lib/auth';
import { parsePositiveInt } from '../lib/utils';

const router = Router();

router.use(requireAdmin);

function formatUserRow(u: {
  id: number;
  shopId: number;
  username: string;
  name: string;
  role: string;
  isSuperAdmin: boolean;
  allowedMenus: string;
  isActive: boolean;
  createdAt: Date;
}) {
  const role: 'ADMIN' | 'CASHIER' = u.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
  return {
    id: u.id,
    shopId: u.shopId,
    username: u.username,
    name: u.name,
    role,
    isSuperAdmin: u.isSuperAdmin,
    allowedMenus: parseAllowedMenus(u.allowedMenus, role),
    isActive: u.isActive,
    createdAt: u.createdAt,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      where: { shopId: req.user!.shopId },
      select: {
        id: true,
        shopId: true,
        username: true,
        name: true,
        role: true,
        isSuperAdmin: true,
        allowedMenus: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { id: 'asc' },
    });
    res.json(users.map(formatUserRow));
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const username = String(req.body.username || '')
      .trim()
      .toLowerCase();
    const name = String(req.body.name || '').trim();
    const password = String(req.body.password || '');
    const role: 'ADMIN' | 'CASHIER' = req.body.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    const allowedMenus = serializeAllowedMenus(req.body.allowedMenus, role);

    if (!username || !/^[a-z0-9_.-]{3,30}$/.test(username)) {
      res.status(400).json({
        error: 'Username harus 3-30 karakter (huruf kecil, angka, titik, garis bawah, atau strip).',
      });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password minimal 6 karakter.' });
      return;
    }

    const exists = await prisma.user.findUnique({ where: { username } });
    if (exists) {
      res.status(400).json({ error: 'Username sudah dipakai.' });
      return;
    }

    const created = await prisma.user.create({
      data: {
        shopId: req.user!.shopId,
        username,
        name,
        role,
        isSuperAdmin: false,
        allowedMenus,
        passwordHash: hashPassword(password),
        isActive: true,
      },
      select: {
        id: true,
        shopId: true,
        username: true,
        name: true,
        role: true,
        isSuperAdmin: true,
        allowedMenus: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.status(201).json(formatUserRow(created));
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID user');
    const existing = await prisma.user.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const name = String(req.body.name || '').trim();
    const role: 'ADMIN' | 'CASHIER' = req.body.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
    const allowedMenus = serializeAllowedMenus(req.body.allowedMenus, role);
    const isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;
    const newPassword = req.body.password ? String(req.body.password) : '';

    if (!name) {
      res.status(400).json({ error: 'Nama wajib diisi.' });
      return;
    }
    if (id === req.user!.id && !isActive) {
      res.status(400).json({ error: 'Anda tidak bisa menonaktifkan akun Anda sendiri.' });
      return;
    }
    if (id === req.user!.id && role !== 'ADMIN') {
      res.status(400).json({ error: 'Anda tidak bisa menurunkan role akun Anda sendiri.' });
      return;
    }
    if (newPassword && newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        name,
        role,
        allowedMenus,
        isActive,
        ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
      },
      select: {
        id: true,
        shopId: true,
        username: true,
        name: true,
        role: true,
        isSuperAdmin: true,
        allowedMenus: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.json(formatUserRow(updated));
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID user');
    if (id === req.user!.id) {
      res.status(400).json({ error: 'Anda tidak bisa menghapus akun yang sedang digunakan.' });
      return;
    }
    const existing = await prisma.user.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }
    await prisma.user.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
