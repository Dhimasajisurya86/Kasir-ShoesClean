import type { Promo, Service } from '@prisma/client';

export function isPromoValidNow(promo: Promo, now = new Date()): boolean {
  if (!promo.isActive) return false;
  if (promo.startDate && now < promo.startDate) return false;
  if (promo.endDate && now > promo.endDate) return false;
  return true;
}

export function calculateDiscountAmount(
  baseAmount: number,
  discountType: string,
  discountValue: number,
  maxDiscount = 0
): number {
  if (baseAmount <= 0 || discountValue <= 0) return 0;
  let cut = 0;
  if (discountType === 'PERCENT') {
    cut = Math.round((baseAmount * Math.min(100, discountValue)) / 100);
    if (maxDiscount > 0) {
      cut = Math.min(cut, maxDiscount);
    }
  } else {
    cut = discountValue;
  }
  return Math.min(baseAmount, Math.max(0, cut));
}

export function doesPromoMatchService(promo: Promo, service: Service): boolean {
  if (promo.promoType !== 'SERVICE') return false;
  if (promo.targetScope === 'ALL') return true;
  if (promo.targetScope === 'CATEGORY') {
    const cats = promo.targetCategories
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return cats.includes(service.category.trim().toLowerCase());
  }
  if (promo.targetScope === 'SERVICES') {
    const ids = promo.targetServiceIds
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    return ids.includes(service.id);
  }
  return false;
}

/**
 * Pick the active SERVICE promo giving the best discount (lowest final price) for a given service.
 */
export function resolveServicePromoPrice(
  service: Service,
  activeServicePromos: Promo[]
): {
  originalPrice: number;
  finalPrice: number;
  promoId: number | null;
  promoName: string;
} {
  let bestCut = 0;
  let bestPromo: Promo | null = null;

  for (const promo of activeServicePromos) {
    if (!doesPromoMatchService(promo, service)) continue;
    const cut = calculateDiscountAmount(
      service.price,
      promo.discountType,
      promo.discountValue,
      promo.maxDiscount
    );
    if (cut > bestCut) {
      bestCut = cut;
      bestPromo = promo;
    }
  }

  return {
    originalPrice: service.price,
    finalPrice: Math.max(0, service.price - bestCut),
    promoId: bestPromo ? bestPromo.id : null,
    promoName: bestPromo ? bestPromo.name : '',
  };
}
