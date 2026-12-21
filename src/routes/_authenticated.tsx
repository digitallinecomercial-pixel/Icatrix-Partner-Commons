import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ClientOnly } from "@tanstack/react-router";
import { AppShell } from "@/components/app/app-shell";
import { LoadingScreen } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return <ClientOnly fallback={<LoadingScreen />}><AppShell><Outlet /></AppShell></ClientOnly>;
}
