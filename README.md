# Mir Health — Hospital Management System (HMS)

**Mir Health** (`DoctorMS`) is an enterprise-ready, multi-tenant Hospital & Clinical Practice Management System engineered with **FastAPI** (Async SQLAlchemy + Alembic) and **Next.js 14** (App Router, TypeScript, Tailwind CSS). It delivers end-to-end clinical workflows, prepaid appointment booking, digital payment sandbox checkout, E-Prescriptions, inter-doctor referrals, diagnostic lab EMR, home care nursing, ward/ICU bed management, and standardized **৳ (BDT)** financial accounting.

---

## 1. Project Overview & Tech Stack

### Core Architecture & Stack
- **Backend (`backend/`):** Python 3.12, FastAPI (`>=0.110.0`), SQLAlchemy 2.0 Async (`sqlalchemy[asyncio]`, `asyncpg` / `aiosqlite`), Alembic migrations, Pydantic v2, PyJWT, Bcrypt, Redis.
- **Frontend (`frontend/`):** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, TanStack Query v5, Lucide React, and `Plus Jakarta Sans` + `Inter` typography.
- **Multi-Tenancy & Auditability:** Shared schema with strict `clinic_id` tenant scoping, automatic SQLite/PostgreSQL database compatibility, and HIPAA/GDPR-oriented audit logs (`/admin/audit`).
- **Standardized Localization & Validation:**
  - All consultation fees, lab charges, nursing rates, ward tariffs, invoices, money receipts, and cancellation refunds are standardized in **৳ (BDT)**.
  - Enforceable **11-digit Bangladesh mobile validation** (`01XXXXXXXXX`) across registration and MFS wallet checkouts.

### Role-Based Access Control (7 Dedicated Portals)
| Role | Primary Frontend Portal Routes | Core Responsibilities |
| :--- | :--- | :--- |
| **`SUPER_ADMIN`** | `/admin/dashboard`, `/admin/staff`, `/admin/patients`, `/admin/appointments`, `/admin/units`, `/admin/audit`, `/admin/website-settings` | Multi-clinic governance, staff & doctor onboarding, credential management, branding CMS, and audit trail oversight |
| **`ADMIN` (`CLINIC_ADMIN`)** | `/dashboard/admin`, `/dashboard/admin/staff`, `/dashboard/admin/lab-tests`, `/dashboard/units`, `/dashboard/settings` | Clinic operations, doctor fee/schedule management, leave approvals, lab test catalog, and ward management |
| **`DOCTOR`** | `/dashboard/doctor`, `/dashboard/patients`, `/dashboard/prescriptions`, `/doctor/beds`, `/doctor/profile` | Live OPD consultation queue, vitals/SOAP notes, E-Rx authoring, **Refer to Doctor** clinical handovers, and bed visibility |
| **`NURSE`** | `/dashboard/nurse`, `/nurses`, `/nurses/book` | Home care nurse shift directory (`2h`–`24h`), live duty timers, residence assignments, and care earnings tracking |
| **`RECEPTIONIST`** | `/dashboard/reception`, `/dashboard/receptionist`, `/dashboard/appointments`, `/dashboard/appointments/book`, `/queue/display` | Patient enrollment, walk-in/prepaid booking, live waiting room token callouts, and front-desk billing |
| **`PATIENT`** | `/patient/dashboard`, `/patient/lab-tests`, `/patient/nurses`, `/patient/bills`, `/patient/prescriptions`, `/patient/lab-reports`, `/patient/profile`, `/dashboard/appointments/book` | Prepaid/1h Cash Hold slot booking, dedicated Patient Portal lab test & home nurse booking, bill settlement, 5h self-cancellation, printable E-Rx & lab report downloads |
| **`ACCOUNTANT`** | `/dashboard/accounts`, `/dashboard/billing` | Master invoice ledger, payment collection (`Cash` / Digital Sandbox / Card / Bank), 80%/20% cancellation refund accounting, and money receipts |

*(Additional diagnostic access is provided for `LAB_ASSISTANT` across `/lab-facilities` and `/dashboard/lab-reports`, plus public pages at `/`, `/doctors`, `/specialties`, `/nurses`, `/lab-facilities`, `/queue/display`, and `/verify-rx`.)*

---

## 2. Prepaid Appointment Booking & Slot Governance Rules

- **Upfront Payment or 1-Hour Cash Hold Required:** `POST /api/v1/appointments` confirms digital sandbox checkouts (`bKash`, `Nagad`, `SSLCommerz Online`, `Card / POS`) immediately as **`SCHEDULED`** with an atomically settled **`Paid`** invoice (`INV-...`). Choosing **`Cash`** creates a **`PENDING_PAYMENT`** hold (reserving the time slot for **1 hour**) alongside a **`Due`** Cash invoice (`payment_expires_at` = `+1h`).
- **Accounts Confirmation & Auto-Expiry Slot Release (`expire_unpaid_cash_holds`):**
  - **Accounts Confirmation:** Settling a `Due` Cash appointment invoice at `/dashboard/accounts` (**`Confirm Cash Received`**) marks the invoice `Paid`, issues an official Money Receipt, and automatically promotes the linked appointment from `PENDING_PAYMENT` to **`SCHEDULED`**.
  - **1-Hour Auto-Expiry:** Unpaid Cash holds older than 1 hour are automatically cancelled (`CANCELLED`), linked unpaid invoices are voided (`Cancelled`, `due = ৳0`), and the held time slot immediately frees up on `GET /api/v1/appointments/booked-slots`, `GET /api/v1/appointments`, `POST /api/v1/appointments`, and `GET /api/v1/billing/invoices`.
- **Single Active Appointment Rule:** A patient cannot book more than one active appointment (`Pending Payment`, `Scheduled`, `Checked-In`, `In Consult`, `Referred`) with the same doctor until the existing consultation reaches `Completed` or `Cancelled`.
- **Booked Time Slot Locking:** `GET /api/v1/appointments/booked-slots` returns occupied slots for `(doctor_id, date)` across all non-cancelled/non-no-show appointments. Taken slots appear disabled and labeled **`Booked`** for all other patients on that date, backed by server-side overlap prevention.
- **Exact Schedule Slot Persistence:** Selected schedule dates and slots (`scheduled_date` + `time_slot`, paired with wall-clock `start_time`) are persisted and displayed verbatim without UTC/timezone drift or clock-time replacement on `/dashboard/appointments/book`, `/patient/dashboard`, and `/dashboard/doctor`.

---

## 3. 5-Hour Advance Cancellation & Automated 80% Refund Policy

- **Strict 5-Hour Advance Cutoff (`POST /api/v1/appointments/{appointment_id}/cancel`):**
  - Both **Patients** (via `/patient/dashboard`) and **Doctors** (via `/dashboard/doctor`) can cancel an upcoming appointment only when at least **5 hours** remain before the scheduled visit date and time (`Asia/Dhaka`, UTC+6).
  - Inside the 5-hour window, cancellation controls display **`Cancel Locked (< 5h before visit)`** and backend requests are rejected.
- **Automated 80% / 20% Billing Split:**
  - Eligible cancellations (`>= 5 hours` prior) automatically calculate an **80% Refund** (`refund_amount_bdt`) and a **20% Cancellation Retention Fee** (`retained_amount_bdt` / `retained_fee_bdt`) across the billing ledger, `/dashboard/accounts` Money Receipts, and `/patient/bills`.

---

## 4. Interactive Payment Gateway Sandbox (`bKash`, `Nagad`, `SSLCommerz`, `Card / POS` & `Cash`)

- **Unified `PaymentSandboxModal` Integration:** Embedded across every payment flow in the platform:
  - **Doctor Appointment Booking** (`/dashboard/appointments/book`)
  - **Patient Bill Settlement** (`/patient/bills`)
  - **Diagnostic Lab Test Orders** (`/lab-facilities`)
  - **Home Care Nurse Reservations** (`/nurses`)
  - **Accounts & Receipts Collection** (`/dashboard/accounts`, `/dashboard/billing`)
- **Accounts & Billing Portal (`ACCOUNTANT`):**
  - Focused accountant sidebar navigation (**`Accounts Desk`**, **`Generate Sector Bill`**, and **`Paid Receipts & Refunds`**).
  - Multi-sector bill generator (`/dashboard/billing` via `POST /api/v1/billing/invoices`) supporting enrolled patient lookup (Name/MRN), sector tagging (`Doctor Consultation`, `Diagnostic & Lab`, `Ward / Cabin / ICU`, `Home Care Nursing`, `Emergency / Procedure`), itemized `৳` line items, and immediate settlement or `Due` invoicing.
  - Sector filter pills, `Collect Bill` counter/sandbox collection, and instant printable Money Receipts (`/dashboard/accounts`) for `Paid`, `Partial`, and `Refunded (80%)` invoices.
- **Gateway Simulation & 1-Hour Cash Counter Hold:**
  - Digital MFS & Card flows validate Bangladesh `01XXXXXXXXX` wallet numbers or card details, 6-digit OTP (`123456`), and 5-digit MFS PIN (`12345`), with optional QA failure simulation, issuing unique references (`BKASH-TXN-...`, `NAGAD-TXN-...`, `SSLCZ-TXN-...`, `CARD-TXN-...`).
  - Selecting **`Cash`** on appointment booking generates a **`Due`** Cash invoice and places a **1-hour hold (`PENDING_PAYMENT`)** on the slot until confirmed via **`Confirm Cash Received`** at `/dashboard/accounts`; on direct counter/bill collections (`PaymentMode.CASH`), settlement completes immediately without OTP or PIN prompts.

---

## 5. Clinical Consultation, E-Prescriptions & Doctor-to-Doctor Referrals

- **Live OPD Clinical Queue (`/dashboard/doctor`):**
  - Real-time visit lifecycle segmented into **`Current Patient In Consultation`**, **`Today`**, **`Checked-In`**, **`Completed`**, and **`Upcoming`** tabs, synchronized with waiting-room TV tokens (`/queue/display`).
  - Enforces **time-slot access guards** before starting early consultations, alongside one-click **No-Show handling** and **patient slot swapping / rescheduling** (`POST /api/v1/appointments/{id}/no-show-swap` & `/reschedule`).
- **Digital E-Prescriptions (E-Rx):**
  - Supports structured clinical encounters (vitals with live BMI auto-calculation, SOAP notes, diagnosis), **optional/deletable medication rows**, diagnostic lab ordering, SHA-256 tamper verification (`/verify-rx`), and printable E-Rx PDFs.
- **Inter-Doctor Referral (`Refer to Doctor`):**
  - Replaces "Book Visit" for logged-in doctors inside patient profiles and active consultations (`POST /api/v1/doctors/refer-patient` via `ReferPatientModal`).
  - Schedules a referral encounter with the receiving specialist marked with a **`Referred Patient`** badge, automatically carrying forward the referring doctor's **diagnosis, vitals, medications, and ordered lab tests** (`carried_forward_prescription_id` & `referral_handover_data`) so the receiving doctor can review, modify, and finalize the prescription.

---

## 6. Diagnostic Lab EMR, Home Care Nurses, Hospital Units & Directory Search

- **Lab Reports (EMR) (`/dashboard/lab-reports`, `/lab-facilities`, `/patient/lab-reports`):**
  - **Upload PDF Lab Report** modal populates enrolled patients (`GET /api/v1/patients?limit=100`), supports live Name/MRN/Phone filtering with exact/suffix **MRN sync (`MRN-2026-...`)**, common-test quick-select pills, and multipart `FormData` PDF upload linking directly to the patient's portal.
- **Hospital Units & Home Care Nurses:**
  - **Hospital Units (`/dashboard/units`, `/admin/units`, `/doctor/beds`):** Manage **General Ward**, **Private Cabin**, **ICU**, and **CCU** beds with daily `৳` BDT tariffs and patient/doctor assignments.
  - **Home Care Nurses (`/nurses`, `/dashboard/nurse`):** Area-filtered nurse directory supporting **`2h`, `4h`, `8h`, `12h`, and `24h`** shift reservations with automated `৳` BDT billing and post-care star ratings.
- **Instant Search, Specialty Category Filters & Profile Avatars:**
  - Instant search bars (with clear `×` buttons and live match counts) plus Specialty, Role, Blood Group, Status, and Category filter pills across Doctor Booking, Specialist Referrals, Staff Directory, Patient EMR, Appointments, Live Queue, Lab Facilities/Reports, and Billing/Accounts.
  - High-contrast **`Plus Jakarta Sans`** + **`Inter`** UI on a cool clinical canvas (`#F4F7FB`) with pure white headings (`!text-white`) on dark hero banners.
  - **Real-Time Theme & Layout Customizer (`ThemeCustomizer`):** Floating gear drawer (`mirhealth_ui_prefs` in `localStorage`) supporting live **Light (Day) / Dark (Night)** mode, **Default / Minimal / Horizontal** sidebar layouts, **Solid / Glassmorphism** card styles, **LTR / RTL** layout direction, and **Clinical Blue / Calm Teal / Emerald Green / Indigo Violet** color palettes with one-click reset.
  - Automatic deterministic local SVG default avatars (`/avatars/*.svg` via `backend/app/core/avatars.py` and `scripts/populate_avatars.py`) matched by role and gender without overwriting uploaded profile photos.

---

## 7. Local Setup & Run Guide

### 1. Backend Setup (`FastAPI` + `Alembic`)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Apply Alembic database migrations
alembic upgrade head

# (Optional) Backfill role/gender default avatars for existing DB records
python3 scripts/populate_avatars.py

# Start FastAPI backend with hot reload
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Frontend Setup (`Next.js`)
```bash
cd frontend
npm install
npm run dev
```

### 3. Docker Compose (Local Dev vs. Production)

Configure environment variables (e.g., `POSTGRES_PASSWORD`, `SECRET_KEY`, and optional `NEXT_PUBLIC_API_URL=/api/v1`) in a root `.env` file before running Docker Compose:

- **Local Development Stack (Hot-Reload):**
```bash
docker compose up --build
```
- **Production Stack (Non-Root Multi-Stage Builds):**
  - **Backend (`backend/Dockerfile`):** Builder stage compiles Python dependency wheels; slim runtime stage executes as non-root `appuser` running `alembic upgrade head` followed by `uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2` with `/health` DB readiness monitoring.
  - **Frontend (`frontend/Dockerfile`):** 3-stage `node:20-alpine` pipeline (`deps` via `npm ci` -> `builder` via `npm run build` with `output: "standalone"` -> `runner` as non-root `nextjs` executing `node server.js`) proxying `/api/*` via `BACKEND_INTERNAL_URL=http://backend:8000`.
```bash
# Requires ENVIRONMENT=production and a 32+ char SECRET_KEY & POSTGRES_PASSWORD in .env
docker compose -f docker-compose.prod.yml up --build -d
```

### 4. Automated Backend Workflow Tests (`pytest`)
Run the async API integration suite covering `/health` database connectivity, single-active-appointment & booked-slot locking, 1-hour Cash Hold creation/confirmation/auto-expiry, and 5-hour advance cancellation with 80% refund accounting:
```bash
cd backend
pytest -v tests/test_core_workflows.py
```

### Local Service URLs
- **Frontend Application:** [http://localhost:3000](http://localhost:3000)
- **Waiting Room TV Queue Board:** [http://localhost:3000/queue/display](http://localhost:3000/queue/display)
- **Public E-Rx Verification:** [http://localhost:3000/verify-rx](http://localhost:3000/verify-rx)
- **Backend Swagger API Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **Backend ReDoc:** [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Backend Health Check:** [http://localhost:8000/health](http://localhost:8000/health)
