import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { hashPassword, requireAdmin } from '../lib/auth';
import { parsePositiveInt } from '../lib/utils';

const router = Router();

router.use(requireAdmin);

router.get('/', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { id: 'asc' },
    });
    res.json(users);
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
    const role = req.body.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';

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
        username,
        name,
        role,
        passwordHash: hashPassword(password),
        isActive: true,
      },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID user');
    const name = String(req.body.name || '').trim();
    const role = req.body.role === 'ADMIN' ? 'ADMIN' : 'CASHIER';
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
    if (newPassword && newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        name,
        role,
        isActive,
        ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}),
      },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.json(updated);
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
    await prisma.user.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
