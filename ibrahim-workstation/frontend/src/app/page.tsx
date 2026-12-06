import { Layers3, ArrowRight } from "lucide-react";
import { getApiStatus, getDatabaseStatus } from "@/lib/api";

export default async function HomePage() {
  const [apiStatus, databaseStatus] = await Promise.all([getApiStatus(), getDatabaseStatus()]);
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <section className="w-full max-w-2xl rounded-2xl border bg-card p-8 shadow-sm sm:p-12">
        <div className="mb-8 flex items-center gap-3 text-sm font-medium"><Layers3 aria-hidden="true" className="size-5 text-primary" /> Ibrahim Workstation</div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Project foundation</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">A clear place to move work forward.</h1>
        <p className="mt-5 leading-7 text-muted-foreground">A focused workspace for projects, people, and daily progress.</p>
        <p className="mt-5 text-sm" role="status">{apiStatus === "available" ? databaseStatus === "available" ? "NestJS API is available. Database connection is verified." : "NestJS API is available. Database connection is unavailable." : "NestJS API is unavailable. Start the backend to verify the connection."}</p>
        <div className="mt-8 flex items-start gap-3 rounded-lg bg-muted p-4 text-sm"><ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0" /><p>The application foundation is being prepared. Database configuration, authentication, and management features will follow in their planned stages.</p></div>
      </section>
    </main>
  );
}
