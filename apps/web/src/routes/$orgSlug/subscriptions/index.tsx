import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { orgApi } from "@/lib/org-api";

function SubscriptionsPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [planId, setPlanId] = useState("");
  const [startWithTrial, setStartWithTrial] = useState(true);

  const customersQuery = useQuery({
    queryKey: ["customers", orgSlug],
    queryFn: () => orgApi.listCustomers(),
  });
  const plansQuery = useQuery({
    queryKey: ["plans", orgSlug],
    queryFn: () => orgApi.listPlans(),
  });
  const subscriptionsQuery = useQuery({
    queryKey: ["subscriptions", orgSlug],
    queryFn: () => orgApi.listSubscriptions(),
  });
  const settingsQuery = useQuery({
    queryKey: ["settings", orgSlug],
    queryFn: () => orgApi.getSettings(),
  });

  const timeZone = settingsQuery.data?.data?.timezone ?? "UTC";

  const createSubscription = useMutation({
    mutationFn: () =>
      orgApi.createSubscription({
        customerId,
        planId,
        startWithTrial,
      }),
    onSuccess: async () => {
      setIsOpen(false);
      await queryClient.invalidateQueries({
        queryKey: ["subscriptions", orgSlug],
      });
    },
  });

  return (
    <Card className="border border-border ring-0">
      <CardHeader>
        <CardTitle>Suscripciones</CardTitle>
        <CardDescription>
          Asigna y controla membresías por cliente.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button>Nueva suscripción</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Nueva suscripción</SheetTitle>
                <SheetDescription>
                  Asigna un plan a un cliente.
                </SheetDescription>
              </SheetHeader>
              <form
                className="px-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createSubscription.mutateAsync();
                }}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel>Cliente</FieldLabel>
                    <Select value={customerId} onValueChange={setCustomerId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona cliente" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {(customersQuery.data?.data ?? []).map((customer) => (
                          <SelectItem key={customer.id} value={customer.id}>
                            {customer.username}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel>Plan</FieldLabel>
                    <Select value={planId} onValueChange={setPlanId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona plan" />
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
                    <FieldLabel>Inicio</FieldLabel>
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
                          Con trial/demo (si existe)
                        </SelectItem>
                        <SelectItem value="active">Activo inmediato</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <Button
                      type="submit"
                      disabled={createSubscription.isPending}
                    >
                      {createSubscription.isPending
                        ? "Guardando..."
                        : "Guardar"}
                    </Button>
                  </Field>
                </FieldGroup>
              </form>
            </SheetContent>
          </Sheet>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cliente</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Vence</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(subscriptionsQuery.data?.data ?? []).map((subscription) => (
              <TableRow key={subscription.id}>
                <TableCell>{subscription.customerName}</TableCell>
                <TableCell>{subscription.planName}</TableCell>
                <TableCell>{subscription.status}</TableCell>
                <TableCell>
                  {new Intl.DateTimeFormat("es", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone,
                  }).format(new Date(subscription.currentPeriodEnd))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/$orgSlug/subscriptions/")({
  component: SubscriptionsPage,
});
