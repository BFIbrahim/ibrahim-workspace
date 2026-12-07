# Authentication foundation

This module is the authentication authority for Ibrahim Workstation. The Next.js login UI calls it through a same-origin frontend route handler; Next.js does not own accounts or database sessions. Supabase Authentication is not used.

## Learn the request flow

1. The browser requests `GET /api/auth/csrf` with cookies enabled. The API creates an anonymous session and returns a synchronizer CSRF token. Browser JavaScript can read the CSRF token but cannot read the HttpOnly session cookie.
2. The browser sends `POST /api/auth/login` with JSON `{ email, password }`, its cookie, the exact allowed `Origin`, and `x-csrf-token`.
3. Global CSRF validation runs before credentials are processed. Login input is strictly validated with Zod, account emails are normalized, and PostgreSQL rate limits apply.
4. The service verifies the password with scrypt. Unknown accounts still perform a memory-hard hash operation; wrong passwords, unknown accounts and inactive accounts receive the same generic credential failure.
5. Successful login regenerates the session ID to prevent fixation, stores the authenticated user ID and login time in PostgreSQL, rotates the CSRF token, and returns only safe user fields plus the new CSRF token.
6. Protected requests pass through AuthenticationGuard. It checks the absolute lifetime and reads the current active user from PostgreSQL on every request. RolesGuard then checks any `@Roles(...)` requirement.
7. Logout requires a valid Origin/CSRF token, destroys the current server session and clears the cookie. It can also clear an inactive/anonymous session; it is explicitly public to AuthenticationGuard, not to CSRF protection.

## Main files

| File | Responsibility |
| --- | --- |
| auth.controller.ts | HTTP routes and session regeneration/destruction |
| auth.service.ts | Credential verification, safe user lookup and atomic rate counters |
| auth.guards.ts | CSRF, authentication and explicit allowed-role checks |
| auth.decorators.ts | Explicit public-route and role metadata |
| password.ts | Salted async scrypt hashing and constant-time key comparison |
| session.store.ts | express-session adapter using the existing Prisma client |
| auth.schemas.ts | Strict login and first-admin input validation |
| admin-bootstrap.ts | Transaction-locked, first-account-only administrator creation |
| auth-maintenance.service.ts | Expired session/throttle cleanup every 15 minutes |

## Session policy

- `express-session` is the trusted session/cookie lifecycle library. Its PostgreSQL store is implemented through Prisma, reusing the existing connection pool rather than adding another ORM or session connection pool.
- The browser cookie is signed and HttpOnly, has SameSite=Lax and Path=/, and has no Domain attribute. Production cookies require HTTPS and Secure. Session IDs are not returned in JSON or stored in localStorage.
- PostgreSQL stores SHA-256 hashes of session IDs, not raw IDs. The signed cookie is still validated by express-session before the store is queried.
- Idle timeout is 8 hours with rolling renewal. Authenticated sessions have a 24-hour absolute lifetime. Expired or inactive-user requests are rejected, and the current invalid session is destroyed. Account deactivation and administrative password resets revoke affected sessions; self-service password changes preserve only the current session.
- New API routes require authentication by default. Only explicitly public health/CSRF/login/logout routes bypass AuthenticationGuard. State-changing routes still require CSRF validation. `@Roles("ADMIN", "MANAGER")` means precisely those allowed roles; there is no implicit client-side role hierarchy.
- Auth responses and failures use Cache-Control: no-store. JSON bodies are limited to 8 KiB. Unexpected errors return sanitized messages, not Prisma details or request bodies.

## Password and login policy

The initial owner password must contain 15–128 characters. Login accepts existing passwords up to 128 characters without trimming them. Passwords use scrypt N=131072, r=8, p=1 with a random 16-byte salt and 64-byte key. These parameters follow OWASP's scrypt fallback guidance and avoid requiring another native hashing dependency. Stored hashes carry only the fixed supported cost parameters; malformed hashes cannot trigger attacker-selected expensive settings.

Login permits 30 requests per trusted client IP and 10 per normalized email in a 15-minute window, counting successful and failed attempts. CSRF issuance permits 60 per client IP per window. PostgreSQL atomically increments hashed keys, so counters work across backend instances. Counts reset after expiry. The background cleanup removes expired session and throttle rows; limits do not store raw email/IP strings. This is basic abuse protection, not a substitute for deployment-level traffic controls.

Sources: https://docs.nestjs.com/v11/techniques/session and https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html.

## Configuration and deployment boundary

SESSION_SECRET is mandatory, with at least 64 characters. A random secret was generated locally into ignored backend/.env; no real secret is in the example or documentation. Keep the same secret across API instances and restarts. Rotation invalidates signed cookies.

FRONTEND_ORIGIN must be the exact frontend origin, including port in development. The current local app uses http://localhost:3001. Credentials-enabled CORS allows that origin only; unsafe requests must send that same Origin plus the CSRF header. CORS is not authorization.

TRUST_PROXY_HOPS defaults to 0. Production may use 1 only for a verified fixed proxy topology; never enable blanket trust of forwarded IP/protocol headers. The frontend provides an allowlisted same-origin route handler for CSRF, login, current-user, and logout requests. It forwards the session cookie, exact Origin, and CSRF header to NestJS and relays the HttpOnly Set-Cookie response. Login handles 401/403/429 states without exposing session IDs or keeping passwords in browser storage. Deploy the frontend and API so the API is reachable from the frontend server; the browser session remains scoped to the frontend origin.

## First administrator

There is no public registration or bootstrap endpoint. After owner input is available locally, the assistant can populate ignored backend/.env.admin using backend/.env.admin.example as the template and run:

```powershell
npm.cmd run auth:bootstrap --workspace=@ibrahim/backend
```

The command reads local values, validates and hashes the password, acquires a PostgreSQL advisory transaction lock and refuses creation if any account already exists. It does not overwrite or promote an existing account. Keep real credentials out of chat and remove the temporary local credential file after verifying login. The owner account is already provisioned; bootstrap is closed.

## Verification and remaining work

The Node test suite covers unique salts, bad/malformed hashes, bootstrap validation/closure, default deny, CSRF/origin rejection, strict input, generic credential errors, session rotation and tampering, role changes, inactive users, idle/absolute expiry, logout replay, request size, rate limits and production Secure cookies. PostgreSQL migration tests include the authentication tables and browser-role isolation.

An opt-in development smoke script runs real NestJS/Prisma/PostgreSQL login/session/logout checks and removes its temporary account and sessions. It also checks atomic parallel throttling and that bootstrap refuses when an account exists. Run only intentionally against the verified development project:

```powershell
node backend/scripts/auth-smoke.mjs --allow-temporary-user
```

Stage 02 UI and integration include an English login form, server-side session checks for protected dashboard routes, responsive navigation, and a role-aware dashboard backed by `GET /api/dashboard/overview`. ADMIN/MANAGER see workspace totals and recent records; MEMBER sees only their own daily work summary. Settings supports profile updates, current-password-verified password changes, ADMIN-only sign-in account administration, and workspace timezone configuration. The workspace timezone defaults to Asia/Dhaka and is used by workday and reporting date boundaries. The provisioned owner account's live login, role, dashboard API/page, logout and protected redirect checks passed. A fresh owner-password rotation remains pending before production use. Production proxy/hosting verification is not implemented. No real owner credentials or default password are included.

## Local administrator password rotation

The one-time `auth:reset-admin` CLI reads only the ignored `backend/.env.admin-reset` file, requires `--confirm-admin-password-reset`, updates the password for the matching active ADMIN only, and revokes that account's stored sessions in the same transaction. The new password follows the 15–128 character policy. Use `backend/.env.admin-reset.example` as the template, then run `npm.cmd run auth:reset-admin --workspace=@ibrahim/backend -- --confirm-admin-password-reset`. Delete the local credential file after verifying sign-in. This is an administrative recovery command, not a public API or user-facing password-change feature.

The reset helper and session-revocation behavior are unit-tested, and an earlier local rotation was verified. The owner has requested to defer a fresh rotation until later project work; do not treat the current password as a production credential. Rotate locally before production or sensitive data use. Stage 03 project management and Stage 04 developer profiles/project allocations are implemented and verified.
