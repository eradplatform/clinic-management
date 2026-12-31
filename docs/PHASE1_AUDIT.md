# ERAD Clinic — Phase 1 Audit & Architectural Blueprint

Reference repository audited: `tamwinatk-main.zip` (Tamwinatk — Universal Grocery ERP).

---

## 1. Repository Architecture Map (Tamwinatk)

Tamwinatk is structured as a monorepo with:
- Root configuration: `erad.system.json`, `.env.example`, `.github/workflows/ci-cd.yml`, `docker/` (`docker-compose.yml`, `nginx/nginx.conf`, `scripts/backup.sh`, `scripts/restore.sh`), `PROJECT_MAP.md`.
- `apps/backend/`: NestJS 10 (`@nestjs/common ^10.4.15`) + Prisma 5 (`^5.22.0`) + PostgreSQL 16 + Passport JWT + bcrypt + class-validator + Swagger (`@nestjs/swagger ^7.4.2`).
  - Domain modules: `auth`, `tenants`, `organization`, `products`, `inventory`, `purchasing`, `sales`, `cash-register`, `customers`, `accounting`, `dashboard`, `reports`, `sync`, `admin`, `prisma`.
  - RLS infrastructure: `prisma/rls.sql`, `prisma/apply-rls.ts`, `PrismaService.runInTenantContext(tenantId, branchId, fn)` executing `SET LOCAL ROLE` + `set_config('app.current_tenant_id', ..., true)`.
- `apps/flutter_app/`: Flutter 3.35.7 (Dart `>=3.5.0 <4.0.0`), `flutter_riverpod ^2.6.1`, `go_router ^14.6.2`, `dio ^5.7.0`, `drift ^2.22.1`, `decimal ^3.0.2`, `fl_chart ^0.70.2`, `pdf ^3.11.3`, `printing ^5.14.2`, `connectivity_plus ^6.1.0`.
  - `lib/core/`: `config`, `database` (Drift `AppDatabase` + cross-platform `connection`), `design_system` (`erp_tokens.dart` + reusable `ErpCard`, `ErpDataTable`, `ErpDialog`, `ErpButton`, `ErpInput`, `ErpKpiCard`, `ErpStateViews`, `ErpToast`, `ErpBadge`), `l10n`, `licensing`, `network` (`dio_client.dart`), `providers`, `router`, `storage`, `sync` (`canonical_json.dart`, `erad_offline_lease.dart`, `sync_engine.dart`), `theme` (`app_theme.dart`, `theme_provider.dart`), `widgets` (`erp_shell.dart`).
  - `lib/features/`: feature-sliced UI and Riverpod providers.
- *(Note: `apps/grocery-backend` in the ZIP is a duplicate/older copy of `apps/backend` and should NOT be replicated.)*

---

## 2. Reusable Components Classification

### A. Reuse Directly (with ERAD Clinic branding/identifiers)
1. **NestJS Auth & Session Core** (`auth/auth.service.ts`, `jwt.strategy.ts`, `guards/permissions.guard.ts`, `guards/tenant-branch.guard.ts`, `decorators/require-permissions.decorator.ts`, `decorators/require-entitlement.decorator.ts`):
   - Rotating refresh token sessions (`Session`), `LoginActivity` tracking, IP rate-limiting, 5-attempt account lockout, `mustChangePassword` enforcement, single-use `PasswordResetToken`, `switchContext`.
2. **ERAD Platform Integration** (`erad.system.json` schema, `auth/erad-exchange.service.ts`, `sync/erad-offline-lease.ts`, `canonical_json.dart`, `EradConsumedAssertion` anti-replay):
   - Ed25519 gateway assertion exchange & signed offline lease verification adapted to `appSlug: "clinic"` and `aud: "clinic-backend"`.
3. **Database Infrastructure** (`prisma/apply-rls.ts`, `PrismaService.runInTenantContext` pattern, `AuditLog` transactional logging, `BackupService` path-traversal-safe snapshot pattern).
4. **Flutter Core Foundation**:
   - `design_system/` tokens (`ErpColors` / `ErpSpacing` / `ErpRadius` / `ErpShadows` / `ErpTypography` / `ErpThemeRuntime`), `ErpCard`, `ErpDataTable`, `ErpDialog`, `ErpInput`, `ErpKpiCard`, `ErpStateViews`, `ErpToast`, `ErpBadge`.
   - `theme/app_theme.dart`, `theme/theme_provider.dart` (Light/Dark + runtime customizer).
   - `database/connection/` (native SQLite + web WASM/IndexedDB Drift connector) & `sync/canonical_json.dart`.
   - `l10n` RTL/LTR bilingual pattern (`ErpStrings` -> `ClinicStrings` + Flutter `AppLocalizations` ARB files).
   - `docker/nginx/nginx.conf`, `docker/scripts/backup.sh` & `restore.sh`, `.github/workflows/ci-cd.yml` structure.

### B. Adapt for Healthcare
1. **Tenants & Organization Hierarchy**:
   - `Company -> Branch -> Warehouse` becomes `Tenant (Medical Organization) -> Branch -> Department -> Room` (+ `InventoryLocation` / Pharmacy / Store per branch).
   - `SubscriptionPlan` quotas adapt from `maxPosDevices`/`maxWarehouses` to `maxBranches`, `maxUsers`, `maxDoctors`, `maxPatients`, `maxStorageMb` + healthcare feature flags (`emr`, `laboratory`, `inventory`, `multiBranch`, `offlineSync`, `advancedReports`).
2. **RBAC Taxonomy (`rbac.constants.ts`)**:
   - Replace grocery roles/permissions with the 10 healthcare roles: `PLATFORM_SUPER_ADMIN`, `TENANT_OWNER`, `ORG_ADMIN`, `BRANCH_MANAGER`, `DOCTOR`, `NURSE`, `RECEPTIONIST`, `ACCOUNTANT`, `INVENTORY_MANAGER`, `LAB_TECHNICIAN` and granular healthcare permissions (`patients.*`, `appointments.*`, `queue.*`, `medical_records.*`, `prescriptions.*`, `services.*`, `invoices.*`, `payments.*`, `expenses.*`, `inventory.*`, `laboratory.*`, `reports.*`, `users.*`, `branches.*`, `settings.*`, `audit.*`).
3. **EradEntitlementGuard**:
   - Adapt `resolveClinicFeatureKey` to healthcare routes (`/patients`, `/appointments`, `/medical-records`, `/prescriptions`, `/laboratory`, `/invoices`, `/inventory`, `/reports`, etc.).
4. **Inventory & Batches**:
   - Adapt `InventoryService`, `StockBalance`, `StockMovement`, `Batch` (FEFO expiry tracking, low-stock alerts, suppliers, branch stock transfers) for **Medicines, Medical Supplies & Consumables** without retail POS/weighable scale logic.
5. **Offline Sync Engine (`SyncService` + Drift `SyncOutbox`)**:
   - Adapt outbox replay to healthcare-safe operations (`PATIENT_CREATE`, `APPOINTMENT_CREATE`, `VITAL_SIGNS_RECORD`, `PAYMENT_RECORD`, `STOCK_ADJUSTMENT`) with **conflict detection** and strict server-side authorization; **never** silently overwrite finalized EMR/medical records or financial ledger entries.
6. **Flutter Shell & Navigation (`erp_shell.dart`, `app_router.dart`)**:
   - Adapt responsive sidebar + mobile bottom navigation to the 17 Clinic modules, filtering items strictly by authenticated user permissions/entitlements.
7. **Reports & Dashboard**:
   - Replace retail KPIs with real DB queries for today's appointments, waiting patients, completed consultations, cancelled appointments, total/new patients, daily revenue, outstanding balances, doctor/branch performance, P&L, inventory, and laboratory analytics + PDF/Excel/Print support.

### C. Build from Scratch
1. **Departments & Rooms** (`Department`, `Room`, room availability).
2. **Doctors & Clinical Staff** (`DoctorProfile`, `StaffProfile`, `DoctorSchedule`, `DoctorLeave`, availability slot calculation).
3. **Patient Management** (`Patient` with MRN/patientNumber, blood group, allergies, chronic conditions, insurance, emergency contact, duplicate detection, `PatientAttachment`, visit timeline).
4. **Appointments & Queue** (`Appointment`, `AppointmentStatusHistory`, overlap-prevention transaction locks/exclusion checks, `QueueEntry` with daily per-branch/doctor sequence numbers & priority).
5. **Electronic Medical Records (EMR)** (`Consultation`, `MedicalRecord`, `VitalSigns`, `Diagnosis`, `MedicalRecordAmendment` — finalized records are immutable; edits require a formal amendment workflow preserving original versions and full audit trail).
6. **Prescriptions** (`Prescription`, `PrescriptionItem`, medication catalog link, dosage/frequency/duration/route, print-ready Arabic & English PDF templates).
7. **Medical Services & Clinic Billing** (`MedicalService`, `ServiceCategory`, `Invoice`, `InvoiceItem`, `Payment`, `Refund` with decimal-safe calculations).
8. **Expense Management** (`ExpenseCategory`, `Expense`, approval status, branch allocation, attachment support).
9. **Laboratory Management** (`LabTestCatalog`, `LaboratoryRequest`, `LaboratoryResult`, sample collection, review & approval workflow, patient history).
10. **Notifications & Provider Abstraction** (`Notification`, `NotificationPreference`, pluggable `SmsProvider`/`EmailProvider`/`WhatsAppProvider` interfaces returning explicit unconfigured status rather than faking delivery).

---

## 3. Security Assessment of Tamwinatk & Improvements for ERAD Clinic

| Finding in Tamwinatk | Severity | ERAD Clinic Improvement |
|---|---|---|
| Hardcoded fallback JWT secret `'change_me_super_secret_jwt_key_min_32_chars'` in `auth.module.ts`, `jwt.strategy.ts`, `erad-entitlement.guard.ts`, `docker-compose.yml` | **HIGH** | Fail-fast startup validation (`validateEnv`) in production if `JWT_SECRET` / `JWT_REFRESH_SECRET` is missing, < 32 chars, or matches a placeholder; never embed secrets in compose defaults. |
| Default seeded password `'admin'` & PIN `'1234'` in `prisma/seed.ts` | **HIGH** | Require `SEED_ADMIN_PASSWORD` env var or generate/skip in production; force `mustChangePassword = true` for any dev seed user. |
| Android CI fallback keystore password (`eradRelease2026`) in `ci-cd.yml` | **HIGH** | Require `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, `ANDROID_KEY_ALIAS` via GitHub Secrets for release signing; fail or build unsigned debug-only PR checks without fake release signing credentials. |
| `OfflineLocalDbInterceptor` + `demo-` token bypass in `dio_client.dart` | **HIGH** | Remove all `demo-` auth bypasses and fake local responses; Flutter reads/writes real backend APIs, and offline mode uses explicit Drift cache + queued `SyncOutbox` with clear offline/sync indicators. |
| Missing `helmet` security headers & global HTTP rate limiting (`@nestjs/throttler`) | **MEDIUM** | Add `helmet()` middleware, global `@nestjs/throttler` rate limiting, strict `CORS_ORIGIN` validation, and `maxBodySize` + upload MIME/extension/size enforcement. |
| `EradEntitlementGuard` only exempted `/admin/health` while health route was `/api/v1/health` | **LOW** | Explicitly allow `/api/v1/health` and `/api/docs*` only when configured; protect Swagger in production if `ENABLE_SWAGGER !== 'true'`. |
| Patient/Clinical data in logs | **HIGH** | Add a logging redaction interceptor/helper ensuring `password`, `token`, `refreshToken`, `authorization`, and sensitive clinical payloads are never logged. |
| File uploads | **MEDIUM** | Validate magic bytes/MIME types (PDF, PNG, JPEG, WEBP), enforce max file size (e.g. 10 MB), sanitize filenames (`path.basename` + UUID storage keys), store outside public webroot, serve via authorized authenticated download endpoints checking `tenantId` & permissions. |

---

## 4. Prisma & PostgreSQL Row-Level Security (RLS) Assessment

**What Tamwinatk did well:**
- Created a non-privileged PostgreSQL role `grocery_erp_app` with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`.
- Enabled + forced RLS (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`) using `current_setting('app.current_tenant_id', true)`.
- Used `PrismaService.runInTenantContext(tenantId, branchId, fn)` with `SET LOCAL ROLE` and transaction-scoped `set_config(..., true)`.

**Gaps in Tamwinatk:**
1. **Incomplete coverage:** Only 20 of 40+ tables had `tenantId` and RLS policies. Tables like `Customer`, `SalesInvoice`, `PurchaseInvoice`, `Account`, `JournalEntry`, `StockBalance`, `StockMovement`, `Batch`, `SystemSetting`, `EmployeeAttendance` lacked `tenantId` and RLS.
2. **Nullable `tenantId`:** Several tables declared `tenantId String? @db.Uuid`, allowing orphan rows to bypass tenant filters.
3. **Inconsistent service adoption:** Most services called `this.prisma.<model>` directly instead of `this.prisma.runInTenantContext(tenantId, branchId, tx => ...)`, leaving RLS unenforced during normal HTTP requests!

**ERAD Clinic Standard:**
- **Every** tenant-owned table has a **non-nullable** `tenantId String @db.Uuid` column and FK to `Tenant`.
- **Every** tenant-owned table has `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and policy `tenant_isolation_<table>` checking `tenantId::text = current_setting('app.current_tenant_id', true)`.
- Dedicated `erad_clinic_app` PostgreSQL role (`NOBYPASSRLS`) used via `PrismaService.runInTenantContext(tenantId, branchId, fn)` in **all tenant-scoped service operations**, plus automated PostgreSQL RLS integration tests proving cross-tenant `SELECT`, `INSERT`, `UPDATE`, and `DELETE` fail at the database layer.
- Global platform tables (`SubscriptionPlan`, `Permission`, `EradConsumedAssertion`) remain outside tenant RLS; `Tenant` itself is protected via `id::text = current_setting('app.current_tenant_id', true)` or system-context during registration/login lookup.

---

## 5. Database Architecture Proposal (ERAD Clinic)

Core entities (all UUID PKs, `createdAt`, `updatedAt`, explicit indexes, `Decimal(18, 4)` / `Decimal(10, 2)` for money/quantities):

1. **Platform & Tenancy:** `Tenant`, `SubscriptionPlan`, `TenantSubscription`, `EradConsumedAssertion`
2. **Organization:** `Branch`, `Department`, `Room`
3. **IAM & Security:** `User`, `TenantMembership`, `Role`, `Permission`, `RolePermission`, `Session`, `LoginActivity`, `PasswordResetToken`, `AuditLog`
4. **Doctors & Staff:** `DoctorProfile`, `StaffProfile`, `DoctorSchedule`, `DoctorLeave`
5. **Patients & EMR:** `Patient`, `PatientAttachment`, `Appointment`, `AppointmentStatusHistory`, `QueueEntry`, `Consultation`, `MedicalRecord`, `MedicalRecordAmendment`, `VitalSigns`, `Diagnosis`, `Prescription`, `PrescriptionItem`
6. **Services & Finance:** `ServiceCategory`, `MedicalService`, `Invoice`, `InvoiceItem`, `Payment`, `Refund`, `ExpenseCategory`, `Expense`
7. **Inventory & Supplies:** `Supplier`, `InventoryCategory`, `Unit`, `InventoryItem`, `StockBatch`, `StockMovement`, `StockTransfer`, `StockTransferItem`
8. **Laboratory:** `LabTestCatalog`, `LaboratoryRequest`, `LaboratoryResult`
9. **Sync & Notifications:** `Device`, `SyncOutboxRecord`/`IdempotencyKey`/`SyncConflict`/`SyncLog`/`DeletedKey`, `Notification`, `NotificationPreference`, `ClinicSetting`, `BackupRecord`

---

## 6. ERAD Clinic Repository Structure

```text
clinicsystem/
├── erad.system.json
├── .env.example
├── .gitignore
├── README.md
├── .github/
│   └── workflows/
│       └── ci-cd.yml
├── docker/
│   ├── docker-compose.yml
│   ├── nginx/
│   │   └── nginx.conf
│   └── scripts/
│       ├── backup.sh
│       └── restore.sh
├── docs/
│   ├── PHASE1_AUDIT.md
│   ├── ARCHITECTURE.md
│   └── DEPLOYMENT.md
└── apps/
    ├── backend/
    │   ├── Dockerfile
    │   ├── package.json
    │   ├── tsconfig.json
    │   ├── nest-cli.json
    │   ├── prisma/
    │   │   ├── schema.prisma
    │   │   ├── migrations/
    │   │   ├── rls.sql
    │   │   ├── apply-rls.ts
    │   │   └── seed.ts
    │   └── src/
    │       ├── main.ts
    │       ├── app.module.ts
    │       ├── common/          (env validation, redaction, pagination, decimal utils, uploads)
    │       ├── prisma/          (PrismaService + runInTenantContext)
    │       ├── auth/            (JWT, refresh rotation, RBAC, guards, ERAD exchange)
    │       ├── tenants/         (provisioning, plans, quotas)
    │       ├── organization/    (branches, departments, rooms)
    │       ├── users/           (users, roles, permissions)
    │       ├── staff/           (doctors, staff, schedules, leaves)
    │       ├── patients/        (patients, duplicate check, attachments, timeline)
    │       ├── appointments/    (booking, conflict prevention, status history)
    │       ├── queue/           (live clinic queue)
    │       ├── medical-records/ (consultations, EMR, vitals, diagnoses, immutable amendments)
    │       ├── prescriptions/   (prescriptions, items, Arabic/English print templates)
    │       ├── services/        (medical service catalog & categories)
    │       ├── billing/         (invoices, decimal calculations, payments, refunds, cash summary)
    │       ├── expenses/        (categories, expenses, approvals)
    │       ├── inventory/       (medicines/supplies, FEFO batches, movements, suppliers, transfers)
    │       ├── laboratory/      (test catalog, requests, collection, results, approval)
    │       ├── dashboard/       (real SQL KPIs & analytics)
    │       ├── reports/         (operational & financial reports, CSV/PDF/Excel exports)
    │       ├── notifications/   (in-app notifications, preferences, SMS/Email/WhatsApp interfaces)
    │       ├── settings/        (organization/branch/invoice/prescription/appointment settings)
    │       ├── audit/           (immutable audit log viewer)
    │       ├── sync/            (device registration, idempotent push, delta pull)
    │       └── admin/           (health, backups)
    └── flutter_app/
        ├── pubspec.yaml
        ├── l10n.yaml
        ├── web/
        ├── windows/
        ├── android/
        ├── lib/
        │   ├── main.dart
        │   ├── app.dart
        │   ├── core/            (config, design_system, l10n, network, database, sync, router, theme, widgets)
        │   └── features/        (auth, dashboard, patients, appointments, queue, staff, medical_records,
        │                         prescriptions, services, laboratory, billing, expenses, inventory,
        │                         reports, notifications, admin, organization, settings, sync_monitor)
        └── test/
```

---

## 7. Implementation Roadmap

- **Phase 1 (Complete):** Repository audit, security & RLS assessment, domain architecture design.
- **Phase 2:** Backend & Flutter foundation, Prisma schema + migrations + full RLS, Auth/RBAC/Tenants, Localization & Material 3 Design System.
- **Phase 3:** Organization management (Tenants, Branches, Departments, Rooms, Users, Roles, Doctors, Staff, Schedules, Leaves).
- **Phase 4:** Clinical workflows (Patients, Attachments, Appointments with conflict locking, Queue, EMR/Consultations/Amendments, Prescriptions).
- **Phase 5:** Financial workflows (Medical Services, Invoices, Partial/Full Payments, Refunds, Expenses, Financial Reports).
- **Phase 6:** Operations (Inventory, Suppliers, Stock Transfers, Laboratory Workflow, Notifications, Settings).
- **Phase 7:** Full Flutter Web / Windows / Android application connected to live REST APIs + Drift offline cache/outbox.
- **Phase 8:** Unit, integration, PostgreSQL RLS, financial, appointment-conflict, E2E workflow, and Flutter tests.
- **Phase 9:** Docker Compose, Nginx, GitHub Actions CI/CD, ERAD release sync, and deployment docs.
