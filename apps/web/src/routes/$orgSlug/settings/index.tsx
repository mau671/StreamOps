import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { authClient } from "@/lib/auth-client";
import { orgApi } from "@/lib/org-api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function SettingFieldCard({
  title,
  description,
  field,
  footer,
  onSave,
  saveDisabled,
  saveLabel = "Guardar",
  hideSaveButton = false,
}: {
  title: string;
  description: string;
  field: React.ReactNode;
  footer: React.ReactNode;
  onSave?: () => void;
  saveDisabled?: boolean;
  saveLabel?: string;
  hideSaveButton?: boolean;
}) {
  return (
    <Card className="overflow-hidden border border-border py-0 ring-0 gap-0">
      <CardContent className="p-0">
        <div className="space-y-4 p-5">
          <div className="space-y-2">
            <h3 className="text-lg font-semibold">{title}</h3>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          <div className="max-w-md">{field}</div>
        </div>
        <div className="flex items-center justify-between gap-4 border-t bg-muted/25 px-5 py-2.5">
          <p className="text-sm text-muted-foreground">{footer}</p>
          {hideSaveButton ? null : (
            <Button
              type="button"
              variant="outline"
              onClick={onSave}
              disabled={saveDisabled}
            >
              {saveLabel}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function SettingsPage() {
  const { orgSlug } = Route.useParams();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const { theme, setTheme } = useTheme();

  const settingsQuery = useQuery({
    queryKey: ["settings", orgSlug],
    queryFn: () => orgApi.getSettings(),
  });

  const [currency, setCurrency] = useState("USD");
  const [timezone, setTimezone] = useState("UTC");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [appearanceTheme, setAppearanceTheme] = useState<
    "light" | "dark" | "system"
  >("system");
  const [density, setDensity] = useState<"comfortable" | "compact">(
    "comfortable"
  );

  useEffect(() => {
    if (!settingsQuery.data?.data) {
      return;
    }

    setCurrency(settingsQuery.data.data.currency);
    setTimezone(settingsQuery.data.data.timezone);
  }, [settingsQuery.data]);

  useEffect(() => {
    const user = session?.user;
    setDisplayName(user?.name ?? "");
    setUsername(user?.email?.split("@")[0] ?? "");
  }, [session?.user]);

  useEffect(() => {
    setAppearanceTheme(theme ?? "system");
  }, [theme]);

  useEffect(() => {
    const storedDensity = localStorage.getItem("ui-density");
    if (storedDensity === "comfortable" || storedDensity === "compact") {
      setDensity(storedDensity);
      document.body.dataset.uiDensity = storedDensity;
    }
  }, []);

  const updateSettings = useMutation({
    mutationFn: () => orgApi.updateSettings({ currency, timezone }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["settings", orgSlug] });
      await queryClient.invalidateQueries({ queryKey: ["plans", orgSlug] });
      await queryClient.invalidateQueries({ queryKey: ["payments", orgSlug] });
    },
  });

  const user = session?.user;
  const organization = settingsQuery.data?.data;

  if (settingsQuery.isPending) {
    return <div>Cargando configuración...</div>;
  }

  if (settingsQuery.error) {
    return <div>Error: {settingsQuery.error.message}</div>;
  }

  return (
    <Tabs defaultValue="organization" className="flex flex-col gap-4">
      <TabsList className="w-fit">
        <TabsTrigger value="organization">Organización</TabsTrigger>
        <TabsTrigger value="account">Cuenta</TabsTrigger>
        <TabsTrigger value="appearance">Apariencia</TabsTrigger>
      </TabsList>

      <TabsContent value="organization" className="flex flex-col gap-4">
        <SettingFieldCard
          title="Nombre de organización"
          description="Identifica tu espacio de trabajo. Se edita desde el selector de organizaciones."
          field={<Input value={organization?.name ?? ""} disabled />}
          footer="Campo no editable desde esta vista."
          saveDisabled
        />

        <SettingFieldCard
          title="Identificador de URL"
          description="Se usa para construir la URL pública de la organización."
          field={<Input value={organization?.slug ?? ""} disabled />}
          footer="Para evitar enlaces rotos, este valor no se puede editar."
          saveDisabled
        />

        <SettingFieldCard
          title="Moneda"
          description="Código ISO de 3 letras para planes, pagos y reportes."
          field={
            <Input
              id="currency"
              value={currency}
              onChange={(event) =>
                setCurrency(event.target.value.toUpperCase().slice(0, 3))
              }
              maxLength={3}
            />
          }
          footer="Usa formato ISO 4217 (ejemplo: USD, EUR, COP)."
          onSave={() => {
            void updateSettings.mutateAsync();
          }}
          saveDisabled={updateSettings.isPending}
          saveLabel={updateSettings.isPending ? "Guardando..." : "Guardar"}
        />

        <SettingFieldCard
          title="Zona horaria"
          description="Define horarios de cobro, renovaciones y fechas visibles en el panel."
          field={
            <Input
              id="timezone"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              placeholder="America/Caracas"
            />
          }
          footer={
            <>
              Usa nombres IANA. Consulta la lista oficial de zonas horarias en{" "}
              <a
                href="https://en.wikipedia.org/wiki/List_of_tz_database_time_zones"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                esta página
              </a>
              .
            </>
          }
          onSave={() => {
            void updateSettings.mutateAsync();
          }}
          saveDisabled={updateSettings.isPending}
          saveLabel={updateSettings.isPending ? "Guardando..." : "Guardar"}
        />
      </TabsContent>

      <TabsContent value="account" className="flex flex-col gap-4">
        <SettingFieldCard
          title="Nombre para mostrar"
          description="Nombre visible en el panel para tu cuenta."
          field={
            <Input
              id="display-name"
              value={displayName}
              onChange={(event) =>
                setDisplayName(event.target.value.slice(0, 32))
              }
              disabled
            />
          }
          footer="Máximo 32 caracteres. Este campo estará disponible próximamente."
          saveDisabled
          saveLabel="Próximamente"
        />

        <SettingFieldCard
          title="Usuario"
          description="Identificador corto para tu perfil."
          field={
            <Input
              id="username"
              value={username}
              onChange={(event) => setUsername(event.target.value.slice(0, 48))}
              disabled
            />
          }
          footer="Máximo 48 caracteres. Este campo estará disponible próximamente."
          saveDisabled
          saveLabel="Próximamente"
        />

        <SettingFieldCard
          title="Correo principal"
          description="Correo usado para iniciar sesión y notificaciones importantes."
          field={<Input value={user?.email ?? ""} disabled />}
          footer="La gestión de correo se realiza desde el proveedor de autenticación."
          saveDisabled
        />
      </TabsContent>

      <TabsContent value="appearance" className="flex flex-col gap-4">
        <SettingFieldCard
          title="Tema"
          description="Selecciona cómo se verá el panel para esta sesión."
          field={
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-14 justify-start gap-2 text-sm",
                  appearanceTheme === "light" &&
                    "border-foreground/30 bg-accent text-accent-foreground"
                )}
                onClick={() => {
                  setAppearanceTheme("light");
                  setTheme("light");
                }}
              >
                <Sun className="size-4" />
                Claro
              </Button>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-14 justify-start gap-2 text-sm",
                  appearanceTheme === "dark" &&
                    "border-foreground/30 bg-accent text-accent-foreground"
                )}
                onClick={() => {
                  setAppearanceTheme("dark");
                  setTheme("dark");
                }}
              >
                <Moon className="size-4" />
                Oscuro
              </Button>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-14 justify-start gap-2 text-sm",
                  appearanceTheme === "system" &&
                    "border-foreground/30 bg-accent text-accent-foreground"
                )}
                onClick={() => {
                  setAppearanceTheme("system");
                  setTheme("system");
                }}
              >
                <Laptop className="size-4" />
                Sistema
              </Button>
            </div>
          }
          footer="Puedes dejarlo en Sistema para seguir automáticamente el tema del dispositivo."
          hideSaveButton
        />

        <SettingFieldCard
          title="Densidad"
          description="Controla el espaciado vertical de tablas y formularios."
          field={
            <Select
              value={density}
              onValueChange={(value) => {
                if (value === "comfortable" || value === "compact") {
                  setDensity(value);
                }
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="comfortable">Cómoda</SelectItem>
                <SelectItem value="compact">Compacta</SelectItem>
              </SelectContent>
            </Select>
          }
          footer="La densidad se guarda en este navegador."
          onSave={() => {
            localStorage.setItem("ui-density", density);
            document.body.dataset.uiDensity = density;
          }}
        />
      </TabsContent>
    </Tabs>
  );
}

export const Route = createFileRoute("/$orgSlug/settings/")({
  component: SettingsPage,
});
