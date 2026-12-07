# Ibrahim Workstation

An English internal application for projects, developer performance and daily work.

## Current architecture

```text
Browser -> Next.js frontend -> HTTP -> NestJS API -> Prisma -> Supabase PostgreSQL
```

The owner selected NestJS for the backend. This supersedes the original Next.js Route Handler/Server Action backend plan. Next.js remains the frontend; NestJS owns API authorization, business logic and database access. Frontend code must not import backend source or Prisma.

## Current status - December 7, 2026

Stages 01–07 are implemented in code. Settings now includes self-service profile/password controls, ADMIN-only sign-in account management, and a workspace timezone that drives work dates and reporting boundaries. Stage 03 adds authenticated project management; Stage 04 adds developer profiles, current project allocations, and actor-attributed assignment history. Stage 05 adds dated, evidence-based written evaluations, optional manual ratings, correction history, monthly/developer filters, and project feedback opt-out. Stage 06 adds per-user daily plans, personal tasks and dated progress history, explicit carry-forward of unfinished tasks, and end-of-day notes. Stage 07 adds manually confirmed Discord start/end-of-day updates with editable previews, attempt history, safe retries, and explicit reconciliation when delivery is uncertain. Each user can access and send only their own daily work. Project, developer, performance, and management-report APIs are limited to ADMIN and MANAGER. Allocation changes are manual and recorded; they do not automatically reset at midnight. No developer, assignment, daily-work, or evaluation fixtures were added to the live database. No Git commits, pushes or public deployments have been performed.

The separate Ibrahim Workstation organization is on the Free plan. Its existing project wibcujrwfzbawiybbarp in ap-northeast-2 was reused. Oxionix and its projects were not modified. No duplicate or paid project was created.

Five Prisma migrations are applied to the development database. It now has 15 management tables plus AuthSession/AuthThrottle, 27 custom CHECK constraints, restrictive references and the pending-Discord-attempt index. All tables and migration metadata have RLS enabled; browser-role access is revoked. Migration `20261206000500_performance_feedback_history` adds the project feedback opt-out and evaluation revision history. New migration `20261207000100_workspace_settings` adds the singleton timezone setting; it has not yet been applied to the development database. Temporary verification accounts were removed; the owner account is provisioned. A fresh owner-password rotation remains pending before production use.

## Files to review and learn from

| File | Responsibility |
| --- | --- |
| backend/src/main.ts | Load private environment settings and start the server |
| backend/src/app.ts | Configure NestJS, API prefix, CORS and shutdown hooks |
| backend/src/app.module.ts | Register feature modules |
| backend/src/auth/README.md | Authentication design, learning guide, API and verification |
| backend/src/health | Controllers/services for application liveness and database readiness |
| backend/src/prisma/prisma.service.ts | Manage the shared Prisma connection and shutdown lifecycle |
| backend/src/lib/env.ts | Validate settings with Zod without exposing secrets |
| backend/prisma/schema.prisma | Define models, relations, enums and indexes |
| backend/prisma/migrations | Versioned SQL for tables, integrity and API-role isolation |
| backend/certs | Public Supabase CA certificate and its source documentation |
| frontend/src/lib/api.ts | Uncached, bounded server-side HTTP calls to NestJS |
| frontend/src/app/login and dashboard | English sign-in and protected dashboard |
| frontend/src/app/dashboard/projects | Project list, create/edit forms, details, and activity history |
| frontend/src/app/dashboard/developers | Developer directory, profiles, and edit forms |
| backend/src/daily-work | Per-user daily log, task status/history, and carry-forward workflows |
| backend/src/repositories/daily-work.repository.ts | Daily log and eligible unfinished-task queries |
| frontend/src/app/dashboard/daily-work | Daily planner page and date navigation |
| frontend/src/components/daily-work-planner.tsx | Plan, task, progress, carry-forward, and end-of-day UI |
| frontend/src/lib/daily-work-proxy.ts | Allowlisted same-origin Daily Work API proxy |
| backend/src/performance and backend/src/repositories/performance.repository.ts | Date-specific evidence, evaluations, and correction history |
| frontend/src/app/dashboard/performance and frontend/src/components/performance-manager.tsx | Monthly developer feedback and evaluation UI |
| frontend/src/lib/performance-proxy.ts | Allowlisted same-origin Performance API proxy |
| backend/src/reports and backend/src/repositories/reports.repository.ts | Role-scoped monthly summaries, personal work, developer evaluations, and project activity |
| frontend/src/app/dashboard/reports and frontend/src/components/reports-manager.tsx | In-app report filters, report views, and browser print/save-to-PDF flow |
| frontend/src/lib/reports-proxy.ts | Allowlisted same-origin Reports API proxy |
| backend/src/discord-updates and backend/src/repositories/discord-updates.repository.ts | Personal update previews, transactional webhook attempts, retries, and manual reconciliation |
| frontend/src/app/dashboard/discord-updates and frontend/src/components/discord-updates-manager.tsx | Editable start/end update previews, explicit send confirmation, and delivery status |
| frontend/src/lib/discord-updates-proxy.ts | Allowlisted same-origin Discord Updates API proxy |
| backend/src/settings and backend/prisma/migrations/20261207000100_workspace_settings | Profile/password, account administration, and persisted workspace timezone |
| frontend/src/app/dashboard/settings and frontend/src/components/settings-manager.tsx | Profile, password, workspace timezone, and ADMIN account controls |
| frontend/src/lib/settings-proxy.ts | Allowlisted same-origin Settings API proxy |
| backend/src/projects | Project API, transactional changes, and activity recording |
| backend/src/developers | Developer API, lifecycle, and assignment history |

Read backend/README.md for database design and a request-by-request explanation.

## Local commands

The assistant performs setup and verification for the owner. Commands are documented for review, not as a requirement for the owner to run them.

```powershell
npm.cmd install
npm.cmd run db:generate
npm.cmd run dev
```

The root dev script runs Next.js on port 3000 and NestJS on port 4000. Individual dev:frontend/dev:backend scripts are available. The backend compiles TypeScript before starting its compilation and Node watchers.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test:backend
npm.cmd run db:validate
npm.cmd run build
npm.cmd run start
```

Build regenerates Prisma Client and builds both apps. Start runs both built processes locally. Configure NODE_ENV=production explicitly in production hosting. Dependencies and package-lock.json are managed at this workspace root.

## Environment and TLS

- backend/.env holds private runtime DATABASE_URL and migration DIRECT_URL, plus port/origin settings and optional per-user Discord webhook URLs. It is ignored by source control. Never print, commit or paste its contents into chat.
- backend/.env.example contains placeholders only. Credentials initially entered there were moved to the ignored .env file and removed from the example.
- Configure `DISCORD_WEBHOOK_URL_<USER_ID_WITHOUT_DASHES>` for each account only in the private backend environment or hosting secret store. Each value must be an HTTPS Discord webhook URL; the application never returns or logs it.
- frontend/.env.local may set API_BASE_URL; it defaults to http://localhost:4000/api. The frontend has no database credentials.
- The initial development configuration uses session-pooler port 5432 for runtime and migrations. Password special characters are URL-encoded. TLS uses verify-full with the official public Supabase CA.
- Local URLs reference an absolute certificate path. Deployment must configure the certificate path appropriate to its own environment; a local Windows path is not portable.

The temporary localhost credential form has been stopped. The owner supplied settings locally; no form is required to continue.

## Verification evidence

- All 71 backend test results passed, including Settings validation/access controls, password hashing/session revocation, timezone boundaries, Discord webhook allowlisting, daily-work ownership, reports, project workflows, and authentication.
- Discord delivery tests use a mocked HTTP transport; no live Discord message was sent during validation.
- Workspace lint, frontend/backend TypeScript checks, backend compilation, and the frontend production build passed.
- All five Prisma migrations are applied to the development database and migration status is up to date. Read-only Prisma queries verified the new project opt-out field and revision table.
- The local API database-readiness endpoint returned HTTP 200. The shared browser session was at the sign-in page, so authenticated Performance and Reports UI/PDF walkthroughs were not performed. Report month-boundary and personal-data scoping behavior is covered by automated tests.
- Real PostgreSQL query over verified TLS passed.
- Prisma deploy and status confirmed all four migrations applied.
- Production-mode NestJS startup, database readiness HTTP 200 and a Prisma model query passed.
- Live invalid-progress, duplicate-workday, task-state and history-reference checks passed inside a rolled-back transaction. No fixture records were retained.
- The full Next.js -> NestJS -> Prisma -> Supabase path rendered verified database status. Temporary smoke-test processes were stopped.
- Security advisor reports only expected informational RLS-without-policy notices; there are no remaining security ERROR/WARN findings from that check. Browser access is intentionally closed because the application uses NestJS authorization.

The initial dev connection uses the project's administrative database role. Select a restricted trusted backend role and separate migration credentials before production deployment. Authentication, Settings, project management, developer allocation, the agreed personal daily planner scope, Performance, in-app Reports, and manually confirmed Discord updates are implemented. Reports include monthly workspace summaries, the signed-in user's monthly work, individual developer evaluations, and project activity; print/save uses the browser's PDF flow. Monthly archival/backup and month-data deletion remain future stages. Project, developer, performance, management-report, and account-administration endpoints explicitly restrict management data to authorized roles.

## Deployment and next stage

Frontend hosting can remain Vercel. The independent NestJS API needs a separately selected Node.js hosting target. No paid provider has been authorized. Prepare all changes for owner review before Git history operations.

Next: Stage 08A monthly PDF backup and archive workflow. Any month-data deletion must remain owner-confirmed. Discord sending is an explicit, previewed action; the daily planner never sends messages automatically. A fresh owner-password rotation remains pending before production use; the local-only reset procedure is documented in backend/src/auth/README.md. No Git commits, pushes or public deployments were performed.

## Tooling notes

Next.js/React, strict TypeScript, Tailwind v4, shadcn/ui configuration and Lucide provide the frontend foundation. NestJS common/core/platform-express, reflect-metadata and RxJS provide the API runtime. Zod validates inputs; Prisma 7 and pg provide database access. concurrently coordinates local processes. PGlite is development-only for embedded PostgreSQL tests.

express-session provides trusted cookie/session lifecycle handling with a Prisma-backed store. Built-in Node scrypt hashes passwords. SESSION_SECRET is generated only in the private backend environment; FRONTEND_ORIGIN matches the local frontend at http://localhost:3000. Auth responses are private/no-store. See the auth README for the same-site HTTPS/proxy requirements and local-only bootstrap procedure.

The Effect 3.22.6 override addresses the Prisma tooling audit finding. ESLint 9 is retained for compatibility with framework plugins and reports its upstream support warning. Upgrade the lint stack together when supported. No broad install-script approval was added.
