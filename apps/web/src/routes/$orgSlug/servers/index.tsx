import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FilterXIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

function ServersPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const [isOpen, setIsOpen] = useState(false);
  const [provider, setProvider] = useState<"emby" | "jellyfin">("emby");
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiToken, setApiToken] = useState("");
  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name-asc");

  const serversQuery = useQuery({
    queryKey: ["servers", orgSlug],
    queryFn: () => orgApi.listServers(),
  });

  const createServer = useMutation({
    mutationFn: () =>
      orgApi.createServer({ provider, name, baseUrl, apiToken }),
    onSuccess: async () => {
      setName("");
      setBaseUrl("");
      setApiToken("");
      setIsOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["servers", orgSlug] });
    },
  });

  const servers = useMemo(
    () => serversQuery.data?.data ?? [],
    [serversQuery.data?.data]
  );

  const filteredServers = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const output = servers.filter((server) => {
      if (providerFilter !== "all" && server.provider !== providerFilter) {
        return false;
      }

      if (activeFilter === "active" && !server.isActive) {
        return false;
      }

      if (activeFilter === "inactive" && server.isActive) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      return [server.name, server.provider, server.baseUrl]
        .join(" ")
        .toLowerCase()
        .includes(normalizedSearch);
    });

    output.sort((a, b) => {
      if (sortBy === "name-desc") return b.name.localeCompare(a.name);
      if (sortBy === "provider-asc")
        return a.provider.localeCompare(b.provider);
      if (sortBy === "provider-desc")
        return b.provider.localeCompare(a.provider);
      return a.name.localeCompare(b.name);
    });

    return output;
  }, [activeFilter, providerFilter, search, servers, sortBy]);

  const hasCustomFilters =
    search.trim().length > 0 ||
    providerFilter !== "all" ||
    activeFilter !== "all" ||
    sortBy !== "name-asc";

  function resetFilters() {
    setSearch("");
    setProviderFilter("all");
    setActiveFilter("all");
    setSortBy("name-asc");
  }

  return (
    <Card className="border border-border ring-0">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, proveedor o URL"
            className="min-w-64 flex-1"
          />
          <Select value={providerFilter} onValueChange={setProviderFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Proveedor" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="emby">Emby</SelectItem>
              <SelectItem value="jellyfin">Jellyfin</SelectItem>
            </SelectContent>
          </Select>
          <Select value={activeFilter} onValueChange={setActiveFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Estado" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="active">Activos</SelectItem>
              <SelectItem value="inactive">Inactivos</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={setSortBy}>
            <SelectTrigger>
              <SelectValue placeholder="Orden" />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="name-asc">Nombre A-Z</SelectItem>
              <SelectItem value="name-desc">Nombre Z-A</SelectItem>
              <SelectItem value="provider-asc">Proveedor A-Z</SelectItem>
              <SelectItem value="provider-desc">Proveedor Z-A</SelectItem>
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
                Nuevo servidor
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Nuevo servidor</SheetTitle>
                <SheetDescription>
                  Conecta un servidor Emby o Jellyfin.
                </SheetDescription>
              </SheetHeader>
              <form
                className="px-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void createServer.mutateAsync();
                }}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel>Proveedor</FieldLabel>
                    <Select
                      value={provider}
                      onValueChange={(value) =>
                        setProvider(value as "emby" | "jellyfin")
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value="emby">Emby</SelectItem>
                        <SelectItem value="jellyfin">Jellyfin</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="server-name">Nombre</FieldLabel>
                    <Input
                      id="server-name"
                      required
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="base-url">Base URL</FieldLabel>
                    <Input
                      id="base-url"
                      required
                      value={baseUrl}
                      onChange={(event) => setBaseUrl(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="token">Token/API key</FieldLabel>
                    <Input
                      id="token"
                      value={apiToken}
                      onChange={(event) => setApiToken(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <Button type="submit" disabled={createServer.isPending}>
                      {createServer.isPending ? "Guardando..." : "Guardar"}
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
              <TableHead>Nombre</TableHead>
              <TableHead>Proveedor</TableHead>
              <TableHead>URL</TableHead>
              <TableHead>Activo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredServers.map((server) => (
              <TableRow key={server.id}>
                <TableCell>{server.name}</TableCell>
                <TableCell className="uppercase">{server.provider}</TableCell>
                <TableCell>{server.baseUrl}</TableCell>
                <TableCell>{server.isActive ? "Sí" : "No"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export const Route = createFileRoute("/$orgSlug/servers/")({
  component: ServersPage,
});
