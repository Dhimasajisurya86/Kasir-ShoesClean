import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAdmin } from '../lib/auth';
import { parsePositiveInt } from '../lib/utils';

const router = Router();

const VALID_GROUPS = [
  'SERVICE_CATEGORY',
  'SHOE_TYPE',
  'PAYMENT_METHOD',
  'INCOME_CATEGORY',
  'EXPENSE_CATEGORY',
];

function toCode(label: string): string {
  return (
    label
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || `OPT_${Date.now()}`
  );
}

router.get('/', async (req, res, next) => {
  try {
    const group = String(req.query.group || '').trim();
    const activeOnly = req.query.activeOnly === 'true';

    const items = await prisma.masterOption.findMany({
      where: {
        shopId: req.user!.shopId,
        ...(group ? { group } : {}),
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { id: 'asc' }],
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAdmin, async (req, res, next) => {
  try {
    const shopId = req.user!.shopId;
    const { group, code, label, sortOrder = 0 } = req.body;
    if (!VALID_GROUPS.includes(group)) {
      res.status(400).json({ error: 'Grup opsi tidak valid.' });
      return;
    }
    if (!label || !String(label).trim()) {
      res.status(400).json({ error: 'Label opsi wajib diisi.' });
      return;
    }

    const finalLabel = String(label).trim();
    const finalCode =
      code && String(code).trim()
        ? String(code).trim()
        : group === 'SERVICE_CATEGORY' || group === 'SHOE_TYPE'
        ? finalLabel
        : toCode(finalLabel);

    const existing = await prisma.masterOption.findUnique({
      where: { shopId_group_code: { shopId, group, code: finalCode } },
    });
    if (existing) {
      res.status(400).json({ error: 'Opsi dengan kode/nama tersebut sudah ada.' });
      return;
    }

    const created = await prisma.masterOption.create({
      data: {
        shopId,
        group,
        code: finalCode,
        label: finalLabel,
        sortOrder: Number(sortOrder) || 0,
        isActive: true,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID opsi');
    const existing = await prisma.masterOption.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Opsi tidak ditemukan.' });
      return;
    }

    const { label, isActive, sortOrder } = req.body;
    if (!label || !String(label).trim()) {
      res.status(400).json({ error: 'Label opsi wajib diisi.' });
      return;
    }
    const updated = await prisma.masterOption.update({
      where: { id },
      data: {
        label: String(label).trim(),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) || 0 } : {}),
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'ID opsi');
    const existing = await prisma.masterOption.findFirst({
      where: { id, shopId: req.user!.shopId },
    });
    if (!existing) {
      res.status(404).json({ error: 'Opsi tidak ditemukan.' });
      return;
    }
    await prisma.masterOption.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
