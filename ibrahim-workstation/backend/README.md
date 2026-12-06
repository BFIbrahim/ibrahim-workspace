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

Prisma 7 tooling and its PostgreSQL driver dependencies are configured. The schema contains 14 domain/support models and Prisma Client has been generated locally. The NestJS Prisma provider and two initial migrations are now implemented and locally tested. Live connection, verified TLS, three applied migrations and runtime readiness have now passed; see the completion record below.

Both the NestJS runtime and Prisma tooling load `backend/.env`. NestJS will use pooled `DATABASE_URL`; Prisma migrations use `DIRECT_URL`. Next.js receives only the backend `API_BASE_URL`, not database credentials. No `server-only` imports are needed in NestJS because this package is no longer imported by Next.js. An ESLint rule prevents frontend imports of backend source.

## Learning the NestJS foundation

1. `main.ts` is the entry point: load `.env`, validate the port and frontend origin with Zod, create the application and listen for requests.
2. `AppModule` is the module registry. Feature modules group related controllers and providers.
3. `HealthController` maps `GET /api/health` to a method. Controllers will validate request inputs and invoke services; they should not contain database queries directly.
4. `HealthService` is an injectable provider. Nest creates it and passes it into the controller through constructor injection.
5. Feature modules can import PrismaModule and inject PrismaService. It manages a single Prisma client, bounds pool/query timeouts, checks connectivity on configured startup, and disconnects during shutdown. The provider has been verified against the live development database.
6. `frontend/src/lib/api.ts` makes a bounded, uncached server-side HTTP request to the API. The page explicitly shows an unavailable state when the API is down.

TypeScript compiles decorator metadata so Nest can resolve constructor dependencies. The backend uses native Node ESM (`type: module`), NodeNext resolution and `.js` import specifiers. Prisma generation now emits ESM-compatible import specifiers too; domain models are unchanged. No Nest CLI or new validation library is required.

Run `npm.cmd run test:backend` from the root for Node's built-in test runner. Tests verify authentication/session protections, role checks, dashboard aggregation and timezone boundaries, project validation/query/history/archive workflows, developer lifecycle and allocations, health responses, CORS, configuration, and database migration constraints. Authentication, dashboard reads, Stage 03 project management, and Stage 04 developer allocation are implemented. Daily work, evaluations, reports, and other write workflows remain future stages. CORS is a browser response policy, not authorization.

`GET /api/dashboard/overview` requires an authenticated session. ADMIN and MANAGER receive workspace totals, recent project updates, recent written developer observations, and their own daily work summary. MEMBER receives only their own daily work summary. The workspace day currently follows `Asia/Dhaka`, matching the initial work-log timezone.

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
| Developer | Managed developer profile with an optional account link |
| Project | Client, scope, dates, status, priority, progress, next action, notes |
| ProjectAssignment | Unique project/developer pair and current assignment state |
| ProjectAssignmentEvent | Actor and timestamp for every assignment/unassignment |
| ProjectUpdate | Project creation, changes, status/progress transitions, archival events |
| DailyEvaluation | Dated written observations, optional project, optional human rating |
| DailyWorkLog | User's daily plan, start/end timestamps, notes, end-of-day summary |
| DailyWorkProject | Projects explicitly included in a daily work plan |
| DailyTask | Original workday, task state, optional project/developer, notes and completion |
| DailyTaskCarryForward | Links an existing task into a later workday without copying it |
| ClientCommunication | Project communication, direction, channel, follow-up and resolution |
| DiscordUpdate | One logical start/end update per workday, content and delivery state |
| DiscordDeliveryAttempt | Content snapshot, actor, result, timing and errors for each retry |

The four supporting models preserve assignment history, daily planned projects, task carry-forward provenance, and retry attempts. They are persistence structures, not implemented module workflows.

### Rules represented in the schema

- UUID primary keys, restrictive foreign keys, and indexed relation paths. Important records are archived/deactivated rather than deleted. Restrictive references prevent deleting a referenced parent; they do not themselves make child records immutable.
- One shared internal workspace with ADMIN, MANAGER, and MEMBER roles. New accounts default to MEMBER. Creator/actor fields provide attribution, not authorization by themselves. Future multi-manager access is shared-workspace role-based access, not tenant isolation.
- A managed developer does not need a login. Optional developer email is not globally unique; account email is unique. Account creation must normalize emails before storing them.
- One daily work log per user/calendar date. Calendar dates use PostgreSQL DATE; instants use TIMESTAMPTZ. A work log records its IANA timezone, initially Asia/Dhaka.
- Unique project/developer assignments are reactivated rather than inserted again. Append assignment events transactionally so monthly reporting can reconstruct periods of assignment.
- Project status/progress changes include previous/new values in append-only project updates. Creation must include the initial snapshot; archive/restore events preserve their timeline. Services must update the project and its event in one transaction.
- Multiple evaluations per developer/day are allowed. Written observations are primary; rating is optional and manually entered. The proposed rating scale is 1–5 and must be reflected consistently in later validation/UI. There is no computed score.
- Tasks stay attached to the original daily work log. Carry-forward adds a unique task/destination link; views combine original tasks and carried tasks. Ending a workday must never delete or automatically complete its tasks.
- One logical Discord update per work log and kind, with unique numbered attempts. Preview must not insert a send record. Preserve exact attempt content, use transactional claims for sending, and block automatic resend when delivery is uncertain. Database uniqueness alone cannot guarantee exactly-once delivery to an external webhook.
- No webhook URL, access token, or plaintext password field is stored. Sanitized errors must never contain secrets or full provider response dumps.

### Required follow-up before applying the initial migration

Prisma schema validation checks schema structure, not database behavior. The following rules require reviewed custom SQL constraints/indexes or transactional application validation and are not yet enforced by the current schema alone:

1. SQL CHECK constraints: progress/previousProgress/newProgress between 0 and 100, optional rating between 1 and 5, deadline not before start date, end time not before start time, positive attempt numbers, valid HTTP status range, and different carry-forward source/destination.
2. State consistency: completion timestamps match completed tasks, ended logs have an end time, sent updates have a sent time, and finished attempts have consistent delivery outcomes.
3. Transactional checks: actor permissions, active developer/project eligibility, carry-forward owner matching and chronological order, source membership, incomplete-task eligibility, and append-only history. Validate text, URLs, IANA timezones, normalized account emails, and dates with Zod at server entry points.
4. Discord concurrency: enforce at most one active attempt per update using a reviewed partial unique index and atomic claim logic. Persist uncertain outcomes and require explicit reconciliation before a resend.
5. Decide evaluation correction/revision behavior during the performance module so edits do not silently destroy observations. Historical reports must use assignment/project events and actual completion times rather than current state alone.

No extra dependencies or database access were required for this schema step. Run `npm.cmd run db:format`, `npm.cmd run db:validate`, and `npm.cmd run db:generate` from the root. Generation writes ignored TypeScript files locally; it does not connect to PostgreSQL. Re-run generation after schema changes and before type checks on a fresh checkout.

Verification on December 5, 2026: schema formatting/validation, Prisma Client generation, lint, frontend/backend type checks, and production build passed. An offline Prisma migration diff was inspected: 14 tables, 28 ON DELETE RESTRICT foreign keys, and the key assignment/workday/carry-forward/delivery uniqueness indexes were present. The temporary SQL inspection artifact was removed. No SQL was executed against a database; live constraint/concurrency tests remain pending until the migration step.

## Connection and migration preparation - December 6, 2026

This update supersedes the earlier pending status for the provider and custom SQL constraints above; live deployment is still pending.

- `src/prisma/prisma.service.ts` creates the Prisma client with the PostgreSQL adapter. Services inject it through `PrismaModule` and access its `client` getter. Driver errors are sanitized. One pool is reused, with bounded connection/query timeouts, and closed on shutdown.
- `GET /api/health` checks process liveness. `GET /api/health/ready` executes SELECT 1 through Prisma and returns 503 with a sanitized message when the database is unavailable. It checks connectivity, not complete migration/schema readiness.
- Development/test mode warns and permits an unconfigured database. Production requires DATABASE_URL. A configured invalid/unreachable database fails startup. Hosting must set NODE_ENV=production.
- `prisma/migrations/20261206000100_initial_schema/migration.sql` creates the Prisma schema. `20261206000200_integrity_and_api_isolation/migration.sql` adds CHECK constraints for progress/rating/dates/state consistency, a one-pending-Discord-attempt partial unique index, RLS and browser API-role table privilege revocation.
- The second migration implements items 1, 2 and the partial index in item 4 of the follow-up list above. Transactional authorization, carry-forward ownership/order, append-only services, evaluation revisions and actual Discord retry/reconciliation logic remain future module work.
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

Current development credentials use the administrative postgres role. Before production, introduce a suitably restricted trusted runtime role and separate migration credentials. Browser roles must remain unable to access internal tables. Transactional authorization, carry-forward ownership/order, append-only business services, evaluation revision behavior and Discord retry/reconciliation remain module implementation work; the database foundation alone does not implement them.

## Stage 02 backend authentication foundation - December 6, 2026

The auth module is now implemented; earlier notes saying authentication is unimplemented refer to the Stage 01 snapshot. Read src/auth/README.md for the current design and learning guide.

express-session handles signed HttpOnly cookies, with a Prisma-backed store that hashes session IDs before persistence. Async scrypt hashes passwords. Default-deny authentication and explicit role guards protect API routes. CSRF/origin checks protect state changes, sessions rotate on login, current user status/role is rechecked, and PostgreSQL counters enforce login limits atomically across instances. Unexpected exceptions are sanitized. Expired security records are pruned periodically.

Migration 20261206000400_auth_sessions_and_limits adds two protected auth tables and three integrity checks. It is applied through Prisma CLI and migration status was verified. The database now contains 16 application tables (14 management + 2 authentication), plus Prisma metadata. RLS and revoked browser-role privileges protect the auth tables.

At the backend authentication-foundation checkpoint, all 19 auth test results, lint, TypeScript checks and production builds passed. A live development smoke test verified real login, session rotation/persistence, protected identity, logout, closed bootstrap and parallel throttling. Its temporary account/session records were removed. No fake owner account was retained. The frontend login and dashboard integration were subsequently verified with the securely provisioned owner account: login, workspace dashboard data, logout and protected redirect all passed. The temporary `.env.admin` credential file was removed. An owner-selected password rotation then revoked all existing sessions; the new password was verified through login, dashboard access, and logout, and `.env.admin-reset` was removed.

The local-only `auth:reset-admin` command replaces the password only for an existing active ADMIN and transactionally revokes that account's sessions. To use it for a future recovery, supply the new email/password in ignored `backend/.env.admin-reset`, then run `npm.cmd run auth:reset-admin --workspace=@ibrahim/backend -- --confirm-admin-password-reset`. Remove the local file after sign-in is verified. Never put credentials in chat.
