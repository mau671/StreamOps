"use client";

import * as React from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { authClient } from "@/lib/auth-client";
import { orgApi } from "@/lib/org-api";
import { createOrganizationAndSetActive } from "@/lib/organization";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  Building2Icon,
  ChevronsUpDownIcon,
  PencilIcon,
  PlusIcon,
} from "lucide-react";

type OrganizationItem = {
  id: string;
  name: string;
  slug: string;
  logo?: string | null;
};

function slugifyOrganizationName(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 48);
}

export function OrgSwitcher() {
  const navigate = useNavigate();
  const { orgSlug } = useParams({ from: "/$orgSlug" });
  const [organizations, setOrganizations] = React.useState<OrganizationItem[]>(
    []
  );
  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = React.useState(false);
  const [organizationName, setOrganizationName] = React.useState("");
  const [isCreating, setIsCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(false);
  const [editingOrganization, setEditingOrganization] =
    React.useState<OrganizationItem | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editLogo, setEditLogo] = React.useState("");
  const [editCurrency, setEditCurrency] = React.useState("USD");
  const [editTimezone, setEditTimezone] = React.useState("UTC");
  const [isLoadingEdit, setIsLoadingEdit] = React.useState(false);
  const [isSavingEdit, setIsSavingEdit] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);

  const loadOrganizations = React.useCallback(async () => {
    const { data } = await authClient.organization.list({});
    setOrganizations((data ?? []) as OrganizationItem[]);
  }, []);

  React.useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  const currentOrganization =
    organizations.find((organization) => organization.slug === orgSlug) ?? null;

  const filteredOrganizations = organizations.filter((organization) =>
    organization.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const currentOrganizationName = currentOrganization?.name ?? "Organización";

  async function handleSelectOrganization(slug: string) {
    setIsDropdownOpen(false);
    await authClient.organization.setActive({ organizationSlug: slug });
    await navigate({
      to: "/$orgSlug/dashboard",
      params: { orgSlug: slug },
    });
  }

  async function handleOpenEditOrganization(organization: OrganizationItem) {
    setIsDropdownOpen(false);
    setEditError(null);
    setEditingOrganization(organization);
    setEditName(organization.name);
    setEditLogo(organization.logo ?? "");
    setEditCurrency("USD");
    setEditTimezone("UTC");
    setIsLoadingEdit(true);
    setIsEditDialogOpen(true);

    try {
      await authClient.organization.setActive({
        organizationId: organization.id,
      });
      const settingsResponse = await orgApi.getSettings();
      const settings = settingsResponse.data;

      if (settings) {
        setEditName(settings.name);
        setEditCurrency(settings.currency);
        setEditTimezone(settings.timezone);
      }
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "No se pudo cargar la configuración de la organización."
      );
    } finally {
      setIsLoadingEdit(false);
    }
  }

  async function handleSaveOrganization(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!editingOrganization) {
      return;
    }

    const nextName = editName.trim();
    const nextSlug = slugifyOrganizationName(nextName);
    const nextLogo = editLogo.trim();
    const nextCurrency = editCurrency.trim().toUpperCase();
    const nextTimezone = editTimezone.trim();

    if (!nextName) {
      setEditError("El nombre de la organización es obligatorio.");
      return;
    }

    if (!nextSlug) {
      setEditError("El nombre de la organización no es válido.");
      return;
    }

    if (nextCurrency.length !== 3) {
      setEditError("La moneda debe tener 3 caracteres (ISO).");
      return;
    }

    if (!nextTimezone) {
      setEditError("La zona horaria es obligatoria.");
      return;
    }

    setEditError(null);
    setIsSavingEdit(true);

    try {
      let targetSlug = editingOrganization.slug;

      const shouldUpdateOrganization =
        nextName !== editingOrganization.name ||
        nextSlug !== editingOrganization.slug ||
        nextLogo !== (editingOrganization.logo ?? "");

      if (shouldUpdateOrganization) {
        const { data, error } = await authClient.organization.update({
          organizationId: editingOrganization.id,
          data: {
            name: nextName,
            slug: nextSlug,
            ...(nextLogo ? { logo: nextLogo } : {}),
          },
        });

        if (error) {
          throw new Error(
            error.message ?? "No se pudo actualizar la organización."
          );
        }

        targetSlug = data?.slug ?? nextSlug;
      }

      await authClient.organization.setActive({
        organizationId: editingOrganization.id,
      });
      await orgApi.updateSettings({
        currency: nextCurrency,
        timezone: nextTimezone,
      });

      await loadOrganizations();
      setIsEditDialogOpen(false);

      if (orgSlug === editingOrganization.slug && targetSlug !== orgSlug) {
        await navigate({
          to: "/$orgSlug/dashboard",
          params: { orgSlug: targetSlug },
        });
      }
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "No se pudieron guardar los cambios de la organización."
      );
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleCreateOrganization(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setCreateError(null);
    setIsCreating(true);

    try {
      const slug = await createOrganizationAndSetActive(organizationName);
      await loadOrganizations();
      setOrganizationName("");
      setIsCreateDialogOpen(false);
      await navigate({
        to: "/$orgSlug/dashboard",
        params: { orgSlug: slug },
      });
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : "No se pudo crear la organización."
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton size="lg">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <Building2Icon />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">
                    {currentOrganizationName}
                  </span>
                  <span className="truncate text-xs">
                    Seleccionar organización
                  </span>
                </div>
                <ChevronsUpDownIcon className="ml-auto size-4" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-(--radix-dropdown-menu-trigger-width) min-w-64 rounded-lg border border-border ring-0"
              align="start"
              side="right"
              sideOffset={8}
            >
              <div className="px-2 py-2">
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar organización..."
                />
              </div>

              <DropdownMenuSeparator />

              <div className="max-h-64 overflow-y-auto p-1">
                {filteredOrganizations.length === 0 ? (
                  <div className="px-2 py-1 text-sm text-muted-foreground">
                    No hay resultados.
                  </div>
                ) : (
                  filteredOrganizations.map((organization) => (
                    <div
                      key={organization.id}
                      className="flex items-center gap-1 pr-1"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void handleSelectOrganization(organization.slug)
                        }
                        className="flex min-w-0 flex-1 items-center px-2 py-1 text-left text-sm"
                      >
                        <span
                          className={cn(
                            "truncate",
                            organization.slug === orgSlug && "font-medium"
                          )}
                        >
                          {organization.name}
                        </span>
                      </button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="text-muted-foreground hover:bg-transparent hover:text-foreground focus-visible:bg-transparent"
                        onClick={() =>
                          void handleOpenEditOrganization(organization)
                        }
                      >
                        <PencilIcon />
                        <span className="sr-only">
                          Editar organización {organization.name}
                        </span>
                      </Button>
                    </div>
                  ))
                )}
              </div>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  setIsDropdownOpen(false);
                  setCreateError(null);
                  setOrganizationName("");
                  setIsCreateDialogOpen(true);
                }}
              >
                <PlusIcon />
                Nueva organización
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nueva organización</DialogTitle>
            <DialogDescription>
              Crea una nueva organización para tu cuenta.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateOrganization}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="new-organization-name">
                  Nombre de la organización
                </FieldLabel>
                <Input
                  id="new-organization-name"
                  type="text"
                  placeholder="Mi Organización"
                  required
                  value={organizationName}
                  onChange={(event) => setOrganizationName(event.target.value)}
                />
              </Field>

              {createError ? (
                <FieldDescription className="text-destructive">
                  {createError}
                </FieldDescription>
              ) : null}

              <Field>
                <Button type="submit" disabled={isCreating}>
                  {isCreating ? "Creando..." : "Crear organización"}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isEditDialogOpen}
        onOpenChange={(open) => {
          setIsEditDialogOpen(open);

          if (!open) {
            setEditingOrganization(null);
            setEditError(null);
            setIsLoadingEdit(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar organización</DialogTitle>
            <DialogDescription>
              Ajusta la configuración de la organización seleccionada.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveOrganization}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="edit-organization-name">
                  Nombre de la organización
                </FieldLabel>
                <Input
                  id="edit-organization-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  disabled={isLoadingEdit || isSavingEdit}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="edit-organization-logo">
                  Logo (URL opcional)
                </FieldLabel>
                <Input
                  id="edit-organization-logo"
                  type="url"
                  value={editLogo}
                  onChange={(event) => setEditLogo(event.target.value)}
                  disabled={isLoadingEdit || isSavingEdit}
                  placeholder="https://..."
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="edit-organization-currency">
                  Moneda (ISO)
                </FieldLabel>
                <Input
                  id="edit-organization-currency"
                  type="text"
                  value={editCurrency}
                  onChange={(event) =>
                    setEditCurrency(event.target.value.toUpperCase())
                  }
                  maxLength={3}
                  disabled={isLoadingEdit || isSavingEdit}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="edit-organization-timezone">
                  Zona horaria (IANA)
                </FieldLabel>
                <Input
                  id="edit-organization-timezone"
                  type="text"
                  value={editTimezone}
                  onChange={(event) => setEditTimezone(event.target.value)}
                  placeholder="America/Caracas"
                  disabled={isLoadingEdit || isSavingEdit}
                />
              </Field>

              {isLoadingEdit ? (
                <FieldDescription>
                  Cargando configuración actual...
                </FieldDescription>
              ) : null}

              {editError ? (
                <FieldDescription className="text-destructive">
                  {editError}
                </FieldDescription>
              ) : null}

              <Field>
                <Button type="submit" disabled={isLoadingEdit || isSavingEdit}>
                  {isSavingEdit ? "Guardando..." : "Guardar cambios"}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
