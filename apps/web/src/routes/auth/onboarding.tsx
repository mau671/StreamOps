import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createOrganizationAndSetActive,
  getFirstOrganizationSlug,
} from "@/lib/organization";

function OrganizationOnboardingPage() {
  const navigate = useNavigate();
  const [organizationName, setOrganizationName] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);

    try {
      const organizationSlug =
        await createOrganizationAndSetActive(organizationName);

      await navigate({
        to: "/$orgSlug/dashboard",
        params: { orgSlug: organizationSlug },
      });
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "No se pudo crear la organización."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle>Configura tu organización</CardTitle>
            <CardDescription>
              Para continuar, crea la primera organización de tu cuenta.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="organization-name">
                    Nombre de la organización
                  </FieldLabel>
                  <Input
                    id="organization-name"
                    type="text"
                    placeholder="Mi Organización"
                    required
                    value={organizationName}
                    onChange={(event) =>
                      setOrganizationName(event.target.value)
                    }
                  />
                </Field>
                {errorMessage ? (
                  <FieldDescription className="text-destructive">
                    {errorMessage}
                  </FieldDescription>
                ) : null}
                <Field>
                  <Button type="submit" disabled={isLoading}>
                    {isLoading ? "Creando..." : "Crear organización"}
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/auth/onboarding")({
  beforeLoad: async () => {
    const { data: session } = await authClient.getSession();

    if (!session) {
      throw redirect({ to: "/auth/login" });
    }

    const organizationSlug = await getFirstOrganizationSlug().catch(() => null);

    if (organizationSlug) {
      throw redirect({
        to: "/$orgSlug/dashboard",
        params: { orgSlug: organizationSlug },
      });
    }
  },
  component: OrganizationOnboardingPage,
});
