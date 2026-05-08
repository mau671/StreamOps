import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  FilterXIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { orgApi } from "@/lib/org-api";
import { cn } from "@/lib/utils";

const passwordRequirements = [
  { regex: /.{12,}/, text: "Al menos 12 caracteres" },
  { regex: /[a-z]/, text: "Al menos 1 letra minúscula" },
  { regex: /[A-Z]/, text: "Al menos 1 letra mayúscula" },
  { regex: /[0-9]/, text: "Al menos 1 número" },
  {
    regex: /[^a-zA-Z0-9]/,
    text: "Al menos 1 carácter especial",
  },
];

function randomPassword(length = 16) {
  const lowercase = "abcdefghijklmnopqrstuvwxyz";
  const uppercase = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const numbers = "0123456789";
  const special = "!@#$%^&*()_+-=[]{};:,.?";
  const all = `${lowercase}${uppercase}${numbers}${special}`;

  const pick = (source: string) => {
    const values = crypto.getRandomValues(new Uint32Array(1));
    return source[values[0] % source.length];
  };

  const shuffle = (items: string[]) => {
    const values = crypto.getRandomValues(new Uint32Array(items.length));

    for (let index = items.length - 1; index > 0; index -= 1) {
      const swapIndex = values[index] % (index + 1);
      const temp = items[index];
      items[index] = items[swapIndex];
      items[swapIndex] = temp;
    }

    return items;
  };

  const output = [
    pick(lowercase),
    pick(uppercase),
    pick(numbers),
    pick(special),
  ];

  while (output.length < Math.max(12, length)) {
    output.push(pick(all));
  }

  const password = shuffle(output).join("");

  if (
    passwordRequirements.every((requirement) =>
      requirement.regex.test(password)
    )
  ) {
    return password;
  }

  return randomPassword(length);
}

function strengthColor(score: number) {
  if (score === 0) return "bg-border";
  if (score <= 1) return "bg-destructive";
  if (score <= 2) return "bg-orange-500";
  if (score <= 3) return "bg-amber-500";
  if (score === 4) return "bg-yellow-400";
  return "bg-green-500";
}

function strengthLabel(score: number) {
  if (score === 0) return "Sin evaluar";
  if (score <= 2) return "Débil";
  if (score <= 3) return "Media";
  if (score === 4) return "Fuerte";
  return "Muy fuerte";
}

function CustomersPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [planId, setPlanId] = useState("");
  const [startWithTrial, setStartWithTrial] = useState(true);
  const [serverId, setServerId] = useState("");
  const [registerPayment, setRegisterPayment] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState("bank_transfer");
  const [paymentReference, setPaymentReference] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [subscriptionFilter, setSubscriptionFilter] = useState("all");
  const [accessFilter, setAccessFilter] = useState("all");
  const [sortBy, setSortBy] = useState("createdAt-desc");
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(
    null
  );
  const [editUsername, setEditUsername] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editPasswordVisible, setEditPasswordVisible] = useState(false);
  const [editPasswordCopied, setEditPasswordCopied] = useState(false);
  const [editStatus, setEditStatus] = useState("active");
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<{
    id: string;
    username: string;
  } | null>(null);

  const customersQuery = useQuery({
    queryKey: ["customers", orgSlug],
    queryFn: () => orgApi.listCustomers(),
  });

  const plansQuery = useQuery({
    queryKey: ["plans", orgSlug],
    queryFn: () => orgApi.listPlans(),
  });

  const settingsQuery = useQuery({
    queryKey: ["settings", orgSlug],
    queryFn: () => orgApi.getSettings(),
  });

  const planServersQuery = useQuery({
    queryKey: ["plan-servers", orgSlug, planId],
    queryFn: () => orgApi.getPlanServers(planId),
    enabled: Boolean(planId),
  });

  const selectedPlan = useMemo(
    () =>
      (plansQuery.data?.data ?? []).find((plan) => plan.id === planId) ?? null,
    [planId, plansQuery.data?.data]
  );

  const autoAssign =
    planServersQuery.data?.data?.autoAssignLeastLoaded ?? false;
  const availableServers = useMemo(
    () => planServersQuery.data?.data?.servers ?? [],
    [planServersQuery.data?.data?.servers]
  );
  const currency = settingsQuery.data?.data?.currency ?? "USD";

  useEffect(() => {
    if (!selectedPlan) {
      return;
    }

    setPaymentAmount(selectedPlan.priceCents / 100);
  }, [selectedPlan]);

  useEffect(() => {
    if (autoAssign) {
      setServerId("");
      return;
    }

    if (
      availableServers.length > 0 &&
      !availableServers.some((server) => server.id === serverId)
    ) {
      setServerId(availableServers[0].id);
    }
  }, [autoAssign, availableServers, serverId]);

  const checks = passwordRequirements.map((requirement) => ({
    met: requirement.regex.test(password),
    text: requirement.text,
  }));

  const strengthScore = useMemo(
    () => checks.filter((entry) => entry.met).length,
    [checks]
  );

  const customers = useMemo(
    () => customersQuery.data?.data ?? [],
    [customersQuery.data?.data]
  );
  const availablePlans = useMemo(
    () =>
      Array.from(
        new Set(
          customers
            .map((customer) => customer.planName)
            .filter((value): value is string => Boolean(value))
        )
      ),
    [customers]
  );

  const hasCustomFilters =
    search.trim().length > 0 ||
    planFilter !== "all" ||
    subscriptionFilter !== "all" ||
    accessFilter !== "all" ||
    sortBy !== "createdAt-desc";

  const filteredCustomers = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const output = customers.filter((customer) => {
      if (planFilter !== "all" && (customer.planName ?? "") !== planFilter) {
        return false;
      }

      if (
        subscriptionFilter !== "all" &&
        (customer.subscriptionStatus ?? "none") !== subscriptionFilter
      ) {
        return false;
      }

      if (
        accessFilter !== "all" &&
        (customer.accessStatus ?? "none") !== accessFilter
      ) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      const haystack = [
        customer.username,
        customer.email,
        customer.planName,
        customer.serverName,
        customer.subscriptionStatus,
        customer.accessStatus,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    });

    const compare = [...output];

    compare.sort((a, b) => {
      if (sortBy === "username-asc") {
        return a.username.localeCompare(b.username);
      }

      if (sortBy === "username-desc") {
        return b.username.localeCompare(a.username);
      }

      if (sortBy === "createdAt-asc") {
        return a.createdAt - b.createdAt;
      }

      return b.createdAt - a.createdAt;
    });

    return compare;
  }, [accessFilter, customers, planFilter, search, sortBy, subscriptionFilter]);

  const createCustomer = useMutation({
    mutationFn: async () => {
      if (!planId) {
        throw new Error("Debes seleccionar un plan.");
      }

      if (!autoAssign && !serverId) {
        throw new Error("Debes seleccionar un servidor para este plan.");
      }

      if (registerPayment && paymentAmount < 0) {
        throw new Error("El monto del pago no puede ser negativo.");
      }

      return orgApi.createCustomer({
        username,
        email: email.trim() || undefined,
        password,
        planId,
        startWithTrial,
        serverId: autoAssign ? undefined : serverId,
        registerPayment,
        paymentAmount: registerPayment ? paymentAmount : undefined,
        paymentMethod: registerPayment ? paymentMethod : undefined,
        paymentReference: registerPayment
          ? paymentReference || undefined
          : undefined,
        confirmPayment: registerPayment,
      });
    },
    onSuccess: async () => {
      setUsername("");
      setEmail("");
      setPassword("");
      setPlanId("");
      setServerId("");
      setRegisterPayment(false);
      setPaymentAmount(0);
      setPaymentReference("");
      setFormError(null);
      setIsOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["customers", orgSlug] }),
        queryClient.invalidateQueries({ queryKey: ["subscriptions", orgSlug] }),
        queryClient.invalidateQueries({ queryKey: ["access", orgSlug] }),
        queryClient.invalidateQueries({ queryKey: ["payments", orgSlug] }),
      ]);
    },
    onError: (error) => {
      setFormError(
        error instanceof Error
          ? error.message
          : "No se pudo registrar el cliente."
      );
    },
  });

  const updateCustomer = useMutation({
    mutationFn: async () => {
      if (!editingCustomerId) {
        throw new Error("No hay cliente seleccionado.");
      }

      if (!editUsername.trim()) {
        throw new Error("El nombre de usuario es obligatorio.");
      }

      return orgApi.updateCustomer(editingCustomerId, {
        username: editUsername.trim(),
        email: editEmail.trim() || null,
        password: editPassword.trim() || undefined,
        status: editStatus,
      });
    },
    onSuccess: async () => {
      setEditError(null);
      setEditingCustomerId(null);
      setEditPassword("");
      await queryClient.invalidateQueries({ queryKey: ["customers", orgSlug] });
    },
    onError: (error) => {
      setEditError(
        error instanceof Error ? error.message : "No se pudo editar el cliente."
      );
    },
  });

  const deleteCustomer = useMutation({
    mutationFn: (customerId: string) => orgApi.deleteCustomer(customerId),
    onSuccess: async () => {
      setDeletingCustomer(null);
      await queryClient.invalidateQueries({ queryKey: ["customers", orgSlug] });
    },
  });

  function openEditCustomer(customer: (typeof customers)[number]) {
    setEditingCustomerId(customer.id);
    setEditUsername(customer.username);
    setEditEmail(customer.email ?? "");
    setEditPassword("");
    setEditPasswordVisible(false);
    setEditPasswordCopied(false);
    setEditStatus(customer.status || "active");
    setEditError(null);
  }

  function resetFilters() {
    setSearch("");
    setPlanFilter("all");
    setSubscriptionFilter("all");
    setAccessFilter("all");
    setSortBy("createdAt-desc");
  }

  function toggleUsernameSort() {
    setSortBy((current) =>
      current === "username-asc" ? "username-desc" : "username-asc"
    );
  }

  async function copyPassword() {
    if (!password) {
      return;
    }

    await navigator.clipboard.writeText(password);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }

  function generatePassword() {
    setPassword(randomPassword());
  }

  function generateEditPassword() {
    setEditPassword(randomPassword());
    setEditPasswordVisible(true);
  }

  async function copyEditPassword() {
    if (!editPassword) {
      return;
    }

    await navigator.clipboard.writeText(editPassword);
    setEditPasswordCopied(true);
    window.setTimeout(() => setEditPasswordCopied(false), 1200);
  }

  return (
    <Card className="border border-border ring-0">
      <CardContent className="flex flex-col gap-4">
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Nuevo cliente</SheetTitle>
              <SheetDescription>
                Crea el cliente, asigna plan y aprovisiona su acceso en
                servidor.
              </SheetDescription>
            </SheetHeader>
            <form
              className="px-4"
              onSubmit={(event) => {
                event.preventDefault();
                void createCustomer.mutateAsync();
              }}
            >
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="username">Nombre de usuario</FieldLabel>
                  <Input
                    id="username"
                    required
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="email">Correo (opcional)</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    placeholder="cliente@correo.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="password">Contraseña</FieldLabel>
                  <div className="relative">
                    <Input
                      id="password"
                      required
                      value={password}
                      type={isPasswordVisible ? "text" : "password"}
                      onChange={(event) => setPassword(event.target.value)}
                      className="pr-26"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute top-0 right-16 h-full px-2"
                      onClick={generatePassword}
                    >
                      <SparklesIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute top-0 right-8 h-full px-2"
                      onClick={() => setIsPasswordVisible((prev) => !prev)}
                    >
                      {isPasswordVisible ? <EyeOffIcon /> : <EyeIcon />}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute top-0 right-0 h-full px-2"
                      onClick={() => void copyPassword()}
                    >
                      {copied ? <CheckIcon /> : <CopyIcon />}
                    </Button>
                  </div>
                  <div className="mt-2 flex h-1 w-full gap-1">
                    {Array.from({ length: 5 }).map((_, index) => (
                      <span
                        key={index}
                        className={cn(
                          "h-full flex-1 rounded-full transition-all duration-300",
                          index < strengthScore
                            ? strengthColor(strengthScore)
                            : "bg-border"
                        )}
                      />
                    ))}
                  </div>
                  <FieldDescription>
                    Fortaleza: {strengthLabel(strengthScore)}
                  </FieldDescription>
                  <ul className="space-y-1 pt-1">
                    {checks.map((entry) => (
                      <li
                        key={entry.text}
                        className="flex items-center gap-2 text-xs"
                      >
                        {entry.met ? (
                          <CheckIcon className="text-green-600" />
                        ) : (
                          <XIcon className="text-muted-foreground" />
                        )}
                        <span
                          className={
                            entry.met
                              ? "text-green-600"
                              : "text-muted-foreground"
                          }
                        >
                          {entry.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Field>

                <Field>
                  <FieldLabel>Plan</FieldLabel>
                  <Select value={planId} onValueChange={setPlanId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un plan" />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {(plansQuery.data?.data ?? []).map((plan) => (
                        <SelectItem key={plan.id} value={plan.id}>
                          {plan.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel>Inicio de la suscripción</FieldLabel>
                  <Select
                    value={startWithTrial ? "trial" : "active"}
                    onValueChange={(value) =>
                      setStartWithTrial(value === "trial")
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="trial">
                        Con prueba (si aplica)
                      </SelectItem>
                      <SelectItem value="active">Activo inmediato</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>

                {planId ? (
                  <Field>
                    <FieldLabel>Asignación de servidor</FieldLabel>
                    {planServersQuery.isPending ? (
                      <FieldDescription>
                        Cargando configuración del plan...
                      </FieldDescription>
                    ) : autoAssign ? (
                      <FieldDescription>
                        Este plan está en modo automático. Se asignará el
                        servidor con menor cantidad de usuarios.
                      </FieldDescription>
                    ) : (
                      <Select value={serverId} onValueChange={setServerId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecciona servidor" />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          {availableServers.map((server) => (
                            <SelectItem key={server.id} value={server.id}>
                              {server.name} ({server.provider.toUpperCase()})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                ) : null}

                <Field orientation="horizontal">
                  <FieldLabel htmlFor="register-payment">
                    Registrar pago ahora
                  </FieldLabel>
                  <Switch
                    id="register-payment"
                    checked={registerPayment}
                    onCheckedChange={setRegisterPayment}
                  />
                </Field>

                {registerPayment ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="payment-amount">
                        Monto del pago ({currency})
                      </FieldLabel>
                      <NumberInput
                        id="payment-amount"
                        decimalScale={2}
                        fixedDecimalScale
                        min={0}
                        max={100000}
                        stepper={1}
                        value={paymentAmount}
                        onValueChange={(value) => setPaymentAmount(value ?? 0)}
                      />
                    </Field>
                    <Field>
                      <FieldLabel>Método</FieldLabel>
                      <Select
                        value={paymentMethod}
                        onValueChange={setPaymentMethod}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent position="popper">
                          <SelectItem value="cash">Efectivo</SelectItem>
                          <SelectItem value="bank_transfer">
                            Transferencia
                          </SelectItem>
                          <SelectItem value="zelle">Zelle</SelectItem>
                          <SelectItem value="paypal">PayPal</SelectItem>
                          <SelectItem value="other">Otro</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="payment-reference">
                        Referencia
                      </FieldLabel>
                      <Input
                        id="payment-reference"
                        value={paymentReference}
                        onChange={(event) =>
                          setPaymentReference(event.target.value)
                        }
                      />
                    </Field>
                  </>
                ) : null}

                {formError ? (
                  <FieldDescription className="text-destructive">
                    {formError}
                  </FieldDescription>
                ) : null}

                <Field>
                  <Button type="submit" disabled={createCustomer.isPending}>
                    {createCustomer.isPending ? "Guardando..." : "Guardar"}
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          </SheetContent>
        </Sheet>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar cliente, correo, plan o servidor"
            className="min-w-64 flex-1"
          />
          <Select value={planFilter} onValueChange={setPlanFilter}>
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
            value={subscriptionFilter}
            onValueChange={setSubscriptionFilter}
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
              <SelectItem value="none">Sin suscripción</SelectItem>
            </SelectContent>
          </Select>
          <Select value={accessFilter} onValueChange={setAccessFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Acceso" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">Todos los accesos</SelectItem>
              <SelectItem value="active">Activo</SelectItem>
              <SelectItem value="disabled">Deshabilitado</SelectItem>
              <SelectItem value="provisioning">Provisionando</SelectItem>
              <SelectItem value="none">Sin acceso</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={sortBy.startsWith("createdAt") ? sortBy : "createdAt-desc"}
            onValueChange={setSortBy}
          >
            <SelectTrigger>
              <SelectValue placeholder="Orden" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="createdAt-desc">Más recientes</SelectItem>
              <SelectItem value="createdAt-asc">Más antiguos</SelectItem>
            </SelectContent>
          </Select>
          {hasCustomFilters ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={resetFilters}
              title="Limpiar filtros"
            >
              <FilterXIcon />
            </Button>
          ) : null}
          <Button
            type="button"
            size="default"
            className="ml-auto h-8"
            onClick={() => setIsOpen(true)}
          >
            <PlusIcon />
            Registrar nuevo
          </Button>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 hover:text-foreground"
                  onClick={toggleUsernameSort}
                  title="Ordenar por usuario"
                >
                  Usuario
                  <span className="inline-flex flex-col leading-none">
                    <ArrowUpIcon
                      className={cn(
                        "size-3",
                        sortBy === "username-asc"
                          ? "text-foreground"
                          : "text-muted-foreground/50"
                      )}
                    />
                    <ArrowDownIcon
                      className={cn(
                        "size-3 -mt-0.5",
                        sortBy === "username-desc"
                          ? "text-foreground"
                          : "text-muted-foreground/50"
                      )}
                    />
                  </span>
                </button>
              </TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Plan activo</TableHead>
              <TableHead>Servidor</TableHead>
              <TableHead>Suscripción</TableHead>
              <TableHead>Acceso</TableHead>
              <TableHead className="w-16 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredCustomers.map((customer) => (
              <TableRow key={customer.id}>
                <TableCell>{customer.username}</TableCell>
                <TableCell>{customer.email ?? "-"}</TableCell>
                <TableCell>{customer.planName ?? "-"}</TableCell>
                <TableCell>{customer.serverName ?? "-"}</TableCell>
                <TableCell>{customer.subscriptionStatus ?? "-"}</TableCell>
                <TableCell>{customer.accessStatus ?? "-"}</TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm">
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem
                        onSelect={() => openEditCustomer(customer)}
                      >
                        <PencilIcon />
                        Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() =>
                          setDeletingCustomer({
                            id: customer.id,
                            username: customer.username,
                          })
                        }
                      >
                        <Trash2Icon />
                        Eliminar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <Sheet
          open={Boolean(editingCustomerId)}
          onOpenChange={(open) => {
            if (!open) {
              setEditingCustomerId(null);
              setEditError(null);
              setEditPassword("");
              setEditPasswordVisible(false);
              setEditPasswordCopied(false);
            }
          }}
        >
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Editar cliente</SheetTitle>
              <SheetDescription>
                Actualiza los datos del cliente y su contraseña.
              </SheetDescription>
            </SheetHeader>
            <form
              className="px-4"
              onSubmit={(event) => {
                event.preventDefault();
                void updateCustomer.mutateAsync();
              }}
            >
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="edit-username">Usuario</FieldLabel>
                  <Input
                    id="edit-username"
                    value={editUsername}
                    onChange={(event) => setEditUsername(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-email">
                    Correo (opcional)
                  </FieldLabel>
                  <Input
                    id="edit-email"
                    type="email"
                    value={editEmail}
                    onChange={(event) => setEditEmail(event.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-password">
                    Contraseña (opcional)
                  </FieldLabel>
                  <div className="relative">
                    <Input
                      id="edit-password"
                      type={editPasswordVisible ? "text" : "password"}
                      value={editPassword}
                      onChange={(event) => setEditPassword(event.target.value)}
                      placeholder="Solo si deseas cambiarla"
                      className="pr-26"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute top-0 right-16 h-full px-2"
                      onClick={generateEditPassword}
                    >
                      <SparklesIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute top-0 right-8 h-full px-2"
                      onClick={() => setEditPasswordVisible((prev) => !prev)}
                    >
                      {editPasswordVisible ? <EyeOffIcon /> : <EyeIcon />}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      className="absolute top-0 right-0 h-full px-2"
                      onClick={() => void copyEditPassword()}
                    >
                      {editPasswordCopied ? <CheckIcon /> : <CopyIcon />}
                    </Button>
                  </div>
                </Field>
                <Field>
                  <FieldLabel>Estado</FieldLabel>
                  <Select value={editStatus} onValueChange={setEditStatus}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="active">Activo</SelectItem>
                      <SelectItem value="disabled">Deshabilitado</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                {editError ? (
                  <FieldDescription className="text-destructive">
                    {editError}
                  </FieldDescription>
                ) : null}
                <Field>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditingCustomerId(null)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" disabled={updateCustomer.isPending}>
                      {updateCustomer.isPending
                        ? "Guardando..."
                        : "Guardar cambios"}
                    </Button>
                  </div>
                </Field>
              </FieldGroup>
            </form>
          </SheetContent>
        </Sheet>

        <AlertDialog
          open={Boolean(deletingCustomer)}
          onOpenChange={(open) => {
            if (!open && !deleteCustomer.isPending) {
              setDeletingCustomer(null);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Eliminar cliente</AlertDialogTitle>
              <AlertDialogDescription>
                {deletingCustomer
                  ? `Esta acción eliminará al cliente ${deletingCustomer.username} y no se puede deshacer.`
                  : "Esta acción no se puede deshacer."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteCustomer.isPending}>
                Cancelar
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={deleteCustomer.isPending}
                onClick={() => {
                  if (!deletingCustomer) {
                    return;
                  }

                  void deleteCustomer.mutateAsync(deletingCustomer.id);
                }}
              >
                {deleteCustomer.isPending ? "Eliminando..." : "Eliminar"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/$orgSlug/customers/")({
  component: CustomersPage,
});
