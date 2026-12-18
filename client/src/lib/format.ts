import type {
  AuthUser,
  MasterOption,
  MasterOptionGroup,
  Order,
  OrderStatus,
  PaymentStatus,
  ShopSetting,
} from '../types';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    color: 'default' | 'info' | 'warning' | 'success' | 'error';
    next?: OrderStatus;
    nextLabel?: string;
  }
> = {
  QUEUE: { label: 'Antrean', color: 'default', next: 'WASHING', nextLabel: 'Mulai Cuci' },
  WASHING: { label: 'Dicuci', color: 'info', next: 'DRYING', nextLabel: 'Pengeringan' },
  DRYING: { label: 'Pengeringan', color: 'warning', next: 'READY', nextLabel: 'Siap Diambil' },
  READY: { label: 'Siap Diambil', color: 'success', next: 'COMPLETED', nextLabel: 'Selesai / Diambil' },
  COMPLETED: { label: 'Selesai', color: 'success' },
  CANCELLED: { label: 'Dibatalkan', color: 'error' },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; color: 'error' | 'warning' | 'success' }
> = {
  UNPAID: { label: 'Belum Bayar', color: 'error' },
  DP: { label: 'DP / Sebagian', color: 'warning' },
  PAID: { label: 'Lunas', color: 'success' },
};

export function getMasterOptionsByGroup(
  options: MasterOption[],
  group: MasterOptionGroup,
  activeOnly = true
): MasterOption[] {
  return options.filter((o) => o.group === group && (!activeOnly || o.isActive));
}

export function getOptionLabel(
  options: MasterOption[],
  group: MasterOptionGroup,
  code: string
): string {
  return options.find((o) => o.group === group && o.code === code)?.label || code;
}

export function getTransactionCategoryLabel(options: MasterOption[], code: string): string {
  return (
    options.find(
      (o) => (o.group === 'INCOME_CATEGORY' || o.group === 'EXPENSE_CATEGORY') && o.code === code
    )?.label || code
  );
}

export function formatWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return `62${digits}`;
}

export function hasMenuAccess(user: AuthUser | null | undefined, path: string): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.allowedMenus?.includes('*')) return true;
  return Boolean(user.allowedMenus?.includes(path));
}

export function getDefaultHomePath(user: AuthUser | null | undefined): string {
  if (!user) return '/';
  if (user.role === 'ADMIN' || user.allowedMenus?.includes('*') || user.allowedMenus?.includes('/')) {
    return '/';
  }
  return user.allowedMenus?.[0] || '/pos';
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (_, key) => vars[key] ?? '');
}

export function calculatePromoCut(
  baseAmount: number,
  discountType: 'PERCENT' | 'FIXED',
  discountValue: number,
  maxDiscount = 0
): number {
  if (baseAmount <= 0 || discountValue <= 0) return 0;
  let cut = 0;
  if (discountType === 'PERCENT') {
    cut = Math.round((baseAmount * Math.min(100, discountValue)) / 100);
    if (maxDiscount > 0) cut = Math.min(cut, maxDiscount);
  } else {
    cut = discountValue;
  }
  return Math.min(baseAmount, Math.max(0, cut));
}

export function buildWhatsAppOrderLink(
  order: Order,
  shop?: ShopSetting | null,
  mode: 'receipt' | 'ready' | 'debt' = 'receipt'
): string {
  const waPhone = formatWhatsAppPhone(order.customer.phone);
  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const itemLines = order.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.serviceName}${item.shoeBrand ? ` (${item.shoeBrand})` : ''} x${item.qty} = ${formatRupiah(item.subtotal)}${item.promoName ? ` [${item.promoName}]` : ''}`
    )
    .join('\n');

  const discountLabel = order.promoName ? `Diskon (${order.promoName})` : 'Diskon';

  const vars: Record<string, string> = {
    toko: shop?.shopName || '',
    nota: order.orderCode,
    nama: order.customer.name,
    hp: order.customer.phone,
    tanggal: formatDateTime(order.createdAt),
    estimasi: formatDate(order.estimatedDoneAt),
    detail: itemLines,
    diskon_baris: order.discount > 0 ? `${discountLabel}: -${formatRupiah(order.discount)}\n` : '',
    total: formatRupiah(order.totalAmount),
    dibayar: formatRupiah(order.paidAmount),
    sisa: formatRupiah(remaining),
    sisa_baris: remaining > 0 ? `Sisa Tagihan: *${formatRupiah(remaining)}*\n` : `Status: *LUNAS*\n`,
    catatan_kaki: shop?.footerNote || '',
  };

  const template =
    mode === 'ready'
      ? shop?.waTemplateReady || ''
      : mode === 'debt'
      ? shop?.waTemplateDebt || ''
      : shop?.waTemplateReceipt || '';

  const text = renderTemplate(template, vars).trim();
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}
