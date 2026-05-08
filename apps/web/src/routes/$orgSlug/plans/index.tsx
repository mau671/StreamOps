import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FilterXIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  SheetTrigger,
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

function toggleId(list: string[], id: string) {
  if (list.includes(id)) {
    return list.filter((entry) => entry !== id);
  }

  return [...list, id];
}

function PlansPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);

  const [name, setName] = useState("");
  const [price, setPrice] = useState(10);
  const [intervalUnit, setIntervalUnit] = useState<
    "day" | "week" | "month" | "year"
  >("month");
  const [intervalCount, setIntervalCount] = useState(1);
  const [trialDays, setTrialDays] = useState(0);
  const [maxUsers, setMaxUsers] = useState(1);
  const [maxConcurrentStreams, setMaxConcurrentStreams] = useState(1);
  const [selectedServerIds, setSelectedServerIds] = useState<string[]>([]);
  const [autoAssignLeastLoaded, setAutoAssignLeastLoaded] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [assignmentServerIds, setAssignmentServerIds] = useState<string[]>([]);
  const [assignmentAutoAssign, setAssignmentAutoAssign] = useState(false);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name-asc");

  const plansQuery = useQuery({
    queryKey: ["plans", orgSlug],
    queryFn: () => orgApi.listPlans(),
  });

  const settingsQuery = useQuery({
    queryKey: ["settings", orgSlug],
    queryFn: () => orgApi.getSettings(),
  });

  const serversQuery = useQuery({
    queryKey: ["servers", orgSlug],
    queryFn: () => orgApi.listServers(),
  });

  const assignmentQuery = useQuery({
    queryKey: ["plan-server-assignment", orgSlug, editingPlanId],
    queryFn: () => orgApi.getPlanServerAssignment(editingPlanId ?? ""),
    enabled: Boolean(editingPlanId),
  });

  const currency = settingsQuery.data?.data?.currency ?? "USD";
  const activeServers = useMemo(
    () => (serversQuery.data?.data ?? []).filter((server) => server.isActive),
    [serversQuery.data?.data]
  );

  const plans = useMemo(
    () => plansQuery.data?.data ?? [],
    [plansQuery.data?.data]
  );

  const filteredPlans = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    const output = plans.filter((plan) => {
      if (assignmentFilter === "auto" && !plan.autoAssignLeastLoaded) {
        return false;
      }

      if (assignmentFilter === "manual" && plan.autoAssignLeastLoaded) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      return [
        plan.name,
        plan.code,
        plan.intervalUnit,
        plan.currency,
        plan.autoAssignLeastLoaded ? "automatica" : "manual",
      ]
        .join(" ")
        .toLowerCase()
        .includes(normalizedSearch);
    });

    output.sort((a, b) => {
      if (sortBy === "name-desc") return b.name.localeCompare(a.name);
      if (sortBy === "price-asc") return a.priceCents - b.priceCents;
      if (sortBy === "price-desc") return b.priceCents - a.priceCents;
      if (sortBy === "servers-desc")
        return b.assignedServers - a.assignedServers;
      if (sortBy === "servers-asc")
        return a.assignedServers - b.assignedServers;
      return a.name.localeCompare(b.name);
    });

    return output;
  }, [assignmentFilter, plans, search, sortBy]);

  const hasCustomFilters =
    search.trim().length > 0 ||
    assignmentFilter !== "all" ||
    sortBy !== "name-asc";

  useEffect(() => {
    if (!assignmentQuery.data?.data) {
      return;
    }

    setAssignmentAutoAssign(assignmentQuery.data.data.autoAssignLeastLoaded);
    setAssignmentServerIds(
      assignmentQuery.data.data.servers
        .filter((server) => Boolean(server.selected))
        .map((server) => server.id)
    );
  }, [assignmentQuery.data]);

  const createPlan = useMutation({
    mutationFn: () => {
      if (selectedServerIds.length === 0) {
        throw new Error("Debes asociar al menos un servidor al plan.");
      }

      return orgApi.createPlan({
        name,
        price,
        intervalUnit,
        intervalCount,
        trialDays: trialDays > 0 ? trialDays : null,
        maxUsers,
        maxConcurrentStreams,
        autoDisableOnExpiry: true,
        autoAssignLeastLoaded,
        serverIds: selectedServerIds,
      });
    },
    onSuccess: async () => {
      setName("");
      setSelectedServerIds([]);
      setAutoAssignLeastLoaded(true);
      setFormError(null);
      setIsOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["plans", orgSlug] });
    },
    onError: (error) => {
      setFormError(
        error instanceof Error ? error.message : "No se pudo crear el plan."
      );
    },
  });

  const updatePlanAssignment = useMutation({
    mutationFn: async () => {
      if (!editingPlanId) {
        throw new Error("No hay plan seleccionado.");
      }

      if (assignmentServerIds.length === 0) {
        throw new Error("Debes seleccionar al menos un servidor.");
      }

      await orgApi.updatePlanServerAssignment(editingPlanId, {
        serverIds: assignmentServerIds,
        autoAssignLeastLoaded: assignmentAutoAssign,
      });
    },
    onSuccess: async () => {
      setAssignmentError(null);
      setIsAssignOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["plans", orgSlug] });
      await queryClient.invalidateQueries({
        queryKey: ["plan-server-assignment", orgSlug, editingPlanId],
      });
    },
    onError: (error) => {
      setAssignmentError(
        error instanceof Error
          ? error.message
          : "No se pudo actualizar el plan."
      );
    },
  });

  function openAssignment(planId: string) {
    setAssignmentError(null);
    setEditingPlanId(planId);
    setIsAssignOpen(true);
  }

  function resetFilters() {
    setSearch("");
    setAssignmentFilter("all");
    setSortBy("name-asc");
  }

  return (
    <Card className="border border-border ring-0">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar plan, código, intervalo o moneda"
            className="min-w-64 flex-1"
          />
          <Select value={assignmentFilter} onValueChange={setAssignmentFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Asignación" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="auto">Automática</SelectItem>
              <SelectItem value="manual">Manual</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger>
              <SelectValue placeholder="Orden" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="name-asc">Nombre A-Z</SelectItem>
              <SelectItem value="name-desc">Nombre Z-A</SelectItem>
              <SelectItem value="price-asc">Precio menor</SelectItem>
              <SelectItem value="price-desc">Precio mayor</SelectItem>
              <SelectItem value="servers-desc">Más servidores</SelectItem>
              <SelectItem value="servers-asc">Menos servidores</SelectItem>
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

          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button className="ml-auto">
                <PlusIcon />
                Nuevo plan
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Nuevo plan</SheetTitle>
                <SheetDescription>
                  Crea el plan y define en qué servidores se puede activar.
                </SheetDescription>
              </SheetHeader>
              <form
                className="px-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createPlan.mutateAsync();
                }}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="name">Nombre</FieldLabel>
                    <Input
                      id="name"
                      required
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="price">Precio ({currency})</FieldLabel>
                    <NumberInput
                      id="price"
                      decimalScale={2}
                      fixedDecimalScale
                      min={0}
                      max={100000}
                      stepper={1}
                      value={price}
                      onValueChange={(value) => setPrice(value ?? 0)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Unidad</FieldLabel>
                    <Select
                      value={intervalUnit}
                      onValueChange={(value) =>
                        setIntervalUnit(
                          value as "day" | "week" | "month" | "year"
                        )
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value="day">Día</SelectItem>
                        <SelectItem value="week">Semana</SelectItem>
                        <SelectItem value="month">Mes</SelectItem>
                        <SelectItem value="year">Año</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="interval-count">
                      Cada cuánto
                    </FieldLabel>
                    <NumberInput
                      id="interval-count"
                      min={1}
                      max={365}
                      stepper={1}
                      value={intervalCount}
                      onValueChange={(value) => setIntervalCount(value ?? 1)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="trial-days">Días de prueba</FieldLabel>
                    <NumberInput
                      id="trial-days"
                      min={0}
                      max={90}
                      stepper={1}
                      value={trialDays}
                      onValueChange={(value) => setTrialDays(value ?? 0)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="max-users">Máximo usuarios</FieldLabel>
                    <NumberInput
                      id="max-users"
                      min={1}
                      max={5000}
                      stepper={1}
                      value={maxUsers}
                      onValueChange={(value) => setMaxUsers(value ?? 1)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="max-streams">
                      Reproducciones simultáneas
                    </FieldLabel>
                    <NumberInput
                      id="max-streams"
                      min={1}
                      max={50}
                      stepper={1}
                      value={maxConcurrentStreams}
                      onValueChange={(value) =>
                        setMaxConcurrentStreams(value ?? 1)
                      }
                    />
                  </Field>

                  <Field orientation="horizontal">
                    <FieldLabel htmlFor="auto-assign">
                      Asignar automáticamente al servidor con menos usuarios
                    </FieldLabel>
                    <Switch
                      id="auto-assign"
                      checked={autoAssignLeastLoaded}
                      onCheckedChange={setAutoAssignLeastLoaded}
                    />
                  </Field>

                  <Field>
                    <FieldLabel>
                      Servidores habilitados para este plan
                    </FieldLabel>
                    <div className="grid gap-2">
                      {activeServers.length === 0 ? (
                        <FieldDescription>
                          No hay servidores activos. Crea uno primero en la
                          sección de servidores.
                        </FieldDescription>
                      ) : (
                        activeServers.map((server) => {
                          const selected = selectedServerIds.includes(
                            server.id
                          );

                          return (
                            <button
                              key={server.id}
                              type="button"
                              className={cn(
                                "flex items-center justify-between rounded-md border px-3 py-2 text-left text-sm",
                                selected
                                  ? "border-primary bg-primary/10"
                                  : "border-border hover:bg-muted/50"
                              )}
                              onClick={() =>
                                setSelectedServerIds((current) =>
                                  toggleId(current, server.id)
                                )
                              }
                            >
                              <span>{server.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {server.provider.toUpperCase()}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </Field>

                  {formError ? (
                    <FieldDescription className="text-destructive">
                      {formError}
                    </FieldDescription>
                  ) : null}

                  <Field>
                    <Button type="submit" disabled={createPlan.isPending}>
                      {createPlan.isPending ? "Guardando..." : "Guardar"}
                    </Button>
                  </Field>
                </FieldGroup>
              </form>
            </SheetContent>
          </Sheet>

          <Sheet
            open={isAssignOpen}
            onOpenChange={(open) => {
              setIsAssignOpen(open);

              if (!open) {
                setEditingPlanId(null);
                setAssignmentError(null);
              }
            }}
          >
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Configurar asignación de servidores</SheetTitle>
                <SheetDescription>
                  Ajusta los servidores permitidos y el modo de asignación.
                </SheetDescription>
              </SheetHeader>

              <div className="px-4">
                <FieldGroup>
                  <Field orientation="horizontal">
                    <FieldLabel htmlFor="edit-auto-assign">
                      Asignación automática por menor carga
                    </FieldLabel>
                    <Switch
                      id="edit-auto-assign"
                      checked={assignmentAutoAssign}
                      onCheckedChange={setAssignmentAutoAssign}
                      disabled={assignmentQuery.isPending}
                    />
                  </Field>

                  <Field>
                    <FieldLabel>Servidores disponibles</FieldLabel>
                    <div className="grid gap-2">
                      {(assignmentQuery.data?.data?.servers ?? []).map(
                        (server) => {
                          const selected = assignmentServerIds.includes(
                            server.id
                          );

                          return (
                            <button
                              key={server.id}
                              type="button"
                              className={cn(
                                "flex items-center justify-between rounded-md border px-3 py-2 text-left text-sm",
                                selected
                                  ? "border-primary bg-primary/10"
                                  : "border-border hover:bg-muted/50"
                              )}
                              onClick={() =>
                                setAssignmentServerIds((current) =>
                                  toggleId(current, server.id)
                                )
                              }
                            >
                              <span>{server.name}</span>
                              <span className="text-xs text-muted-foreground">
                                {server.provider.toUpperCase()} ·{" "}
                                {server.activeUsers} usuarios
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </Field>

                  {assignmentError ? (
                    <FieldDescription className="text-destructive">
                      {assignmentError}
                    </FieldDescription>
                  ) : null}

                  <Field>
                    <Button
                      type="button"
                      disabled={
                        updatePlanAssignment.isPending ||
                        assignmentQuery.isPending
                      }
                      onClick={() => void updatePlanAssignment.mutateAsync()}
                    >
                      {updatePlanAssignment.isPending
                        ? "Guardando..."
                        : "Guardar cambios"}
                    </Button>
                  </Field>
                </FieldGroup>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Precio</TableHead>
              <TableHead>Ciclo</TableHead>
              <TableHead>Asignación</TableHead>
              <TableHead>Servidores</TableHead>
              <TableHead>Acción</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredPlans.map((plan) => (
              <TableRow key={plan.id}>
                <TableCell>{plan.name}</TableCell>
                <TableCell>
                  {new Intl.NumberFormat("es", {
                    style: "currency",
                    currency: plan.currency,
                  }).format(plan.priceCents / 100)}
                </TableCell>
                <TableCell>
                  {plan.intervalCount} {plan.intervalUnit}
                </TableCell>
                <TableCell>
                  {plan.autoAssignLeastLoaded
                    ? "Automática (menor carga)"
                    : "Manual"}
                </TableCell>
                <TableCell>{plan.assignedServers}</TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openAssignment(plan.id)}
                  >
                    Configurar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/$orgSlug/plans/")({
  component: PlansPage,
});
