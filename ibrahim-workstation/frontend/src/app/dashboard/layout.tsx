import { AlertCircle } from "lucide-react";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard-shell";
import { getCurrentUser } from "@/lib/auth";

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const result = await getCurrentUser();
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "unavailable") {
    return (
      <main className="grid min-h-screen place-items-center px-6">
        <section className="max-w-md rounded-2xl border bg-card p-7 text-center shadow-sm">
          <AlertCircle aria-hidden="true" className="mx-auto size-8 text-amber-600" />
          <h1 className="mt-4 text-lg font-semibold">Workspace is temporarily unavailable</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">The authentication service could not be reached. Please check that the application services are running and try again.</p>
        </section>
      </main>
    );
  }
  return <DashboardShell user={result.user}>{children}</DashboardShell>;
}
