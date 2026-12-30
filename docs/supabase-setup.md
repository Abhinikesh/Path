# Supabase Setup Guide (Manual Dashboard Steps)

This guide walks through connecting a real Supabase project to PathPilot for **M3**. Automated tests run with mocks and do not require these credentials.

---

## 1. Create a Supabase Project

1. Sign in to [supabase.com](https://supabase.com) and create a new project.
2. Save the **database password** securely (needed for `DATABASE_URL`).
3. Wait for provisioning to finish.

## 2. Obtain Project URL, Keys & Database URL

Open **Project Settings → API**:
- **Project URL** (`https://<project-ref>.supabase.co`) → `VITE_SUPABASE_URL` & `SUPABASE_URL`
- **anon / public key** → `VITE_SUPABASE_ANON_KEY` & `SUPABASE_ANON_KEY` *(safe for browser)*
- **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` *(backend ONLY — never expose to `frontend/`)*
- **JWT verification** (choose **one**):
  - **JWKS URL (recommended for ES256/RS256):** `https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json` → `SUPABASE_JWKS_URL`
  - **Legacy JWT Secret (HS256):** Project Settings → API → JWT Settings → `SUPABASE_JWT_SECRET`

Open **Project Settings → Database → Connection string**:
- Copy the PostgreSQL connection URI (prefer Transaction/Session pooler URI for Render) → `DATABASE_URL` in `backend/.env`.
- Standard `postgresql://...` works; the backend automatically normalizes it to `postgresql+asyncpg://...`.

## 3. Apply Database Migrations (In Order)

Open **SQL Editor** in Supabase and run these files strictly in order (or run `npx supabase db push` with the Supabase CLI):

1. [`supabase/migrations/0001_initial_schema.sql`](../supabase/migrations/0001_initial_schema.sql) — tables, enums, progress & edit-protection triggers, RLS policies, private `roadmap-uploads` storage bucket.
2. [`supabase/migrations/0002_ai_provider_tracking.sql`](../supabase/migrations/0002_ai_provider_tracking.sql) — `provider`, `fallback_used`, and `attempt_count` tracking on `ai_generation_runs`.
3. [`supabase/migrations/0003_profile_email.sql`](../supabase/migrations/0003_profile_email.sql) — `email` column on `public.profiles` + idempotent OAuth trigger upsert.

## 4. Configure Google OAuth

### A. Google Cloud Console
1. Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → OAuth consent screen**.
2. Configure app name, support email, and developer contact email (use **External** for testing with test users).
3. Go to **Credentials → Create Credentials → OAuth client ID**.
4. Choose **Web application**.
5. Add Authorized JavaScript origins:
   - `http://localhost:5173`
   - *(your production Vercel URL when deployed)*
6. Add Authorized redirect URI (copy exact callback URL from Supabase Auth → Google provider):
   - `https://<project-ref>.supabase.co/auth/v1/callback`
7. Copy the generated **Client ID** and **Client Secret**.

### B. Supabase Authentication Provider Settings
1. In Supabase Dashboard, go to **Authentication → Providers → Google**.
2. Enable **Google**.
3. Paste the **Client ID** and **Client Secret** from Google Cloud Console.
4. Save changes.

### C. Supabase Redirect URL Configuration
1. Go to **Authentication → URL Configuration**.
2. Set **Site URL**: `http://localhost:5173` *(update to production URL on launch)*.
3. Add **Redirect URLs**:
   - `http://localhost:5173/auth/callback`
   - `http://localhost:5173/reset-password`
   - *(add matching production URLs on launch)*

## 5. Configure Local Environment Files

Frontend (`frontend/.env` copied from `frontend/.env.example`):

```env
VITE_APP_NAME=PathPilot
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-public-key>
```

Backend (`backend/.env` copied from `backend/.env.example`):

```env
CORS_ORIGINS=http://localhost:5173
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon-public-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
SUPABASE_JWKS_URL=https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json
# Or use SUPABASE_JWT_SECRET=<legacy-hs256-secret> instead of SUPABASE_JWKS_URL
DATABASE_URL=postgresql://<user>:<password>@<host>:5432/postgres
```

> **Never commit `.env` files or place `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `GEMINI_API_KEY`, or `GROQ_API_KEY` inside `frontend/`.**

## 6. Start & Verify End-to-End

```bash
# Terminal 1 — Backend
cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

# Terminal 2 — Frontend
cd frontend && npm run dev
```

Manual verification checklist (requires live Supabase project above):
1. Check `GET http://localhost:8000/api/v1/health` reports `auth_configured: true` and `sql_database_configured: true`.
2. Register a new email account on `/sign-up` and confirm the row appears in `auth.users` and `public.profiles`.
3. Sign in on `/sign-in` and verify redirect to `/app` with your name/email.
4. Refresh `/app` and confirm session restoration.
5. Test **Continue with Google** → verify callback restores session and populates `display_name`/`avatar_url`.
6. Click **Sign out** → confirm session clears and `/app` redirects back to `/sign-in`.
7. Test **Forgot password?** → follow email link to `/reset-password` and update password.
