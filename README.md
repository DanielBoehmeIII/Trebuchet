# Trebuchet — Job Application Copilot

A fast, local-first job application toolkit for students and job seekers.

**Core loop:** Paste a job description → get a fit score → pick a resume → generate a cover letter and short message → track your application → let the Chrome extension fill safe form fields.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Push DB schema
npm run db:push

# 3. (Optional) Load demo data
npm run db:seed

# 4. Start the app
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## Exact commands

| Command | What it does |
|---|---|
| `npm run dev` | Start local dev server (http://localhost:3000) |
| `npm run build` | Build production bundle |
| `npm run typecheck` | TypeScript check (no errors expected) |
| `npm run db:push` | Create/update SQLite schema |
| `npm run db:seed` | Load demo profile, resume, evidence, and a sample job |
| `npm run db:studio` | Open Prisma Studio to browse data |

---

## How to use it today (< 5 minutes)

1. **Set up profile** → `/profile` — add name, email, location, target roles (e.g. "Software Engineer Intern"), job type preferences
2. **Add resume** → `/resumes` — paste your resume text, add skills tags (these drive the matching score)
3. **Add evidence** → `/evidence` — add projects, internships, courses (these fuel the cover letter generator)
4. **Add a job** → `/jobs/new` — paste a job description (or load the example), click **Save & Score**
5. **Generate kit** → on the job detail page, click **Generate Kit** — get cover letter, short message, resume notes
6. **Edit and review** — edit directly in the text areas, check for flagged placeholders
7. **Track status** — click status buttons (Drafting → Applied → Interview…)

---

## Chrome Extension

### Installation

1. Open Chrome → navigate to `chrome://extensions`
2. Enable **Developer mode** (toggle, top-right)
3. Click **Load unpacked**
4. Select the `extension/` folder in this repo
5. Pin the Trebuchet icon (⚡) to your toolbar

### What it does

- **Save Job** — extracts visible text from any job page and saves it to your Trebuchet app with a fit score
- **Generate Kit** — triggers cover letter / message generation for the saved job (app must be running)
- **Fill Safe Fields** — fills name, email, phone, location, LinkedIn, GitHub, portfolio into application forms
- **Open Dashboard** — opens the web app
- **Never auto-submits** — a visible warning is shown after autofill; you must click submit manually

### First run

Make sure the web app is running at `http://localhost:3000` before using the extension. To change the URL, click the extension's options (right-click icon → Options).

---

## Architecture

```
Trebuchet/
├── src/
│   ├── app/                    # Next.js App Router pages + API routes
│   │   ├── page.tsx            # Dashboard
│   │   ├── profile/            # Profile CRUD
│   │   ├── resumes/            # Resume variant management
│   │   ├── evidence/           # Evidence library
│   │   ├── jobs/               # Job list + new + detail
│   │   ├── applications/       # Application tracker CRM
│   │   ├── settings/           # AI provider config
│   │   └── api/                # REST API routes
│   ├── components/             # React UI components
│   └── lib/
│       ├── prisma.ts           # DB client
│       ├── parser.ts           # Job description parser (deterministic)
│       ├── scoring.ts          # Job fit scoring algorithm
│       ├── tailoring.ts        # Application kit generator
│       └── ai/                 # AI provider abstraction
│           ├── mock.ts         # Template-based generator (no API key needed)
│           ├── real.ts         # OpenAI + Anthropic adapters
│           └── index.ts        # Provider factory
├── prisma/
│   ├── schema.prisma           # All data models
│   └── seed.ts                 # Demo data
└── extension/                  # Chrome MV3 extension
    ├── manifest.json
    ├── background.js           # Service worker
    ├── content.js              # Page extraction + autofill
    ├── popup.html/js/css       # Extension popup UI
    └── options.html/js         # App URL configuration
```

---

## AI Provider

By default, Trebuchet runs in **mock mode** — it generates template-based cover letters, messages, and resume notes from your evidence data. No API key required.

To use a real AI provider, edit `.env`:

```env
# OpenAI
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...

# Anthropic Claude
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
```

Then restart the dev server. The app falls back to mock mode if the key is missing or invalid.

---

## Data Models

| Model | Purpose |
|---|---|
| `UserProfile` | Name, email, location, target roles, constraints |
| `ResumeVariant` | Resume text + skills for matching |
| `EvidenceItem` | Projects, courses, achievements (grounds the AI) |
| `JobPosting` | Parsed job description + keywords + requirements |
| `JobFitScore` | Deterministic fit score (0–100) per dimension |
| `GeneratedDocument` | Cover letter, message, resume notes |
| `ContactSuggestion` | LinkedIn search guidance |
| `Application` | Status tracker (saved → offer pipeline) |
| `ApplicationEvent` | Audit log of status changes |

Data lives in `prisma/dev.db` (SQLite, local only).

---

## Scoring Algorithm

Deterministic — no AI required:

- **Profile Fit** (30%): title/role match, employment type preference, location, seniority check
- **Skill Coverage** (35%): % of job keywords found in your resume skills
- **Urgency** (10%): deadline pressure, posting freshness
- **Effort** (10%): inverse — fewer requirements = higher score
- **Payoff** (15%): paid > unpaid, internship career value, remote flexibility

Total score is 0–100. Anything above 70 is a strong match.

---

## Safety & Legal

- Trebuchet **never auto-submits** applications. Every action requires human review.
- Generated text is grounded in your evidence only. Unsupported claims (bracketed placeholders) are flagged.
- The Chrome extension does not click Submit, does not scrape behind logins, and does not store credentials.
- Contact suggestions are LinkedIn search guidance only — not email harvesting.
- Do not use Trebuchet to fabricate experience, skills, or credentials.

---

## What works / What's stubbed

### Working
- Full CRUD for profile, resumes, evidence, jobs, applications
- Job description parser (deterministic keyword extraction)
- Fit scoring algorithm (deterministic, no AI)
- Mock cover letter + message generation (template-based, uses your evidence)
- Application status tracker with event log
- Chrome extension: save job, detect fields, safe autofill, open dashboard
- Complete web dashboard with stats and pipeline view

### Stubbed / Next steps
- Real AI provider (add API key to enable)
- File upload for PDFs (text-only for now)
- Job URL scraping (paste text manually or use the extension)
- Follow-up date reminders
- Kanban view in Applications page
- Multi-profile support

---

## Next steps to improve

1. Add your own resume and evidence in `/resumes` and `/evidence`
2. Add `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` to `.env` for better-quality generation
3. Install the Chrome extension and test it on LinkedIn, Greenhouse, or Lever job pages
4. Add more target roles in `/profile` to improve scoring accuracy
5. Add more evidence items — every project/internship makes cover letters stronger
