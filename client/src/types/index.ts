export type OrderStatus =
  | 'QUEUE'
  | 'WASHING'
  | 'DRYING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentStatus = 'UNPAID' | 'DP' | 'PAID';
export type PaymentMethod = string;
export type TransactionType = 'INCOME' | 'EXPENSE';

export type MasterOptionGroup =
  | 'SERVICE_CATEGORY'
  | 'SHOE_TYPE'
  | 'PAYMENT_METHOD'
  | 'INCOME_CATEGORY'
  | 'EXPENSE_CATEGORY';

export interface MasterOption {
  id: number;
  group: MasterOptionGroup;
  code: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ShopSetting {
  id: number;
  shopName: string;
  tagline: string;
  logoEmoji: string;
  receiptLogoUrl: string;
  showReceiptLogo: boolean;
  showShopNameOnReceipt: boolean;
  address: string;
  phone: string;
  footerNote: string;
  receiptSubtitle: string;
  defaultDpPercent: number;
  waTemplateReceipt: string;
  waTemplateReady: string;
  waTemplateDebt: string;
}

export interface ShopSummary {
  id: number;
  shopName: string;
  planStatus: 'LIFETIME' | 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | string;
  trialEndsAt: string | null;
  subscriptionEndsAt?: string | null;
  daysLeft: number | null;
  graceDaysLeft?: number | null;
  readOnly?: boolean;
}

export interface SuperadminShop {
  id: number;
  shopName: string;
  phone: string;
  planStatus: 'LIFETIME' | 'ACTIVE' | 'TRIAL' | 'SUSPENDED' | string;
  trialEndsAt: string | null;
  subscriptionEndsAt?: string | null;
  createdAt: string;
  owner: { id: number; username: string; name: string; isSuperAdmin: boolean } | null;
  counts: { users: number; orders: number; customers: number; services: number };
}

export type BillingPlanCode = 'MONTHLY' | 'YEARLY';
export type BillingPaymentMethod = 'BANK_TRANSFER' | 'QRIS';
export type BillingPaymentStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface BillingPlan {
  label: string;
  months: number;
  amount: number;
}

export interface BillingPaymentConfig {
  bankName: string;
  accountName: string;
  accountNumber: string;
  qrisImageData: string;
}

export interface BillingPaymentRequest {
  id: number;
  shopId: number;
  planCode: BillingPlanCode;
  planMonths: number;
  amount: number;
  paymentMethod: BillingPaymentMethod;
  transferReference: string;
  proofImageData?: string;
  status: BillingPaymentStatus;
  reviewNote: string;
  reviewedById: number | null;
  reviewedAt: string | null;
  createdAt: string;
  shop?: Pick<SuperadminShop, 'id' | 'shopName' | 'phone' | 'planStatus' | 'subscriptionEndsAt'>;
}

export interface BillingOverview {
  shop: {
    id: number;
    shopName: string;
    planStatus: string;
    trialEndsAt: string | null;
    subscriptionEndsAt: string | null;
    expiresAt: string | null;
    daysLeft: number | null;
    graceDaysLeft: number | null;
    readOnly: boolean;
  };
  config: BillingPaymentConfig;
  plans: Record<BillingPlanCode, BillingPlan>;
  requests: BillingPaymentRequest[];
}

export interface AuthUser {
  id: number;
  shopId: number;
  username: string;
  name: string;
  role: 'ADMIN' | 'CASHIER';
  isSuperAdmin: boolean;
  allowedMenus: string[];
}

export interface UserAccount extends AuthUser {
  isActive: boolean;
  createdAt: string;
}

export interface BrandingInfo {
  shopName: string;
  tagline: string;
  logoEmoji: string;
  receiptLogoUrl: string;
}

export interface HealthStatus {
  ok: boolean;
  service: string;
  stats: {
    activeOrderCount: number;
    unpaidOrderCount: number;
    serviceCount: number;
    customerCount: number;
  };
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  notes: string;
  createdAt: string;
  totalOrders?: number;
  totalSpent?: number;
  totalDebt?: number;
}

export interface Service {
  id: number;
  name: string;
  category: string;
  price: number;
  promoPrice?: number | null;
  activePromoName?: string;
  estimatedDays: number;
  description: string;
  isActive: boolean;
}

export type PromoType = 'SERVICE' | 'ORDER';
export type PromoDiscountType = 'PERCENT' | 'FIXED';
export type PromoTargetScope = 'ALL' | 'CATEGORY' | 'SERVICES';

export interface Promo {
  id: number;
  name: string;
  code: string;
  promoType: PromoType;
  discountType: PromoDiscountType;
  discountValue: number;
  maxDiscount: number;
  targetScope: PromoTargetScope;
  targetCategories: string;
  targetServiceIds: string;
  minQty: number;
  minSubtotal: number;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  description: string;
  createdAt: string;
}

export interface OrderItem {
  id: number;
  orderId: number;
  serviceId: number | null;
  serviceName: string;
  shoeBrand: string;
  shoeType: string;
  shoeColor: string;
  conditionNotes: string;
  qty: number;
  originalPrice?: number;
  promoName?: string;
  shoePhoto?: string;
  photoCount?: number;
  price: number;
  subtotal: number;
}

export interface Transaction {
  id: number;
  type: TransactionType;
  category: string;
  amount: number;
  paymentMethod: PaymentMethod;
  description: string;
  orderId: number | null;
  order?: { id: number; orderCode: string } | null;
  transactionDate: string;
  createdAt: string;
}

export interface Order {
  id: number;
  orderCode: string;
  customerId: number;
  customer: Customer;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  subtotal: number;
  promoId?: number | null;
  promoName?: string;
  promoDiscount?: number;
  discount: number;
  totalAmount: number;
  paidAmount: number;
  estimatedDoneAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  transactions?: Transaction[];
}

export interface DashboardData {
  period: string;
  summary: {
    income: number;
    expense: number;
    netProfit: number;
    allTimeBalance: number;
    totalReceivable: number;
    unpaidOrderCount: number;
  };
  statusCounts: Record<OrderStatus, number>;
  activeOrders: Order[];
  dailyChart: Array<{
    date: string;
    label: string;
    income: number;
    expense: number;
  }>;
}
