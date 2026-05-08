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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { orgApi } from "@/lib/org-api";

function BillingPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [subscriptionId, setSubscriptionId] = useState("__none");
  const [amount, setAmount] = useState(10);
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");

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
  const settingsQuery = useQuery({
    queryKey: ["settings", orgSlug],
    queryFn: () => orgApi.getSettings(),
  });

  const currency = settingsQuery.data?.data?.currency ?? "USD";

  const createPayment = useMutation({
    mutationFn: () =>
      orgApi.createPayment({
        customerId,
        subscriptionId:
          subscriptionId === "__none" ? undefined : subscriptionId,
        amount,
        method,
        reference: reference || undefined,
      }),
    onSuccess: async () => {
      setReference("");
      setIsOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["payments", orgSlug] });
    },
  });

  const confirmPayment = useMutation({
    mutationFn: (paymentId: string) => orgApi.confirmPayment(paymentId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["payments", orgSlug] });
      await queryClient.invalidateQueries({
        queryKey: ["subscriptions", orgSlug],
      });
      await queryClient.invalidateQueries({ queryKey: ["access", orgSlug] });
    },
  });

  return (
    <Card className="border border-border ring-0">
      <CardHeader>
        <CardTitle>Facturación</CardTitle>
        <CardDescription>Pagos manuales y renovaciones.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button>Nuevo pago</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Registrar pago manual</SheetTitle>
                <SheetDescription>
                  Crea un pago pendiente que luego podrás confirmar.
                </SheetDescription>
              </SheetHeader>
              <form
                className="px-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createPayment.mutateAsync();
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
                    <FieldLabel>Suscripción</FieldLabel>
                    <Select
                      value={subscriptionId}
                      onValueChange={setSubscriptionId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Sin vincular" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value="__none">Sin vincular</SelectItem>
                        {(subscriptionsQuery.data?.data ?? []).map(
                          (subscription) => (
                            <SelectItem
                              key={subscription.id}
                              value={subscription.id}
                            >
                              {subscription.customerName} -{" "}
                              {subscription.planName}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="amount">Monto ({currency})</FieldLabel>
                    <NumberInput
                      id="amount"
                      decimalScale={2}
                      fixedDecimalScale
                      min={0}
                      max={100000}
                      stepper={1}
                      value={amount}
                      onValueChange={(value) => setAmount(value ?? 0)}
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel>Método</FieldLabel>
                    <Select value={method} onValueChange={setMethod}>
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
                    <FieldLabel htmlFor="reference">Referencia</FieldLabel>
                    <Input
                      id="reference"
                      value={reference}
                      onChange={(event) => setReference(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <Button type="submit" disabled={createPayment.isPending}>
                      {createPayment.isPending ? "Guardando..." : "Guardar"}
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
              <TableHead>Monto</TableHead>
              <TableHead>Método</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Referencia</TableHead>
              <TableHead>Acción</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(paymentsQuery.data?.data ?? []).map((payment) => (
              <TableRow key={payment.id}>
                <TableCell>{payment.customerName}</TableCell>
                <TableCell>
                  {new Intl.NumberFormat("es", {
                    style: "currency",
                    currency: payment.currency,
                  }).format(payment.amountCents / 100)}
                </TableCell>
                <TableCell>{payment.method}</TableCell>
                <TableCell>{payment.status}</TableCell>
                <TableCell>{payment.reference ?? "-"}</TableCell>
                <TableCell>
                  {payment.status === "pending" ? (
                    <Button
                      size="sm"
                      onClick={() =>
                        void confirmPayment.mutateAsync(payment.id)
                      }
                      disabled={confirmPayment.isPending}
                    >
                      Confirmar
                    </Button>
                  ) : (
                    "-"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/$orgSlug/billing/")({
  component: BillingPage,
});
