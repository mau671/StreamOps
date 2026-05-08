import type { QueryClient } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

interface RouterContext {
  queryClient: QueryClient;
}

const RootComponent = () => (
  <>
    <Outlet />
    {import.meta.env.DEV ? (
      <>
        <TanStackRouterDevtools position="bottom-left" />
        <ReactQueryDevtools initialIsOpen={false} />
      </>
    ) : null}
  </>
);

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
});
