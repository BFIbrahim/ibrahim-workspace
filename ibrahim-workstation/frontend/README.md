# Frontend

Next.js App Router application for Ibrahim Workstation. The UI must be entirely in English and responsive on desktop, tablet, and mobile.

The frontend communicates with the independent NestJS backend over HTTP. `src/lib/api.ts` contains server-only health checks, `src/lib/auth.ts` makes uncached server-side session/dashboard requests, and `src/lib/projects.ts` loads project data while forwarding only the HttpOnly `iw.sid` cookie. The allowlisted same-origin auth and project route handlers forward session/CSRF headers without exposing the backend directly to browser code. The English login UI, protected dashboard and project-management pages are implemented.

Do not import `backend` source or Prisma into frontend code. Database credentials belong only to the backend environment. Frontend route handlers are limited to allowlisted authentication/project proxies; business logic, database access and API authorization belong to NestJS. Project navigation is available to ADMIN/MANAGER, while later-stage modules remain marked as planned.

Run development, lint, type checks, and production builds through the root workspace scripts. See the root README for environment configuration. shadcn/ui configuration lives in `components.json`; components are added as needed.
