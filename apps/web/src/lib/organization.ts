import { authClient } from "@/lib/auth-client";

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

function randomSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

export async function createOrganizationAndSetActive(name: string) {
  const baseSlug = slugifyOrganizationName(name);

  if (!baseSlug) {
    throw new Error("El nombre de la organización no es válido.");
  }

  const candidates = [baseSlug, `${baseSlug}-${randomSuffix()}`];

  for (const slug of candidates) {
    const { data, error } = await authClient.organization.create({
      name,
      slug,
    });

    if (!error) {
      const organizationSlug = data?.slug ?? slug;

      await authClient.organization.setActive({
        organizationSlug,
      });

      return organizationSlug;
    }

    const errorText = `${error.code ?? ""} ${error.message ?? ""}`;

    if (errorText.includes("ORGANIZATION_SLUG_ALREADY_TAKEN")) {
      continue;
    }

    throw new Error(error.message ?? "No se pudo crear la organización.");
  }

  throw new Error("No se pudo generar un slug único para la organización.");
}

export async function getFirstOrganizationSlug() {
  const { data, error } = await authClient.organization.list({});

  if (error) {
    throw new Error(
      error.message ?? "No se pudieron obtener las organizaciones."
    );
  }

  return data?.[0]?.slug ?? null;
}

export async function resolveAuthenticatedRedirect() {
  const organizationSlug = await getFirstOrganizationSlug().catch(() => null);

  if (!organizationSlug) {
    return {
      to: "/auth/onboarding" as const,
    };
  }

  return {
    to: "/$orgSlug/dashboard" as const,
    params: { orgSlug: organizationSlug },
  };
}
