<p align="center">
  <img src="public/selvix-favicon.svg" alt="SELVIX AI BUILDER Logo" width="72" height="72" />
</p>

<h1 align="center">SELVIX AI BUILDER</h1>

<p align="center">
  AI-powered full-stack React &amp; TypeScript application builder with live browser sandbox preview, multi-agent code generation, team project sharing, deployments, and cPanel / Passenger Node.js 22 hosting support.
</p>

---

## Features Implemented in This Codebase

- **AI Full-Stack Builder Workspace**: Prompt-driven generation and multi-file editing (`src/client/pages/BuilderWorkspacePage.tsx`), Monaco code editor, file explorer, version history/restore, and live in-browser preview bundled server-side via `esbuild` (`/api/preview/bundle`).
- **Multi-Agent AI & Image Generation**: Configurable server-side AI pipeline (`GEMINI_API_KEY` via `@google/genai`, plus optional `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, and `GROQ_API_KEY`) and AI image generation (`/api/ai/generate`, `/api/ai/generate-images`).
- **Authentication & Account Recovery**:
  - Email/password registration and login (`/api/auth/register`, `/api/auth/login`) with welcome emails and 6-digit email OTP password reset (`/api/auth/forgot-password`, `/api/auth/reset-password`) over configurable SMTP.
  - Firebase Authentication (`Google` / custom Firebase Web SDK config) and server-side Firebase ID token verification (`/api/auth/firebase`).
  - GitHub OAuth sign-in (`/api/auth/github/start`, `/api/auth/github/callback`) and environment-gated Apple Sign-In configuration toggle (`VITE_AUTH_APPLE_ENABLED`).
- **Project Collaboration & Deployments**:
  - Email collaborator invites with verification links (`/verify-invite?token=...`, `/api/projects/*`), shared project sync, and subdomain/custom-domain publishing (`/api/deployments`, `/app/*`).
  - Workspace integrations (`/integrations`, `/api/integrations`), analytics (`/analytics`, `/api/analytics`), referrals (`/api/referrals`), and billing/plans (`/plans`, `/api/payments`).
- **Hidden Admin Dashboard**:
  - Accessible strictly via the configured secret path (`VITE_ADMIN_PATH`, defaulting to `/svx-dash-3Tn7W.html`) and backed by PostgreSQL RBAC (`selvix_user_roles`), TOTP 2FA setup/verification, encrypted API key storage, catalog management, and audit logs.

---

## Prerequisites

- **Node.js**: `>= 22.0.0` (tested on Node.js 22)
- **npm**: `>= 10`
- **Database**: **PostgreSQL 15+** (such as **Supabase PostgreSQL** or **Google Cloud SQL for PostgreSQL**).
  > **Important:** This application uses PostgreSQL (`pg`, Drizzle ORM `pg-core`, PostgreSQL Row-Level Security policies, and `supabase/schema.sql`). **MySQL-only shared hosting is not compatible** unless you run an external PostgreSQL database (for example Supabase) reachable from your Node.js server.

---

## Local Development

1. **Install dependencies**:
   ```bash
   npm ci --include=dev
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your local values (never commit `.env`):
   ```bash
   cp .env.example .env
   ```

3. **Initialize or update the PostgreSQL schema** (see [PostgreSQL & Drizzle Setup](#postgresql--drizzle-setup)).

4. **Start the development server** (Express API + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```

5. **Type-check**:
   ```bash
   npm run lint
   ```

---

## PostgreSQL & Drizzle Setup

The server reads PostgreSQL connection settings from either:
- `DATABASE_URL` (recommended for Supabase or managed PostgreSQL; set `SQL_SSL="true"` if your provider requires SSL), **or**
- Discrete variables: `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` (and `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` when running `drizzle-kit`).

> **Shared Supabase Note:** RBAC roles are stored in `selvix_user_roles` (instead of `user_roles`) so this app can safely share a Supabase database with other projects that use `auth` or `public.user_roles`.

### Option A: Apply `supabase/schema.sql` (Recommended for Supabase)
Run `supabase/schema.sql` once in the **Supabase SQL Editor** or with `psql`. The server also verifies schema readiness on startup and runs `supabase/schema.sql` automatically if tables are missing.

### Option B: Push Schema with Drizzle Kit
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

---

## Firebase Authentication & Authorized Domains

Client Firebase configuration (`src/lib/firebase.ts`) loads from `VITE_FIREBASE_*` environment variables when provided (recommended for self-hosting), falling back to `firebase-applet-config.json`. Server-side token verification (`src/lib/firebase-admin.ts`) checks `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_PROJECT_ID`, `GOOGLE_CLOUD_PROJECT`, or `firebase-applet-config.json`.

When deploying to your own domain (for example `builder.selvixtech.online`):
1. Open **Firebase Console -> Authentication -> Settings -> Authorized domains**.
2. Add your production domain (e.g., `builder.selvixtech.online`) and any staging/preview domains.
3. For **GitHub OAuth**, register the callback URL in GitHub Developer Settings as:
   ```text
   https://<your-domain>/api/auth/github/callback
   ```
4. To toggle sign-in buttons at build time, set:
   - `VITE_AUTH_GOOGLE_ENABLED="true"`
   - `VITE_AUTH_GITHUB_ENABLED="true"`
   - `VITE_AUTH_APPLE_ENABLED="false"` (set to `"true"` only after configuring `APPLE_*` credentials)

---

## AI Provider Configuration

At least one AI provider key is required for `/api/ai/generate` and `/api/ai/generate-images`:
- **Primary**: `GEMINI_API_KEY` (server-side `@google/genai`)
- **Optional fallback / multi-agent providers**: `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`

Provider keys can be supplied as server environment variables or saved encrypted inside the hidden Admin Dashboard (`VITE_ADMIN_PATH`). Note that Vite embeds `VITE_*` variables into the client bundle at `npm run build` time—rebuild whenever `VITE_*` values change.

---

## Production Build & Smoke Verification

Build the Vite frontend (`dist/`) and the Node.js CommonJS server entry (`server.cjs`):
```bash
npm run build
```

Run the production server locally:
```bash
NODE_ENV=production PORT=3000 npm start
```

Verify key routes:
- `GET /` -> returns built SPA `dist/index.html` (`200`)
- `GET /deployments` -> returns built SPA `dist/index.html` (`200`)
- `GET /api/health` -> returns `200` with `databaseConnected: true` when PostgreSQL is reachable, or `503` JSON error when the database is missing/unreachable
- `GET /api/nonexistent` -> returns `404` JSON (never SPA HTML)

---

## cPanel Deployment (Setup Node.js App / Passenger)

This project is structured to run directly inside cPanel's **Setup Node.js App** (Phusion Passenger) using Node.js 22.

1. **Provision External PostgreSQL**:
   - Create or connect a PostgreSQL database (for example Supabase) and obtain `DATABASE_URL`. (cPanel's built-in MySQL/MariaDB is not supported.)

2. **Build Artifacts** (locally or during CI/SSH):
   ```bash
   npm ci --include=dev
   npm run build
   ```
   Ensure your deployment directory on cPanel includes:
   - `server.cjs`
   - `dist/`
   - `supabase/schema.sql`
   - `package.json` & `package-lock.json`
   - `firebase-applet-config.json` (if relying on it instead of `FIREBASE_PROJECT_ID` / `VITE_FIREBASE_*`)

3. **Create the Node.js App in cPanel**:
   - Open **cPanel -> Setup Node.js App -> Create Application**.
   - **Node.js version**: `22.x`
   - **Application mode**: `Production`
   - **Application root**: path to your uploaded app directory (e.g. `builder.selvixtech.online`)
   - **Application URL**: your domain / subdomain (e.g. `builder.selvixtech.online`)
   - **Application startup file**: `server.cjs`
   - Click **Run NPM Install** (or run `npm ci --omit=dev` via cPanel Terminal inside the virtual environment so runtime dependencies including `esbuild` and `pg` are installed).

4. **Set Required Environment Variables in cPanel Node.js App UI**:
   Never store secrets in Git. Add these in cPanel's environment variable table (or a server-only `.env` outside public web root):
   - **Core**: `NODE_ENV=production`, `APP_URL=https://<your-domain>`
   - **Database**: `DATABASE_URL`, `SQL_SSL=true` (when required by your PostgreSQL host)
   - **Admin Bootstrap**: `VITE_ADMIN_PATH=/svx-dash-3Tn7W.html`, `PLATFORM_OWNER_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSCODE`
   - **Firebase & OAuth**: `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_*` (baked at build time), `GITHUB_CLIENT_ID`, `GITHUB_OAUTH_SECRET`, `GITHUB_REDIRECT_URI=https://<your-domain>/api/auth/github/callback`, `VITE_GOOGLE_OAUTH_CLIENT_ID`
   - **AI Keys**: `GEMINI_API_KEY` (and optional `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`)
   - **Email (SMTP)**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
   - **Do not hardcode `PORT`**: Passenger automatically passes `process.env.PORT` (TCP port or Unix socket), which `server.cjs` binds to directly.

5. **Restart & Verify**:
   - Restart the application in **Setup Node.js App**.
   - Open `https://<your-domain>/api/health` and confirm HTTP `200` with `"databaseConnected": true`.
   - Open `https://<your-domain>/` and your hidden admin path `https://<your-domain>/svx-dash-3Tn7W.html`.

---

## CI Workflow

`.github/workflows/ci.yml` runs on pushes and pull requests using Node.js 22 without any production secrets:
- `npm ci --include=dev`
- `npm run lint`
- `npm run build`
