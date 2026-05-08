const apiUrl = import.meta.env.VITE_API_URL;

if (!apiUrl) {
  throw new Error("Missing VITE_API_URL environment variable.");
}

type ApiResponse<T> = {
  ok: boolean;
  data?: T;
  message?: string;
  id?: string;
};

async function request<T>(
  path: string,
  init?: RequestInit
): Promise<ApiResponse<T>> {
  const response = await fetch(`${apiUrl}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    ...init,
  });

  const json = (await response.json()) as ApiResponse<T>;

  if (!response.ok || !json.ok) {
    throw new Error(json.message ?? "Request failed");
  }

  return json;
}

export const orgApi = {
  getDashboard: async () =>
    request<{
      customers: number;
      plans: number;
      activeSubscriptions: number;
      expiredSubscriptions: number;
    }>("/api/dashboard"),

  listCustomers: async () =>
    request<
      Array<{
        id: string;
        username: string;
        email: string | null;
        status: string;
        createdAt: number;
        subscriptionId: string | null;
        subscriptionStatus: string | null;
        currentPeriodEnd: number | null;
        planId: string | null;
        planName: string | null;
        serverName: string | null;
        accessStatus: string | null;
      }>
    >("/api/customers"),

  createCustomer: async (body: {
    username: string;
    email?: string;
    password: string;
    planId?: string;
    startWithTrial?: boolean;
    serverId?: string;
    registerPayment?: boolean;
    paymentAmount?: number;
    paymentAmountCents?: number;
    paymentMethod?: string;
    paymentReference?: string;
    paymentNotes?: string;
    confirmPayment?: boolean;
  }) =>
    request<{
      customerId: string;
      subscriptionId: string;
      mediaAccountId: string;
      paymentId: string | null;
      serverName: string;
      subscriptionStatus: string;
    }>("/api/customers", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  updateCustomer: async (
    customerId: string,
    body: {
      username?: string;
      email?: string | null;
      password?: string;
      status?: string;
    }
  ) =>
    request<never>(`/api/customers/${customerId}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  deleteCustomer: async (customerId: string) =>
    request<never>(`/api/customers/${customerId}`, {
      method: "DELETE",
    }),

  listPlans: async () =>
    request<
      Array<{
        id: string;
        code: string;
        name: string;
        priceCents: number;
        currency: string;
        intervalUnit: string;
        intervalCount: number;
        trialDays: number | null;
        autoDisableOnExpiry: number;
        isActive: number;
        featuresJson: string | null;
        autoAssignLeastLoaded: number;
        assignedServers: number;
      }>
    >("/api/plans"),

  createPlan: async (body: Record<string, unknown>) =>
    request<never>("/api/plans", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  getPlanServers: async (planId: string) =>
    request<{
      autoAssignLeastLoaded: boolean;
      servers: Array<{
        id: string;
        provider: "emby" | "jellyfin";
        name: string;
        activeUsers: number;
      }>;
    }>(`/api/plans/${planId}/servers`),

  getPlanServerAssignment: async (planId: string) =>
    request<{
      autoAssignLeastLoaded: boolean;
      servers: Array<{
        id: string;
        name: string;
        provider: "emby" | "jellyfin";
        isActive: number;
        activeUsers: number;
        selected: number;
      }>;
    }>(`/api/plans/${planId}/server-assignment`),

  updatePlanServerAssignment: async (
    planId: string,
    body: {
      serverIds: string[];
      autoAssignLeastLoaded: boolean;
    }
  ) =>
    request<never>(`/api/plans/${planId}/server-assignment`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  listServers: async () =>
    request<
      Array<{
        id: string;
        provider: string;
        name: string;
        baseUrl: string;
        isActive: number;
      }>
    >("/api/servers"),

  createServer: async (body: Record<string, unknown>) =>
    request<never>("/api/servers", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  listSubscriptions: async () =>
    request<
      Array<{
        id: string;
        status: string;
        createdAt: number;
        currentPeriodEnd: number;
        customerName: string;
        planName: string;
        priceCents: number;
        currency: string;
      }>
    >("/api/subscriptions"),

  createSubscription: async (body: Record<string, unknown>) =>
    request<never>("/api/subscriptions", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  listAccess: async () =>
    request<
      Array<{
        id: string;
        username: string;
        status: string;
        provider: string;
        customerName: string;
        serverName: string;
        subscriptionStatus: string | null;
      }>
    >("/api/access"),

  createAccess: async (body: Record<string, unknown>) =>
    request<never>("/api/access", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  migrateAccess: async (
    mediaAccountId: string,
    body: { targetServerId: string; keepSourceActive?: boolean }
  ) =>
    request<{ mediaAccountId: string }>(
      `/api/access/${mediaAccountId}/migrate`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    ),

  listPayments: async () =>
    request<
      Array<{
        id: string;
        amountCents: number;
        currency: string;
        method: string;
        status: string;
        reference: string | null;
        customerName: string;
        subscriptionId: string | null;
        createdAt: number;
      }>
    >("/api/payments"),

  createPayment: async (body: Record<string, unknown>) =>
    request<never>("/api/payments", {
      method: "POST",
      body: JSON.stringify(body),
    }),

  confirmPayment: async (paymentId: string) =>
    request<never>(`/api/payments/${paymentId}/confirm`, {
      method: "POST",
    }),

  getSettings: async () =>
    request<{
      id: string;
      name: string;
      slug: string;
      createdAt: number;
      currency: string;
      timezone: string;
    }>("/api/settings"),

  updateSettings: async (body: { currency?: string; timezone?: string }) =>
    request<{ currency: string; timezone: string }>("/api/settings", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
};
