# Deploying Mintrail (Private Trial)

This guide deploys:
- **Database:** Separate production **Neon** Postgres instance (never share your local/dev database)
- **Backend API:** **Render** Web Service (FastAPI + Gunicorn/Uvicorn)
- **Frontend:** **Vercel** static Vite app (`web/` root)

Do **not** commit `.env`, `serviceAccount.json`, `web/.env.local`, or any bank statement files.

---

## 1. Create a Separate Production Neon Database

1. In the Neon Console, create a **new** project (e.g. `mintrail-prod`).
2. Copy the connection string (`postgresql://...`).
3. Run Alembic migrations against production **once**, from your machine:
   ```powershell
   cd backend
   $env:DATABASE_URL = "<PROD_NEON_CONNECTION_STRING>"
   .\venv\Scripts\alembic.exe upgrade head
   Remove-Item Env:DATABASE_URL
   ```
   Verify it ends cleanly at `0009_tx_search_pg_trgm` (this also enables `pg_trgm` and GIN indexes).

---

## 2. Deploy the Backend on Render

1. Create a new **Web Service** on Render connected to your GitHub repo.
2. Settings:
   - **Root Directory:** `backend`
   - **Environment:** `Python 3`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
3. Add a **Secret File** in Render → *Environment → Secret Files*:
   - **Filename:** `serviceAccount.json`
   - **Contents:** paste your Firebase Admin service account JSON (mounted at `/etc/secrets/serviceAccount.json`).
4. Add **Environment Variables**:
   | Key | Value |
   | --- | --- |
   | `ENV` | `production` (disables `/docs`, `/redoc`, `/openapi.json`) |
   | `DATABASE_URL` | `<PROD_NEON_CONNECTION_STRING>` |
   | `GOOGLE_APPLICATION_CREDENTIALS` | `/etc/secrets/serviceAccount.json` |
   | `ALLOWED_ORIGINS` | `https://<your-app>.vercel.app` (comma-separated if you add a custom domain) |
   | `RATE_LIMIT_DEFAULT_PER_MIN` | `120` |
   | `RATE_LIMIT_UPLOAD_PER_MIN` | `10` |
5. Deploy and verify `GET https://<your-api>.onrender.com/health` returns `{"status":"ok"}`.

> Free Render instances sleep after inactivity. The frontend automatically shows a wake-up message whenever a request takes longer than 3.5 seconds.

---

## 3. Deploy the Frontend on Vercel

1. Import the repo into **Vercel**.
2. Settings:
   - **Root Directory:** `web`
   - **Framework Preset:** `Vite`
   - **Install Command:** `pnpm install`
   - **Build Command:** `pnpm build`
   - **Output Directory:** `dist`
3. `web/vercel.json` is already included with the SPA rewrite so refreshing `/transactions`, `/plan`, `/privacy`, etc. works properly.
4. Add **Environment Variables** (all `VITE_*` variables from `web/.env.example`):
   | Key | Value |
   | --- | --- |
   | `VITE_API_URL` | `https://<your-api>.onrender.com` |
   | `VITE_FIREBASE_API_KEY` | From Firebase Console → Project settings |
   | `VITE_FIREBASE_AUTH_DOMAIN` | From Firebase Console |
   | `VITE_FIREBASE_PROJECT_ID` | From Firebase Console |
   | `VITE_FIREBASE_STORAGE_BUCKET` | From Firebase Console |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | From Firebase Console |
   | `VITE_FIREBASE_APP_ID` | From Firebase Console |
5. Deploy and note your Vercel URL (e.g. `https://<your-app>.vercel.app`).

---

## 4. Configure Firebase Authentication

1. Open **Firebase Console → Authentication → Settings → Authorized domains**.
2. Add your Vercel domain (`<your-app>.vercel.app`, and any custom domain).
3. Ensure **Google** sign-in provider is enabled.
4. Keep **Analytics** disabled.

---

## 5. Private Trial Smoke-Test Checklist

- [ ] Sign in with Google on the Vercel URL; confirm `/dashboard` loads.
- [ ] Open `/privacy` signed out and signed in; verify copy is visible.
- [ ] Refresh `/transactions`, `/plan`, and `/privacy` directly — no 404.
- [ ] Confirm upload consent checkbox is required on `/upload` before uploading.
- [ ] Import a sample CSV statement; verify preview and transaction search work.
- [ ] Sign in with a **second** Google account; verify zero data leaks between accounts.
- [ ] Test **Delete my account and data** on a throwaway test Google account and verify its records and Firebase user are removed.
- [ ] Confirm `https://<your-api>.onrender.com/docs` returns `404` in production.

---

## 6. How to Roll Back

- **Vercel (Frontend):** Go to *Deployments* → pick the previous healthy deployment → **Promote to Production** (instant).
- **Render (Backend):** Go to *Deploys* → pick the previous healthy deploy → **Rollback to this deploy**.
- **Neon / Alembic (Database):** Only roll back if a migration caused an issue and after taking a Neon branch/snapshot:
  ```powershell
  cd backend
  $env:DATABASE_URL = "<PROD_NEON_CONNECTION_STRING>"
  .\venv\Scripts\alembic.exe downgrade -1
  Remove-Item Env:DATABASE_URL
  ```
  For full recovery, restore a Neon point-in-time branch in the Neon Console and point `DATABASE_URL` to it.
