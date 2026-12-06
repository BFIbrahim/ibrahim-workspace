import Link from "next/link";
import { ProjectForm } from "@/components/project-form";

export default function NewProjectPage() {
  return (
    <>
      <div className="mb-6">
        <Link className="text-sm font-medium text-primary underline underline-offset-4" href="/dashboard/projects">Projects</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Create project</h1>
        <p className="mt-2 text-sm text-muted-foreground">Add the project details used for workspace tracking.</p>
      </div>
      <ProjectForm />
    </>
  );
}
