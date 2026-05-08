import {
  Link,
  Outlet,
  createFileRoute,
  redirect,
  useRouterState,
} from "@tanstack/react-router";
import { AppSidebar } from "@/components/app-sidebar";
import { ModeToggle } from "@/components/mode-toggle";
import { authClient } from "@/lib/auth-client";
import { getFirstOrganizationSlug } from "@/lib/organization";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ScrollArea } from "@/components/ui/scroll-area";

function formatSegment(segment: string) {
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

const segmentTranslations: Record<string, string> = {
  dashboard: "Inicio",
  customers: "Clientes",
  plans: "Planes",
  servers: "Servidores",
  settings: "Configuración",
  billing: "Facturación",
  subscriptions: "Suscripciones",
  access: "Accesos",
};

function formatBreadcrumbSegment(segment: string) {
  return segmentTranslations[segment] ?? formatSegment(segment);
}

const OrganizationLayout = () => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const { orgSlug } = Route.useParams();
  const segments = pathname.split("/").filter(Boolean);
  const currentSegment = segments[1] ?? "dashboard";

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar />
      <SidebarInset className="min-h-0 overflow-hidden">
        <header className="flex h-16 shrink-0 items-center gap-2">
          <div className="flex w-full items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-vertical:h-4 data-vertical:!self-center"
            />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem className="hidden md:block">
                  <BreadcrumbLink asChild>
                    <Link to="/$orgSlug/dashboard" params={{ orgSlug }}>
                      {formatSegment(orgSlug)}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden md:block" />
                <BreadcrumbItem>
                  <BreadcrumbPage>
                    {formatBreadcrumbSegment(currentSegment)}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            <div className="ml-auto">
              <ModeToggle />
            </div>
          </div>
        </header>

        <ScrollArea className="min-h-0 flex-1">
          <div className="flex flex-col gap-4 p-4 pt-0">
            <Outlet />
          </div>
        </ScrollArea>
      </SidebarInset>
    </SidebarProvider>
  );
};

export const Route = createFileRoute("/$orgSlug")({
  beforeLoad: async ({ params }) => {
    const { data: session } = await authClient.getSession();

    if (!session) {
      throw redirect({ to: "/auth/login" });
    }

    const { data: organization, error } =
      await authClient.organization.getFullOrganization({
        query: {
          organizationSlug: params.orgSlug,
        },
      });

    if (error || !organization) {
      const fallbackSlug = await getFirstOrganizationSlug().catch(() => null);

      if (fallbackSlug && fallbackSlug !== params.orgSlug) {
        throw redirect({
          to: "/$orgSlug/dashboard",
          params: { orgSlug: fallbackSlug },
        });
      }

      throw redirect({ to: "/auth/onboarding" });
    }

    await authClient.organization.setActive({
      organizationSlug: params.orgSlug,
    });
  },
  component: OrganizationLayout,
});
