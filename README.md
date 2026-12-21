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

## Screenshots & Demo

- **Live Demo:** _[Add deployed URL here]_
- **Demo Video / Walkthrough:** _[Add Loom/YouTube link here]_
- **Screenshots:**
  - _[Admin Dashboard screenshot]_
  - _[Admin Scheduling — Daily Room Grid & Weekly Calendar screenshot]_
  - _[Teacher Mark Attendance screenshot]_
  - _[Student Attendance & Class Tracking screenshot]_

---

## AI Tool Usage & Transparency

AI coding assistance (Google Antigravity) was used collaboratively during development for architecture planning, scaffolding Express/React boilerplate, generating unit test suites, debugging a live MongoDB Atlas transaction error, and tightening README/code cleanup. All business rules, schema constraints, and credentials were defined by me, and AI-generated outputs were reviewed against tests, linting, and live Atlas behavior before acceptance.

---

## Code0 Activities & Independent Verification

1. **Live MongoDB Atlas Replica-Set Transaction Investigation** — While booking a batch against Atlas, creation failed with `"Only servers in a sharded cluster can start a new transaction at the active transaction number"`. Inspecting the live cluster topology (`hello` / `buildInfo`) confirmed Atlas was running a MongoDB 8.0 replica set, and reviewing `loadBookingContext()` revealed `Promise.all` + parallel `.populate()` firing concurrent commands over a single `ClientSession`. Replacing them with strictly sequential `await` queries resolved the protocol violation while keeping ACID transactions and `SlotLock` intact. *Verified via live Atlas sequential read transaction check, aborted write-transaction check (`leftoverTestDocs: 0`), and automated `maxInFlight === 1` test.*
2. **Async Query Chain Defect in Batch Lookup** — Automated testing of `cancelBatch()` exposed that `populateAdminBatchQuery()` had been declared `async`, wrapping the Mongoose query in a `Promise` and breaking `.lean()` calls in `getBatchById()` and `listBatches()`. Removing `async` restored proper query chaining. *Verified by running the full `node:test` suite (`phase3.test.js`).*
3. **Lock-Collision Error Mapping & Cleanup in Non-Transaction Fallback** — Adding a test for non-transaction `SlotLock.insertMany()` duplicate-key failures caught that the fallback branch in `runWithTransaction()` let raw `11000` errors escape instead of mapping them to `409 ROOM_CONFLICT` and verifying acquired locks are released via `deleteMany({ batchId })`. Wrapping the fallback call in `mapLockDuplicateError()` and moving `insertMany` inside the cleanup `try/catch` closed the gap. *Verified by dedicated transaction & lock-safety tests.*
4. **Scope Audit & Security Hygiene Before Submission** — Audited the full repository to remove unused Vite template files, unused client API wrappers, dead SMS provider scaffolding, phase labels, and temporary ops scripts without altering database records or weakening auth/validation, and checked `.gitignore` and `.env.example` so no secrets are tracked. *Independently verified by running `npm run test:server`, `npm run lint:client`, `npm run build:client`, and manually testing Admin, Teacher, and Student login flows locally — [add your final manual verification note before submission].*

