import { createFileRoute } from "@tanstack/react-router";
import AdminScreen from "@/components/admin screen/AdminScreen";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admin Center — Todellaa" }] }),
  component: AdminRoute,
});

function AdminRoute() {
  return <AdminScreen />;
}
