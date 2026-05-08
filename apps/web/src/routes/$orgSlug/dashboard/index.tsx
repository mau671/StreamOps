import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  useNavigate,
  useSearch,
} from "@tanstack/react-router";
import { FilterXIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { orgApi } from "@/lib/org-api";

type RangePreset = "7d" | "30d" | "90d" | "12m" | "all";

type DashboardSearch = {
  q: string;
  range: RangePreset;
  payStatus: string;
  subStatus: string;
  accStatus: string;
  plan: string;
  server: string;
  payMethod: string;
};

const defaultSearch: DashboardSearch = {
  q: "",
  range: "30d",
  payStatus: "all",
  subStatus: "all",
  accStatus: "all",
  plan: "all",
  server: "all",
  payMethod: "all",
};

const revenueChartConfig = {
  confirmed: {
    label: "Confirmado",
    color: "var(--chart-1)",
  },
  pending: {
    label: "Pendiente",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

const statusChartConfig = {
  total: {
    label: "Suscripciones",
    color: "var(--chart-3)",
  },
} satisfies ChartConfig;

const loadChartConfig = {
  accounts: {
    label: "Accesos activos",
    color: "var(--chart-4)",
  },
} satisfies ChartConfig;

function formatCurrency(cents: number, currency: string) {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function parseRange(value: unknown): RangePreset {
  const valid = new Set(["7d", "30d", "90d", "12m", "all"]);
  return typeof value === "string" && valid.has(value)
    ? (value as RangePreset)
    : "30d";
}

function DashboardPage() {
  const { orgSlug } = Route.useParams();
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate({ from: Route.fullPath });

  const search = useMemo<DashboardSearch>(
    () => ({
      q:
        typeof rawSearch["q"] === "string"
          ? (rawSearch["q"] as string)
          : defaultSearch.q,
      range: parseRange(rawSearch["range"]),
      payStatus:
        typeof rawSearch["payStatus"] === "string"
          ? (rawSearch["payStatus"] as string)
          : defaultSearch.payStatus,
      subStatus:
        typeof rawSearch["subStatus"] === "string"
          ? (rawSearch["subStatus"] as string)
          : defaultSearch.subStatus,
      accStatus:
        typeof rawSearch["accStatus"] === "string"
          ? (rawSearch["accStatus"] as string)
          : defaultSearch.accStatus,
      plan:
        typeof rawSearch["plan"] === "string"
          ? (rawSearch["plan"] as string)
          : defaultSearch.plan,
      server:
        typeof rawSearch["server"] === "string"
          ? (rawSearch["server"] as string)
          : defaultSearch.server,
      payMethod:
        typeof rawSearch["payMethod"] === "string"
          ? (rawSearch["payMethod"] as string)
          : defaultSearch.payMethod,
    }),
    [rawSearch]
  );

  const dashboardQuery = useQuery({
    queryKey: ["dashboard", orgSlug],
    queryFn: () => orgApi.getDashboard(),
  });
  const customersQuery = useQuery({
    queryKey: ["customers", orgSlug],
    queryFn: () => orgApi.listCustomers(),
  });
  const subscriptionsQuery = useQuery({
    queryKey: ["subscriptions", orgSlug],
    queryFn: () => orgApi.listSubscriptions(),
  });
  const paymentsQuery = useQuery({
    queryKey: ["payments", orgSlug],
    queryFn: () => orgApi.listPayments(),
  });
  const accessQuery = useQuery({
    queryKey: ["access", orgSlug],
    queryFn: () => orgApi.listAccess(),
  });

  const isPending =
    dashboardQuery.isPending ||
    customersQuery.isPending ||
    subscriptionsQuery.isPending ||
    paymentsQuery.isPending ||
    accessQuery.isPending;

  const error =
    dashboardQuery.error ||
    customersQuery.error ||
    subscriptionsQuery.error ||
    paymentsQuery.error ||
    accessQuery.error;

  const stats = dashboardQuery.data?.data;
  const customers = useMemo(
    () => customersQuery.data?.data ?? [],
    [customersQuery.data?.data]
  );
  const subscriptions = useMemo(
    () => subscriptionsQuery.data?.data ?? [],
    [subscriptionsQuery.data?.data]
  );
  const payments = useMemo(
    () => paymentsQuery.data?.data ?? [],
    [paymentsQuery.data?.data]
  );
  const access = useMemo(
    () => accessQuery.data?.data ?? [],
    [accessQuery.data?.data]
  );

  const currency =
    payments.find((payment) => payment.currency)?.currency ??
    subscriptions.find((subscription) => subscription.currency)?.currency ??
    "USD";

  const timeWindow = useMemo(() => {
    const now = Date.now();

    if (search.range === "all") {
      return { fromMs: Number.NEGATIVE_INFINITY, toMs: now };
    }

    if (search.range === "7d") {
      return { fromMs: now - 7 * 24 * 60 * 60 * 1000, toMs: now };
    }

    if (search.range === "30d") {
      return { fromMs: now - 30 * 24 * 60 * 60 * 1000, toMs: now };
    }

    if (search.range === "90d") {
      return { fromMs: now - 90 * 24 * 60 * 60 * 1000, toMs: now };
    }

    if (search.range === "12m") {
      const start = new Date();
      start.setMonth(start.getMonth() - 11, 1);
      start.setHours(0, 0, 0, 0);
      return { fromMs: start.getTime(), toMs: now };
    }

    return { fromMs: Number.NEGATIVE_INFINITY, toMs: now };
  }, [search.range]);

  const matchesSearch = (values: Array<string | null | undefined>) => {
    const normalized = search.q.trim().toLowerCase();
    if (!normalized) return true;

    return values.filter(Boolean).join(" ").toLowerCase().includes(normalized);
  };

  const inRange = (value: number) =>
    value >= timeWindow.fromMs && value <= timeWindow.toMs;

  const filteredCustomers = customers.filter((customer) => {
    if (!inRange(customer.createdAt)) return false;
    if (search.plan !== "all" && (customer.planName ?? "") !== search.plan)
      return false;
    if (
      search.subStatus !== "all" &&
      (customer.subscriptionStatus ?? "none") !== search.subStatus
    )
      return false;
    if (
      search.accStatus !== "all" &&
      (customer.accessStatus ?? "none") !== search.accStatus
    )
      return false;

    return matchesSearch([
      customer.username,
      customer.email,
      customer.planName,
      customer.serverName,
      customer.subscriptionStatus,
      customer.accessStatus,
    ]);
  });

  const filteredSubscriptions = subscriptions.filter((subscription) => {
    if (!inRange(subscription.createdAt)) return false;
    if (search.subStatus !== "all" && subscription.status !== search.subStatus)
      return false;
    if (search.plan !== "all" && subscription.planName !== search.plan)
      return false;
    return matchesSearch([
      subscription.customerName,
      subscription.planName,
      subscription.status,
    ]);
  });

  const filteredPayments = payments.filter((payment) => {
    if (!inRange(payment.createdAt)) return false;
    if (search.payStatus !== "all" && payment.status !== search.payStatus)
      return false;
    if (search.payMethod !== "all" && payment.method !== search.payMethod)
      return false;
    return matchesSearch([
      payment.customerName,
      payment.reference,
      payment.status,
      payment.method,
    ]);
  });

  const filteredAccess = access.filter((entry) => {
    if (search.accStatus !== "all" && entry.status !== search.accStatus)
      return false;
    if (
      search.server !== "all" &&
      (entry.serverName || "Sin servidor") !== search.server
    )
      return false;
    return matchesSearch([
      entry.customerName,
      entry.username,
      entry.serverName,
      entry.provider,
      entry.status,
    ]);
  });

  const availablePlans = useMemo(
    () =>
      Array.from(
        new Set(
          customers
            .map((customer) => customer.planName)
            .filter((value): value is string => Boolean(value))
        )
      ).sort((a, b) => a.localeCompare(b)),
    [customers]
  );

  const availableServers = useMemo(
    () =>
      Array.from(
        new Set(access.map((entry) => entry.serverName || "Sin servidor"))
      ).sort((a, b) => a.localeCompare(b)),
    [access]
  );

  const paymentMethods = useMemo(
    () =>
      Array.from(new Set(payments.map((payment) => payment.method))).sort(
        (a, b) => a.localeCompare(b)
      ),
    [payments]
  );

  const derived = useMemo(() => {
    const now = Date.now();

    const confirmedPayments = filteredPayments.filter(
      (payment) => payment.status === "confirmed"
    );
    const pendingPayments = filteredPayments.filter(
      (payment) => payment.status === "pending"
    );

    const currentMonthRevenueCents = confirmedPayments
      .filter((payment) => {
        const createdAt = new Date(payment.createdAt);
        const current = new Date();
        return (
          createdAt.getFullYear() === current.getFullYear() &&
          createdAt.getMonth() === current.getMonth()
        );
      })
      .reduce((sum, payment) => sum + payment.amountCents, 0);

    const totalRevenueCents = confirmedPayments.reduce(
      (sum, payment) => sum + payment.amountCents,
      0
    );
    const pendingRevenueCents = pendingPayments.reduce(
      (sum, payment) => sum + payment.amountCents,
      0
    );
    const collectionRate =
      totalRevenueCents + pendingRevenueCents > 0
        ? (totalRevenueCents / (totalRevenueCents + pendingRevenueCents)) * 100
        : 100;

    const activeAccessCount = filteredAccess.filter(
      (row) => row.status === "active"
    ).length;
    const provisioningAccessCount = filteredAccess.filter(
      (row) => row.status === "provisioning"
    ).length;

    const buckets = Array.from({ length: 6 }).map((_, index) => {
      const date = new Date();
      date.setMonth(date.getMonth() - (5 - index), 1);
      return {
        label: date.toLocaleDateString("es", { month: "short" }),
        month: date.getMonth(),
        year: date.getFullYear(),
        confirmed: 0,
        pending: 0,
      };
    });

    for (const payment of filteredPayments) {
      const paymentDate = new Date(payment.createdAt);
      const bucket = buckets.find(
        (entry) =>
          entry.month === paymentDate.getMonth() &&
          entry.year === paymentDate.getFullYear()
      );
      if (!bucket) continue;
      if (payment.status === "confirmed")
        bucket.confirmed += payment.amountCents / 100;
      if (payment.status === "pending")
        bucket.pending += payment.amountCents / 100;
    }

    const subscriptionStatusMap = new Map<string, number>();
    for (const subscription of filteredSubscriptions) {
      subscriptionStatusMap.set(
        subscription.status,
        (subscriptionStatusMap.get(subscription.status) ?? 0) + 1
      );
    }

    const subscriptionStatusData = Array.from(
      subscriptionStatusMap.entries()
    ).map(([status, total]) => ({ status, total }));

    const serverLoadMap = new Map<string, number>();
    for (const account of filteredAccess) {
      if (account.status !== "active") continue;
      const key = account.serverName || "Sin servidor";
      serverLoadMap.set(key, (serverLoadMap.get(key) ?? 0) + 1);
    }

    const serverLoadData = Array.from(serverLoadMap.entries())
      .map(([server, accounts]) => ({ server, accounts }))
      .sort((a, b) => b.accounts - a.accounts);

    const upcomingExpirations = filteredCustomers
      .filter(
        (customer) =>
          Boolean(customer.currentPeriodEnd) &&
          (customer.subscriptionStatus === "active" ||
            customer.subscriptionStatus === "trialing")
      )
      .map((customer) => ({
        id: customer.id,
        username: customer.username,
        planName: customer.planName,
        currentPeriodEnd: customer.currentPeriodEnd ?? 0,
      }))
      .sort((a, b) => a.currentPeriodEnd - b.currentPeriodEnd)
      .slice(0, 8);

    const overdueRenewals = upcomingExpirations.filter(
      (entry) => entry.currentPeriodEnd < now
    ).length;

    const recentPayments = [...filteredPayments]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 8);

    return {
      activeAccessCount,
      collectionRate,
      currentMonthRevenueCents,
      overdueRenewals,
      pendingRevenueCents,
      provisioningAccessCount,
      recentPayments,
      revenueByMonthData: buckets,
      serverLoadData,
      subscriptionStatusData,
      totalRevenueCents,
      upcomingExpirations,
    };
  }, [
    filteredAccess,
    filteredCustomers,
    filteredPayments,
    filteredSubscriptions,
  ]);

  const hasCustomFilters =
    search.q !== defaultSearch.q ||
    search.range !== defaultSearch.range ||
    search.payStatus !== defaultSearch.payStatus ||
    search.subStatus !== defaultSearch.subStatus ||
    search.accStatus !== defaultSearch.accStatus ||
    search.plan !== defaultSearch.plan ||
    search.server !== defaultSearch.server ||
    search.payMethod !== defaultSearch.payMethod;

  const applySearch = (patch: Partial<DashboardSearch>) => {
    void navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
    });
  };

  if (isPending) return <div>Cargando inicio...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div className="pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={search.q}
          onChange={(event) => applySearch({ q: event.target.value })}
          placeholder="Buscar cliente, plan, servidor o método"
          className="min-w-64 flex-1"
        />

        <Select
          value={search.range}
          onValueChange={(value) =>
            applySearch({ range: value as RangePreset })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Rango" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="7d">Últimos 7 días</SelectItem>
            <SelectItem value="30d">Últimos 30 días</SelectItem>
            <SelectItem value="90d">Últimos 90 días</SelectItem>
            <SelectItem value="12m">Últimos 12 meses</SelectItem>
            <SelectItem value="all">Todo el histórico</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={search.plan}
          onValueChange={(value) => applySearch({ plan: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Plan" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">Todos los planes</SelectItem>
            {availablePlans.map((plan) => (
              <SelectItem key={plan} value={plan}>
                {plan}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={search.subStatus}
          onValueChange={(value) => applySearch({ subStatus: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Suscripción" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">Todas las suscripciones</SelectItem>
            <SelectItem value="active">Activa</SelectItem>
            <SelectItem value="trialing">Prueba</SelectItem>
            <SelectItem value="past_due">Vencida por pagar</SelectItem>
            <SelectItem value="expired">Expirada</SelectItem>
            <SelectItem value="cancelled">Cancelada</SelectItem>
            <SelectItem value="none">Sin suscripción</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={search.accStatus}
          onValueChange={(value) => applySearch({ accStatus: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Acceso" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">Todos los accesos</SelectItem>
            <SelectItem value="active">Activo</SelectItem>
            <SelectItem value="provisioning">Provisionando</SelectItem>
            <SelectItem value="disabled">Deshabilitado</SelectItem>
            <SelectItem value="none">Sin acceso</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={search.server}
          onValueChange={(value) => applySearch({ server: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Servidor" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">Todos los servidores</SelectItem>
            {availableServers.map((server) => (
              <SelectItem key={server} value={server}>
                {server}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={search.payStatus}
          onValueChange={(value) => applySearch({ payStatus: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Pago" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">Todos los pagos</SelectItem>
            <SelectItem value="confirmed">Confirmado</SelectItem>
            <SelectItem value="pending">Pendiente</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={search.payMethod}
          onValueChange={(value) => applySearch({ payMethod: value })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Método" />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">Todos los métodos</SelectItem>
            {paymentMethods.map((method) => (
              <SelectItem key={method} value={method}>
                {method}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasCustomFilters ? (
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              void navigate({
                search: () => ({ ...defaultSearch }),
                replace: true,
              });
            }}
            title="Restablecer filtros"
          >
            <FilterXIcon />
          </Button>
        ) : null}
      </div>

      <div className="mt-4 columns-1 gap-4 md:columns-2 2xl:columns-3 [&>*]:mb-4 [&>*]:[break-inside:avoid]">
        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Clientes en el periodo</CardDescription>
            <CardTitle>{filteredCustomers.length}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Suscripciones activas</CardDescription>
            <CardTitle>{stats?.activeSubscriptions ?? 0}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Ingresos del mes</CardDescription>
            <CardTitle>
              {formatCurrency(derived.currentMonthRevenueCents, currency)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Tasa de cobro</CardDescription>
            <CardTitle>{derived.collectionRate.toFixed(1)}%</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardContent>
            <ChartContainer
              config={revenueChartConfig}
              className="min-h-[200px] w-full"
            >
              <AreaChart data={derived.revenueByMonthData} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickMargin={6}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Area
                  dataKey="confirmed"
                  type="monotone"
                  fill="var(--color-confirmed)"
                  fillOpacity={0.24}
                  stroke="var(--color-confirmed)"
                  strokeWidth={2}
                />
                <Area
                  dataKey="pending"
                  type="monotone"
                  fill="var(--color-pending)"
                  fillOpacity={0.2}
                  stroke="var(--color-pending)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="border border-border ring-0">
          <CardContent>
            <ChartContainer
              config={statusChartConfig}
              className="min-h-[200px] w-full"
            >
              <BarChart
                data={derived.subscriptionStatusData}
                accessibilityLayer
              >
                <CartesianGrid vertical={false} />
                <XAxis dataKey="status" tickLine={false} axisLine={false} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickMargin={6}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => (
                        <div className="flex min-w-28 items-center justify-between gap-3">
                          <span>{String(name)}</span>
                          <span className="font-mono tabular-nums">
                            {Number(value).toLocaleString()}
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <Bar
                  dataKey="total"
                  fill="var(--color-total)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="border border-border ring-0">
          <CardContent>
            <ChartContainer
              config={loadChartConfig}
              className="min-h-[180px] w-full"
            >
              <BarChart data={derived.serverLoadData} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="server" tickLine={false} axisLine={false} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickMargin={6}
                />
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => (
                        <div className="flex min-w-28 items-center justify-between gap-3">
                          <span>{String(name)}</span>
                          <span className="font-mono tabular-nums">
                            {Number(value).toLocaleString()}
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <Bar
                  dataKey="accounts"
                  fill="var(--color-accounts)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>

        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Accesos activos</CardDescription>
            <CardTitle>{derived.activeAccessCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Provisionando</CardDescription>
            <CardTitle>{derived.provisioningAccessCount}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardHeader>
            <CardDescription>Cobranza</CardDescription>
            <CardTitle>
              {formatCurrency(derived.totalRevenueCents, currency)} confirmados
            </CardTitle>
            <CardDescription>
              {formatCurrency(derived.pendingRevenueCents, currency)} pendientes
              de confirmar.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card className="border border-border ring-0">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Vence</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {derived.upcomingExpirations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3}>
                      Sin vencimientos próximos.
                    </TableCell>
                  </TableRow>
                ) : (
                  derived.upcomingExpirations.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>{entry.username}</TableCell>
                      <TableCell>{entry.planName ?? "-"}</TableCell>
                      <TableCell>
                        {new Date(entry.currentPeriodEnd).toLocaleString("es", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="border border-border ring-0">
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Monto</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Fecha</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {derived.recentPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4}>Sin pagos registrados.</TableCell>
                  </TableRow>
                ) : (
                  derived.recentPayments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell>{payment.customerName}</TableCell>
                      <TableCell>
                        {formatCurrency(payment.amountCents, payment.currency)}
                      </TableCell>
                      <TableCell>{payment.status}</TableCell>
                      <TableCell>
                        {new Date(payment.createdAt).toLocaleString("es", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/$orgSlug/dashboard/")({
  component: DashboardPage,
});
