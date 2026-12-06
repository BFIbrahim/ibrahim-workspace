# Frontend

Next.js App Router application for Ibrahim Workstation. The UI must be entirely in English and responsive on desktop, tablet, and mobile.

The frontend communicates with the independent NestJS backend over HTTP. `src/lib/api.ts` is a Next.js server-only HTTP helper using `API_BASE_URL`, defaulting to `http://localhost:4000/api`. The foundation page checks API liveness and reports unavailability honestly. This is not a database readiness check.

Do not import `backend` source or Prisma into frontend code. Database credentials belong only to the backend environment. The empty `src/app/api` and `src/actions` directories are reserved for future frontend adapters if needed; business logic, database access and API authorization belong to NestJS.

Run development, lint, type checks, and production builds through the root workspace scripts. See the root README for environment configuration. shadcn/ui configuration lives in `components.json`; actual UI components will be added as needed. The current page is a foundation screen, not an authenticated dashboard.
