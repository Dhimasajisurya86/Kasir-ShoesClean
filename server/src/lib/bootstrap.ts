import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { hashPassword } from './auth';

export const DEFAULT_MASTER_OPTIONS = [
  { group: 'SERVICE_CATEGORY', code: 'Cuci', label: 'Cuci', sortOrder: 1 },
  { group: 'SERVICE_CATEGORY', code: 'Perawatan', label: 'Perawatan', sortOrder: 2 },
  { group: 'SERVICE_CATEGORY', code: 'Repaint', label: 'Repaint / Recolor', sortOrder: 3 },
  { group: 'SERVICE_CATEGORY', code: 'Reparasi', label: 'Reparasi / Reglue', sortOrder: 4 },

  { group: 'SHOE_TYPE', code: 'Sneakers', label: 'Sneakers', sortOrder: 1 },
  { group: 'SHOE_TYPE', code: 'Canvas', label: 'Canvas', sortOrder: 2 },
  { group: 'SHOE_TYPE', code: 'Suede', label: 'Suede', sortOrder: 3 },
  { group: 'SHOE_TYPE', code: 'Leather', label: 'Kulit / Leather', sortOrder: 4 },
  { group: 'SHOE_TYPE', code: 'Running', label: 'Running / Mesh', sortOrder: 5 },
  { group: 'SHOE_TYPE', code: 'Lainnya', label: 'Lainnya', sortOrder: 6 },

  { group: 'PAYMENT_METHOD', code: 'CASH', label: 'Tunai (Cash)', sortOrder: 1 },
  { group: 'PAYMENT_METHOD', code: 'QRIS', label: 'QRIS', sortOrder: 2 },
  { group: 'PAYMENT_METHOD', code: 'TRANSFER', label: 'Transfer Bank', sortOrder: 3 },

  { group: 'INCOME_CATEGORY', code: 'ORDER_PAYMENT', label: 'Pembayaran Order', sortOrder: 1 },
  { group: 'INCOME_CATEGORY', code: 'OTHER_INCOME', label: 'Pemasukan Lainnya', sortOrder: 2 },

  { group: 'EXPENSE_CATEGORY', code: 'SUPPLIES', label: 'Sabun / Bahan Cuci', sortOrder: 1 },
  { group: 'EXPENSE_CATEGORY', code: 'UTILITIES', label: 'Listrik / Air / Kuota', sortOrder: 2 },
  { group: 'EXPENSE_CATEGORY', code: 'SALARY', label: 'Gaji / Upah Karyawan', sortOrder: 3 },
  { group: 'EXPENSE_CATEGORY', code: 'RENT', label: 'Sewa Tempat', sortOrder: 4 },
  { group: 'EXPENSE_CATEGORY', code: 'MARKETING', label: 'Promosi / Iklan', sortOrder: 5 },
  { group: 'EXPENSE_CATEGORY', code: 'OTHER_EXPENSE', label: 'Pengeluaran Lainnya', sortOrder: 6 },
];

export const DEFAULT_SERVICES = [
  {
    name: 'Fast Clean',
    category: 'Cuci',
    price: 25000,
    estimatedDays: 1,
    description: 'Cuci cepat bagian upper & midsole',
    isActive: true,
  },
  {
    name: 'Deep Clean',
    category: 'Cuci',
    price: 40000,
    estimatedDays: 2,
    description: 'Cuci menyeluruh luar, dalam, tali & insole',
    isActive: true,
  },
  {
    name: 'Deep Clean Suede / Leather',
    category: 'Cuci',
    price: 55000,
    estimatedDays: 3,
    description: 'Perawatan khusus bahan suede, nubuck, dan kulit asli',
    isActive: true,
  },
  {
    name: 'Unyellowing Midsole',
    category: 'Perawatan',
    price: 60000,
    estimatedDays: 3,
    description: 'Menghilangkan noda kuning pada midsole karet',
    isActive: true,
  },
  {
    name: 'Repaint / Recolor',
    category: 'Repaint',
    price: 120000,
    estimatedDays: 5,
    description: 'Cat ulang warna sepatu yang pudar agar tampak baru',
    isActive: true,
  },
];

export async function seedShopDefaults(
  db: Prisma.TransactionClient | typeof prisma,
  shopId: number
) {
  const optCount = await db.masterOption.count({ where: { shopId } });
  if (optCount === 0) {
    await db.masterOption.createMany({
      data: DEFAULT_MASTER_OPTIONS.map((opt) => ({
        shopId,
        ...opt,
      })),
    });
  }

  const serviceCount = await db.service.count({ where: { shopId } });
  if (serviceCount === 0) {
    await db.service.createMany({
      data: DEFAULT_SERVICES.map((svc) => ({
        shopId,
        ...svc,
      })),
    });
  }
}

export async function ensureInitialData() {
  let primaryShop = await prisma.shopSetting.findFirst({
    orderBy: { id: 'asc' },
  });

  if (!primaryShop) {
    primaryShop = await prisma.shopSetting.create({
      data: {
        shopName: 'SWARI',
        tagline: 'Laundry Management System',
        logoEmoji: '',
        address: '',
        phone: '',
        footerNote: 'Terima kasih telah mempercayakan sepatu Anda kepada kami!',
        receiptSubtitle: 'Contoh : Stay Fresh & Clean',
        defaultDpPercent: 50,
        planStatus: 'LIFETIME',
        trialEndsAt: null,
      },
    });
  } else {
    const migrationUpdates: Prisma.ShopSettingUpdateInput = {};

    if (['KickVibes Laundry', 'CUCIVA', 'Kasir Cuci Sepatu', 'Toko Cuci Sepatu'].includes(primaryShop.shopName)) {
      migrationUpdates.shopName = 'SWARI';
    }

    if (primaryShop.id === 1 && primaryShop.planStatus === 'TRIAL' && !primaryShop.trialEndsAt) {
      // Upgrade migrated existing primary shop to LIFETIME automatically
      migrationUpdates.planStatus = 'LIFETIME';
      migrationUpdates.trialEndsAt = null;
    }

    if (Object.keys(migrationUpdates).length > 0) {
      primaryShop = await prisma.shopSetting.update({
        where: { id: primaryShop.id },
        data: migrationUpdates,
      });
    }
  }

  await prisma.shopSetting.updateMany({
    where: { tagline: { in: ['Kasir & Buku Kas', 'Kasir & Buku Kas UMKM'] } },
    data: { tagline: 'Laundry Management System' },
  });

  await seedShopDefaults(prisma, primaryShop.id);

  const userCount = await prisma.user.count();
  if (userCount === 0) {
    const defaultUsername = (process.env.ADMIN_DEFAULT_USER || 'admin').trim().toLowerCase();
    const defaultPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'admin123';
    await prisma.user.create({
      data: {
        shopId: primaryShop.id,
        username: defaultUsername,
        name: 'Owner / Admin',
        role: 'ADMIN',
        isSuperAdmin: true,
        allowedMenus: '*',
        passwordHash: hashPassword(defaultPassword),
        isActive: true,
      },
    });
  } else {
    // Ensure primary shop has at least one Superadmin (upgrade existing admin user on migration)
    const superAdminExists = await prisma.user.count({ where: { isSuperAdmin: true } });
    if (superAdminExists === 0) {
      const firstAdmin = await prisma.user.findFirst({
        where: { shopId: primaryShop.id, role: 'ADMIN' },
        orderBy: { id: 'asc' },
      });
      if (firstAdmin) {
        await prisma.user.update({
          where: { id: firstAdmin.id },
          data: { isSuperAdmin: true },
        });
      }
    }
  }
}
