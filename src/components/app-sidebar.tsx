import { Link, useRouterState } from "@tanstack/react-router";
import { 
  Home, 
  LayoutDashboard, 
  Users, 
  CreditCard, 
  BarChart3, 
  Settings, 
  ShieldCheck, 
  LogOut, 
  FileText, 
  RotateCcw, 
  History, 
  Wallet,
  Sparkles,
  ClipboardList,
  Building2
} from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";

const items = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Customers", url: "/customers", icon: Users },
  { title: "Invoices", url: "/invoices", icon: FileText },
  { title: "Payments", url: "/payments", icon: CreditCard },
  { title: "Reconciliation", url: "/reconcile", icon: Sparkles },
  { title: "Refunds", url: "/refunds", icon: RotateCcw },
  { title: "Payment Providers", url: "/settings/payment-providers", icon: Wallet },
  { title: "Reports", url: "/reports", icon: BarChart3 },
  { title: "Users", url: "/admin", icon: ShieldCheck },
  { title: "Organizations", url: "/organizations", icon: Building2 },
  { title: "Audit Logs", url: "/audit-logs", icon: History },
  { title: "Settings", url: "/settings", icon: Settings },
  { title: "Services", url: "/services", icon: ClipboardList },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const { signOut, organization, profile, role, isSuperAdmin, isAdmin, user } = useAuth();

  const isWebsiteOwner = isSuperAdmin || user?.email === "admin2026@gmail.com" || role === "super_admin";

  const allowedItems = items.filter((item) => {
    if (isWebsiteOwner) {
      // Super Admin / Website Owner sees only admin-specific tabs
      const superAdminTabs = [
        "/admin",
        "/organizations",
        "/reports",
        "/audit-logs",
        "/settings",
      ];
      return superAdminTabs.includes(item.url);
    } else if (isAdmin) {
      // Organization Admin sees org management tabs
      const orgAdminTabs = [
        "/dashboard",
        "/customers",
        "/invoices",
        "/payments",
        "/reconcile",
        "/refunds",
        "/settings/payment-providers",
        "/reports",
        "/audit-logs",
        "/settings",
      ];
      return orgAdminTabs.includes(item.url);
    } else {
      // Standard members see operational tabs
      const userTabs = [
        "/dashboard",
        "/services",
        "/invoices",
        "/payments",
        "/refunds",
        "/reports",
        "/settings",
      ];
      if ((item.url === "/invoices" || item.url === "/refunds") && role === "viewer") {
        return false;
      }
      return userTabs.includes(item.url);
    }
  });

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border py-4 px-3 bg-sidebar">
        <Link to="/" className="flex items-center gap-2.5 select-none shrink-0 group">
          <img
            src="/logo.png"
            alt="Todellaa Logo"
            className="w-8 h-8 rounded-lg object-contain shrink-0 group-hover:scale-105 transition-transform duration-200"
          />
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-extrabold text-sm tracking-tight text-sidebar-foreground leading-none">
                Todellaa
              </span>
              <span className="text-[10px] text-sidebar-foreground/60 font-medium truncate mt-1">{organization?.name ?? "Workspace"}</span>
            </div>
          )}
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-sidebar-foreground/55 font-bold uppercase tracking-wider text-[10px]">Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {allowedItems.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={pathname === item.url}>
                    <Link to={item.url} className="flex items-center gap-2">
                      <item.icon className="h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border bg-sidebar p-2.5">
        {!collapsed && profile && (
          <div className="px-2 py-1.5 text-xs text-sidebar-foreground">
            <p className="font-bold truncate text-[11px] uppercase tracking-wider text-sidebar-foreground/50 leading-none">User</p>
            <p className="font-extrabold truncate text-xs text-sidebar-foreground dark:text-white mt-1">{profile.full_name} ({role})</p>
          </div>
        )}
        <Button 
          variant="ghost" 
          size="sm" 
          className="justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground w-full rounded-full font-semibold text-xs" 
          onClick={() => signOut()}
        >
          <LogOut className="h-4.5 w-4.5" />
          {!collapsed && "Sign out"}
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}