import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoginForm } from "@/components/login-form";
import { authClient } from "@/lib/auth-client";
import { resolveAuthenticatedRedirect } from "@/lib/organization";

function LoginPage() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </div>
  );
}

export const Route = createFileRoute("/auth/login")({
  beforeLoad: async () => {
    const { data: session } = await authClient.getSession();

    if (!session) {
      return;
    }

    const destination = await resolveAuthenticatedRedirect();

    if (destination.to === "/auth/onboarding") {
      throw redirect({ to: destination.to });
    }

    throw redirect({
      to: destination.to,
      params: destination.params,
    });
  },
  component: LoginPage,
});
