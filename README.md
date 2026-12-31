# ERAD Clinic Management (نظام إراد لإدارة العيادات الطبية)

Enterprise multi-tenant healthcare clinic & medical center management SaaS built on the ERAD platform architecture (`eradplatform/clinic-management`).

## Technology Stack

- **Frontend:** Flutter & Dart (Web, Windows Desktop, Android), Riverpod, GoRouter, Dio, Drift/SQLite, Material 3, full Arabic (RTL) & English (LTR) localization.
- **Backend:** NestJS, TypeScript, Prisma ORM, PostgreSQL 16 with transaction-scoped Row-Level Security (RLS), JWT + rotating refresh sessions, granular RBAC, Swagger/OpenAPI.
- **Infrastructure:** Docker, Docker Compose, Nginx reverse proxy, GitHub Actions CI/CD, ERAD release sync (`erad.system.json`).

## Architecture Highlights

- **Strict Multi-Tenant Isolation:** Platform -> Tenant (Medical Organization) -> Branches -> Departments -> Rooms. Every tenant-owned table enforces `tenantId` + PostgreSQL `ENABLE/FORCE ROW LEVEL SECURITY` via `PrismaService.runInTenantContext`.
- **Clinical & EMR Safety:** Immutable finalized consultations/medical records with explicit amendment workflows and full audit trails, overlap-safe appointment booking, live clinic queue, print-ready Arabic/English prescriptions, and laboratory workflow (`REQUESTED -> COLLECTED -> IN_PROGRESS -> REVIEWED -> APPROVED`).
- **Decimal-Safe Finance:** Exact `Decimal(18, 4)` arithmetic for invoices, taxes, discounts, partial payments, refunds, cash summaries, and branch expenses.
- **Offline-First Sync:** Drift SQLite local persistence with SHA-256 hash-chained outbox queue, idempotent `/sync/push` replay, and monotonic `/sync/pull` delta synchronization.

## Quick Start (Local Development)

1. Copy `.env.example` to `.env` and set strong secrets.
2. Backend:
   ```bash
   cd apps/backend
   npm install
   npx prisma generate
   npx prisma migrate deploy
   npm run prisma:rls
   npm run prisma:seed
   npm run start:dev
   ```
3. Flutter:
   ```bash
   cd apps/flutter_app
   flutter pub get
   dart run build_runner build --delete-conflicting-outputs
   flutter run -d chrome --dart-define=API_BASE_URL=http://localhost:3000/api/v1
   ```
4. API Documentation: `http://localhost:3000/api/docs`

See `docs/PHASE1_AUDIT.md` and `docs/DEPLOYMENT.md` for architecture and production setup.
