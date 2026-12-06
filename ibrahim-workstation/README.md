# Ibrahim Workstation

An English internal application for projects, developer performance and daily work.

## Current architecture

```text
Browser -> Next.js frontend -> HTTP -> NestJS API -> Prisma -> Supabase PostgreSQL
```

The owner selected NestJS for the backend. This supersedes the original Next.js Route Handler/Server Action backend plan. Next.js remains the frontend; NestJS owns API authorization, business logic and database access. Frontend code must not import backend source or Prisma.

## Current status - December 6, 2026

Stages 01–04 are implemented. Stage 03 adds authenticated project management; Stage 04 adds developer profiles, current project allocations, and actor-attributed assignment history. Project and developer APIs are limited to ADMIN and MANAGER. Allocation changes are manual and recorded; they do not automatically reset at midnight. No developer or assignment fixtures were added to the live database. No Git commits, pushes or public deployments have been performed.

The separate Ibrahim Workstation organization is on the Free plan. Its existing project wibcujrwfzbawiybbarp in ap-northeast-2 was reused. Oxionix and its projects were not modified. No duplicate or paid project was created.

Four Prisma migrations are applied. The database has 14 management models plus AuthSession/AuthThrottle, with 26 custom CHECK constraints, restrictive references and the pending-Discord-attempt index. All tables and migration metadata have RLS enabled; browser-role access is revoked. Temporary verification accounts were removed; the owner account is provisioned. A fresh owner-password rotation remains pending before production use.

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

- backend/.env holds private runtime DATABASE_URL and migration DIRECT_URL, plus port/origin settings. It is ignored by source control. Never print, commit or paste its contents into chat.
- backend/.env.example contains placeholders only. Credentials initially entered there were moved to the ignored .env file and removed from the example.
- frontend/.env.local may set API_BASE_URL; it defaults to http://localhost:4000/api. The frontend has no database credentials.
- The initial development configuration uses session-pooler port 5432 for runtime and migrations. Password special characters are URL-encoded. TLS uses verify-full with the official public Supabase CA.
- Local URLs reference an absolute certificate path. Deployment must configure the certificate path appropriate to its own environment; a local Windows path is not portable.

The temporary localhost credential form has been stopped. The owner supplied settings locally; no form is required to continue.

## Verification evidence

- All 30 backend test results passed, including project validation, filtering/pagination, transactional activity snapshots, status/progress changes, date rules, archive/restore, authentication and role checks.
- Workspace lint and TypeScript checks passed. The frontend production build passed with the project routes and same-origin project proxy.
- Real PostgreSQL query over verified TLS passed.
- Prisma deploy and status confirmed all four migrations applied.
- Production-mode NestJS startup, database readiness HTTP 200 and a Prisma model query passed.
- Live invalid-progress, duplicate-workday, task-state and history-reference checks passed inside a rolled-back transaction. No fixture records were retained.
- The full Next.js -> NestJS -> Prisma -> Supabase path rendered verified database status. Temporary smoke-test processes were stopped.
- Security advisor reports only expected informational RLS-without-policy notices; there are no remaining security ERROR/WARN findings from that check. Browser access is intentionally closed because the application uses NestJS authorization.

The initial dev connection uses the project's administrative database role. Select a restricted trusted backend role and separate migration credentials before production deployment. Authentication, project management, and developer allocation are implemented; daily task instructions, date-specific developer evaluations, and reporting remain future stages. Project and developer endpoints explicitly restrict both reads and writes to ADMIN/MANAGER.

## Deployment and next stage

Frontend hosting can remain Vercel. The independent NestJS API needs a separately selected Node.js hosting target. No paid provider has been authorized. Prepare all changes for owner review before Git history operations.

Next: implement Stage 06 Daily Work Management before Stage 05 Developer Performance Tracking. Evaluations must derive attribution from recorded date-specific tasks, not the current project allocation alone; projects can also opt out of developer feedback. Monthly PDF backup and any month-data deletion are deferred to Stage 08A and must remain owner-confirmed. A fresh owner-password rotation remains pending before production use; the local-only reset procedure is documented in backend/src/auth/README.md. No Git commits, pushes or deployments were performed.

## Tooling notes

Next.js/React, strict TypeScript, Tailwind v4, shadcn/ui configuration and Lucide provide the frontend foundation. NestJS common/core/platform-express, reflect-metadata and RxJS provide the API runtime. Zod validates inputs; Prisma 7 and pg provide database access. concurrently coordinates local processes. PGlite is development-only for embedded PostgreSQL tests.

express-session provides trusted cookie/session lifecycle handling with a Prisma-backed store. Built-in Node scrypt hashes passwords. SESSION_SECRET is generated only in the private backend environment; FRONTEND_ORIGIN currently matches the local frontend at http://localhost:3001. Auth responses are private/no-store. See the auth README for the same-site HTTPS/proxy requirements and local-only bootstrap procedure.

The Effect 3.22.6 override addresses the Prisma tooling audit finding. ESLint 9 is retained for compatibility with framework plugins and reports its upstream support warning. Upgrade the lint stack together when supported. No broad install-script approval was added.
