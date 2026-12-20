# HospitalApp (HIS)

A role-based **Hospital Information System** for coordinating specialists, patient intake, clinical anamnesis, diagnostic outside tests, medicine catalogues, and folder-linked prescriptions across **Admin**, **Receptionist**, and **Doctor** teams.

*(Migrated and modernized from the original Java/Hibernate console project `angelhell/his` into a full-stack TypeScript web workspace.)*

---

## Languages & Tech Stack

<p align="left">
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/typescript/typescript-original.svg" alt="TypeScript" width="38" height="38" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/nodejs/nodejs-original.svg" alt="Node.js" width="38" height="38" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/express/express-original.svg" alt="Express" width="38" height="38" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/html5/html5-original.svg" alt="HTML5 / EJS Templates" width="38" height="38" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/css3/css3-original.svg" alt="CSS3" width="38" height="38" />
  <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/javascript/javascript-original.svg" alt="JavaScript" width="38" height="38" />
</p>

| Layer | Technology | Usage |
|---|---|---|
| **Language** | TypeScript (`ES2022` / `NodeNext`) | Strongly typed domain entities, in-memory DAOs, and role controllers |
| **Runtime** | Node.js 22 (`tsx` in dev) | HTTP server on port `3000` (`0.0.0.0`) |
| **Backend** | Express + `cookie-parser` + `bcryptjs` | Role-guarded routing, HTTP-only session cookies, and password hashing |
| **Templating** | EJS (`views/`) | Server-rendered clinical workspace views and printable patient charts |
| **Styling & Client** | CSS3 (`public/styles.css`) + Vanilla JavaScript | Clinical design system, live table search/filtering, and quick-fill controls |
| **Persistence** | In-Memory `Map` DAOs (`src/store.ts`) | Pre-loaded sample clinical data on startup (`src/seed.ts`) |

---

## Video Walkthrough

> End-to-end walkthrough of signing in with demo accounts, reviewing assigned patient folders, updating clinical charts & prescriptions, checking Receptionist intake & patient summaries, and administering specialists & staff access in the Admin Console.

![HospitalApp Video Walkthrough](docs/media/walkthrough.gif)

- **HD Video (MP4, 25s):** [`docs/media/walkthrough.mp4`](docs/media/walkthrough.mp4)

---

## Screenshots

### 1. Sign In & Pre-Loaded Demo Accounts
Quick-fill demo credentials for **Admin**, **Receptionist**, and **Doctor (Oncologist)** alongside workflow summaries.

![Sign In Screen](docs/media/01-login.png)

### 2. Doctor Portal — Assigned Patient Folders
Searchable patient folder list with summary metrics for assigned charts, active prescriptions, outside tests, and medicine catalogue size.

![Doctor Patient Folders](docs/media/02-doctor-folders.png)

### 3. Patient Folder Chart & Folder-Linked Prescriptions
Editable clinical anamnesis, outside test catalogue numbers, printable chart support, and prescription management linked directly to the folder.

![Patient Folder Chart and Prescriptions](docs/media/03-doctor-chart-prescriptions.png)

### 4. Doctor Prescriptions Log & Quick Issue
Cross-folder prescription registry with status filters (`All`, `Active`, `Completed`, `Discontinued`), live search, and a quick-issue panel.

![Doctor Prescriptions Log](docs/media/04-doctor-prescriptions.png)

### 5. Receptionist Desk — Patient Directory & Intake
Patient directory with live search and insurance-type filters (`All`, `National`, `Private`), National insurance code auto-preview, and specialist assignment.

![Receptionist Desk](docs/media/05-receptionist-desk.png)

### 6. Admin Console — Specialists, Folders & Staff Access
Tabbed workspace to add and list Oncologists and Surgeons, inspect/delete patient folders, and provision new Administrator or Staff accounts.

![Admin Console](docs/media/06-admin-console.png)

---

## Demo Accounts

Seeded automatically on every server startup via `src/seed.ts`:

| Role | Username | Password | Scope |
|---|---|---|---|
| **Admin** | `admin` | `password123` | Add/list Oncologists & Surgeons, delete patient folders, create Admin & Staff accounts |
| **Receptionist** | `receptionist` | `password123` | Register patients (National or Private insurance), open folders, assign Oncologists, view summaries |
| **Doctor (Oncologist)** | `doctor` | `password123` | Dr. Elena Vance — edit assigned folder anamnesis/tests, issue & update prescriptions, manage medicines |

Additional seeded sample records include Oncologist `dr.patel`, Surgeons `dr.kim` and `dr.morris`, 6 oncology/supportive medicines, 4 patients (`PT-1042`, `PT-1089`, `PT-1120`, `PT-1154`), and 4 active/completed prescriptions.

---

## Key Workflows & Security Rules

- **Restricted Admin Creation**: Public registration (`/register`) only permits creating `Receptionist` and `Doctor` accounts. Attempting to submit `ROLE_ADMIN` on `/register` is rejected server-side; only an authenticated Admin can create new Admin accounts via **Admin Console → Staff & Access** (`/admin/staff`).
- **Folder-Linked Prescriptions**: Doctors issue prescriptions tied to a specific assigned `PatientFolder` and `Medicine` catalogue item, including dosage, frequency, duration, notes, and lifecycle status (`Active`, `Completed`, `Discontinued`). Deleting a patient folder in the Admin Console cascades to remove linked prescriptions.
- **Insurance Code Rules**: National insurance automatically generates the policy code as `surname + patientIdCode`; Private insurance requires both a policy code and an insurance company name.

---

## Route Overview

| Role / Access | Method & Path | Purpose |
|---|---|---|
| Public | `GET /`, `POST /login`, `POST /logout` | Sign in / sign out with HTTP-only session cookie |
| Public | `GET /register`, `POST /register` | Self-registration for Receptionist and Doctor accounts |
| Public | `GET /api/health` | Health check endpoint |
| Admin | `GET /admin?tab=specialists\|folders\|staff` | Admin Console tabs |
| Admin | `POST /admin/oncologists`, `POST /admin/surgeons` | Create Oncologist or Surgeon accounts |
| Admin | `POST /admin/staff` | Create Staff or Administrator accounts |
| Admin | `POST /admin/patient-folders/:id/delete` | Delete a patient folder and linked prescriptions |
| Receptionist | `GET /receptionist` | Patient directory and intake form |
| Receptionist | `GET /receptionist/patients/:idCode` | Read-only patient insurance & prescription summary |
| Receptionist | `POST /receptionist/patient-folders` | Open a new patient folder and assign an Oncologist |
| Doctor | `GET /doctor`, `GET /doctor/folders/:id` | Assigned patient folders and individual patient chart |
| Doctor | `POST /doctor/folders/:id/clinical` | Save anamnesis and outside diagnostic test codes |
| Doctor | `GET /doctor/prescriptions` | Cross-folder prescription log and quick-issue form |
| Doctor | `POST /doctor/folders/:id/prescriptions` | Issue a prescription linked to a folder |
| Doctor | `POST /doctor/prescriptions/:id/status`, `.../delete` | Update prescription status or remove a prescription |
| Doctor | `GET /doctor/medicines`, `POST /doctor/medicines` | Search and add medicines to the catalogue |

---

## Project Structure

```text
.
├── server.ts                    # Express + EJS server, session handling, role middleware, routes
├── src/
│   ├── entities.ts              # Domain types, enums, and label formatters
│   ├── store.ts                 # In-memory Map DAOs (users, patients, folders, medicines, prescriptions)
│   ├── controllers.ts           # Role business logic and validation
│   └── seed.ts                  # Startup demo accounts and realistic clinical seed data
├── views/
│   ├── partials/
│   │   ├── header.ejs           # Authenticated sidebar + breadcrumb shell & public top bar
│   │   └── footer.ejs           # Shared footer and responsive menu script
│   ├── index.ejs                # Sign-in page + demo account quick-fill table
│   ├── register.ejs             # Public Receptionist/Doctor registration
│   ├── admin.ejs                # Admin Console (Specialists, Patient Folders, Staff & Access)
│   ├── receptionist.ejs         # Receptionist Desk (Directory, search/filter, intake form)
│   ├── receptionist-patient.ejs # Receptionist read-only patient summary
│   ├── doctor.ejs               # Doctor Patient Folders overview
│   ├── doctor-folder.ejs        # Patient chart (anamnesis, outside tests, prescriptions)
│   ├── doctor-prescriptions.ejs # Cross-folder prescription log & quick-issue form
│   └── doctor-medicines.ejs     # Searchable medicine catalogue
├── public/
│   └── styles.css               # Clinical design system stylesheet & print rules
├── scripts/
│   └── capture-docs.mjs         # Automated Playwright + FFmpeg screenshot & video generator
└── docs/
    └── media/                   # Screenshots (01–06.png) and walkthrough video (mp4 / gif)
```

---

## Running Locally

```bash
npm install
npm run dev
```

The server starts on `http://localhost:3000`.

Useful scripts:
- `npm run lint` — Type-check with `tsc --noEmit`
- `npm run build` — Compile TypeScript to `dist/`
- `npm start` — Run compiled production build (`node dist/server.js`)

---

## Documentation Maintenance

**Keep `README.md` up to date on every change.** Whenever routes, roles, data models, UI pages, or tech stack dependencies are added or modified:

1. Update the **Languages & Tech Stack**, **Key Workflows**, **Route Overview**, and **Project Structure** sections in `README.md`.
2. Regenerate the screenshots and walkthrough video against the running dev server (`npm run dev`):
   ```bash
   node scripts/capture-docs.mjs
   ```
3. Verify every image and video link in `docs/media/` renders cleanly.
