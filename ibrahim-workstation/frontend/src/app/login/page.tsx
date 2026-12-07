import { Layers3, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { ThemeToggle } from "@/components/theme-provider";
import { getCurrentUser } from "@/lib/auth";

export default async function LoginPage() {
  const result = await getCurrentUser();
  if (result.kind === "authenticated") redirect("/dashboard");

  return (
    <>
      <ThemeToggle className="fixed right-5 top-5 z-20" />
      <main className="workspace-main flex min-h-screen items-center justify-center px-5 py-16 sm:px-8">
        <section className="grid w-full max-w-5xl overflow-hidden rounded-3xl border bg-card shadow-xl shadow-slate-900/5 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="hidden flex-col justify-between bg-gradient-to-br from-indigo-800 via-violet-900 to-fuchsia-950 p-10 text-white lg:flex">
            <div className="flex items-center gap-3 font-semibold">
              <span className="grid size-10 place-items-center rounded-xl bg-white/15"><Layers3 aria-hidden="true" className="size-5" /></span>
              Ibrahim Workstation
            </div>
            <div className="max-w-md">
              <p className="text-sm font-medium text-white/70">A focused workspace for your team</p>
              <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">Move work forward with clarity.</h1>
              <p className="mt-5 leading-7 text-white/75">Keep projects, people, and daily progress together in one trusted place.</p>
            </div>
            <div className="flex items-center gap-2 text-sm text-white/75"><ShieldCheck aria-hidden="true" className="size-4" /> Secure access to your private workspace</div>
          </div>
          <div className="p-7 sm:p-10 lg:p-12">
            <div className="mb-10 flex items-center gap-3 font-semibold lg:hidden">
              <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><Layers3 aria-hidden="true" className="size-5" /></span>
              Ibrahim Workstation
            </div>
            <p className="text-sm font-semibold text-primary">Welcome back</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Sign in to your workspace</h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Use your administrator-provisioned account to continue.</p>
            <LoginForm />
          </div>
        </section>
      </main>
    </>
  );
}
