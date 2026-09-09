# BMS Task Tracker

A production web app for intake, triage, and delivery of internal improvement requests, built to replace a Google Forms / Sheets workflow with a proper operations tool.

**Live demo:** [https://bms-task-mgt.web.app](https://bms-task-mgt.web.app)

> Originally developed in a Sun King–related operations context (BMS = Business Management Systems). The product name in-app may appear as *Sun King BMS Tracker*; this repo documents the engineering work as a portfolio project.

---

## Why this exists

Teams were tracking requests in spreadsheets and forms: hard to assign, hard to escalate into projects, and painful to leave a technical record of how work was implemented (Zendesk, Zapier, Make, etc.).

This app provides:

- A single place to **intake, assign, and close** tasks  
- A clear path from **task → project** when work is large enough  
- A **delivery hub** (phases, work packages, Kanban) without a Gantt dependency  
- **Zapier-backed notifications** for assignment, inquiries, and status changes  
- **Implementation documentation** on completed work so the next person can reconstruct what was built  

---

## Features

### Intake & workflow
- Incoming tasks list with search, filters, and side-panel detail  
- Assign owner, update status/priority, set estimated closure  
- Formatted **inquiry emails** to requestors (HTML + plain text → Zapier)  
- SLA views and breached-SLA tracking  
- Promote / convert eligible tasks into projects  

### Completion documentation
When a task is marked **Done**, operators can record whether Zendesk, Zapier, and/or Make were used — including sample IDs, workflow write-ups, and multiple URLs/names/steps — stored on the task document for future review.

### Projects & delivery
- Project list with archive and edit  
- **Project hub** (`/projects/:id`): overview, phases with % progress, work packages, Kanban board, activity  
- Dual-read of work packages from existing collections (no big-bang migration)  

### Dashboard & operations
- Delivery-focused dashboard (my work packages, at-risk projects, intake pulse)  
- My Work view  
- Team performance (role-gated)  

### Auth, roles & settings
- Firebase Authentication (Google)  
- Role-based access (e.g. contributor → team lead → admin → super-admin)  
- Protected routes; deactivated users blocked from the app  
- User management (invite / role / deactivate) in Settings  

### Integrations
- Inbound: Google Form → Zapier → Firestore  
- Outbound: Catch Hooks for assignment, inquiry, and status updates (flat field names for existing Zaps)  

---

## Tech stack

| Area | Choice |
|------|--------|
| UI | React 19, React Router 6 |
| Build | Vite 6 |
| Styling | Tailwind CSS 4 (custom charcoal + amber design system) |
| Data / Auth | Firebase Auth + Cloud Firestore |
| Hosting | Firebase Hosting |
| Data fetching | TanStack Query |
| Notifications | Zapier Webhooks |
| Tooling | ESLint, Prettier |

---

## Architecture (high level)

```text
Google Form ──Zapier──▶ Firestore (tasks / legacy requests)
                              ▲
                              │
                     React + Vite app
                     (Auth, RBAC, UI)
                              │
                              ├──▶ Firestore writes (assign, status, projects…)
                              └──▶ Zapier Catch Hooks (email / notify)
```

**Domain flow:** Intake task → triage / assign → (optional) convert to project → phases → work packages → board / progress.

Firestore is kept **Blaze-friendly**: one-shot reads where possible, merge updates, no per-card realtime listeners on the Kanban board.

---

## Screenshots

_Add screenshots after publish (recommended for recruiters):_

| Area | Suggested capture |
|------|-------------------|
| Dashboard | Delivery metrics + my work |
| Tasks | Side panel workflow + inquiry |
| Project hub | Overview + Kanban |
| Done docs | Implementation documentation (Zendesk / Zapier / Make) |

Place images under `docs/screenshots/` and link them here, for example:

```markdown
![Dashboard](docs/screenshots/dashboard.png)
```

---

## Getting started

### Prerequisites
- Node.js 20+ (recommended)
- A Firebase project (Auth + Firestore)
- Optional: Zapier Catch Hook URLs for outbound email

### Install

```bash
git clone https://github.com/shangasinga/approval-flow.git
cd approval-flow
npm install
```

### Environment

Copy the example below into a local `.env` (never commit secrets):

```bash
VITE_API_KEY=your_firebase_api_key
VITE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_PROJECT_ID=your-project-id
VITE_STORAGE_BUCKET=your-project.appspot.com
VITE_MESSAGING_SENDER_ID=...
VITE_APP_ID=...
VITE_MEASUREMENT_ID=...

# Optional Zapier Catch Hooks (no quotes around URLs)
VITE_SELF_ASSIGNMENT_HOOKS=https://hooks.zapier.com/hooks/catch/...
VITE_SELF_INQUIRES_HOOKS=https://hooks.zapier.com/hooks/catch/...
VITE_SELF_CLOSUREDATE_HOOKS=https://hooks.zapier.com/hooks/catch/...
```

### Run locally

```bash
npm run dev
```

### Build & preview

```bash
npm run build
npm run preview
```

### Deploy (Firebase Hosting)

```bash
npm run build
firebase deploy --only hosting
```

Project in this repo’s config: `bms-task-mgt` → [https://bms-task-mgt.web.app](https://bms-task-mgt.web.app)

---

## Project structure

```text
src/
  components/shared/     # ModalShell, SidePanel, badges, tables, etc.
  constants/             # Roles, statuses, implementation docs schema
  features/
    auth/                # Login, guards, unauthorized / disabled
    dashboard/           # Home + My Work
    requests/            # Incoming tasks (intake), SLA, inquiries
    projects/            # List + Project hub (phases, WPs, Kanban)
    tasks/               # Project phases
    subTasks/            # Phase / work-package tasks
    settings/            # Org settings + user management
    teams/               # Team evaluation
  hooks/                 # Auth context, permissions, maps
  lib/                   # Firestore services, Zapier, metrics
  utils/                 # Dates, validation, inquiry email builder
  layout/                # App shell / navigation
```

---

## Roles (simplified)

| Capability | Typical roles |
|------------|----------------|
| View / work tasks | Contributor+ |
| Assign & advance workflow | Team lead+ |
| Create projects / manage users | Admin+ |
| System-sensitive actions | Super admin |

Exact checks live in `src/constants/roles.js` and `src/hooks/usePermissions.js`.

---

## What this demonstrates (for recruiters)

- End-to-end product thinking: intake → delivery → knowledge capture  
- Firebase Auth + Firestore data modeling and merge-safe updates  
- RBAC and route protection in a SPA  
- Integration design (Zapier inbound/outbound) without over-engineering  
- UI systems work: shared modals, side panels, consistent design tokens  
- Shipping: Vite build + Firebase Hosting production deploy  

---

## Roadmap / known next steps

- Admin UI to configure webhook URLs in Settings (env fallback already works)  
- Cloud Functions for scheduled jobs (e.g. overdue)  
- Optional unified Zapier event URL  
- Screenshots and short demo video for this README  

---

## License

Private / portfolio use unless otherwise stated by the author.  
If you fork this for learning, please do not reuse branding assets or production Firebase credentials.

---

## Author

**Shanga Singa** — [github.com/shangasinga](https://github.com/shangasinga)

Questions or feedback: open an issue on this repository.
