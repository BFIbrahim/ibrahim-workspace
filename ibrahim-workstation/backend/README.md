# Backend

Independent NestJS API for Ibrahim Workstation. The Next.js application in `../frontend` calls it over HTTP. This replaces the previous direct-import backend architecture at the owner's request.

- `src/services`: business workflows and authorization policies.
- `src/repositories`: Prisma queries and persistence operations.
- `src/validators`: input and environment validation schemas.
- `src/lib`: database client and server infrastructure utilities.
- `src/types`: domain types.
- `prisma`: domain schema and future reviewed migrations.

NestJS uses its Express adapter to serve HTTP requests. It is a separate process and will require an appropriate Node.js backend deployment. Supabase remains PostgreSQL hosting only; Supabase Authentication is not used.

`src/main.ts` loads environment configuration and starts the API on port 4000 by default. `src/app.ts` creates the Nest application, adds the `/api` prefix and restricts browser CORS to `FRONTEND_ORIGIN`. `src/app.module.ts` registers modules. The `health` module demonstrates controller/service dependency injection through `GET /api/health`. This is process liveness only, not database readiness. No environment values or credentials are returned.

Prisma 7 tooling and its PostgreSQL driver dependencies are configured. The current schema contains 16 domain/support models and two authentication models; Prisma Client has been generated locally. The development database has 15 management tables plus two authentication tables. The new workspace-settings migration is present but still needs to be applied. The NestJS Prisma provider, verified TLS, and runtime readiness have passed; see the completion records below.

Both the NestJS runtime and Prisma tooling load `backend/.env`. NestJS will use pooled `DATABASE_URL`; Prisma migrations use `DIRECT_URL`. Next.js receives only the backend `API_BASE_URL`, not database credentials. No `server-only` imports are needed in NestJS because this package is no longer imported by Next.js. An ESLint rule prevents frontend imports of backend source.

## Learning the NestJS foundation

1. `main.ts` is the entry point: load `.env`, validate the port and frontend origin with Zod, create the application and listen for requests.
2. `AppModule` is the module registry. Feature modules group related controllers and providers.
3. `HealthController` maps `GET /api/health` to a method. Controllers will validate request inputs and invoke services; they should not contain database queries directly.
4. `HealthService` is an injectable provider. Nest creates it and passes it into the controller through constructor injection.
5. Feature modules can import PrismaModule and inject PrismaService. It manages a single Prisma client, bounds pool/query timeouts, checks connectivity on configured startup, and disconnects during shutdown. The provider has been verified against the live development database.
6. `frontend/src/lib/api.ts` makes a bounded, uncached server-side HTTP request to the API. The page explicitly shows an unavailable state when the API is down.

TypeScript compiles decorator metadata so Nest can resolve constructor dependencies. The backend uses native Node ESM (`type: module`), NodeNext resolution and `.js` import specifiers. Prisma generation now emits ESM-compatible import specifiers too; domain models are unchanged. No Nest CLI or new validation library is required.

Run `npm.cmd run test:backend` from the root for Node's built-in test runner. Tests verify authentication/session protections, Settings account controls, role checks, dashboard aggregation and timezone boundaries, project validation/query/history/archive workflows, developer lifecycle and allocations, personal daily work, dated performance evidence and corrections, Discord delivery/reconciliation, reports, health responses, CORS, configuration, and database migration constraints. Authentication, dashboard reads, Stages 03–07, and the Stage 05 performance implementation are in place. CORS is a browser response policy, not authorization.

`GET /api/dashboard/overview` requires an authenticated session. ADMIN and MANAGER receive workspace totals, recent project updates, recent written developer observations, and their own daily work summary. MEMBER receives only their own daily work summary. The initial workspace timezone is `Asia/Dhaka`; ADMIN can change it in Settings. Current work dates, assignment evidence, and report timestamp ranges use the configured timezone. Existing daily logs retain their saved dates and timezone.

## Settings and account administration

`SettingsModule` provides authenticated profile reads/updates, self-service password changes, workspace timezone settings, and ADMIN-only account listing, creation, role/access updates, and password resets. Profile fields expose no password hashes. Passwords require 15–128 characters; self-service changes verify the current password and keep only the current session, while administrative resets revoke all sessions for the target account. Password operations are rate-limited. The last active administrator cannot be demoted or deactivated, and an administrator cannot lock out their own account.

The workspace timezone is stored in the singleton `WorkspaceSettings` row, defaults to `Asia/Dhaka`, and is validated as an IANA timezone. Its effects are applied to new workday boundaries and report queries; existing records are not rewritten. Migration `20261207000100_workspace_settings` creates and seeds the row with RLS enabled and browser-role access revoked. Apply the migration with `npm.cmd run db:migrate:deploy --workspace=@ibrahim/backend` before using the Settings APIs against a database.

## Stage 07 Discord Updates

`DiscordUpdatesModule` exposes authenticated `GET /api/discord-updates?date=YYYY-MM-DD`, `POST /api/discord-updates`, and `POST /api/discord-updates/:id/reconcile`. Every query is scoped to the signed-in user's daily work log. GET returns editable start/end previews and saved attempt history without inserting delivery records. POST sends only after the user reviews and confirms the exact content in the dashboard. End-of-day updates require an ended work log. Mention parsing is disabled, content is limited to Discord's 2,000-character limit, and webhook requests are restricted to HTTPS Discord webhook URLs with redirects disabled.

Set a separate `DISCORD_WEBHOOK_URL_<USER_ID_WITHOUT_DASHES>` only in ignored `backend/.env` or the hosting secret store for each account. The updates page displays the variable name for the signed-in user; use that user's application UUID without hyphens. Configuration is optional at startup; without a valid per-user URL, previews/history remain available and sending is disabled. Never log, return, commit, or paste webhook URLs. Delivery attempts snapshot the exact content and are transactionally claimed per workday/kind. Definite failures may be explicitly retried; uncertain outcomes block retries until the user checks Discord and confirms delivered/not delivered. A stale pending claim also requires that reconciliation. The app does not send planner updates automatically and does not claim exactly-once delivery from the external webhook.

Verification mocks the webhook HTTP transport and does not post a live message. Focused tests cover URL allowlisting, preview-without-write behavior, mention suppression, exact content snapshots, pending claims, retry gating, and reconciliation outcomes.

## Stage 03 project management

`ProjectsModule` exposes authenticated `GET/POST /api/projects`, `GET/PATCH /api/projects/:id`, and `POST /api/projects/:id/archive|restore`. Every route requires ADMIN or MANAGER; MEMBER cannot list or inspect projects. Zod schemas reject unknown fields, enforce field limits and date/progress rules, and bound search/filter pagination.

Project edits lock the project row inside a database transaction, update the project, and append actor-attributed `ProjectUpdate` records for status, progress, details, creation, and archive/restore. No-op edits do not create misleading activity entries. Archiving preserves the project and its history; archived projects can be filtered, inspected, and restored. List search covers project/client names, with status, priority, client status, archive-state filters, and stable pagination. Activity history is paginated independently on project details.

The Next.js dashboard provides the project list, filters, create/edit forms, detail/activity view, and archive/restore action. Its allowlisted same-origin proxy forwards only the session cookie, origin and CSRF header; frontend code does not access Prisma. No placeholder developer records were introduced. No schema changes or migration were required.

## Stage 04 developer profiles and project allocations

`DevelopersModule` provides ADMIN/MANAGER-only developer listing, creation, details, updates, assignment history, and activate/deactivate/archive/restore actions. Project assignment routes list current developers and paginated history, assign an active developer, and explicitly unassign them. The project detail UI manages allocations and supports server-side name/email search so developers beyond the initial page can be found; developer pages provide directory, profile, create, and edit views. All browser mutations use the allowlisted same-origin proxy and CSRF protection.

Assignment changes append actor-attributed, timestamped `ProjectAssignmentEvent` rows. Reassigning an existing project/developer pair reuses its row and records a new event; duplicate active assignments are rejected. Deactivating or archiving a developer closes current allocations and records UNASSIGNED events transactionally. Reactivation/restoration does not silently reassign prior projects. Allocations remain current until a manager changes or removes them; there is no automatic midnight reset. Daily task instructions and evaluation attribution must use actual date-specific work records in later stages, not infer responsibility from the current allocation alone.

Focused developer and project tests cover validation, role denial, lifecycle rules, assignment changes/history, archive cleanup, and duplicate/inactive assignment rejection. The backend suite passes 37 tests; workspace lint, TypeScript checks, and production build pass. New routes are verified to reject unauthenticated requests. No live developer data, assignment data, schema migration, commit, push, or deployment was created.

## Schema design

| Model | Purpose |
| --- | --- |
| User | Application account, hashed password, role, active/archive state |
| WorkspaceSettings | Singleton workspace timezone preference |
| Developer | Managed developer profile with an optional account link |
| Project | Client, scope, dates, status, priority, progress, next action, notes |
| ProjectAssignment | Unique project/developer pair and current assignment state |
| ProjectAssignmentEvent | Actor and timestamp for every assignment/unassignment |
| ProjectUpdate | Project creation, changes, status/progress transitions, archival events |
| DailyEvaluation | Dated written observations, optional project, optional manual human rating |
| DailyEvaluationRevision | Prior evaluation snapshots with revision number and correcting actor |
| DailyWorkLog | User's daily plan, start/end timestamps, notes, end-of-day summary |
| DailyWorkProject | Projects explicitly included in a daily work plan |
| DailyTask | Original workday, task state, optional project/developer, notes and completion |
| DailyTaskCarryForward | Links an existing task into a later workday without copying it |
| ClientCommunication | Project communication, direction, channel, follow-up and resolution |
| DiscordUpdate | One logical start/end update per workday, content and delivery state |
| DiscordDeliveryAttempt | Content snapshot, actor, result, timing and errors for each retry |

Supporting models preserve assignment history, daily planned projects, task carry-forward provenance, correction snapshots, and retry attempts.

### Rules represented in the schema

- UUID primary keys, restrictive foreign keys, and indexed relation paths. Important records are archived/deactivated rather than deleted. Restrictive references prevent deleting a referenced parent; they do not themselves make child records immutable.
- One shared internal workspace with ADMIN, MANAGER, and MEMBER roles. New accounts default to MEMBER. Creator/actor fields provide attribution, not authorization by themselves. Future multi-manager access is shared-workspace role-based access, not tenant isolation.
- A managed developer does not need a login. Optional developer email is not globally unique; account email is unique. Account creation must normalize emails before storing them.
- One daily work log per user/calendar date. Calendar dates use PostgreSQL DATE; instants use TIMESTAMPTZ. A work log records its IANA timezone, initially Asia/Dhaka.
- Unique project/developer assignments are reactivated rather than inserted again. Append assignment events transactionally so monthly reporting can reconstruct periods of assignment.
- Project status/progress changes include previous/new values in append-only project updates. Creation must include the initial snapshot; archive/restore events preserve their timeline. Services must update the project and its event in one transaction.
- Multiple evaluations per developer/day are allowed. Written observations are primary; rating is optional and manually entered on a 1–5 scale. Corrections transactionally snapshot the complete prior evaluation with its revision number and correcting actor. No computed score is produced.
- Tasks stay attached to the original daily work log. Carry-forward adds a unique task/destination link; views combine original tasks and carried tasks. Ending a workday must never delete or automatically complete its tasks.
- One logical Discord update per work log and kind, with unique numbered attempts. Preview must not insert a send record. Preserve exact attempt content, use transactional claims for sending, and block automatic resend when delivery is uncertain. Database uniqueness alone cannot guarantee exactly-once delivery to an external webhook.
- No webhook URL, access token, or plaintext password field is stored. Sanitized errors must never contain secrets or full provider response dumps.

### Integrity and remaining workflow work

The applied migrations enforce the documented numeric/date/state CHECK constraints, restrictive references, RLS and browser-role privilege revocation, and the pending-Discord-attempt index. The latest workspace-settings migration is tested offline but has not yet been applied to the development database. Services enforce authorization and transactional ownership/eligibility rules. Prisma schema validation alone is not a substitute for these database and service tests.

The Stage 05 migration adds project feedback opt-out and immutable evaluation revision snapshots. It passed the offline PGlite migration suite and was applied to the development database through Prisma CLI; migration status is up to date. The connected development schema was verified with read-only Prisma queries.

Remaining implementation includes the client-communication workflow and monthly PDF archive/backup. The existing Discord schema and delivery constraints support the implemented preview/send/retry/reconciliation flow without a schema migration. Re-run `npm.cmd run db:format`, `npm.cmd run db:validate`, and `npm.cmd run db:generate` after schema changes; generation writes ignored files and does not connect to PostgreSQL.

Verification on December 5, 2026: schema formatting/validation, Prisma Client generation, lint, frontend/backend type checks, and production build passed. An offline Prisma migration diff was inspected: 14 tables, 28 ON DELETE RESTRICT foreign keys, and the key assignment/workday/carry-forward/delivery uniqueness indexes were present. The temporary SQL inspection artifact was removed. No SQL was executed against a database; live constraint/concurrency tests remain pending until the migration step.

## Connection and migration preparation - December 6, 2026

This update supersedes the earlier pending status for the provider and custom SQL constraints above; live deployment is still pending.

- `src/prisma/prisma.service.ts` creates the Prisma client with the PostgreSQL adapter. Services inject it through `PrismaModule` and access its `client` getter. Driver errors are sanitized. One pool is reused, with bounded connection/query timeouts, and closed on shutdown.
- `GET /api/health` checks process liveness. `GET /api/health/ready` executes SELECT 1 through Prisma and returns 503 with a sanitized message when the database is unavailable. It checks connectivity, not complete migration/schema readiness.
- Development/test mode warns and permits an unconfigured database. Production requires DATABASE_URL. A configured invalid/unreachable database fails startup. Hosting must set NODE_ENV=production.
- `prisma/migrations/20261206000100_initial_schema/migration.sql` creates the Prisma schema. `20261206000200_integrity_and_api_isolation/migration.sql` adds CHECK constraints for progress/rating/dates/state consistency, a one-pending-Discord-attempt partial unique index, RLS and browser API-role table privilege revocation.
- The second migration implements the integrity constraints and partial index described above. Transactional authorization, carry-forward ownership/order, evaluation revisions, and Discord delivery claims/reconciliation are implemented in their feature modules.
- RLS has no browser-facing policies. A trusted backend DB role with appropriate privileges must be used; anon/authenticated browser roles must never query internal tables. Disable the unused Supabase Data API during project setup where supported.

Migration application: first inspect the intended empty development project and its migration history, then configure DIRECT_URL securely. Use the root db:migrate:deploy and db:migrate:status scripts. Never edit an applied migration. Do not apply the same SQL independently through Supabase and Prisma, which would create competing migration histories. Avoid db push for versioned changes.

Local verification: the development-only @electric-sql/pglite package runs embedded PostgreSQL without Docker or remote credentials. Both migration files executed successfully. Tests checked invalid ranges and states, uniqueness, restrictive history references, task retention after workday end/carry-forward, pending delivery claims, RLS and browser-role privilege isolation. All 8 test results passed, as did lint, type checks, schema validation and production builds. The embedded engine does not verify Prisma CLI migration tracking, live Supabase role behavior, network pooling or true multi-connection concurrency; those checks remain pending.

Organization access is resolved: the separate Ibrahim Workstation organization is visible on the Free plan. Its existing project wibcujrwfzbawiybbarp is ACTIVE_HEALTHY in ap-northeast-2. The public schema and application migration history were inspected and are empty. No project was created or modified in Oxionix, and no duplicate development project was provisioned.

## Secure local connection entry

MCP OAuth authorizes management operations but does not provide the application's PostgreSQL password. The owner must supply that credential locally, never in chat. The assistant can start `node backend/scripts/secure-setup.mjs wibcujrwfzbawiybbarp` from the workspace root and provide its temporary localhost URL.

This setup utility is separate from the application. It listens only on 127.0.0.1, restricts Host/Origin, requires a CSRF token, hides input fields, validates the intended project and session-pooler mode, requires TLS certificate verification, never echoes credentials, and uses exclusive file creation to avoid overwriting an existing environment file. It stops after a successful save or after 20 minutes. No third-party assets or services are used by the form.

In the project's Supabase Connect dialog, copy the Session pooler URI (port 5432) to the local form. A password placeholder can remain in the URI if the actual database password is entered in the separate field. For this initial small application, both runtime DATABASE_URL and migration DIRECT_URL use the same session-mode connection; this avoids transaction-pooler migration limitations and IPv6-only direct connectivity. Runtime uses a bounded pool. Secrets are saved to backend/.env, which is ignored by source control. Do not print that file during verification.

Connection trust, Prisma migration history, tables, constraints and remote security have now been verified. The temporary form is stopped; local environment entry was used instead. Session-pooler connection setup must not be confused with MCP or Supabase Authentication; the app still uses custom authentication in its later stage.

The setup utility has additional tests covering URI validation/password encoding, cross-origin and CSRF rejection, secret-free responses, and refusal to overwrite existing files. The full local suite now reports 10 passing test results; lint passed. These checks do not validate the owner's password or live project connectivity.

## Live database verification complete - December 6, 2026

This completion record supersedes the earlier pending connection and migration status above.

The owner supplied connection settings locally. Credentials were moved out of backend/.env.example into ignored backend/.env; the example is placeholder-only. Special characters in the password were URL-encoded without changing the password. The temporary local setup form was stopped.

Verified TLS uses the public certificate in certs/supabase-ca.crt with sslmode=verify-full and sslrootcert in the private URLs. Certificate provenance and deployment path requirements are documented in certs/README.md. Do not disable certificate verification.

The first two migrations were applied through Prisma CLI. A security check identified Prisma's own metadata table as missing RLS, so a third migration, 20261206000300_protect_migration_history, was added and applied rather than editing applied SQL. All three migrations are recorded as applied with no rollback. Migration status is up to date.

The live database has 14 domain tables and 23 integrity CHECK constraints. Domain tables and _prisma_migrations have RLS enabled and no browser policies; anon/authenticated table privileges are revoked. The partial unique index preventing two pending Discord attempts is present. The security advisor now reports only expected INFO notices for RLS without policies, with no ERROR/WARN findings. Reference: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy.

Real pg connectivity, NestJS production-mode startup, readiness HTTP 200, and Prisma user.count() passed. Live negative tests verified progress bounds, workday uniqueness, task completion consistency and restrictive history references inside a transaction that was rolled back. No fixture records or fake administrator account remain. The frontend checks real API and database readiness separately and successfully rendered database verification.

All 10 local test results, lint, TypeScript checks, schema validation/generation and production builds passed. Temporary smoke-test processes were stopped. Stage 01 is complete and ready for owner review; authentication remains Stage 02. No commits, pushes or public deployments were performed.

Current development credentials use the administrative postgres role. Before production, introduce a suitably restricted trusted runtime role and separate migration credentials. Browser roles must remain unable to access internal tables. The database foundation provides constraints only; application services enforce transactional authorization, carry-forward ownership/order, evaluation revision behavior, and Discord retry/reconciliation.

## Stage 02 backend authentication foundation - December 6, 2026

The auth module is now implemented; earlier notes saying authentication is unimplemented refer to the Stage 01 snapshot. Read src/auth/README.md for the current design and learning guide.

express-session handles signed HttpOnly cookies, with a Prisma-backed store that hashes session IDs before persistence. Async scrypt hashes passwords. Default-deny authentication and explicit role guards protect API routes. CSRF/origin checks protect state changes, sessions rotate on login, current user status/role is rechecked, and PostgreSQL counters enforce login limits atomically across instances. Unexpected exceptions are sanitized. Expired security records are pruned periodically.

Migration 20261206000400_auth_sessions_and_limits adds two protected auth tables and three integrity checks. It is applied through Prisma CLI and migration status was verified. The database now contains 16 application tables (14 management + 2 authentication), plus Prisma metadata. RLS and revoked browser-role privileges protect the auth tables.

At the backend authentication-foundation checkpoint, all 19 auth test results, lint, TypeScript checks and production builds passed. A live development smoke test verified real login, session rotation/persistence, protected identity, logout, closed bootstrap and parallel throttling. Its temporary account/session records were removed. No fake owner account was retained. The frontend login and dashboard integration were subsequently verified with the securely provisioned owner account: login, workspace dashboard data, logout and protected redirect all passed. The temporary `.env.admin` credential file was removed. An owner-selected password rotation then revoked all existing sessions; the new password was verified through login, dashboard access, and logout, and `.env.admin-reset` was removed.

The local-only `auth:reset-admin` command replaces the password only for an existing active ADMIN and transactionally revokes that account's sessions. To use it for a future recovery, supply the new email/password in ignored `backend/.env.admin-reset`, then run `npm.cmd run auth:reset-admin --workspace=@ibrahim/backend -- --confirm-admin-password-reset`. Remove the local file after sign-in is verified. Never put credentials in chat.

## Stage 05 developer performance

The ADMIN/MANAGER-only `PerformanceModule` provides monthly evaluation listing and filters, date-specific eligible-work options, evaluation creation/correction, and correction-history reads. Eligible evidence comes from assignment events on the selected Asia/Dhaka workday or a developer-linked task on that exact date; current allocation by itself is not evidence. Projects can opt out of developer feedback. Opted-out work is excluded from choices and monthly results.

Evaluations use written observations as the primary record and an optional manually entered 1–5 rating; no score is computed. A changed evaluation stores the complete prior snapshot, revision number and correcting actor before update. Updates acquire project then developer row locks in the same order used by project assignment changes.

The frontend includes the protected Performance page and an allowlisted same-origin API proxy. Project create/edit/detail surfaces expose the opt-out. The offline migration suite verifies the new field default, revision constraints and RLS; focused tests cover roles, evidence, feedback opt-out, manual ratings, correction snapshots, month/developer filters and future-date rejection.

Verification on December 6, 2026: all 50 backend test results, lint, frontend/backend TypeScript checks, Prisma schema validation/generation, and the production build passed. All five migrations are applied to the development database; read-only checks of the project opt-out field and revision table passed, as did local API readiness (HTTP 200). The shared browser was signed out, so an authenticated UI walkthrough remains pending. No evaluation records, commits, pushes or public deployments were created.
