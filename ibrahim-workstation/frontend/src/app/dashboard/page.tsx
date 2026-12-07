import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  CircleDashed,
  CircleCheck,
  Clock3,
  LaptopMinimal,
  MessageCircleMore,
  NotebookPen,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { redirect } from "next/navigation";
import { getDashboardOverview } from "@/lib/auth";
import type { DashboardOverview, TodayWorkSummary } from "@/lib/auth";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

function humanize(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

function MetricCard({
  label,
  value,
  caption,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  caption: string;
  icon: LucideIcon;
  tone: string;
}) {
  return (
    <article className={`relative overflow-hidden rounded-2xl border border-white/15 p-5 text-white shadow-lg transition duration-200 hover:-translate-y-0.5 hover:shadow-xl ${tone}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-white/80">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight">{value.toLocaleString("en-US")}</p>
        </div>
        <span className="float-art relative grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-white shadow-inner shadow-white/10 backdrop-blur-sm">
          <span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-white/80" />
          <Icon aria-hidden="true" className="size-7" />
        </span>
      </div>
      <p className="mt-4 text-xs text-white/75">{caption}</p>
    </article>
  );
}

function TodayCard({ today }: { today: TodayWorkSummary | null }) {
  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm shadow-slate-900/[0.02] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Today&apos;s work</p>
          <p className="mt-1 text-xs text-muted-foreground">Your daily plan and task progress</p>
        </div>
        <span className="grid size-9 place-items-center rounded-lg bg-sky-50 text-sky-700"><Clock3 aria-hidden="true" className="size-[18px]" /></span>
      </div>
      {!today ? (
        <div className="mt-6 rounded-lg bg-muted/70 px-4 py-5 text-sm text-muted-foreground">
          No daily work log has been started for today.
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium capitalize text-primary">{humanize(today.status)}</span>
            <span className="text-xs text-muted-foreground">Started {new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(today.startedAt))}</span>
          </div>
          <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{today.workPlan || "No work plan has been added yet."}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Pending", count: today.tasks.pending, icon: CircleDashed },
              { label: "In progress", count: today.tasks.active, icon: Activity },
              { label: "Completed", count: today.tasks.completed, icon: CheckCircle2 },
              { label: "Blocked", count: today.tasks.blocked, icon: AlertCircle },
            ].map(item => {
              const Icon = item.icon;
              return <div className="rounded-lg bg-muted/70 p-3" key={item.label}><div className="flex items-center gap-2 text-xs text-muted-foreground"><Icon aria-hidden="true" className="size-3.5" />{item.label}</div><p className="mt-2 text-lg font-semibold">{item.count}</p></div>;
            })}
          </div>
        </>
      )}
    </section>
  );
}

function ProjectActivity({ updates }: { updates: Extract<DashboardOverview, { scope: "workspace" }>["recentProjectUpdates"] }) {
  if (updates.length === 0) {
    return <p className="rounded-lg bg-muted/70 px-4 py-5 text-sm text-muted-foreground">Project activity will appear here when projects are updated.</p>;
  }
  return (
    <ul className="divide-y">
      {updates.map(update => (
        <li className="py-4 first:pt-1 last:pb-1" key={update.id}>
          <p className="text-sm font-medium">{update.project.name} <span className="font-normal text-muted-foreground">{humanize(update.kind)}</span></p>
          <p className="mt-1 text-xs text-muted-foreground">
            {update.actor.name} · {formatDate(update.createdAt)}
            {update.newStatus && ` · ${humanize(update.newStatus)}`}
            {update.newProgress !== null && ` · ${update.newProgress}%`}
          </p>
          {update.note && <p className="mt-2 line-clamp-2 text-sm leading-5 text-muted-foreground">{update.note}</p>}
        </li>
      ))}
    </ul>
  );
}

function EvaluationActivity({ evaluations }: { evaluations: Extract<DashboardOverview, { scope: "workspace" }>["recentEvaluations"] }) {
  if (evaluations.length === 0) {
    return <p className="rounded-lg bg-muted/70 px-4 py-5 text-sm text-muted-foreground">Written developer observations will appear here when recorded.</p>;
  }
  return (
    <ul className="space-y-3">
      {evaluations.map(evaluation => (
        <li className="rounded-lg bg-muted/60 p-4" key={evaluation.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">{evaluation.developer.name}</p>
            <time className="text-xs text-muted-foreground" dateTime={evaluation.evaluationDate}>{formatDate(evaluation.evaluationDate)}</time>
          </div>
          <p className="mt-2 line-clamp-3 text-sm leading-5 text-muted-foreground">{evaluation.overallObservation}</p>
        </li>
      ))}
    </ul>
  );
}

function WorkspaceOverview({ overview }: { overview: Extract<DashboardOverview, { scope: "workspace" }> }) {
  const metrics = overview.metrics;
  const cards = [
    { label: "Total projects", value: metrics.totalProjects, caption: `${metrics.activeProjects} active · ${metrics.completedProjects} completed`, icon: LaptopMinimal, tone: "bg-gradient-to-br from-indigo-500 to-blue-700" },
    { label: "Active developers", value: metrics.activeDevelopers, caption: "Available developer profiles", icon: UsersRound, tone: "bg-gradient-to-br from-violet-500 to-indigo-700" },
    { label: "Pending tasks", value: metrics.pendingTasks, caption: "Not started across the workspace", icon: NotebookPen, tone: "bg-gradient-to-br from-amber-500 to-orange-700" },
    { label: "Active tasks", value: metrics.activeTasks, caption: "Currently in progress", icon: CircleCheck, tone: "bg-gradient-to-br from-emerald-500 to-teal-700" },
    { label: "Awaiting client", value: metrics.pendingClientResponses, caption: "Communication records awaiting a reply", icon: MessageCircleMore, tone: "bg-gradient-to-br from-rose-500 to-pink-700" },
  ];

  return (
    <>
      <section className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Workspace overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Good to have you back.</h1>
          <p className="mt-2 text-sm text-muted-foreground">A current view of projects, team activity, and today&apos;s work.</p>
        </div>
        <p className="text-sm text-muted-foreground">{new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: overview.timeZone }).format(new Date())}</p>
      </section>
      <section aria-label="Workspace metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(card => <MetricCard {...card} key={card.label} />)}
      </section>
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.9fr)]">
        <TodayCard today={overview.today} />
        <section className="rounded-xl border bg-card p-5 shadow-sm shadow-slate-900/[0.02] sm:p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-lg bg-violet-50 text-violet-700"><ArrowUpRight aria-hidden="true" className="size-[18px]" /></span>
            <div><h2 className="text-sm font-semibold">Recent project activity</h2><p className="mt-1 text-xs text-muted-foreground">Latest recorded changes</p></div>
          </div>
          <ProjectActivity updates={overview.recentProjectUpdates} />
        </section>
      </div>
      <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm shadow-slate-900/[0.02] sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><ArrowDownRight aria-hidden="true" className="size-[18px]" /></span>
          <div><h2 className="text-sm font-semibold">Developer observations</h2><p className="mt-1 text-xs text-muted-foreground">Recent written evaluations, without automatic scoring</p></div>
        </div>
        <EvaluationActivity evaluations={overview.recentEvaluations} />
      </section>
    </>
  );
}

function PersonalOverview({ today }: { today: TodayWorkSummary | null }) {
  return (
    <>
      <section className="mb-7">
        <p className="text-sm font-medium text-primary">Your workspace</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Your daily overview</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your personal work summary for today.</p>
      </section>
      <TodayCard today={today} />
    </>
  );
}

export default async function DashboardPage() {
  const result = await getDashboardOverview();
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "forbidden") {
    return <section className="rounded-xl border bg-card p-6"><h1 className="font-semibold">Access unavailable</h1><p className="mt-2 text-sm text-muted-foreground">Your account does not have permission to view this dashboard.</p></section>;
  }
  if (result.kind === "unavailable") {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-6" role="alert"><h1 className="font-semibold text-amber-950">Dashboard data is unavailable</h1><p className="mt-2 text-sm text-amber-900">The workspace could not load current records. Please try again later.</p></section>;
  }
  return result.overview.scope === "workspace"
    ? <WorkspaceOverview overview={result.overview} />
    : <PersonalOverview today={result.overview.today} />;
}
