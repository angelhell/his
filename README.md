# HospitalApp (HIS)

A role-based **Hospital Information System** for coordinating specialists, patient intake, appointment scheduling, chronological visit timelines, clinical anamnesis, diagnostic outside tests, medicine catalogues, and folder-linked prescriptions across **Admin**, **Receptionist**, and **Doctor** teams.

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
| **Styling & Client** | CSS3 (`public/styles.css`) + Vanilla JavaScript | Clinical design system, visit timelines, live search/filtering, and quick-fill controls |
| **Persistence** | In-Memory `Map` DAOs (`src/store.ts`) | Pre-loaded clinical sample data including past & upcoming visits (`src/seed.ts`) |

---

## Video Walkthrough

> End-to-end walkthrough across all three roles: signing in with demo accounts, browsing assigned patient folders, updating visit timelines and clinical notes, checking the Doctor and Receptionist appointment schedules, editing patient records and reassigning oncologists, reviewing prescriptions, and managing folders in the Admin Console.

![HospitalApp Video Walkthrough](docs/media/walkthrough.gif)

- **HD Video (MP4, ~22s):** [`docs/media/walkthrough.mp4`](docs/media/walkthrough.mp4)

---

## Screenshots

### 1. Sign In & Pre-Loaded Demo Accounts
Quick-fill demo credentials for **Admin**, **Receptionist**, and **Doctor (Oncologist)** alongside workflow summaries.

![Sign In Screen](docs/media/01-login.png)

### 2. Doctor Portal — Assigned Patient Folders
Searchable patient folder list with summary metrics for assigned folders, upcoming visits, active prescriptions, and outside tests, plus each patient's next scheduled visit.

![Doctor Patient Folders](docs/media/02-doctor-folders.png)

### 3. Patient Folder Chart — Visit Timeline & Follow-Up Scheduling
Chronological visit timeline showing past completed sessions and upcoming scheduled appointments with editable clinical visit notes, status updates, and an inline follow-up booking form.

![Patient Folder Visit Timeline](docs/media/03-doctor-chart-timeline.png)

### 4. Doctor Appointments Schedule
Doctor schedule with status filters (`All`, `Scheduled`, `Completed`, `Cancelled`), live search, inline visit note saving, and a quick follow-up scheduling panel.

![Doctor Appointments Schedule](docs/media/04-doctor-appointments.png)

### 5. Doctor Prescriptions Log & Quick Issue
Cross-folder prescription registry with status filters (`All`, `Active`, `Completed`, `Discontinued`), live search, and a quick-issue panel.

![Doctor Prescriptions Log](docs/media/05-doctor-prescriptions.png)

### 6. Receptionist Desk — Patient Directory & Intake
Patient directory with live search, insurance-type filters (`All`, `National`, `Private`), upcoming visit dates, and quick links to edit patient records and manage appointments.

![Receptionist Desk](docs/media/06-receptionist-desk.png)

### 7. Receptionist Appointments Console
Front-desk clinic schedule with summary metrics, status filtering, double-booking conflict checks, inline reschedule (`Move`), attendance status updates, and new appointment booking.

![Receptionist Appointments Console](docs/media/07-receptionist-appointments.png)

### 8. Receptionist — Edit Patient, Reassign Oncologist & Visit Timeline
Full patient editing for demographics, insurance coverage, first visit date, and oncologist reassignment (which automatically moves any `Scheduled` visits to the newly assigned specialist), alongside the visit timeline and booking panel.

![Receptionist Edit Patient and Reassign Oncologist](docs/media/08-receptionist-edit-patient.png)

### 9. Admin Console — Patient Folders & Specialist Reassignment
Oversee every patient folder with visit/prescription counts, inline oncologist reassignment, and two-step inline folder deletion (cascading to linked prescriptions and appointments).

![Admin Console Patient Folders](docs/media/09-admin-folders.png)

---

## Demo Accounts

Seeded automatically on every server startup via `src/seed.ts`:

| Role | Username | Password | Scope |
|---|---|---|---|
| **Admin** | `admin` | `password123` | Add/list Oncologists & Surgeons, reassign/delete patient folders, create Admin & Staff accounts |
| **Receptionist** | `receptionist` | `password123` | Register/edit patients, reassign Oncologists, manage clinic appointment schedules, view visit & Rx summaries |
| **Doctor (Oncologist)** | `doctor` | `password123` | Dr. Elena Vance — edit folder anamnesis/tests, manage visit timelines & appointments, issue prescriptions, maintain medicines |

Additional seeded sample records include Oncologist `dr.patel`, Surgeons `dr.kim` and `dr.morris`, 6 oncology/supportive medicines, 4 patients (`PT-1042`, `PT-1089`, `PT-1120`, `PT-1154`), 4 active/completed prescriptions, and 9 appointments (spanning completed visits with clinical notes, today's visit, upcoming follow-ups/infusions, and a cancelled visit — using dates relative to today).

---

## Key Workflows & Security Rules

- **Appointment Scheduling & Conflict Prevention**: Both Receptionists and Doctors can schedule visits (`Initial Consultation`, `Follow Up`, `Infusion Session`, `Lab Review`, `Post Op Check`) and update statuses (`Scheduled`, `Completed`, `Cancelled`, `No Show`). Server-side validation prevents double-booking the same specialist at the same date and time.
- **Chronological Visit Timeline**: Every patient folder displays past and upcoming visits with clinical notes editable by the assigned Doctor, plus printable chart output.
- **Patient Editing & Oncologist Reassignment**: Receptionists can edit patient demographics, insurance details, and first visit dates; both Receptionists and Admins can reassign a folder's oncologist, which automatically moves any `Scheduled` appointments for that folder to the new specialist.
- **Folder-Linked Prescriptions**: Doctors issue prescriptions tied to an assigned `PatientFolder` and `Medicine` catalogue item with dosage, frequency, duration, notes, and lifecycle status (`Active`, `Completed`, `Discontinued`). Deleting a patient folder in the Admin Console cascades to remove linked prescriptions and appointments.
- **Restricted Admin Creation**: Public registration (`/register`) only permits creating `Receptionist` and `Doctor` accounts. Attempting to submit `ROLE_ADMIN` on `/register` is rejected server-side; only an authenticated Admin can create new Admin accounts via **Admin Console → Staff & Access** (`/admin/staff`).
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
| Admin | `POST /admin/patient-folders/:id/reassign` | Reassign a folder's oncologist and move scheduled visits |
| Admin | `POST /admin/patient-folders/:id/delete` | Delete a patient folder, linked prescriptions, and appointments |
| Receptionist | `GET /receptionist` | Patient directory and intake form |
| Receptionist | `GET /receptionist/patients/:idCode` | Patient management, visit timeline, booking, and prescription summary |
| Receptionist | `POST /receptionist/patients/:idCode/edit` | Edit demographics, insurance, first visit date, and reassign oncologist |
| Receptionist | `POST /receptionist/patient-folders` | Open a new patient folder and assign an Oncologist |
| Receptionist | `GET /receptionist/appointments`, `POST /receptionist/appointments` | Clinic scheduling console and new visit creation |
| Receptionist | `POST /receptionist/appointments/:id/status\|reschedule\|delete` | Update attendance status, reschedule slot, or remove visit |
| Doctor | `GET /doctor`, `GET /doctor/folders/:id` | Assigned patient folders and individual patient chart with visit timeline |
| Doctor | `POST /doctor/folders/:id/clinical` | Save anamnesis and outside diagnostic test codes |
| Doctor | `GET /doctor/appointments` | Doctor's schedule and quick follow-up booking |
| Doctor | `POST /doctor/folders/:id/appointments` | Schedule a follow-up visit for an assigned folder |
| Doctor | `POST /doctor/appointments/:id/update` | Update visit status and clinical visit notes |
| Doctor | `GET /doctor/prescriptions` | Cross-folder prescription log and quick-issue form |
| Doctor | `POST /doctor/folders/:id/prescriptions` | Issue a prescription linked to a folder |
| Doctor | `POST /doctor/prescriptions/:id/status`, `.../delete` | Update prescription status or remove a prescription |
| Doctor | `GET /doctor/medicines`, `POST /doctor/medicines` | Search and add medicines to the catalogue |

---

## Project Structure

```text
.
├── server.ts                         # Express + EJS server, session handling, role middleware, routes
├── src/
│   ├── entities.ts                   # Domain types, enums (incl. AppointmentStatus/Type), label formatters
│   ├── store.ts                      # In-memory Map DAOs (users, patients, folders, medicines, prescriptions, appointments)
│   ├── controllers.ts                # Role business logic, conflict checks, reassignment, validation
│   └── seed.ts                       # Startup demo accounts, clinical records, and relative-date appointments
├── views/
│   ├── partials/
│   │   ├── header.ejs                # Authenticated sidebar + breadcrumb shell & public top bar
│   │   └── footer.ejs                # Shared footer and responsive menu script
│   ├── index.ejs                     # Sign-in page + demo account quick-fill table
│   ├── register.ejs                  # Public Receptionist/Doctor registration
│   ├── admin.ejs                     # Admin Console (Specialists, Patient Folders + reassign, Staff & Access)
│   ├── receptionist.ejs              # Receptionist Desk (Directory, search/filter, intake form)
│   ├── receptionist-patient.ejs      # Edit patient, reassign oncologist, visit timeline, and Rx summary
│   ├── receptionist-appointments.ejs # Front-desk clinic schedule, conflict checks, and rescheduling
│   ├── doctor.ejs                    # Doctor Patient Folders overview with upcoming visit metrics
│   ├── doctor-folder.ejs             # Patient chart (anamnesis, outside tests, visit timeline, prescriptions)
│   ├── doctor-appointments.ejs       # Doctor schedule, inline visit notes, and follow-up booking
│   ├── doctor-prescriptions.ejs      # Cross-folder prescription log & quick-issue form
│   └── doctor-medicines.ejs          # Searchable medicine catalogue
├── public/
│   └── styles.css                    # Clinical design system stylesheet, visit timeline & print rules
├── scripts/
│   └── capture-docs.mjs              # Automated Playwright + FFmpeg screenshot & video generator
└── docs/
    └── media/                        # Screenshots (01–09.png) and walkthrough video (mp4 / gif)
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
