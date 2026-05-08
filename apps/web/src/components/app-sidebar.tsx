"use client";

import * as React from "react";

import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { OrgSwitcher } from "@/components/org-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@/components/ui/sidebar";
import { useParams } from "@tanstack/react-router";
import {
  ChartNoAxesColumnIcon,
  CogIcon,
  PackageIcon,
  ServerIcon,
  UsersIcon,
} from "lucide-react";

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { orgSlug } = useParams({ from: "/$orgSlug" });

  const navMain = [
    {
      title: "Inicio",
      to: "/$orgSlug/dashboard" as const,
      params: { orgSlug },
      icon: <ChartNoAxesColumnIcon />,
      isActive: true,
    },
    {
      title: "Clientes",
      to: "/$orgSlug/customers" as const,
      params: { orgSlug },
      icon: <UsersIcon />,
    },
    {
      title: "Planes",
      to: "/$orgSlug/plans" as const,
      params: { orgSlug },
      icon: <PackageIcon />,
    },
    {
      title: "Servidores",
      to: "/$orgSlug/servers" as const,
      params: { orgSlug },
      icon: <ServerIcon />,
    },
    {
      title: "Configuración",
      to: "/$orgSlug/settings" as const,
      params: { orgSlug },
      icon: <CogIcon />,
    },
  ];

  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader>
        <OrgSwitcher />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
