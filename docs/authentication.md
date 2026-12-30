# Authentication Architecture

PathPilot uses **Supabase Auth** with PKCE flow for the browser client and stateless signed-JWT verification in the FastAPI backend. The same backend contract works for future native **Kotlin + Jetpack Compose** Android clients.

---

## Frontend Flow (`frontend/src/features/auth/`)

- **Client:** `src/lib/supabase.ts` initializes a singleton Supabase client strictly from public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with `flowType: 'pkce'`, `persistSession: true`, and `autoRefreshToken: true`.
- **Service boundary:** `services/authService.ts` wraps sign-up, sign-in, Google OAuth, sign-out, password reset email, password update, PKCE code exchange, session lookup, and auth state subscription behind the `AuthService` interface.
- **Unconfigured honesty:** If Supabase env vars are missing, `isConfigured` is `false` and every auth action returns `{ ok: false, code: 'not_configured' }` without simulating success or redirecting.
- **State management:** `context/AuthContext.tsx` (`AuthProvider` + `useAuth`) restores the session on load, detects expired tokens, listens to `onAuthStateChange` (`SIGNED_IN`, `SIGNED_OUT`, `PASSWORD_RECOVERY`, `USER_UPDATED`), and performs a best-effort idempotent sync to `GET /api/v1/profile/me`.

### Route Protection (`src/routes/AppRoutes.tsx`)

| Route | Guard | Behavior |
| :--- | :--- | :--- |
| `/`, `/sign-in`, `/sign-up` | `PublicOnlyRoute` | Authenticated users redirect to `/app`; unauthenticated users see landing/auth UI. |
| `/forgot-password` | Public | Password reset request form. |
| `/auth/callback` | Public | Completes OAuth / email verification PKCE code exchange; displays cancellation/error states without looping. |
| `/reset-password` | Public (session required to submit) | Password recovery form reached from Supabase reset email. |
| `/app` | `ProtectedRoute` | Redirects unauthenticated users to `/sign-in` (preserving `state.from`); shows loading screen while restoring session. |

---

## Backend JWT Verification (`backend/app/core/security.py`)

- Every protected FastAPI endpoint depends on `require_current_user`.
- Supports **either** `SUPABASE_JWKS_URL` (`RS256` / `ES256`, recommended) **or** `SUPABASE_JWT_SECRET` (`HS256`).
- Validates signature, `exp` expiration, `sub` UUID, `aud` (`SUPABASE_JWT_AUDIENCE`, default `authenticated`), and `iss` (`SUPABASE_JWT_ISSUER`, or derived `<SUPABASE_URL>/auth/v1` when `SUPABASE_URL` is configured).
- **Fails closed:** returns `503 auth_not_configured` if neither verification strategy is configured, and `401` for missing, expired, malformed, or wrong-issuer tokens.
- User identity (`user_id`) **always** comes from the verified JWT `sub` claim — never from request bodies, path params, or query strings.
