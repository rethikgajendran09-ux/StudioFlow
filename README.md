# StudioFlow — Music Classes Management System

A full-stack MERN application built for managing a multi-room music studio with role-based portals for **Admins**, **Teachers**, and **Students**, real-time scheduling conflict protection, and monthly attendance tracking.

> Prepared for the **Frigga Cloud Software Developer Intern** assessment.

---

## Core Features

### Role-Based Portals & Security
- **Three separate portals:** Admin (`/admin`), Teacher (`/teacher`), and Student (`/student`).
- **Authentication:** `bcryptjs` password hashing (cost `12`), short-lived JWT access tokens (`15m`) + rotating SHA-256-hashed refresh tokens (`7d`) stored in `HttpOnly`, `SameSite` cookies.
- **Authorization & privacy:** Strict backend role guards (`authorize`) and resource ownership scoping. Teachers see only their own batches (minimal student names); students see only their own classes and attendance (never co-students' private details).

### Master Data Management (Admin)
- **Instruments:** Add, edit, activate/deactivate, search, and safely delete (deletion blocked with `409 INSTRUMENT_IN_USE` when assigned to teachers or referenced by classes/enrollments).
- **Teachers:** Add, edit, activate/deactivate, assign one or more instruments, manage working days and non-overlapping evening availability slots (`3:00 PM – 9:00 PM IST`).
- **Students:** Add, edit, activate/deactivate, store contact and optional parent/guardian details, and manage weekly availability preferences.
- **Rooms:** Add, edit, activate/deactivate independent music rooms enforcing capacity `1–2` students and evening operating hours (`3:00 PM – 9:00 PM IST`).

### Scheduling & Batch Allocation
- Studio hours: **3:00 PM – 9:00 PM (`Asia/Kolkata`)**, exact **1-hour** classes on 30-minute start boundaries.
- Enforces **max 2 students/batch**, **max 2 batches/teacher/working day** (`4` students/day), active-entity checks, teacher–instrument matching, room capacity/instrument compatibility, and teacher & student availability windows.
- Prevents room, teacher, and student double-bookings (including partial 30-minute overlaps) using **MongoDB replica-set ACID transactions** plus a unique-indexed **`SlotLock`** collection.
- Admin **Daily Room Grid**, **Weekly Calendar**, and **Batch List** views with create, edit, filter, and record-preserving cancellation.

### Attendance & Class Tracking
- Teachers mark or update **Present / Absent / Late** per student inside their own batches (with notes); cancelled batches and future classes (IST) are blocked from marking.
- Unique compound index `{ studentId, batchId, classDate }` prevents duplicate records.
- Admin **Records** (filter & audit-tracked correction), **Monthly Summary**, and **Student History** views.
- Student **My Attendance**, **Monthly Class Tracking** (against target of `8` regular classes per instrument), and per-batch status breakdown.
- Finalized historical attendance is preserved even if a batch is cancelled later.

---

## Application Screenshots

### Admin Dashboard
![StudioFlow Admin Dashboard displaying studio counts for instruments, teachers, rooms, and students along with seeded instruments, studio rooms, and operating rules](docs/screenshots/admin-dashboard.png)

### Batch Scheduling
![StudioFlow Batch Scheduling dashboard showing the evening schedule grid, room allocations, filters, and batch management controls](docs/screenshots/batch-scheduling.png)

### Teacher Portal
![StudioFlow Teacher Portal showing assigned classes, teacher schedule, availability details, and attendance workflow](docs/screenshots/teacher-portal.png)

### Student Portal
![StudioFlow Student Portal displaying the student overview, scheduled classes, availability preferences, and attendance tracking](docs/screenshots/student-portal.png)

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, React Router 7, Axios, Lucide React, custom CSS design tokens |
| **Backend** | Node.js, Express 5, Zod 4, `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `morgan`, `express-rate-limit` |
| **Database** | MongoDB Atlas, Mongoose 9 |
| **Tooling & Tests** | Native `node:test` + `node:assert`, `oxlint` |

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite (client/)"]
    AdminUI["Admin Portal (/admin)"]
    TeacherUI["Teacher Portal (/teacher)"]
    StudentUI["Student Portal (/student)"]
    Axios["Axios Client (withCredentials + refresh interceptor)"]
  end

  subgraph Server["Express 5 API (server/)"]
    MW["Helmet · CORS · Rate Limit · Auth/RBAC · Zod Validation"]
    Routes["REST Routes (/api/v1/*)"]
    Controllers["Controllers (thin HTTP layer)"]
    Services["Services (booking rules, transactions, attendance tracking)"]
    Models["Mongoose 9 Models"]
  end

  DB[("MongoDB Atlas (Replica Set)")]

  AdminUI & TeacherUI & StudentUI --> Axios --> MW --> Routes --> Controllers --> Services --> Models --> DB
```

**Backend layering:** `routes → middleware → controllers → services → models`

```text
StudioFlow/
├── package.json              # Root convenience scripts
├── .gitignore                # Excludes .env*, node_modules, dist, logs
├── client/                   # React + Vite frontend (/api dev proxy -> :5000)
│   └── src/
│       ├── api/              # Axios instance & resource API modules
│       ├── components/       # UI primitives, WeeklyCalendar, AvailabilityEditor, AttendanceBadge
│       ├── context/          # AuthContext (session hydration via /auth/me)
│       ├── layouts/          # AuthLayout, PortalLayout, portalNav
│       ├── pages/            # auth/, admin/, teacher/, student/
│       ├── routes/           # AppRouter, ProtectedRoute, RoleRedirect
│       ├── styles/           # tokens.css, global.css, components.css
│       └── utils/            # IST time helpers & API error extraction
└── server/                   # Node.js + Express 5 API
    ├── server.js             # Env check, MongoDB connect, graceful shutdown
    ├── .env.example          # Required env var template (no real secrets)
    ├── src/
    │   ├── app.js            # Express app assembly
    │   ├── config/           # env.js, db.js, constants.js
    │   ├── controllers/
    │   ├── middleware/       # auth, authorize, validate, rateLimiter, errorHandler
    │   ├── models/           # 10 Mongoose schemas
    │   ├── routes/           # /api/v1/* routers
    │   ├── scripts/seed.js   # Idempotent initial seed script
    │   ├── services/         # Business logic & transaction handling
    │   ├── utils/            # AppError, IST time math, tokens, regex, logger
    │   └── validators/       # Zod v4 schemas
    └── tests/                # Native node:test suites
```

---

## Database Overview

| Collection / Model | Key Responsibility & Constraints |
| :--- | :--- |
| `users` | Auth identity (`admin` \| `teacher` \| `student`), unique lowercase `email`, E.164 `phone`, `passwordHash` & `refreshTokenHash` (`select: false`). |
| `instruments` | Unique `name` & auto-generated `slug`, default monthly fee, duration (`60` min), monthly target (`8`). |
| `rooms` | Unique `name` & uppercase `code`, capacity strictly `1–2`, operating hours within `3:00 PM – 9:00 PM`, optional `supportedInstruments`. |
| `teacherprofiles` | Linked 1:1 to `User`, 1+ assigned `instruments`, `workingDays`, non-overlapping `availabilitySlots`, daily caps (`2` batches / `4` students). |
| `studentprofiles` | Linked 1:1 to `User`, optional guardian contact, DOB, address, notes, `isActive`. |
| `studentavailabilities` | Unique per student, `preferredDays`, non-overlapping evening `availabilitySlots` (`3:00 PM – 9:00 PM`). |
| `batches` | Concrete dated 1-hour IST classes (`date`, `startMinutes`, `endMinutes`, `startsAt`, `endsAt`), `1–2` unique students, `status` (`scheduled` \| `cancelled` preserving history). |
| `slotlocks` | Unique `key` index claiming 30-minute buckets for `room`, `teacher`, `student`, and daily `teacher_quota` slots for race-safe conflict prevention. |
| `attendances` | Unique `{ studentId, batchId, classDate }` index, `status` (`present` \| `absent` \| `late`), `monthKey` (`YYYY-MM`), `markedBy`, and Admin correction audit fields. |
| `studiosettings` | Singleton document storing studio timezone, hours, batch size, and monthly target rules. |

---

## Setup & Running Locally

### Prerequisites
- Node.js 20+ (developed/verified on Node.js 26)
- A **MongoDB Atlas** cluster (replica set) with your IP allowlisted

### 1. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 2. Configure Environment Variables
Copy `server/.env.example` to `server/.env` and fill in your values (never commit `server/.env`):
- `MONGO_URI` — MongoDB Atlas connection string
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` — two distinct random strings (32+ chars):
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PHONE` (E.164), `SEED_ADMIN_PASSWORD`, `SEED_TEACHER_PASSWORD` — used **only** by `npm run seed`.

*(Optional)* For production builds targeting a separate API host, set `VITE_API_BASE_URL` in `client/.env` (see `client/.env.example`). Local dev uses Vite's `/api` proxy automatically.

### 3. Seed Initial Data (Fresh Database Only)
```bash
npm run seed
```
Idempotently creates: 1 Admin account (from env vars), 5 instruments (`Guitar`, `Keyboard`, `Drums`, `Violin`, `Singing`), 10 sample teachers (2 per instrument), 5 rooms, and default `StudioSettings`.

### 4. Start Development Servers
```bash
# Terminal 1 — Backend API (http://localhost:5000)
npm run dev:server

# Terminal 2 — Frontend App (http://localhost:5173)
npm run dev:client
```

---

## API Summary (`/api/v1`)

| Area | Endpoints | Access |
| :--- | :--- | :--- |
| Health | `GET /health` | Public |
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/change-password` | Public / Authenticated |
| Overview | `GET /overview/admin`, `GET /overview/teacher`, `GET /overview/student` | Role-scoped |
| Instruments | `GET/POST /instruments`, `GET/PATCH/DELETE /instruments/:id`, `PATCH /instruments/:id/status` | Admin |
| Teachers | `GET/POST /teachers`, `GET/PATCH /teachers/:id`, `PATCH /teachers/:id/status` | Admin |
| Students | `GET/POST /students`, `GET/PATCH /students/:id`, `PATCH /students/:id/status` | Admin |
| Rooms | `GET/POST /rooms`, `GET/PATCH /rooms/:id`, `PATCH /rooms/:id/status` | Admin |
| Student Availability | `GET/PUT /student-availability/:id` | Admin |
| Batches | `GET/POST /batches`, `GET/PATCH /batches/:id`, `PATCH /batches/:id/cancel` | Admin |
| Attendance (Admin) | `GET /attendance`, `GET /attendance/summary`, `GET /attendance/student/:studentId`, `PATCH /attendance/:id` | Admin |
| Teacher Portal | `GET /portal/teacher/batches`, `GET /portal/teacher/availability`, `GET/PUT /portal/teacher/attendance/batch/:batchId`, `GET /portal/teacher/attendance/history` | Teacher |
| Student Portal | `GET /portal/student/batches`, `GET/PUT /portal/student/availability`, `GET /portal/student/attendance`, `GET /portal/student/attendance/summary` | Student |

---

## Test, Lint & Build Commands

```bash
# Run backend unit, validator, business-rule & API guard tests
npm run test:server

# Lint frontend source (oxlint)
npm run lint:client

# Build frontend for production (client/dist/)
npm run build:client
```

---

## Demo

- **Live Demo:** _[Add deployed URL here]_
- **Demo Video / Walkthrough:** _[Add Loom/YouTube link here]_

---

## AI Tool Usage & Transparency

- **Google Antigravity** was the primary AI coding assistant used to develop and debug the application, including architecture planning, scaffolding the Express and React codebases, implementing validation and automated tests, investigating and fixing a live MongoDB Atlas replica-set transaction issue, and cleaning up the repository and documentation.
- **CodeZero** was used solely for repository exploration, source-code analysis, and test coverage review. CodeZero did not generate or modify application code and did not execute the test suite.
- All business rules, schema requirements, and credentials were defined by me, and all code and findings were reviewed through automated tests, linting, builds, and local verification.

---

## CodeZero Usage & Independent Verification

### 1. Architecture and Batch Scheduling Analysis
- **What CodeZero helped investigate:** Traced the batch creation workflow end-to-end across React, Axios, Express, middleware, controllers, services, and MongoDB, surfacing authentication/authorization checks, Zod validation, `SlotLock` bucket calculations, and transaction handling.
- **What I independently checked:** Cross-checked the traced authentication, authorization, Zod validation, `SlotLock` 30-minute bucket logic, and transaction flow directly against the actual source files, reviewing the findings and catching/correcting inaccurate initial explanations.
- **Outcome:** Confirmed the documented architecture and scheduling flow accurately match the implemented codebase and corrected misleading explanation details before submission.

### 2. Attendance Workflow and Privacy Analysis
- **What CodeZero helped investigate:** Traced the Teacher, Admin, and Student attendance workflows across routes, services, and models, focusing on teacher ownership restrictions, student data privacy, unique compound indexes, idempotent upserts, and monthly class tracking calculations.
- **What I independently checked:** Independently tested teacher attendance submission and updates, Admin attendance corrections and monthly summaries, and Student attendance visibility to verify privacy and tracking behavior.
- **Outcome:** Confirmed role-scoped access, student privacy boundaries, duplicate prevention, and accurate monthly class tracking across all three portals.

### 3. Automated Test Coverage Audit
- **What CodeZero helped investigate:** Inspected all five backend test files to inventory verified assertions, edge cases, and security checks, and to highlight coverage gaps in route-level authorization, frontend testing, and real database concurrency testing.
- **What I independently checked:** Independently executed `npm run test:server` locally to validate the actual suite status.
- **Outcome:** Verified **63 tests passed, 0 failures across 16 suites**, and documented the remaining gaps (authenticated route-level RBAC HTTP tests, frontend component/E2E tests, and live database concurrency tests) as clear areas for future improvement.

