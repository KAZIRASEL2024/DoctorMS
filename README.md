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

## Architecture & Guardrails (Do Not Break)

> This section is the single source of truth for AI agents and developers. Read it before editing. Do not violate these guardrails.

### Stack & Workflow
- **Backend:** FastAPI (async SQLAlchemy 2.0 + Alembic + Pydantic v2).
- **Database:** PostgreSQL 16 (Redis 7 for caching/queues).
- **Frontend:** Next.js 14 (App Router, TypeScript, Tailwind).
- **Orchestration:** Docker Compose v2.
  - Dev: `docker compose up -d` (hot reload) or `docker compose up -d --build` after dependency/Dockerfile changes.
  - Prod: `docker compose -f docker-compose.prod.yml up -d --build`.

### Database & Migrations
- All schema changes go through **Alembic** (`backend/migrations/`). Never edit tables by hand; generate and commit migrations.
- PostgreSQL data persists via Docker **named volumes** (`pgdata_dev`, `backend_uploads_prod`).
- Circular foreign keys use `use_alter=True` so Postgres can create constraints after tables exist.
- Optional unique columns (e.g. `User.phone`) must normalize empty/whitespace to **`NULL`** (Postgres treats multiple `NULL`s as distinct, avoiding false unique collisions).

### Validation Rules
- **Phone numbers** must be exactly **11 digits starting with `01`** (`^01\d{9}$`) when provided; blank is normalized to `NULL`. Applies to both backend Pydantic schemas and frontend inline validation.
- Staff/doctor enrollment enforces `first_name`/`last_name` ≥ 2 chars, `EmailStr` email, `temporary_password` ≥ 8 chars, and (for `DOCTOR`) `consultation_fee` / `follow_up_fee` > 0.

### Patient Registration & Portal Credentials (`POST /api/v1/patients`)
- **First / Last Name:** required, ≥ 2 non-whitespace characters, cannot be purely numeric.
- **Date of Birth:** required and must not be in the future (`<= today`).
- **Phone Number:** required, exactly 11 digits starting with `01` (`^01\d{9}$`, e.g. `01712345678`); the form placeholder is `017XXXXXXXX` (empty initial value).
- **Email Address:** optional, but **required when a `temporary_password` is supplied** (so the patient can log in); when present it must be valid email syntax (`^[^\s@]+@[^\s@]+\.[^\s@]+$`). Empty email is normalized to `NULL` (never `""`) so unique indexes never collide.
- **Temporary Password:** optional; if provided it must be ≥ 8 characters. When an email + password are supplied the backend bcrypt-hashes the password and provisions/links a `User` with `system_role="PATIENT"`. If the password is blank but an email is given, a secure random fallback password is generated so registration never fails.
- **Conflicts:** duplicate phone/email within the clinic tenant returns a clean `409 Conflict`; schema validation failures return `422`. Both are rendered inline in the form banner (no silent failures).
- Validation is enforced on **both** the client (`frontend/src/app/dashboard/patients/new/page.tsx`) and server (`backend/app/schemas/patient.py` + `backend/app/api/v1/patients.py`).

### Doctor Commission & Referral (PC) Tracking — Step 2
- **Models** (`app/models/commission.py`, `app/models/doctor.py`, `app/models/billing.py`): `DoctorProfile` gains `lab_commission_percent` / `consultation_commission_percent`; new `ReferralDoctor` (external PC: name, degree, phone, clinic/hospital, default lab %); new `DoctorCommissionLedger` (`doctor_id`/`referral_doctor_id`, `invoice_id`, `patient_id`, `service_type` LAB_TEST/CONSULTATION/PROCEDURE, `gross_amount`, `net_bill_amount`, `commission_percent`, `commission_amount`, `status` ACCRUED/PAID/CANCELLED, `settled_at`, `settled_by`). `Invoice` gains `referred_by_doctor_id` / `referred_by_referral_doctor_id`. Migration: `d4e5f6a7b8c9_add_doctor_commission_referral.py`.
- **Calculation rule (explicit):** commission accrues **proportionally as payments are collected** — `commission_amount = net_bill_amount * percent / 100`, where `net_bill_amount = net_total * (paid / net_total)`. Accrual runs on invoice creation (if paid), `collect-due`, and `confirm-payment`. On cancel/refund the invoice's ledger entries are auto-set to `CANCELLED` (`commission_service.cancel_commission_for_invoice`).
- **API** (`app/api/v1/commissions.py`): `GET /api/v1/commissions/summary` (period today|month|custom + date_from/date_to + doctor filter) returns totals + per-doctor rows; `POST /api/v1/commissions/settle` marks accrued → PAID and returns a payout voucher; `GET/POST /api/v1/commissions/referral-doctors`; `GET /api/v1/commissions/ledger`.
 - **Frontend:** `/dashboard/accounts` shows a **Doctor Commission & PC** panel (period filters, KPI cards, per-doctor table with Settle + printable statement). Commission rates are editable in the doctor edit modal on `/dashboard/admin/staff`.

### Daily Cash Closing & Shift Handover (Cash Drawer Reconciliation) — Step 3
- **Model** (`backend/app/models/billing.py`): new immutable `cash_shift_closings` table (`staff_user_id`, `shift_name` MORNING/EVENING/NIGHT/FULL_DAY, `shift_start_at`/`shift_end_at`, `opening_cash_float`, system `expected_cash/bkash/card/bank` amounts, `total_refunds_deducted`, `declared_cash/bkash/card`, `variance_amount`, `status` SUBMITTED/VERIFIED/DISCREPANCY_FLAGGED, `verified_by`/`verified_at`). Migration: `e5f6a7b8c9d0_add_cash_shift_closing.py`.
- **Service** (`backend/app/services/shift_service.py`): `build_shift_preview` aggregates `PaymentTransaction` (by `received_by_id`/`payment_date`, scoped to staff or whole clinic for admins) into Cash/bKash/Card/Bank buckets and deducts cash refunds from `InvoiceCancellationLog`-backed `refund_amount`; `close_shift` saves the reconciliation + returns a printable handover summary (auto-flags `DISCREPANCY_FLAGGED` when |variance| ≥ ৳1); `list_closings` + `verify_closing` (admin sign-off).
- **API** (`backend/app/api/v1/billing.py`, `accounts_router` prefix `/accounts`): `GET /accounts/shift-preview`, `POST /accounts/shift-close`, `GET /accounts/shift-closings`, `POST /accounts/shift-closings/{id}/verify` (last is CLINIC_ADMIN/SUPER_ADMIN only).
- **Frontend:** `/dashboard/accounts` shows a **Shift Handover** panel (`frontend/src/components/billing/ShiftHandoverPanel.tsx`) — shift/date selector, system-calculated Cash/bKash/Card/Refunds/Net Expected cards, declared inputs with live Shortage(red)/Match(green) variance, "Submit Shift Closing & Print Summary", and a handover register with Verify button.

### Physician Profile & Credentials — Strict Validation
- **Frontend** (`frontend/src/app/doctor/profile/page.tsx`): inline validation on change/blur and on Save (submission blocked until fixed) with red messages below each field — First/Last Name (required, ≥2 non-whitespace chars, must contain letters, not purely numeric/symbols), Official Phone (`^01\d{9}$` → *"Official phone must be exactly 11 digits and start with 01 (e.g., 01712345678)"*), Clinical Specialization (≥2 chars), Medical License Number (≥4 chars, alphanumeric/hyphen e.g. `BMDC-A-12345`), Degrees & Qualifications (≥2 chars), Consultation Fee (> 0). Backend 409 (duplicate phone) / 422 (validation) rejections surface in a clean error banner.
- **Backend** (`backend/app/schemas/doctor.py`, `backend/app/api/v1/doctors.py`): shared Pydantic validators enforce the same rules on `DoctorProfileUpdate` and the new `DoctorSelfProfileUpdate`; `PUT /api/v1/doctors/me` self-service endpoint updates the doctor's identity + credentials, returns `422` on invalid input and `409` on duplicate phone, and writes an `AuditLog` entry.

### Commercial & Financial Module — Billing (Step 1)
- **Invoice model** (`backend/app/models/billing.py`) extended with: `subtotal_amount`, `discount_percent`, `discount_amount`, `discount_approved_by` (FK `users.id`), `discount_approval_status` (`NONE`/`PENDING_ADMIN`/`APPROVED`/`REJECTED`), `net_total_amount`, `paid_amount`, `due_amount`, plus cancellation/refund fields (`cancelled_by`, `cancelled_at`, `cancel_reason`, `refund_amount`, `refund_method`, `refunded_by`, `refunded_at`). New `InvoiceStatus` values: `UNPAID`, `PARTIAL`, `PENDING_DISCOUNT_APPROVAL`, `CANCELLED` (existing values kept). New immutable `invoice_cancellation_logs` table. Migration: `c3d4e5f6a7b8_add_partial_due_discount_refund.py` (circular FKs use `use_alter`).
- **Partial / due collection:** `POST /api/v1/billing/invoices/{invoice_id}/collect-due` body `{ amount, payment_method (CASH|BKASH|CARD|BANK), transaction_ref, notes }` validates `0 < amount <= due_amount`, records a `PaymentTransaction`, updates `paid_amount`/`due_amount`/status, and returns `{ invoice, receipt }`.
- **Discount approval (10% receptionist cap):** creating an invoice with `discount_percent > 10` by a non-admin sets `discount_approval_status=PENDING_ADMIN` and status `PENDING_DISCOUNT_APPROVAL`. `POST /api/v1/billing/invoices/{invoice_id}/approve-discount` body `{ approve, notes }` (CLINIC_ADMIN / SUPER_ADMIN only) approves/rejects.
- **Cancel / refund audit:** `POST /api/v1/billing/invoices/{invoice_id}/cancel-refund` requires `reason` (optional `refund_amount`, `refund_method`), sets status `CANCELLED`/`REFUNDED`, writes an immutable `InvoiceCancellationLog` + `AuditLog` entry (user, timestamp, IP, reason). `GET /api/v1/billing/cancellation-logs` lists them.
- **Frontend:** `/dashboard/billing` has live Subtotal/Discount(%)/Net Payable/Initial Paid/Remaining Due calc with a "Requires Admin Approval" warning for >10%, a **Due** filter, a **Collect Due & Print Receipt** modal, a **Cancel / Refund** modal (mandatory reason), and a **Cancellation & Refund Log** tab.

### Homepage Unified Search & Quick-Action Hub
- **Standard Unified Container Grid & Top Navy Bar (`PublicNavbar` & `frontend/src/app/page.tsx`):** Enforces `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full` identically across the top deep-navy emergency bar (`bg-[#0A3161]`, `24/7 Emergency ICU Hotline` on the left, address & `info@mirhealth.com` on the right), the white `PublicNavbar` (**Mir Health** brand block on the left, `Home`, `About Us`, `Doctors`, `Departments`, `Lab Facilities`, `Nurse` centered, and a deep-navy `#0A3161` `Contact` button on the right), the hero Search & Quick-Action dock, the Facilities & Specialties Showcase, the Doctor Consultation Directory (`#specialties`), Lab Facilities (`#features`), and Footer.
- **Footer Testing Sign-In Link:** The bottom bar of public footers (`frontend/src/app/page.tsx`, `specialties/page.tsx`, `lab-facilities/page.tsx`, `nurses/page.tsx`) includes a compact `Staff / Admin Sign In` link to `/login` (marked `{/* Temporary testing login link */}`).
- **Bright Hero Slider with Two-Tier Bottom Dock (`frontend/src/app/page.tsx` & `frontend/src/components/home/UnifiedSearchGateway.tsx`):** The hero banner (`min-h-[480px] sm:h-[540px]`, `relative z-20`, strictly below `PublicNavbar`'s `z-[100]`) runs a 4-slide cross-fade medical background carousel (`opacity` transition every `5000ms` — starting with `/images/medical-team.jpg`, merging `settings.hero_image_url` if uploaded in clinic CMS settings, plus Diagnostic Lab, Specialist Consultation, and Patient Care scenes) with only a light bottom gradient (`bg-gradient-to-t from-slate-950/60 via-transparent to-transparent`), subtle upper-edge chevrons, and bottom pagination dots so the upper photography stays bright and unobstructed. Near the bottom (`sm:absolute sm:inset-x-0 sm:bottom-5`), a two-tier dock anchors:
  1. **Top Tier (Compact Unified Search Bar):** `max-w-3xl mx-auto bg-white/95 backdrop-blur-md rounded-xl shadow-lg border border-white/80 p-1.5` with `"Search doctor, specialty, symptom, or lab test..."`, `-- Select Option --` (`All`, `Doctor`, `Department`, `Diagnostic / Lab Test`), `#0A3161` `Search` button, compact **Popular** quick-filter chips, symptom-to-department smart mapping, and live instant search dropdown.
  2. **Bottom Tier (4 Evercare-Style Quick-Action Cards):** `mt-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5` of crisp white cards with uppercase `#0A3161` titles, subtitles, and right-aligned circular `#0A3161` icon badges (`w-11 h-11 rounded-full`) — **Book Appointment** (smooth-scrolls to `#specialties`), **Home Sample Collection** (`/sample-collection`), **Online Lab Report** (`/login` or `/patient/lab-reports` / `/dashboard/lab-reports` when signed in), and **Live Queue TV** (`/queue/display`).
- **Action Search Button Behavior:** Submitting with `Doctor` or default (`""`/`All`) syncs the query & matched/symptom-mapped specialty into `DoctorDirectory` (`frontend/src/components/doctors/doctor-directory.tsx`, which also supports `?q=` / `?specialty=` on `/specialties`) and smoothly scrolls to `#specialties`; `Department` navigates to `/departments`; `Diagnostic / Lab Test` navigates to `/lab-facilities`.
- **"Why Choose Mir Health" Introduction Section (`frontend/src/app/page.tsx`):** Centered editorial section (`bg-white py-14 sm:py-16 border-b border-slate-100`, `max-w-4xl mx-auto px-4 sm:px-6 text-center`) positioned directly below the hero slider and above `FacilitiesAndSpecialtiesShowcase`, featuring the `#0A3161` heading, multidisciplinary care overview, and a 4-item trust highlight bar (`130+ Senior Specialists`, `24+ Clinical Departments`, `24/7 Emergency & ICU`, `ISO-Standard Automated Lab`).

### Homepage Facilities & Specialties Showcase
- **Component & Placement:** `frontend/src/components/home/FacilitiesAndSpecialtiesShowcase.tsx` is rendered in `frontend/src/app/page.tsx` inside the unified `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full` container, directly between the **"Why Choose Mir Health"** clinical trust section and the **Specialized Care & Doctor Chambers** directory (`#specialties` / `#doctor-directory`).
- **Comprehensive Healthcare & Diagnostic Facilities Grid:** 4-column responsive service cards (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`) with hover lift, teal/blue medical icons, and `"Explore ->"` triggers:
  1. **Specialist Doctors & OPD** (smooth-scrolls to `#doctor-directory` / `#specialties`)
  2. **Advanced Pathology & Lab** (`/lab-facilities`)
  3. **Home Sample Collection** (`/sample-collection`)
  4. **Dedicated Nursing Care** (`/nurses`)
  5. **24/7 Emergency & ICU** (`/departments/accident-emergency`)
  6. **Health Checkup Packages** (`/lab-facilities`)
  7. **Online Digital Reports** (`/login`)
  8. **Clinical Departments Directory** (`/departments`)
- **Centers of Excellence & Clinical Specialties Grid:** 12 core department cards (`Cardiology`, `Medicine`, `Gynaecology & Obstetrics`, `Orthopaedics`, `Pediatrics`, `Neurology`, `Gastroenterology`, `Dermatology`, `ENT`, `Urology`, `Diabetes & Endocrinology`, `Physical Medicine`) plus a full-width **"View All 24+ Departments"** card (`/departments`). Each card displays a dedicated medical icon, department name, live specialist doctor count (mapped from `/public/departments` with `/doctors` fallback), and links directly to `/departments/[slug]`.

### Home Sample Collection Booking
- **Sample Collection Access:** Accessible directly from the homepage **Home Sample Collection** Quick-Service card and **Home Sample** quick-filter chip, linking to `/sample-collection`. The `Mir Health` navbar title and tagline fit cleanly without overlapping adjacent nav links.
- **Model** (`backend/app/models/sample.py`): `home_sample_requests` (`request_code` unique e.g. `HSC-2026-0001`, `clinic_id`, `patient_name`, `mobile`, `address`, `city`, `branch`, `pickup_date`, `pickup_time`, `requested_tests`, `selected_tests` JSON `[{test_id,name,price}]`, `home_collection_fee`, `estimated_total`, `assigned_to`, `notes`, `status` PENDING/CONFIRMED/ASSIGNED/COLLECTED/COMPLETED/CANCELLED, `whatsapp_sent_at`, timestamps). Idempotent migrations: `a7b8c9d0e1f2_add_home_sample_requests.py` (enum via `DO $$ ... duplicate_object` + `create_type=False`) and `b8c9d0e1f2a3_add_home_sample_pricing.py` (adds pricing/assignment/whatsapp columns + `CONFIRMED`/`COMPLETED` enum values via `ALTER TYPE ... ADD VALUE IF NOT EXISTS`).
- **API** (`backend/app/api/v1/sample.py`): `POST /api/v1/public/sample-collection` (no login; strict validation — name ≥2, mobile `^01\d{9}$`, non-empty address/city/branch/pickup_date/pickup_time, optional `selected_tests` list; server computes `home_collection_fee` (৳200) + `estimated_total` — returns `request_code` + total); `GET /api/v1/lab/sample-collections` (filter by `status`) + `PATCH /api/v1/lab/sample-collections/{id}` (update `status`, `assigned_to`, `selected_tests` prices, `notes`; auto-sets `whatsapp_sent_at` on CONFIRMED) for LAB_ASSISTANT/CLINIC_ADMIN/RECEPTIONIST/SUPER_ADMIN. Active tests come from the existing public `GET /api/v1/public/lab-tests` (`id`/`test_name`/`test_code`/`price_bdt`).
- **Public page:** `frontend/src/app/sample-collection/page.tsx` — `PublicNavbar` + dark-teal hero (crisp white `h1`), Bangla/English notice, and a structured form with a **Multi-Select Lab Test / Sample Picker** (searchable checklist from `/public/lab-tests`, selected chips, optional custom test names) and a **live itemized Sample-Wise Price Breakdown** (per-test ৳ + Home Collection Charge ৳200 + Estimated Total BDT) before submit; confirmation card shows the `Request Reference ID` + pickup summary + estimated total + hotline.
- **Staff portals:** reusable `frontend/src/components/lab/HomeSampleCollectionsPanel.tsx` mounted in both the **Reception** portal (`/dashboard/reception`) and **Admin** Command Center (`/dashboard/admin`) with a live pending badge. Each row supports inline **Edit Tests / Assign** (add/edit sample-wise prices, assign collector/phlebotomist, set status PENDING→CONFIRMED→COLLECTED→COMPLETED), a green **Confirm & Send WhatsApp** button (marks CONFIRMED + opens `https://wa.me/88{mobile}?text=...` with an itemized Bangla/English price breakdown) and a **Copy Message** fallback.

### Public Contact, Complaint & Suggestion Portal
- **Model** (`backend/app/models/contact.py`): `contact_inquiries` table (`ticket_code` unique e.g. `TKT-2026-0001`, `clinic_id`, `category` GENERAL_INQUIRY/SUGGESTION/COMPLAINT/BILLING_SUPPORT, `full_name`, `phone`, `email`, `department_name`, `subject`, `message`, `status` NEW/IN_REVIEW/RESOLVED, `admin_notes`, timestamps). Idempotent migration: `f6a7b8c9d0e1_add_contact_inquiries.py` (enums via `DO $$ ... duplicate_object` + `create_type=False`).
- **API** (`backend/app/api/v1/contact.py`): `POST /api/v1/public/contact` (no login; strict validation — name ≥2, phone `^01\d{9}$`, valid category, subject ≥3, message ≥10 — returns `ticket_code`); `GET /api/v1/admin/contact-inquiries` (filter by `category`/`status`) and `PATCH /api/v1/admin/contact-inquiries/{id}` (update status / add `admin_notes`) for CLINIC_ADMIN/SUPER_ADMIN.
- **Public page:** `frontend/src/app/contact/page.tsx` — dark-teal hero, left live clinic contact cards (hotline, appointment desk, email, address, visiting hours), right tabbed categorized form (General Inquiry / Suggestion / Complaint / Billing Support) with inline validation and a confirmation card showing the `Ticket Reference ID`. `Contact` in `PublicNavbar` links to `/contact`.
- **Admin inbox:** `frontend/src/app/dashboard/admin/inquiries/page.tsx` (+ sidebar "Inquiries & Complaints") — KPI pills, category/status filters, search, and Mark In Review / Mark Resolved actions.

### About Us Dropdown & Portal
- **Navbar dropdown:** `frontend/src/components/layout/public-navbar.tsx` shows a single-line **About Us** item (with chevron) that opens a hover dropdown (smooth hover-bridge + tap/click support) with four links: **MD's Message** (`/about#md-message`), **Mission, Vision & Values** (`/about#mission-vision`), **Management Team** (`/about#management-team`), and **Career** (`/about#career`).
- **Page:** `frontend/src/app/about/page.tsx` renders `PublicNavbar` + a dark-teal hero banner with `Home | About Us` breadcrumb, and pulls live clinic branding (name, logo, tagline, hotline, address, email) from the public settings API. Sections: **Mission, Vision & Values** (logo card + Vision/Mission/Values `Trust | Innovation | Quality` + leadership quote), **MD's Message**, **Management Team** (Medical Director, Head of Diagnostics & Pathology, COO, Nursing Superintendent), and **Career** (openings with department/shift + "Apply via Email" `mailto:` CTA). Fully responsive with dark/light theme support.

### Public Departments Mega-Menu & Detail Pages
- **Endpoint:** `GET /api/v1/public/departments` (unauthenticated, optional `?clinic_id=`) returns a unified, alphabetically sorted department catalog combining a comprehensive standard hospital catalog (Accident & Emergency, Anaesthesiology, Cardiology, Dental, Dermatology, Diabetes & Endocrinology, ENT, Gastroenterology, General Surgery, Gynaecology & Obstetrics, Hematology, ICU & Critical Care, Medicine, Nephrology, Neurology, Oncology, Ophthalmology, Orthopaedics, Pediatrics, Physical Medicine, Psychiatry, Pulmonology, Radiology & Imaging, Urology) **plus** live specialties/departments from `doctor_profiles` & `clinic_staff`. Each entry has `name`, `slug`, `doctor_count`, and matching active doctors (`id`, `full_name`, `degrees`, `specialization`, `avatar_url`, `room_number`, `visiting_days`, `visiting_hours`, `consultation_fee`, `follow_up_fee`).
- **Mega-menu & Light-Surface Dropdowns:** `frontend/src/components/layout/public-navbar.tsx` shows a generous `shrink-0` brand block on the far left (`<Link href="/">` with live clinic logo + **Mir Health** title + tagline) followed by `Home · About Us · Doctors · Departments (hover) · Lab Facilities · Nurse · Contact` (all `whitespace-nowrap shrink-0`, single-line on desktop with `gap-1 lg:gap-2` inside `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full`). Both the **About Us** dropdown and the **Departments** 4-column mega-menu (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`, `p-5`, `gap-2`, `shadow-[0_20px_50px_rgba(15,23,42,0.14)]`) enforce a crisp pure-white `#ffffff` surface (`bg-white text-slate-900` + `style={{ backgroundColor: "#ffffff" }}`, with no OS dark-mode panel overrides). Each department item renders as a hospital service card with a tinted teal icon badge (`bg-teal-50 text-teal-600`, filling teal on hover), department title, doctor count, and link to `/departments/[slug]`. **Nurse** → `/nurses` (home-care nursing).
- **Specialties filter:** `frontend/src/app/specialties/page.tsx` uses `DoctorDirectory`, which now shows a compact **Specialty / Department `<select>`** (`All Specialties (N)`, `Cardiology (7)`, …) beside the search input (`flex-col sm:flex-row`) instead of the old multi-row pill grid. The redundant `← Home` back button was removed so the **Mir Health** brand name renders in full.
- **Detail pages:** `frontend/src/app/departments/page.tsx` (index grid) and `frontend/src/app/departments/[slug]/page.tsx` render the themed banner + breadcrumb, a **left department sidebar** (`lg:col-span-3`, active highlighted in the brand primary color) and a **doctors grid** (`lg:col-span-9`) with portrait, degrees, chamber/room, visiting schedule, fees in `৳ BDT`, and a **Book Appointment** button (`/dashboard/appointments/book?doctor_id=...`). Empty departments show a friendly hotline + "View All Doctors" state.

### Seeded Demo Specialist Doctors (Idempotent)
- `seed_department_doctors(session)` in `backend/app/db/seed.py` guarantees **every** clinical department returned by `GET /api/v1/public/departments` (all 24 standard departments + any custom live department) has **at least 5 active, bookable specialist doctors**. It first seeds 12 named flagship specialists, then programmatically tops up each department to 5 (5–6 doctors per department, ~120+ total). Generation is fully idempotent — existing users/doctors are never modified or deleted, and each doctor is matched by unique `email` (`dr.<slug>.<index>@mirhealth.com`) with unique `017XXXXXXXX` phones and `BMDC-A-#####` licenses checked against the DB first. All generated doctors use `system_role=STAFF` + `ClinicRole.DOCTOR`, `is_active=True`, `is_available_for_booking=True`, varied Bangladeshi names, department-appropriate degrees, chamber rooms (Room 201–615), varied visiting schedules, BDT fees (৳800–2000 / follow-up ৳400–1000), and `lab_commission_percent`/`consultation_commission_percent` of 10–20%. Default password: `Doctor@123` (flagship 12 use `DoctorPass123!`). Runs automatically at startup and via `python -m app.db.seed`; restarts are fast once seeded.
- **Flagship 12** (one per core department):

| Department | Demo Doctor | Email | Phone | Fee (৳) / Follow-up (৳) |
|---|---|---|---|---|
| Medicine | Dr. Ayesha Rahman | `dr.rahman.med@mirhealth.com` | 01711223344 | 800 / 400 |
| Cardiology | Dr. Imran Karim | `dr.karim.cardio@mirhealth.com` | 01722334455 | 1200 / 600 |
| Gynaecology & Obstetrics | Dr. Nusrat Sultana | `dr.sultana.gynae@mirhealth.com` | 01733445566 | 1000 / 500 |
| Orthopaedics | Dr. Tanvir Hoque | `dr.hoque.ortho@mirhealth.com` | 01744556677 | 1000 / 500 |
| Pediatrics | Dr. Farhana Islam | `dr.islam.pedia@mirhealth.com` | 01755667788 | 900 / 450 |
| Neurology | Dr. Kamal Mahmud | `dr.mahmud.neuro@mirhealth.com` | 01766778899 | 1100 / 550 |
| Dermatology | Dr. Sadia Chowdhury | `dr.chowdhury.derm@mirhealth.com` | 01777889900 | 900 / 450 |
| ENT | Dr. Rezaul Bashar | `dr.bashar.ent@mirhealth.com` | 01788990011 | 800 / 400 |
| Gastroenterology | Dr. Mizanur Alam | `dr.alam.gastro@mirhealth.com` | 01799001122 | 1000 / 500 |
| Dental | Dr. Nadia Hossain | `dr.hossain.dental@mirhealth.com` | 01811223399 | 700 / 300 |
| Ophthalmology | Dr. Shahriar Quddus | `dr.quddus.eye@mirhealth.com` | 01822334400 | 800 / 400 |
| Radiology & Imaging | Dr. Mehedi Hasan | `dr.hasan.radiology@mirhealth.com` | 01833445511 | 900 / 450 |

### Hospital Assistant Chatbot (Public Homepage)
- **Endpoint:** `POST /api/v1/public/chatbot` (unauthenticated) accepts `{ "message": "..." }` and returns a structured answer `{ intent, text, doctors?, tests?, units?, clinic?, suggestions? }` grounded in **live PostgreSQL data**.
- **Context endpoint:** `GET /api/v1/public/assistant-context` returns the full live context (clinic info, active bookable doctors + fees, active lab tests, hospital units, general services).
- **Service:** `backend/app/services/chatbot_service.py` performs deterministic intent & keyword matching with English + Banglish/Bengali keywords (`doctor`, `cardiologist`, `fee`/`koto`, `test`/`cbc`/`lab`, `facility`/`bed`/`cabin`, `hotline`/`address`/`timing`). Data sources: `clinics`, `doctor_profiles` + `users`, `lab_tests`, `hospital_units`.
- **Frontend widget:** `frontend/src/components/HospitalChatbotWidget.tsx` is mounted globally in the root layout (`frontend/src/app/layout.tsx`), so it appears on **all routes** (public pages, login, patient portal, and admin/staff dashboard) at `position: fixed; z-index: 9999`. It defaults to the bottom-right corner, is **freely draggable** by both the launcher button and the chat header (pointer events, clamped to the viewport, click-vs-drag threshold > 4px), persists its position in `localStorage` (with a reset button), and keeps chat history in `sessionStorage` across navigation. Uses the clinic's live `primary_color` theme, supports light/dark themes, quick-action chips, and rich doctor cards (with a "Book Appointment" deep link) and lab-test lists.

### Patient Profile Photos (Avatars)
- `patients.avatar_url` (nullable `String(1000)`) stores a relative `/uploads/avatars/<filename>` URL — **never raw Base64**.
- `GET /api/v1/patients` and `GET /api/v1/patients/{id}` return `avatar_url` (falling back to the linked `User.avatar_url` when the patient column is null). Accepted on patient create/update.
- Upload photos via `POST /api/v1/patients/avatar` (`multipart/form-data`, field `file`, PNG/JPG/WEBP) which writes to `/app/uploads/avatars/` as non-root `appuser` and returns `{ "avatar_url": "/uploads/avatars/<filename>" }`. The registration form uploads first, then attaches the returned URL.
- The patients table and detail header render a 40x40 (list) / large (detail) circular avatar with an initials fallback.

### File Uploads & Non-Root Security
- Containers run as **non-root `appuser`** (uid 1001).
- All uploaded images/logos are stored **on disk** under `backend/uploads/` (e.g. `backend/uploads/logos/<file>`) and served statically via `/uploads/...`.
- **Never store raw Base64 in the database.** Persist a clean relative URL (`/uploads/logos/<filename>`) in PostgreSQL (`Clinic.logo_url`, `WebsiteSettings.logo_url`).
- The dev compose mounts `./backend/uploads:/app/uploads` so uploads survive container restarts; prod uses the `backend_uploads_prod` volume.

### AI Editing Scope Rule
- Keep edits **strictly scoped** to the files explicitly requested.
- Do **not** alter existing Docker, CORS, or Alembic configurations unless explicitly instructed.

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

---

## 8. Security Hardening & Production Checklist

### Redis-backed public read caching
Heavy public read endpoints are cached in Redis (`backend/app/core/redis.py` via `redis.asyncio`, `backend/app/api/v1/public.py`) with short TTLs and automatic invalidation on admin mutations:

| Endpoint | TTL | Invalidated when |
|---|---|---|
| `GET /api/v1/public/departments` | 120s | doctor created/updated |
| `GET /api/v1/public/lab-tests` | 120s | lab test created/updated/deleted |
| `GET /api/v1/doctors` (public) | 120s | doctor created/updated |
| `GET /api/v1/settings/public` & `/cms` | 300s | clinic settings/logo updated |

Redis is optional: if it is temporarily unreachable, every cache/blocklist operation degrades to a safe no-op so the application keeps running.

**Cache correctness fixes:**
- Pydantic ORM models are serialized via `.model_dump(mode="json")` before being stored in Redis (`backend/app/core/redis.py:_to_jsonable`), so cached responses deserialize back to plain JSON objects instead of Python `repr()` strings.
- Empty (`[]` / `{}`) responses are never cached (`cache_set_json_nonempty`), preventing a cold startup from poisoning Redis with empty results.
- On backend startup, all stale `public:*` cache keys are flushed (`flush_all_public_cache` in `app/main.py` lifespan) so poisoned entries from prior deployments are cleared immediately.

### JWT authentication hardening
- **Access tokens** now live **60 minutes** (previously 7 days). Short-lived access tokens are rotated through the refresh endpoint.
- **Refresh-token rotation:** every `POST /api/v1/auth/refresh` revokes the old refresh token and issues a new access + refresh token pair, so a captured refresh token becomes single-use.
- **Redis-backed JTI blocklist:** `POST /api/v1/auth/logout` revokes both the access and refresh tokens by storing their `jti` in Redis for their remaining lifetime. Revoked tokens are rejected on `/auth/me` and `/auth/refresh`.
- **Query-parameter auth removed:** tokens are accepted **only** via the `Authorization: Bearer` header (`backend/app/core/deps.py`, `frontend/src/lib/api-client.ts`). The `?token=` query string is no longer supported, preventing leakage into server access logs, browser history, and Referer headers.
- **Frontend silent refresh:** `api-client.ts` attempts a silent refresh using the refresh token on a `401` before clearing the session and redirecting to `/login`. Logout (`frontend/src/lib/auth-context.tsx`) revokes tokens server-side before clearing localStorage.
- **Password policy:** minimum registration password length raised from 6 to **8** (8–128 chars, requiring ≥1 letter, ≥1 digit, ≥1 special character), with a single shared validator across `/register` and `/patient-register` (`backend/app/schemas/auth.py`).

### Role-Based Access Control (RBAC) hardening
- Sensitive billing read endpoints now carry explicit `require_roles(...)` guards:
  - `GET /api/v1/billing/invoices` (`list_invoices`): staff only (`SUPER_ADMIN`, `CLINIC_ADMIN`, `ACCOUNTANT`, `RECEPTIONIST`, `DOCTOR`). Patients use `GET /api/v1/billing/invoices/my` for their own bills.
  - `GET /api/v1/billing/invoices/{id}` (`get_invoice`): staff may view any clinic invoice; patients may view **only their own invoices**.
- CORS `allow_headers` tightened from wildcard `["*"]` to an explicit list: `["Authorization", "Content-Type", "X-Clinic-ID", "Accept"]` (`backend/app/main.py`).

### Environment & secrets
- `SECRET_KEY` must be a non-default value of ≥32 characters when `ENVIRONMENT=production` (enforced in `backend/app/core/config.py`).
- Never commit `.env`. Keep `SECRET_KEY`, `POSTGRES_PASSWORD`, `SSLCZ_STORE_PASS`, etc. out of version control (`.gitignore` already excludes `.env`).

### Frontend maintainability & type safety
- **Appointment booking page split into modular sub-components** (`frontend/src/components/appointments/booking/`):
  - `PatientSelectorStep.tsx` — patient search/dropdown, walk-in registration, preloaded patient handling.
  - `DoctorSlotSelectorStep.tsx` — doctor directory with search/specialty filter, date picker, visit type, live slot grid.
  - `BookingConfirmationSummary.tsx` — chief complaint, internal notes, prepaid checkout, submit + sandbox payment.
- `frontend/src/app/dashboard/appointments/book/page.tsx` reduced from ~1,750 lines to a thin orchestrator that owns all queries, derived state, validation, and submit logic.
- **Strict TypeScript interfaces** replace all `useQuery<any>` calls (`DoctorProfile[]`, `Patient[]`, `AvailableSlotsResponse`, `BookedSlotsResponse`, `Appointment[]`). Added `consultation_fee_bdt` to `DoctorProfile` and `BookedSlotsResponse` to `frontend/src/types/index.ts`.
- `npx tsc --noEmit` passes with **zero errors**.

### Timezone Consistency (Asia/Dhaka +06:00)
All appointment timestamps now preserve the explicit `+06:00` (Asia/Dhaka) offset end-to-end, eliminating the 6-hour shift where `10:00 AM` was displaying as `04:00` across portals:

- **Frontend (`book/page.tsx`):** `convertSlotToIso()` now appends `+06:00` to ISO strings instead of sending naive timestamps that PostgreSQL `TIMESTAMPTZ` would reinterpret as UTC.
- **Backend (`slot_engine.py`):** Slot generation uses `DHAKA_TZ = timezone(timedelta(hours=6))` instead of `timezone.utc` for day boundaries and slot start/end times, so overlap checks and displayed slot labels match the clinic's local time.
- **Doctor Portal (`doctor/page.tsx`):** `formatBookedSlot()`, `getLockBadgeText()`, and `getAppointmentDateTime()` now parse ISO components directly and render with `timeZone: "Asia/Dhaka"` instead of `new Date().toLocaleTimeString()` (which shifted UTC→local). Reschedule submits `+06:00` offset ISO instead of `.toISOString()` UTC conversion.

### Instant Booking Drawer (Doctor Selection UX)
Clicking any doctor card in the booking directory now immediately opens a slide-over **Booking Drawer** overlay instead of requiring the user to scroll past 100+ doctors:

- **`BookingDrawer.tsx`** (`frontend/src/components/appointments/booking/`) — right-side slide-over drawer containing:
  1. Doctor header (photo, name, specialty, chamber room, consultation fee)
  2. Patient selection dropdown (staff/reception) or auto-filled profile (patients)
  3. Date picker + available time slot grid with real-time booked-slot blocking
  4. Visit type (New Consultation / Follow-up) & chief complaint
  5. Payment method & instant confirm button (`Proceed to Pay ৳...`)
- **`DoctorSlotSelectorStep.tsx`** — simplified to doctor grid only; clicking a doctor opens the drawer.
- **`book/page.tsx`** — thin orchestrator that owns all queries and submit logic; renders the drawer as an overlay when a doctor is selected (also honors `?doctorId=` query param on arrival).
- Entire booking flow completes inside the drawer without scrolling past the doctor grid.

### Evercare-Style Split Specialities Showcase (Mir Health Homepage)

The **"Centers of Excellence & Clinical Specialties"** section on the Mir Health homepage (`frontend/src/app/page.tsx`) was redesigned into an Evercare Hospital-style split layout (`frontend/src/components/home/FacilitiesAndSpecialtiesShowcase.tsx`):

- **Two-Column Split (`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full`):**
  - **Left Column (`lg:col-span-4`):** Warm doctor-patient consultation portrait photo filling the full height of the 3-row grid (`w-full h-full min-h-[480px] object-cover rounded-2xl shadow-md`).
  - **Right Column (`lg:col-span-8 flex flex-col justify-between`):** `Our Specialities` heading (`text-3xl font-bold text-slate-900 mb-5`), followed by a compact icon tile grid and bottom controls row.

- **4-Column × 3-Row Icon Tile Grid (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4`):**
  - 24 clinical departments (Cardiology, Internal Medicine, Gynaecology & Obstetrics, Orthopaedics, Pediatrics, Neurology, Gastroenterology, Dermatology, ENT, Urology, Diabetes & Endocrinology, Physical Medicine, Psychiatry, Ophthalmology, Pulmonology, Nephrology, Rheumatology, Oncology, General Surgery, Critical Care, Radiology & Imaging, Pathology, Anaesthesiology, Dentistry)
  - 12 tiles per page with circular `←` / `→` pagination arrows (`w-10 h-10`) on the bottom-left
  - Each tile matches exact Evercare proportions (`flex h-[150px] w-full flex-col items-center justify-center space-y-4 rounded-xl border border-slate-200/80 px-3 py-4 text-center transition-all duration-200 group`):
    - Default surface: `bg-[#F7FAFF] text-slate-800` with a bold `w-9 h-9` (`36px`) medical icon in deep navy/teal (`text-[#0A3161]`)
    - Hover state: `hover:bg-[#0A3161] hover:border-[#0A3161] hover:shadow-lg` where both the icon (`group-hover:text-white`) and department title (`text-sm font-semibold leading-snug group-hover:text-white`) flip to crisp white
    - Links directly to `/departments/[slug]`

- **Bottom Controls Row:**
  - Bottom-left: working circular pagination arrows (`←` `→`, `w-10 h-10`) to page through all 24+ departments
  - Bottom-right: solid `View All Specialities` button (`bg-[#0A3161] hover:bg-teal-800 text-white px-6 py-2.5 rounded-lg font-medium`) linking to `/departments`

- **Part 1 (Facilities):** `"Comprehensive Healthcare & Diagnostic Facilities"` section kept clean and compact above the specialties showcase, with 8 facility cards (Specialist Doctors & OPD, Advanced Pathology & Lab, Home Sample Collection, Dedicated Nursing Care, 24/7 Emergency & ICU, Health Checkup Packages, Online Digital Reports, Clinical Departments Directory).

- **"Specialized Care & Doctor Chambers" directory** remains right below the showcase section (`frontend/src/app/page.tsx`).

### Appointment Booking Validation Rules


#### Block Past Time Slot Booking
Appointments cannot be booked for dates or times in the past (Asia/Dhaka `+06:00`):

- **Backend (`slot_engine.py`):** When generating available slots for today's date, any slot whose `start_time <= now(Asia/Dhaka)` is marked `is_available: false` with `is_past: true` and `reason: "PAST"`, so it never appears as bookable.
- **Backend (`appointment_service.py`):** `POST /api/v1/appointments` and `POST /api/v1/appointments/admin-book` strictly reject requests where `start_time <= datetime.now(DHAKA_TZ)` with `HTTP 400` (`"Cannot book an appointment for a past date or time."`).
- **Frontend (`BookingDrawer.tsx`):** The date picker enforces `min={dhakaToday}` (today's Asia/Dhaka date). On today's date, any time slot whose time has already passed is disabled with a subtle `"Passed"` badge and cannot be selected.
- **Frontend (`book/page.tsx`):** Computes today's Dhaka date and passes it as `minDate` to the drawer; backend validation errors (`409`/`400`) are displayed inside the drawer as an alert banner.

#### Prevent Same-Patient Concurrent / Double-Booking Across Doctors
A patient cannot have overlapping active appointments with different doctors:

- **Backend (`appointment_service.py`):** Before creating an appointment, queries active appointments (`status NOT IN ('CANCELLED', 'NO_SHOW')`) for the same `patient_id` and `clinic_id` that overlap the requested `[start_time, end_time)` window. Raises `HTTP 409` (`"You already have an active appointment scheduled at this time slot with another doctor."`) on overlap.
- **Backend (`appointment.py`):** PostgreSQL `ExcludeConstraint` `prevent_patient_concurrent_appointment_overlap` on `(clinic_id, patient_id, tstzrange(start_time, end_time))` using `btree_gist`, enforced at the database level so concurrent requests cannot bypass the application check.
- **Backend (`migrations/versions/f7a8b9c0d1e2_add_patient_concurrent_booking_constraint.py`):** Idempotent Alembic migration that creates `btree_gist` extension (if missing) and adds the exclusion constraint.
- **Frontend (`BookingDrawer.tsx`):** Backend `409 Conflict` / `400 Bad Request` validation messages are displayed inside the drawer as a rose-tinted alert banner with the error detail.

#### Database Migration
Run `alembic upgrade head` (automatically executed on backend container startup via `docker compose`) to apply the patient concurrent booking exclusion constraint migration.


