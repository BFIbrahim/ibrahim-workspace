import Link from "next/link";
import { redirect } from "next/navigation";
import { ProjectForm } from "@/components/project-form";
import type { ProjectDataResult, ProjectDetailData } from "@/lib/projects";
import { getProject } from "@/lib/projects";

function loadFailure(result: Exclude<ProjectDataResult<ProjectDetailData>, { kind: "ok" }>) {
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "not-found") return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Project not found</h1><Link className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4" href="/dashboard/projects">Back to projects</Link></section>;
  if (result.kind === "forbidden") return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Project management is available to administrators and managers.</p></section>;
  return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h1 className="font-semibold text-amber-950">Project details could not be loaded</h1><p className="mt-2 text-sm text-amber-900">The project service is temporarily unavailable. Please try again later.</p></section>;
}

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await getProject(id, 1);
  if (result.kind !== "ok") return loadFailure(result);
  if (result.data.project.archivedAt) return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Archived projects cannot be edited</h1><p className="mt-2 text-sm text-muted-foreground">Restore this project before making changes.</p><Link className="mt-4 inline-block text-sm font-semibold text-primary underline underline-offset-4" href={`/dashboard/projects/${encodeURIComponent(id)}`}>View project</Link></section>;

  return (
    <>
      <div className="mb-6">
        <Link className="text-sm font-medium text-primary underline underline-offset-4" href={`/dashboard/projects/${encodeURIComponent(id)}`}>Back to project</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Edit project</h1>
        <p className="mt-2 text-sm text-muted-foreground">Changes are recorded in the project activity history.</p>
      </div>
      <ProjectForm project={result.data.project} />
    </>
  );
}
