import type {
  AuthUser,
  BillingOverview,
  BillingPaymentConfig,
  BillingPaymentRequest,
  BillingPaymentStatus,
  BrandingInfo,
  Customer,
  DashboardData,
  HealthStatus,
  MasterOption,
  MasterOptionGroup,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Promo,
  Service,
  ShopSetting,
  ShopSummary,
  SuperadminShop,
  Transaction,
  TransactionType,
  UserAccount,
} from '../types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api';
const TOKEN_KEY = 'kasir_auth_token';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options?: RequestInit, skipAuthRedirect = false): Promise<T> {
  const token = getAuthToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !skipAuthRedirect) {
    setAuthToken(null);
    if (unauthorizedHandler) unauthorizedHandler();
  }
  if (!res.ok) {
    throw new Error(data.error || `Gagal memproses permintaan (${res.status})`);
  }
  return data as T;
}

export const api = {
  getBranding: () => request<BrandingInfo>('/auth/branding', undefined, true),
  login: (payload: { username: string; password: string }) =>
    request<{ token: string; user: AuthUser; shopSummary: ShopSummary }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    ),
  registerTrial: (payload: {
    shopName: string;
    ownerName: string;
    phone?: string;
    username: string;
    password: string;
  }) =>
    request<{ token: string; user: AuthUser; shopSummary: ShopSummary }>(
      '/auth/register-trial',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    ),
  getMe: () =>
    request<{ user: AuthUser; shopSummary: ShopSummary | null; stats: HealthStatus['stats'] }>(
      '/auth/me'
    ),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getUsers: () => request<UserAccount[]>('/users'),
  createUser: (payload: {
    username: string;
    name: string;
    password: string;
    role: 'ADMIN' | 'CASHIER';
    allowedMenus?: string[];
  }) =>
    request<UserAccount>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUser: (
    id: number,
    payload: {
      name: string;
      role: 'ADMIN' | 'CASHIER';
      allowedMenus?: string[];
      isActive: boolean;
      password?: string;
    }
  ) =>
    request<UserAccount>(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteUser: (id: number) =>
    request<{ deleted: boolean }>(`/users/${id}`, { method: 'DELETE' }),

  getSuperadminShops: () => request<SuperadminShop[]>('/superadmin/shops'),
  updateSuperadminShop: (id: number, payload: { planStatus?: string; extendDays?: number }) =>
    request<ShopSetting>(`/superadmin/shops/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSuperadminShop: (id: number) =>
    request<{ deleted: boolean }>(`/superadmin/shops/${id}`, { method: 'DELETE' }),

  getBilling: () => request<BillingOverview>('/billing'),
  createBillingPaymentRequest: (payload: {
    planCode: 'MONTHLY' | 'YEARLY';
    paymentMethod: 'BANK_TRANSFER' | 'QRIS';
    transferReference?: string;
    proofImageData: string;
  }) =>
    request<BillingPaymentRequest>('/billing/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getBillingPaymentConfig: () => request<BillingPaymentConfig>('/billing/admin/config'),
  updateBillingPaymentConfig: (payload: BillingPaymentConfig) =>
    request<BillingPaymentConfig>('/billing/admin/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdminBillingRequests: () => request<BillingPaymentRequest[]>('/billing/admin/requests'),
  reviewBillingPaymentRequest: (
    id: number,
    payload: { decision: Exclude<BillingPaymentStatus, 'PENDING'>; reviewNote?: string }
  ) =>
    request<BillingPaymentRequest>(`/billing/admin/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getDashboard: (period: 'today' | 'week' | 'month' | 'all' = 'month') =>
    request<DashboardData>(`/dashboard?period=${period}`),

  getMasterOptions: (group?: MasterOptionGroup, activeOnly = false) => {
    const sp = new URLSearchParams();
    if (group) sp.set('group', group);
    if (activeOnly) sp.set('activeOnly', 'true');
    const qs = sp.toString();
    return request<MasterOption[]>(`/master-options${qs ? `?${qs}` : ''}`);
  },
  createMasterOption: (payload: {
    group: MasterOptionGroup;
    label: string;
    code?: string;
    sortOrder?: number;
  }) =>
    request<MasterOption>('/master-options', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMasterOption: (
    id: number,
    payload: { label: string; isActive?: boolean; sortOrder?: number }
  ) =>
    request<MasterOption>(`/master-options/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteMasterOption: (id: number) =>
    request<{ deleted: boolean }>(`/master-options/${id}`, { method: 'DELETE' }),

  getServices: (activeOnly = false) =>
    request<Service[]>(`/services${activeOnly ? '?activeOnly=true' : ''}`),
  createService: (payload: Partial<Service>) =>
    request<Service>('/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateService: (id: number, payload: Partial<Service>) =>
    request<Service>(`/services/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteService: (id: number) =>
    request<{ deleted?: boolean; archived?: boolean }>(`/services/${id}`, {
      method: 'DELETE',
    }),

  getPromos: (activeOnly = false) =>
    request<Promo[]>(`/promos${activeOnly ? '?activeOnly=true' : ''}`),
  createPromo: (payload: Record<string, unknown>) =>
    request<Promo>('/promos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePromo: (id: number, payload: Record<string, unknown>) =>
    request<Promo>(`/promos/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  togglePromo: (id: number) =>
    request<Promo>(`/promos/${id}/toggle`, {
      method: 'PATCH',
    }),
  deletePromo: (id: number) =>
    request<{ deleted: boolean }>(`/promos/${id}`, {
      method: 'DELETE',
    }),

  getCustomers: (q = '') =>
    request<Customer[]>(`/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createCustomer: (payload: { name: string; phone: string; notes?: string }) =>
    request<Customer>('/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCustomer: (id: number, payload: { name: string; phone: string; notes?: string }) =>
    request<Customer>(`/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCustomer: (id: number) =>
    request<{ deleted: boolean }>(`/customers/${id}`, { method: 'DELETE' }),

  getOrders: (params?: { status?: string; paymentStatus?: PaymentStatus | string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.paymentStatus) sp.set('paymentStatus', params.paymentStatus);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<Order[]>(`/orders${qs ? `?${qs}` : ''}`);
  },
  createOrder: (payload: unknown) =>
    request<Order>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOrderStatus: (id: number, status: OrderStatus) =>
    request<Order>(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateOrderDetails: (id: number, payload: { notes?: string; estimatedDoneAt?: string }) =>
    request<Order>(`/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  payOrder: (id: number, payload: { amount: number; paymentMethod: PaymentMethod }) =>
    request<Order>(`/orders/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteOrder: (id: number) =>
    request<{ deleted: boolean }>(`/orders/${id}`, { method: 'DELETE' }),
  getOrderItemPhotos: (orderId: number, itemId: number) =>
    request<{ itemId: number; photoCount: number; photos: string[] }>(
      `/orders/${orderId}/items/${itemId}/photos`
    ),
  updateOrderItemPhotos: (
    orderId: number,
    itemId: number,
    shoePhotos: string[],
    mode: 'replace' | 'append' = 'replace'
  ) =>
    request<{ itemId: number; photoCount: number; photos: string[] }>(
      `/orders/${orderId}/items/${itemId}/photo`,
      {
        method: 'PATCH',
        body: JSON.stringify({ shoePhotos, mode }),
      }
    ),
  uploadOrderItemPhotosInChunks: async (
    orderId: number,
    itemId: number,
    photos: string[],
    initialMode: 'replace' | 'append' = 'replace',
    onProgress?: (uploaded: number, total: number) => void
  ) => {
    const chunkSize = 2;
    let lastResult = { itemId, photoCount: 0, photos: [] as string[] };
    for (let i = 0; i < photos.length; i += chunkSize) {
      const batch = photos.slice(i, i + chunkSize);
      const mode = i === 0 ? initialMode : 'append';
      lastResult = await api.updateOrderItemPhotos(orderId, itemId, batch, mode);
      onProgress?.(Math.min(i + batch.length, photos.length), photos.length);
    }
    return lastResult;
  },

  getTransactions: (params?: {
    type?: string;
    category?: string;
    startDate?: string;
    endDate?: string;
    q?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.type) sp.set('type', params.type);
    if (params?.category) sp.set('category', params.category);
    if (params?.startDate) sp.set('startDate', params.startDate);
    if (params?.endDate) sp.set('endDate', params.endDate);
    if (params?.q) sp.set('q', params.q);
    const qs = sp.toString();
    return request<{
      transactions: Transaction[];
      summary: { totalIncome: number; totalExpense: number; netBalance: number };
    }>(`/transactions${qs ? `?${qs}` : ''}`);
  },
  createTransaction: (payload: {
    type: TransactionType;
    category: string;
    amount: number;
    paymentMethod: PaymentMethod;
    description: string;
    transactionDate?: string;
  }) =>
    request<Transaction>('/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTransaction: (
    id: number,
    payload: {
      type: TransactionType;
      category: string;
      amount: number;
      paymentMethod: PaymentMethod;
      description: string;
      transactionDate?: string;
    }
  ) =>
    request<Transaction>(`/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTransaction: (id: number) =>
    request<{ deleted: boolean }>(`/transactions/${id}`, { method: 'DELETE' }),

  getSettings: () => request<ShopSetting>('/settings'),
  updateSettings: (payload: Partial<ShopSetting>) =>
    request<ShopSetting>('/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
