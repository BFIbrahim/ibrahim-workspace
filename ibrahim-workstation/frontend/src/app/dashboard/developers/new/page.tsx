import Link from "next/link";
import { DeveloperForm } from "@/components/developer-form";

export default function NewDeveloperPage() {
  return (
    <>
      <div className="mb-6">
        <Link className="text-sm font-medium text-primary underline underline-offset-4" href="/dashboard/developers">Developers</Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Add developer</h1>
        <p className="mt-2 text-sm text-muted-foreground">Create a work profile. A login account is not required.</p>
      </div>
      <DeveloperForm />
    </>
  );
}
