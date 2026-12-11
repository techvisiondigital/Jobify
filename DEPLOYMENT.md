# Jobify deployment & keys guide

Stack (checked against the project PDFs and provider docs, Dec 2026):

| Part | Service | Free limit (provider pricing pages; can change) |
|---|---|---|
| Frontend | Cloudflare Workers (static site) | Free: requests for static files are not charged; commercial use allowed |
| Backend API | Render (free plan to start) **or** Google Cloud Run | Render free: no card, sleeps after 15 min idle (about 1 min to wake), USD 7/month to stay awake. Cloud Run: 2M requests/month free, billing account required, wakes in seconds |
| Database | Neon PostgreSQL | Free plan (1 GB storage per project; compute sleeps when idle) |
| Resumes, recordings, photos, logos | Cloudflare R2 | 10 GB/month free, no download fees; card required |
| Email (OTP, alerts, interviews) | Resend | 3,000 emails/month, 100/day |
| SMS | Twilio | Paid per SMS (about USD 0.08 to India); India DLT registration required |
| Google sign-in | Firebase Authentication | Free |
| Job alerts timer | Google Cloud Scheduler | 3 jobs free per billing account |

Search uses Jobify's built-in search (no Elasticsearch needed at launch).

## 1. Neon (database)
1. Create a project in **AWS Asia Pacific (Singapore)**, the closest region Neon offers to India. Put the backend in Singapore too.
2. **Connect** → choose the **pooled** connection string (host contains `-pooler`).
3. Put it in `DATABASE_URL`. Jobify creates its tables automatically on first start.
4. Create the first admin from your PC (`server` folder, with `DATABASE_URL` in `server/.env`):
   `npm run create-admin -- you@yourdomain.com "Your Name"` (asks for the password without showing it)
5. Load the skill-test question bank: `npm run seed:content`

## 2. Cloudflare R2 (files)
1. R2 → create **two** buckets: `jobify-private` (resumes, recordings) and `jobify-public` (photos, logos).
2. `jobify-public` → Settings → **Custom domain** (e.g. `media.yourdomain.com`). Do **not** make `jobify-private` public.
   (r2.dev links are rate-limited and meant for testing only.)
3. R2 → **Manage API tokens** → Create → *Object Read & Write*, limited to these two buckets.
4. Keys: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BUCKET`, `R2_PUBLIC_URL`.

## 3. Resend (email)
1. Add your domain → add the DNS records it shows (SPF/DKIM) → wait for **Verified**.
2. API Keys → create with **Sending access**, restricted to that domain → `RESEND_API_KEY`.
3. `EMAIL_FROM` = `Jobify <no-reply@yourdomain.com>` (must be on the verified domain).

## 4. Twilio (SMS)
India rules: every SMS must come from a **DLT-registered sender ID** and match a **DLT-registered template**.
1. Register your business (entity), a 6-letter sender ID (e.g. `JOBIFY`), and the 4 templates below on a DLT portal (Jio/Airtel/Vi/BSNL).
2. Submit the sender ID + DLT details to Twilio using its India pre-registration form (takes ~10 business days).
3. Create a **Messaging Service** with that sender → `TWILIO_MESSAGING_SERVICE_SID`.
4. Console → **API keys** → Standard key → `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`; plus `TWILIO_ACCOUNT_SID`.
5. Messaging → **Geo permissions**: allow India only (prevents SMS fraud charges).
6. Trial accounts can only text numbers you verified in Twilio — upgrade before launch.

Templates (register exactly; `{#var#}` = variable, max 30 characters):
- OTP: `Your Jobify verification code is {#var#}. It is valid for 10 minutes. Do not share it with anyone.`
- Job alert: `Jobify: {#var#} new jobs match your saved alert. Log in to Jobify to view them.`
- Application update: `Jobify: your application status is now {#var#}. Log in to Jobify for details.`
- Interview: `Jobify: your interview is scheduled on {#var#} at {#var#}. Log in to Jobify to join.`

SMS is sent only to phone numbers the user has verified. Email OTP works without Twilio.

## 5. Firebase (Google sign-in only, optional)
1. Create project → **Authentication** → Sign-in method → enable **Google**.
2. Authentication → Settings → **Authorized domains** → add your website address (the `workers.dev` address and any custom domain).
3. Project settings → Your apps → Web app → copy `apiKey`, `authDomain`, `projectId`, `appId` → `VITE_FIREBASE_*` (public, frontend).
4. Project settings → Service accounts → **Generate new private key** → `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (secret, backend).
Firebase is not used for data or files.

## 6. Backend, option A: Render
1. Sign in at render.com with the GitHub account that owns the repo → **New → Web Service** → pick the repo.
2. Language **Docker**, Branch `main`, Region **Singapore**, Root Directory `server`, Instance Type **Free**.
3. Environment variables → **Add variable → Import from .env** and paste the production values:
   `CLIENT_URL, JWT_SECRET, CRON_SECRET, DATABASE_URL, STORAGE_PROVIDER=r2, R2_*`,
   plus `CLIENT_IP_HEADER=cf-connecting-ip` and `RESUME_PARSE_TIMEOUT_MS=30000` (and later `RESEND_*`, `TWILIO_*`, `FIREBASE_*`).
4. Advanced → Health Check Path `/api/health` → **Deploy**. The address looks like `https://<name>.onrender.com`.
- The free plan has no scheduler: job-alert emails need an external hourly call to
  `POST /api/internal/alerts/dispatch` with `Authorization: Bearer <CRON_SECRET>`.

## 6. Backend, option B: Google Cloud Run
From the `server` folder (gcloud logged in, project selected):
```
gcloud run deploy jobify-api --source . --region asia-southeast1 --allow-unauthenticated ^
  --max-instances 1 --memory 512Mi --set-env-vars NODE_ENV=production,TRUST_PROXY_HOPS=1,STORAGE_PROVIDER=r2
```
Then add every secret through **Secret Manager** (Cloud Run → Edit → Variables & Secrets), not as plain env vars:
`JWT_SECRET, DATABASE_URL, CLIENT_URL, R2_*, RESEND_API_KEY, EMAIL_FROM, TWILIO_*, FIREBASE_*, CRON_SECRET`.
- `--max-instances 1` keeps login/OTP limits consistent and caps cost.
- Set a **billing budget alert** (e.g. INR 100) in Google Cloud Billing.
- The service refuses to start if a required setting is missing and prints only the missing names.

Job alerts (hourly), Cloud Scheduler:
```
gcloud scheduler jobs create http jobify-alerts --schedule "0 * * * *" --location asia-southeast1 ^
  --uri https://<service-url>/api/internal/alerts/dispatch --http-method POST ^
  --headers "Authorization=Bearer <CRON_SECRET>"
```

## 7. Cloudflare Workers (website)
Cloudflare now creates new websites as **Workers** with static files; "Pages" is its legacy flow. The repo is ready for it:
`wrangler.jsonc` (site name, `dist` folder, page routing) and `public/_headers` (security headers).
1. **Workers & Pages → Create application → From Git repository** → connect GitHub and pick this repo.
2. Project name: `jobify` (must match `name` in `wrangler.jsonc`). Build command: `npm run build`. Deploy command: `npx wrangler deploy`.
3. The backend address is in `.env.production` at the repo root (`VITE_API_URL=https://<backend-address>/api`). It is a public value: change it there and push, and the site rebuilds. The `VITE_FIREBASE_*` values can go in the same file or in **Settings → Build → Variables and secrets**.
4. Put the final website address(es) in the backend `CLIENT_URL` (exact origins, comma-separated). Preview addresses are blocked by design.

## Checklist after deploy
- `https://<service-url>/api/health` shows `dbMode: postgres`, `storageProvider: r2`, email/SMS `configured: true`.
- Register → receive email OTP → upload resume → recruiter sees it → schedule interview → emails arrive.
- Never paste keys into chat, Git, or the frontend. Rotate any key that leaks.
