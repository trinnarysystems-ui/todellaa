import { createFileRoute } from "@tanstack/react-router";
import OrganizationsScreen from "@/components/admin screen/OrganizationsScreen";

export const Route = createFileRoute("/_authenticated/organizations")({
  head: () => ({ meta: [{ title: "Organizations — Todellaa" }] }),
  component: OrganizationsRoute,
});

function OrganizationsRoute() {
  return <OrganizationsScreen />;
}
