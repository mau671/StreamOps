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

function AccessPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [serverId, setServerId] = useState("");
  const [subscriptionId, setSubscriptionId] = useState("__none");
  const [username, setUsername] = useState("");

  const customersQuery = useQuery({
    queryKey: ["customers", orgSlug],
    queryFn: () => orgApi.listCustomers(),
  });
  const serversQuery = useQuery({
    queryKey: ["servers", orgSlug],
    queryFn: () => orgApi.listServers(),
  });
  const subscriptionsQuery = useQuery({
    queryKey: ["subscriptions", orgSlug],
    queryFn: () => orgApi.listSubscriptions(),
  });
  const accessQuery = useQuery({
    queryKey: ["access", orgSlug],
    queryFn: () => orgApi.listAccess(),
  });

  const createAccess = useMutation({
    mutationFn: () =>
      orgApi.createAccess({
        customerId,
        serverId,
        subscriptionId:
          subscriptionId === "__none" ? undefined : subscriptionId,
        username,
      }),
    onSuccess: async () => {
      setUsername("");
      setIsOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["access", orgSlug] });
    },
  });

  return (
    <Card className="border border-border ring-0">
      <CardHeader>
        <CardTitle>Accesos</CardTitle>
        <CardDescription>
          Usuarios remotos en servidores Emby/Jellyfin.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div>
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button>Nuevo acceso</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Asignar acceso</SheetTitle>
                <SheetDescription>
                  Relaciona cliente, servidor y usuario remoto.
                </SheetDescription>
              </SheetHeader>
              <form
                className="px-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createAccess.mutateAsync();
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
                    <FieldLabel>Servidor</FieldLabel>
                    <Select value={serverId} onValueChange={setServerId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona servidor" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {(serversQuery.data?.data ?? []).map((server) => (
                          <SelectItem key={server.id} value={server.id}>
                            {server.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel>Suscripción (opcional)</FieldLabel>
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
                    <FieldLabel htmlFor="username">Usuario remoto</FieldLabel>
                    <Input
                      id="username"
                      required
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <Button type="submit" disabled={createAccess.isPending}>
                      {createAccess.isPending ? "Guardando..." : "Guardar"}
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
              <TableHead>Servidor</TableHead>
              <TableHead>Usuario</TableHead>
              <TableHead>Proveedor</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(accessQuery.data?.data ?? []).map((access) => (
              <TableRow key={access.id}>
                <TableCell>{access.customerName}</TableCell>
                <TableCell>{access.serverName}</TableCell>
                <TableCell>{access.username}</TableCell>
                <TableCell>{access.provider}</TableCell>
                <TableCell>{access.status}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/$orgSlug/access/")({
  component: AccessPage,
});
