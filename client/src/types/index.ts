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

export interface AuthUser {
  id: number;
  username: string;
  name: string;
  role: 'ADMIN' | 'CASHIER';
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
  estimatedDays: number;
  description: string;
  isActive: boolean;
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
