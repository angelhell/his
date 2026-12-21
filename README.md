# HospitalApp (HIS)

A role-based **Hospital Information System** for coordinating specialists, patient intake, allergy safety profiles, appointment scheduling, chronological visit timelines, clinical anamnesis, structured diagnostic test orders and results, surgical referrals and operative case workflows, inpatient wards/beds and printable discharge summaries, pharmacy inventory, stock alerts, and dispensing queue, editable folder-linked prescriptions with refill requests and live safety checks, billing & insurance claims tracking, CSV & printable report exports, and an activity audit log across **Admin**, **Receptionist**, **Oncologist**, and **Surgeon** teams.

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
| **Templating** | EJS (`views/`) | Server-rendered clinical workspace views and printable charts/summaries |
| **Styling & Client** | CSS3 (`public/styles.css`) + Vanilla JavaScript | Clinical design system, pharmacy queue & inventory, allergy safety callouts, ward/bed board, visit timelines, inline edit/confirm controls, and live search/filtering |
| **Persistence** | In-Memory `Map` DAOs (`src/store.ts`) | Pre-loaded sample data including pharmacy stock, dispensing queue, patient allergies, wards, beds, admissions, refills, visits, diagnostics, surgical cases, billing claims, and audit trail (`src/seed.ts`) |

---

## Video Walkthrough

> End-to-end walkthrough across all roles: signing in with demo accounts, monitoring stock alerts and fulfilling the Pharmacy Dispensing Queue, reviewing allergy safety checks and override rationale on Prescriptions, inspecting a patient's Allergies & Safety Profile, checking the live Inpatient Wards & Beds board, printing a Hospital Discharge Summary, reviewing Diagnostics, managing Billing & Insurance Claims, and auditing Pharmacy and Allergy events.

![HospitalApp Video Walkthrough](docs/media/walkthrough.gif)

- **HD Video (MP4, ~23s):** [`docs/media/walkthrough.mp4`](docs/media/walkthrough.mp4)

---

## Screenshots

### 1. Sign In & Pre-Loaded Demo Accounts
Quick-fill demo credentials for **Admin**, **Receptionist**, **Oncologist**, and **Surgeon** alongside workflow summaries.

![Sign In Screen](docs/media/01-login.png)

### 2. Pharmacy Inventory, Stock Alerts & Dispensing Queue
Shared `/pharmacy` workspace with critical **Inventory Alert** banner (`1 out of stock · 2 low stock · 1 expiring within 60 days`), live KPIs (`Total Medicines`, `Low / Out of Stock`, `Pending Dispenses`, `Dispensed Orders`), searchable **Dispensing Queue** with inline quantity and `Ready` / `Dispense` / `Hold` actions (deducting stock atomically while preventing negative stock and double-deduction), **Inventory** table with lot/expiry alerts and inline `Restock / Edit` forms, **Export CSV**, and **Print**.

![Pharmacy and Dispensing](docs/media/02-pharmacy.png)

### 3. Prescriptions & Refills Queue with Safety Alerts
Full-width prescription log displaying live pharmacy dispensing status (`Pending`, `Ready`, `Dispensed`), **Severe Allergy** warning callouts with documented override rationale (`Override: Desensitization protocol documented prior to allergy update.`), inline **Edit** forms, one-click **Approve** / **Deny** refill actions, **Export CSV**, and **Print**.

![Prescriptions and Refills](docs/media/03-doctor-prescriptions.png)

### 4. Patient Folder — Allergies & Safety Profile
Documented patient allergies (`Substance / Drug Class`, `Severity`: `Mild`/`Moderate`/`Severe`, `Reaction`) managed directly on `/doctor/folders/:id` and `/receptionist/patients/:idCode`, powering real-time contraindication matching across prescription issuing, editing, and pharmacy fulfillment.

![Patient Allergies and Safety Profile](docs/media/04-doctor-folder-allergies.png)

### 5. Inpatient Wards & Beds Board
Live ward capacity dashboard across `Oncology`, `Surgical`, `ICU`, and `Infusion Day` wards with color-coded bed statuses (`Available`, `Occupied`, `Cleaning`, `Maintenance`), quick bed status toggles, active occupant links, and searchable admissions table with **Export CSV** and **Print**.

![Inpatient Wards and Beds](docs/media/05-inpatient-wards.png)

### 6. Printable Hospital Discharge Summary
Print/PDF-ready discharge summary document displaying patient demographics, attending physician, coverage, bed assignment, admission/discharge dates, admitting diagnosis, inpatient course notes, clinical discharge summary, discharge medications, patient instructions, and follow-up plan.

![Printable Discharge Summary](docs/media/06-discharge-summary.png)

### 7. Diagnostics Board — Orders, Results & Exports
Full-width searchable diagnostics board with category dropdown (`Lab`, `Imaging`, `Pathology`, `Molecular`), status filter tabs (`Flagged`, `Pending`, `Ordered`, `Completed`), abnormal finding indicators, inline result entry, and compact **Export CSV** / **Print** controls.

![Diagnostics Board](docs/media/07-doctor-diagnostics.png)

### 8. Receptionist — Billing & Insurance Claims Workspace
Full claims ledger showing live KPIs (`Total Billed`, `Insurance Covered`, `Collected`, `Outstanding`), search and category/status filtering (`Denied`, `Submitted`, `Draft`, `Approved`, `Paid`), inline claim adjudication updates, statement links, two-step deletion, **Export CSV**, and **Print Ledger**.

![Receptionist Billing and Insurance Claims](docs/media/08-receptionist-billing.png)

### 9. Admin Console — Activity Audit Log
Chronological, searchable audit trail filterable by category (`Auth`, `Admin`, `Patient`, `Appointment`, `Clinical`, `Diagnostics`, `Prescription`, `Surgery`, `Medicine`, `Billing`, `Inpatient`, `Pharmacy`), including CSV export and live recording of dispensing, stock adjustment, and allergy profile changes.

![Admin Console Activity Audit Log](docs/media/09-admin-audit.png)

---

## Demo Accounts

Seeded automatically on every server startup via `src/seed.ts`:

| Role | Username | Password | Scope |
|---|---|---|---|
| **Admin** | `admin` | `password123` | Add/edit/remove specialists & staff accounts, manage pharmacy stock & dispensing queue, oversee billing claims & inpatient beds, discharge patients, print Hospital Operations Report, export CSVs, review the Audit Log |
| **Receptionist** | `receptionist` | `password123` | Register/edit patients, capture documented allergies, reassign Oncologists, manage appointments, submit prescription refill requests, manage pharmacy inventory/dispensing & inpatient beds, create/update billing claims, print statements, export CSVs |
| **Oncologist** | `doctor` | `password123` | Dr. Elena Vance — edit folder anamnesis, manage allergies, order/update diagnostic tests, manage visits, edit prescriptions with safety checks & approve/deny refills, manage pharmacy stock/dispensing, admit/transfer/discharge inpatients, refer patients for surgery, maintain medicines, export CSVs |
| **Surgeon** | `dr.kim` | `password123` | Dr. Mina Kim — manage assigned surgical cases, review linked diagnostic results (read-only), manage inpatient stays & discharge summaries, view/manage pharmacy queue, schedule OR rooms, record pre-op/post-op notes, maintain medicines, export CSVs |

Additional seeded sample records include Oncologist `dr.patel`, Surgeon `dr.morris`, **6 medicines with SKUs, stock levels, lots, expiry dates, and allergy class tags** (`Paclitaxel` In Stock, `Carboplatin` Low Stock, `Pembrolizumab` Low Stock + expiring within 35 days, `Cisplatin` Out of Stock, `Ondansetron` In Stock, `Dexamethasone` In Stock), **4 patients with allergy profiles** (`PT-1042` Taxane Moderate, `PT-1089` Platinum Severe, `PT-1120` Penicillin Mild, `PT-1154` Sulfonamides Moderate), **4 dispensing queue orders** (`Dispensed`, `Ready`, `Pending` low stock, `On Hold` out of stock), 4 active/completed prescriptions (with refill limits, 1 pending refill request for `Ondansetron`, and 1 documented severe-allergy override), 9 appointments, 4 surgical cases (`Completed`, `Scheduled` in `OR-3`, `Pre-Op` in `OR-1`, and `Referred`), 10 structured diagnostic tests, 8 billing & insurance claims (`$24,900.00` total billed across `Paid`, `Approved`, `Submitted`, `Draft`, and `Denied`), **8 hospital beds** across `Oncology`, `Surgical`, `ICU`, and `Infusion Day` wards, **3 inpatient admissions** (2 active + 1 discharged `ADM-2026-001` with complete discharge summary), and **18 initial audit trail entries**.

---

## Key Workflows & Security Rules

- **Pharmacy Inventory, Stock Alerts & Dispensing Queue**: All authenticated roles share `/pharmacy` to track SKU stock quantities, reorder thresholds, lot numbers, and 60-day expiry warnings. The **Inventory Alert** strip flags `Low Stock` and `Out of Stock` medicines. New active prescriptions and approved refills automatically queue `PENDING` dispensing records. Marking an order `DISPENSED` atomically deducts inventory, prevents negative stock (`Insufficient stock` error), avoids double-deducting already dispensed orders, and appends a low/out-of-stock alert flash when stock crosses thresholds. Inventory CSV (`/pharmacy/reports/inventory.csv`) and Dispensing Queue CSV (`/pharmacy/reports/dispensing.csv`) neutralize formula injection and record `EXPORT_CSV` audit entries.
- **Allergy Alerts & Prescription Safety Checks**: Receptionists, Doctors, and Admins manage patient allergies (`substance`, `reaction`, `severity`: `Mild`, `Moderate`, `Severe`) on `/receptionist/patients/:idCode#allergies` and `/doctor/folders/:id#allergies`. Medicine records store comma-separated contraindication/class tags (`platinum`, `taxane`, `pd-1`, etc.) editable in both `/doctor/medicines` and `/pharmacy`. Issuing or editing a prescription automatically runs `checkPrescriptionSafety` against patient allergies (matching both medicine names and class tags) and checks for duplicate active regimens. Un-overridden `SEVERE` allergy matches **block saving** unless a clinician documents a `safetyOverrideReason`, which is displayed clearly on `/doctor/prescriptions` and `/doctor/folders/:id` and recorded in the prescription CSV.
- **Inpatient Wards, Beds & Discharge Summaries**: All authenticated roles share `/inpatient` to inspect the live **Ward & Bed Board** (filterable by `Oncology`, `Surgical`, `ICU`, and `Infusion Day`), track bed states (`Available`, `Occupied`, `Cleaning`, `Maintenance`), admit patient folders, transfer beds, update ward progress notes, and export admissions CSVs. Doctors and Admins can complete discharges requiring a clinical discharge summary, releasing the bed to `Cleaning` and producing a crisp print-ready **Hospital Discharge Summary** at `/inpatient/admissions/:id`.
- **Prescription Editing & Refill Requests**: Prescriptions track `refillsTotal`, `refillsUsed`, `refillStatus` (`None`, `Requested`, `Approved`, `Denied`), `dispensingStatus`, `safetyAlertSummary`, and `safetyOverrideReason`. Oncologists edit full prescription regimens inline on `/doctor/prescriptions` and inside `/doctor/folders/:id`. Approving a refill decrements remaining refills and queues a new `PENDING` dispensing record in `/pharmacy`.
- **Billing & Insurance Claims Tracking**: Receptionists create and manage claims (`Consultation`, `Infusion`, `Diagnostics`, `Surgery`, `Pharmacy`) in `/receptionist/billing` and view patient-level claims on `/receptionist/patients/:idCode`. Integer-cent accounting keeps totals exact, coverage validation prevents payouts from exceeding total charges, and Admins oversee reconciliation in `/admin?tab=billing`. Both roles can open print-ready statements at `/billing/:id/statement`.
- **CSV & Printable Report Exports**: Role-scoped CSV exports neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR) and record `EXPORT_CSV` events in the Audit Log. Available exports include Pharmacy Inventory, Dispensing Queue, Prescriptions (with dispensing & safety columns), Inpatient Admissions, Billing Claims, Patient Folders Census, Audit Log, Appointments, Diagnostics, and Surgical Cases, alongside a dedicated printable **Hospital Operations Report** at `/admin/reports/summary`.
- **Structured Diagnostic Test Orders & Results**: Oncologists order, update, flag, and remove structured `Lab`, `Imaging`, `Pathology`, and `Molecular` tests from `/doctor/diagnostics` or directly inside a patient folder. Surgeons get read-only access to linked results on `/doctor/diagnostics` and inside each assigned surgical case chart.
- **Activity Audit Log**: Every sign-in, sign-out, account registration, Admin staff/specialist/folder change, patient edit, allergy addition/removal, appointment update, anamnesis update, diagnostic order/result update, prescription edit/refill action, pharmacy stock adjustment/dispensing event, inpatient bed/admission/transfer/discharge event, surgical case update, medicine edit, billing claim action, and CSV export is recorded in a capped, newest-first in-memory audit log (`/admin?tab=audit`) with live text search and category filtering.
- **Surgeon Referrals & Surgical Cases**: Oncologists submit referrals from any assigned patient folder or `/doctor/cases`. Surgeons manage statuses (`Referred`, `Pre-Op`, `Scheduled`, `Completed`, `Cancelled`), assign dates and OR rooms with double-booking prevention, and edit pre-op/post-op notes.
- **Safe Medicine & Staff CRUD with Safety Guards**: Doctors can add (with initial stock and class tags), edit, and delete unreferenced medicines in `/doctor/medicines`. Admins manage accounts inline with two-step confirmations and guardrails protecting the current Admin, last Admin, and assigned clinicians.
- **Restricted Admin Creation & Insurance Code Rules**: Public registration (`/register`) rejects `ROLE_ADMIN` server-side. National insurance generates the policy code as `surname + patientIdCode`; Private insurance requires both a policy code and an insurance company name.

---

## Route Overview

| Role / Access | Method & Path | Purpose |
|---|---|---|
| Public | `GET /`, `POST /login`, `POST /logout` | Sign in / sign out with HTTP-only session cookie |
| Public | `GET /register`, `POST /register` | Self-registration for Receptionist and Doctor accounts |
| Public | `GET /api/health` | Health check endpoint |
| Admin, Receptionist, Doctor | `GET /pharmacy` | Shared Pharmacy Inventory, Stock Alerts & Dispensing Queue |
| Admin, Receptionist, Doctor | `POST /pharmacy/inventory/:id/adjust` | Restock or edit quantity, reorder threshold, unit, lot, expiry, and allergy tags |
| Admin, Receptionist, Doctor | `POST /pharmacy/dispensing/:id/status` | Mark order `Ready`, `On Hold`, or `Dispensed` (atomic stock deduction) |
| Admin, Receptionist, Doctor | `GET /pharmacy/reports/inventory.csv\|dispensing.csv` | Formula-safe CSV exports for inventory and dispensing queue |
| Admin, Receptionist, Doctor | `POST /patients/:idCode/allergies`, `.../remove` | Add or remove documented patient allergies (`Mild`/`Moderate`/`Severe`) |
| Admin, Receptionist, Doctor | `GET /inpatient` | Inpatient Wards & Beds board and admissions ledger |
| Admin & Receptionist | `POST /inpatient/beds` | Add a new hospital bed |
| Admin, Receptionist, Doctor | `POST /inpatient/beds/:id/status` | Toggle unoccupied bed status (`Available`, `Cleaning`, `Maintenance`) |
| Admin, Receptionist, Doctor | `POST /inpatient/admissions` | Admit a patient folder to an available bed |
| Admin, Receptionist, Doctor | `GET /inpatient/admissions/:id` | Active admission management or printable Hospital Discharge Summary |
| Admin, Receptionist, Doctor | `POST /inpatient/admissions/:id/notes`, `.../transfer` | Update ward notes/est. discharge or transfer to another available bed |
| Doctor & Admin | `POST /inpatient/admissions/:id/discharge` | Discharge patient with required clinical summary and release bed to `Cleaning` |
| Admin, Receptionist, Doctor | `GET /inpatient/reports/admissions.csv` | Formula-safe CSV export for inpatient admissions |
| Admin | `GET /admin?tab=specialists\|folders\|billing\|staff\|audit` | Admin Console tabs including Billing & Claims and Activity Audit Log |
| Admin | `POST /admin/billing/:id/update`, `.../delete` | Update claim adjudication/coverage or remove a claim |
| Admin | `GET /admin/reports/summary` | Printable Hospital Operations Report |
| Admin | `GET /admin/reports/billing.csv\|folders.csv\|audit.csv` | Formula-safe CSV exports for billing, folders census, and audit log |
| Admin & Receptionist | `GET /billing/:id/statement` | Printable Billing & Insurance Claim Statement |
| Admin | `POST /admin/oncologists`, `POST /admin/surgeons` | Create Oncologist or Surgeon accounts |
| Admin | `POST /admin/staff`, `.../staff/:id/edit`, `.../staff/:id/delete` | Create, edit, or safely delete staff/specialist/Admin accounts |
| Admin | `POST /admin/patient-folders/:id/reassign`, `.../delete` | Reassign oncologist (moving scheduled visits) or cascade-delete folder |
| Receptionist | `GET /receptionist`, `GET /receptionist/patients/:idCode` | Patient directory, edit patient, allergies, visit timeline, Rx refill requests, inpatient & billing summary |
| Receptionist | `POST /receptionist/patients/:idCode/edit`, `.../patient-folders` | Edit patient / reassign oncologist or open new folder |
| Receptionist | `GET /receptionist/appointments`, `POST /receptionist/appointments` | Clinic scheduling console and new visit creation |
| Receptionist | `POST /receptionist/appointments/:id/status\|reschedule\|delete` | Update attendance status, reschedule slot, or remove visit |
| Receptionist | `GET /receptionist/billing`, `POST /receptionist/billing` | Billing & Insurance Claims workspace and new claim creation |
| Receptionist | `POST /receptionist/billing/:id/update`, `.../delete` | Update claim status/coverage/notes or remove a claim |
| Receptionist | `GET /receptionist/reports/billing.csv\|appointments.csv` | Formula-safe CSV exports for claims and clinic appointments |
| Receptionist & Doctor | `POST /prescriptions/:id/request-refill` | Submit a refill request for an active prescription with remaining refills |
| Oncologist | `GET /doctor`, `GET /doctor/folders/:id` | Assigned patient folders and full chart (allergies, notes, diagnostics, timeline, Rx/refills, referrals, inpatient stays) |
| Oncologist | `POST /doctor/folders/:id/clinical` | Save anamnesis while preserving synced diagnostic test codes |
| Oncologist & Surgeon | `GET /doctor/diagnostics` | Diagnostics board (editable for Oncologists, read-only for Surgeons) |
| Oncologist | `POST /doctor/diagnostics`, `POST /doctor/folders/:id/diagnostics`, `.../update`, `.../delete` | Order, update/flag, or remove structured diagnostic tests |
| Oncologist & Surgeon | `GET /doctor/reports/diagnostics.csv\|cases.csv\|prescriptions.csv` | Formula-safe CSV exports for clinical records (incl. dispensing & safety columns) |
| Oncologist | `GET /doctor/appointments`, `POST /doctor/folders/:id/appointments`, `.../update` | Doctor's schedule, follow-up booking, and visit notes |
| Oncologist | `GET /doctor/prescriptions`, `POST /doctor/folders/:id/prescriptions` | Prescriptions & Refills queue and issuing with allergy safety checks |
| Oncologist | `POST /doctor/prescriptions/:id/edit`, `.../refill-respond`, `.../status`, `.../delete` | Edit full regimen (w/ safety override), approve/deny refill requests, update status, or remove prescription |
| Oncologist & Surgeon | `GET /doctor/cases`, `GET /doctor/cases/:id`, `POST /doctor/cases/:id/delete` | Surgical case roster, printable case detail chart w/ linked diagnostics, delete case |
| Oncologist | `POST /doctor/folders/:id/referrals`, `POST /doctor/cases/refer` | Submit surgical referrals to a surgeon |
| Surgeon | `POST /doctor/cases/:id/update` | Update status, date, OR room (with conflict check), pre-op & post-op notes |
| Oncologist & Surgeon | `GET /doctor/medicines`, `POST /doctor/medicines`, `.../edit`, `.../delete` | Search, add (with stock & tags), edit, or safely delete unreferenced medicines |

---

## Project Structure

```text
.
├── server.ts                         # Express + EJS server, session/role guards, pharmacy/allergy/inpatient/audit/CSV routes
├── src/
│   ├── entities.ts                   # Domain types, enums (StockStatus, DispensingStatus, AllergySeverity, RefillStatus, etc.)
│   ├── store.ts                      # In-memory Map DAOs (+ dispensingDao, cascade cleanup on folder/Rx delete)
│   ├── controllers.ts                # Role logic, pharmacyController, allergyController, checkPrescriptionSafety, toCsv
│   └── seed.ts                       # Startup demo accounts, 6 stocked medicines, allergies, 4 dispensing orders, 18 audit entries
├── views/
│   ├── partials/
│   │   ├── header.ejs                # Role-aware sidebar (incl. Pharmacy & Inpatient across all workspaces)
│   │   └── footer.ejs                # Shared footer and responsive menu script
│   ├── pharmacy.ejs                  # Shared Pharmacy Inventory, Stock Alerts & Dispensing Queue
│   ├── index.ejs                     # Sign-in page + demo account quick-fill table
│   ├── register.ejs                  # Public Receptionist/Doctor registration
│   ├── inpatient.ejs                 # Ward & Bed Board, admissions table, admit form, add-bed panel
│   ├── inpatient-detail.ejs          # Admission management (notes/transfer/discharge) & printable Discharge Summary
│   ├── admin.ejs                     # Admin Console (Specialists, Folders, Billing & Claims, Staff CRUD, Audit Log)
│   ├── admin-report.ejs              # Printable Hospital Operations Report w/ CSV export links
│   ├── billing-statement.ejs         # Printable Billing & Insurance Claim Statement (Admin & Receptionist)
│   ├── receptionist.ejs              # Receptionist Desk (Directory, search/filter, intake form)
│   ├── receptionist-patient.ejs      # Edit patient, Documented Allergies, timeline, Rx refills, inpatient & billing panels
│   ├── receptionist-appointments.ejs # Front-desk clinic schedule, conflict checks, rescheduling, CSV/print
│   ├── receptionist-billing.ejs      # Billing & Insurance Claims workspace, inline adjudication, CSV/print
│   ├── doctor.ejs                    # Oncologist Patient Folders overview with diagnostic flag counts
│   ├── doctor-folder.ejs             # Patient chart (Allergies & Safety Profile, notes, diagnostics, timeline, Rx, referrals, stays)
│   ├── doctor-diagnostics.ejs        # Diagnostics board (filters, inline result updates, new order form, CSV/print)
│   ├── doctor-cases.ejs              # Surgical Cases roster, filters, referral form, CSV/print
│   ├── doctor-case-detail.ejs        # Surgical case chart with linked read-only diagnostic results
│   ├── doctor-appointments.ejs       # Doctor schedule, inline visit notes, and follow-up booking
│   ├── doctor-prescriptions.ejs      # Prescriptions & Refills queue w/ safety alerts, override input, CSV/print
│   └── doctor-medicines.ejs          # Searchable medicine catalogue w/ SKU, stock status, allergy tags & Pharmacy link
├── public/
│   └── styles.css                    # Clinical design system, stock/dispense/allergy styles, safety callouts & print rules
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
