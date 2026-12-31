# ERAD Clinic Deployment & ERAD Platform Integration Guide

## 1. Environment Configuration
1. Copy `.env.example` to `.env` in your deployment host (never commit `.env`).
2. Set cryptographically random `JWT_SECRET` and `JWT_REFRESH_SECRET` (minimum 32 characters, distinct values).
3. Set strong `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `CORS_ORIGIN`.
4. Keep `ENABLE_SWAGGER=false` in production unless behind a restricted internal VPN.

## 2. Production Docker Compose Stack
```bash
docker compose -f docker/docker-compose.yml up -d --build
```
Run one-time controlled database migrations, RLS enforcement, and initial catalog seeding:
```bash
docker compose -f docker/docker-compose.yml exec backend npx prisma migrate deploy
docker compose -f docker/docker-compose.yml exec backend npm run prisma:rls:prod
docker compose -f docker/docker-compose.yml exec backend npm run prisma:seed:prod
```

## 3. Backups & Restoration
- Create compressed logical PostgreSQL backup:
  ```bash
  docker compose -f docker/docker-compose.yml exec postgres /scripts/backup.sh
  ```
- Restore from backup:
  ```bash
  docker compose -f docker/docker-compose.yml exec postgres /scripts/restore.sh /backups/<file>.sql.gz
  ```

## 4. Required GitHub Secrets & Variables (Repository: `eradplatform/clinic-management`)
- **Secrets:**
  - `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, `ANDROID_KEY_ALIAS` (required for signed Android APK release builds)
  - `ERAD_ADMIN_EMAIL`, `ERAD_ADMIN_PASSWORD` (required to auto-sync and approve releases on `https://erad.dpdns.org/systems/clinicos`)
- **Variables:**
  - `CLINIC_API_BASE_URL` (production REST API base URL injected via `--dart-define=API_BASE_URL=...`)

## 5. Platform Access Requirements
- Creating and pushing to `github.com/eradplatform/clinic-management` and publishing to `https://erad.dpdns.org/systems/clinicos` requires GitHub repository write access and ERAD Platform administrator credentials configured in CI secrets.
