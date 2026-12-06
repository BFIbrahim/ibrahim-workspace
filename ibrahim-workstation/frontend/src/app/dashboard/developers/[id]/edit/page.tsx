import Link from "next/link";
import { redirect } from "next/navigation";
import { DeveloperForm } from "@/components/developer-form";
import type { DeveloperDataResult, DeveloperDetail } from "@/lib/developers";
import { getDeveloper } from "@/lib/developers";

function loadFailure(result: Exclude<DeveloperDataResult<DeveloperDetail>, { kind: "ok" }>) {
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "not-found") return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Developer not found</h1><Link className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4" href="/dashboard/developers">Back to developers</Link></section>;
  if (result.kind === "forbidden") return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Developer management is available to administrators and managers.</p></section>;
  return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h1 className="font-semibold text-amber-950">Developer details could not be loaded</h1><p className="mt-2 text-sm text-amber-900">The developer service is temporarily unavailable. Please try again later.</p></section>;
}

export default async function EditDeveloperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getDeveloper(id);
  if (result.kind !== "ok") return loadFailure(result);
  if (result.data.developer.archivedAt) return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Archived profiles cannot be edited</h1><p className="mt-2 text-sm text-muted-foreground">Restore this developer before changing their profile.</p><Link className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4" href={`/dashboard/developers/${encodeURIComponent(id)}`}>View developer</Link></section>;

  return (
    <>
      <div className="mb-6">
        <Link className="text-sm font-medium text-primary underline underline-offset-4" href={`/dashboard/developers/${encodeURIComponent(id)}`}>Back to developer</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Edit developer</h1>
      </div>
      <DeveloperForm developer={result.data.developer} />
    </>
  );
}
