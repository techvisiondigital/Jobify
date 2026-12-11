# Jobify — Multi-Portal AI Career & Recruitment Platform

> **Hosting & keys:** see `DEPLOYMENT.md` (Cloudflare Workers static hosting, Google Cloud Run, Neon, Cloudflare R2, Resend, Twilio, Firebase sign-in).

> **Security and test status:** This is locally verified development software, not a production sign-off. The detailed security audit report is kept privately, outside this repository. Do not deploy with demo data or open storage buckets. No API keys are required for the isolated regression suite.

### Verification and deployment controls
- From the project root, run `npm run lint` and `npm run build`. From the backend directory, run `npm test`. The suite creates and removes its own isolated data, without provider credentials.
- Local development binds the API to loopback. Explicit `ALLOW_DEMO_AUTH=true` is for a **disposable local JSON database only**. Set `LOCAL_DB_PATH` and `LOCAL_UPLOAD_DIR` to isolated locations when demonstrating. Leave demo auth off for normal use; never expose the Vite dev server to the public internet.
- Production requires a strong random `JWT_SECRET`, a working `DATABASE_URL`, and private object storage. Use `DATABASE_CA_PEM` when your database needs a private CA. Set `CLIENT_URL` to exact frontend origins and `VITE_API_URL` to the correct API base. Missing OTP delivery does not issue a code; unconfigured Google auth does not simulate sign-in.
- Schedule `npm run alerts:dispatch` in the backend hourly with a **single** worker. Verify gateway delivery and idempotency in staging. Billing overview/invoices are readable, but new purchases and promotions are disabled until verified settlement exists.


**Jobify** is a scalable three-portal recruitment platform serving **Job Seekers (Employees)**, **Employers (Recruiters)**, and **Platform Super Admins**, built on React + Vite + Tailwind CSS and an Express/Node.js backend engineered for Neon PostgreSQL, Cloudflare R2, Resend email, Twilio SMS and Firebase (Google sign-in), hosted on Cloudflare (static site) + Google Cloud Run.

---

## Core Portals

### 1. Employee (Job Seeker) Portal
- **Dynamic Profile Builder**: Step-by-step wizard capturing personal details, profile photo, education history, work experience, skills, certifications, and work preferences (`hybrid` / `remote` / `onsite`).
- **Resume Parsing & Cloud Object Storage**: PDF/DOCX uploads are parsed (`pdf-parse` + `mammoth`) to auto-populate the seeker's profile while storing the binary exclusively in object storage (Cloudflare R2) and saving **only the secure URL** in the primary database.
- **Advanced Job Search**: Multi-faceted search across keyword phrases, location radius (Haversine km), salary brackets, experience levels, workplace types, and micro-niches.
- **Automated Job Alerts**: Saved search criteria with daily/weekly Email (Resend) and SMS (Twilio) digest notifications.
- **Real-Time Application Tracker**: Tracks stage progression (`Applied` → `Viewed` → `Shortlisted` → `Screening` → `Technical` → `HR` → `Offered` / `Rejected`) plus scheduled WebRTC interviews.

### 2. Employer (Recruiter) Portal
- **Employer Branding Pages**: Customizable company profiles (culture, benefits, logo & banner uploads) with public company pages (`/companies/:slug`).
- **Job Posting Engine**: Mandatory vs. optional skills, structured salary ranges, workplace type, coordinates, and custom screening questions.
- **Mini ATS Kanban Board**: Move candidates across `Applied` → `Viewed` → `Shortlisted` → `Screening` → `Technical` → `HR` → `Offered` / `Rejected` with private notes and stage notifications.
- **Passive Candidate Boolean Search**: Full boolean search (`AND`, `OR`, `NOT`, `"exact phrases"`, parentheses) across the entire searchable candidate database.
- **Subscriptions, Credits & Early Partner Launch Promo**: Credit balances, tier management, invoice history, and 6–12 month free premium partner promos.

### 3. Super Admin Portal
- **User & Entity Management**: Corporate account verification, fraudulent user blocking, and support ticket resolution.
- **Content Moderation Queue**: Review and resolve flagged job postings and suspicious candidate profiles.
- **Analytics & Storage Capacity Monitor**: Sign-ups, active jobs, revenue metrics, gateway health, and live tracking against the MVP **~23.00 GB** capacity plan (`200` companies, `15,000` seekers, `2,000` jobs) comparing **Cloudflare R2 (`₹1.25/GB`, zero egress)** vs **AWS S3 (`₹2.09/GB`)**.

### 4. Phase 2 Growth Features
- **AI Semantic Matching**: Skill & domain ontology scoring (e.g., `React` ↔ `Frontend`, `Java` ↔ `JVM`) with optional Gemini enhancement.
- **In-Platform Video Interviews**: WebRTC peer rooms with signaling and MediaRecorder cloud upload.
- **Skill Verification Tests**: Timed coding, language, and cognitive assessments awarding verified badges.
- **Launch Strategy Tooling**: Micro-niche seeding (`Healthcare roles in Delhi`, etc.), aggregated job attribution, and partner promos.

---

## Architecture & Graceful Fallbacks

| Layer | Primary (Production) | Local / Zero-Config Fallback |
| --- | --- | --- |
| **Database** | Neon PostgreSQL (`DATABASE_URL`) | Local `local-db.json` (development only) |
| **Object Storage** | Cloudflare R2: private + public buckets | Local `/uploads` (development only) |
| **Search Engine** | Built-in Boolean + geo-radius search (Elasticsearch optional later) | Same |
| **Notifications** | Resend (email) + Twilio (SMS) | Persisted `notification_outbox` dev log |

---

## Local Development Setup

### 1. Backend
```bash
cd server
cp .env.example .env
npm install
npm run dev
```
Optional demo data for a throwaway local database: set `ALLOW_DEMO_AUTH=true` in `server/.env`, then run `npm run seed`.

The API listens on `http://localhost:5000` (`GET /api/health`).

### 2. Frontend
```bash
cp .env.example .env
npm install
npm run dev
```
The frontend runs on `http://localhost:5173` with `/api` and `/uploads` proxied to `http://localhost:5000`.
