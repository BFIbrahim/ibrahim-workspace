# Authentication foundation

This module is the authentication authority for Ibrahim Workstation. Next.js will provide the login UI later; it does not own accounts or database sessions. Supabase Authentication is not used.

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
- Idle timeout is 8 hours with rolling renewal. Authenticated sessions have a 24-hour absolute lifetime. Expired or inactive-user requests are rejected, and the current invalid session is destroyed. Future account deactivation/password-change handlers must revoke all affected sessions explicitly.
- New API routes require authentication by default. Only explicitly public health/CSRF/login/logout routes bypass AuthenticationGuard. State-changing routes still require CSRF validation. `@Roles("ADMIN", "MANAGER")` means precisely those allowed roles; there is no implicit client-side role hierarchy.
- Auth responses and failures use Cache-Control: no-store. JSON bodies are limited to 8 KiB. Unexpected errors return sanitized messages, not Prisma details or request bodies.

## Password and login policy

The initial owner password must contain 15–128 characters. Login accepts existing passwords up to 128 characters without trimming them. Passwords use scrypt N=131072, r=8, p=1 with a random 16-byte salt and 64-byte key. These parameters follow OWASP's scrypt fallback guidance and avoid requiring another native hashing dependency. Stored hashes carry only the fixed supported cost parameters; malformed hashes cannot trigger attacker-selected expensive settings.

Login permits 30 requests per trusted client IP and 10 per normalized email in a 15-minute window, counting successful and failed attempts. CSRF issuance permits 60 per client IP per window. PostgreSQL atomically increments hashed keys, so counters work across backend instances. Counts reset after expiry. The background cleanup removes expired session and throttle rows; limits do not store raw email/IP strings. This is basic abuse protection, not a substitute for deployment-level traffic controls.

Sources: https://docs.nestjs.com/v11/techniques/session and https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html.

## Configuration and deployment boundary

SESSION_SECRET is mandatory, with at least 64 characters. A random secret was generated locally into ignored backend/.env; no real secret is in the example or documentation. Keep the same secret across API instances and restarts. Rotation invalidates signed cookies.

FRONTEND_ORIGIN must be the exact frontend origin, including port in development. The current local app uses http://localhost:3001. Credentials-enabled CORS allows that origin only; unsafe requests must send that same Origin plus the CSRF header. CORS is not authorization.

TRUST_PROXY_HOPS defaults to 0. Production may use 1 only for a verified fixed proxy topology; never enable blanket trust of forwarded IP/protocol headers. The browser login UI must use credentials: include, retain the rotated CSRF token in memory, and handle 401/403/429 states. Frontend and API need a same-site HTTPS deployment or a reviewed same-origin proxy arrangement because SameSite=Lax does not support arbitrary cross-site cookie hosting. That integration is still pending.

## First administrator

There is no public registration or bootstrap endpoint. After owner input is available locally, the assistant can populate ignored backend/.env.admin using backend/.env.admin.example as the template and run:

```powershell
npm.cmd run auth:bootstrap --workspace=@ibrahim/backend
```

The command reads local values, validates and hashes the password, acquires a PostgreSQL advisory transaction lock and refuses creation if any account already exists. It does not overwrite or promote an existing account. Keep real credentials out of chat and remove the temporary local credential file after verifying login. The actual owner account has not been created yet.

## Verification and remaining work

The Node test suite covers unique salts, bad/malformed hashes, bootstrap validation/closure, default deny, CSRF/origin rejection, strict input, generic credential errors, session rotation and tampering, role changes, inactive users, idle/absolute expiry, logout replay, request size, rate limits and production Secure cookies. PostgreSQL migration tests include the authentication tables and browser-role isolation.

An opt-in development smoke script runs real NestJS/Prisma/PostgreSQL login/session/logout checks and removes its temporary account and sessions. It also checks atomic parallel throttling and that bootstrap refuses when an account exists. Run only intentionally against the verified development project:

```powershell
node backend/scripts/auth-smoke.mjs --allow-temporary-user
```

Still pending in Stage 02: actual owner provisioning, English login UI, frontend server-side session integration/protected pages, responsive dashboard/navigation and real dashboard queries. Password recovery/change, user administration and production proxy/hosting verification are not implemented by this foundation. No UI or default owner password was generated.
