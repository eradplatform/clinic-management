-- PostgreSQL Row-Level Security (RLS) setup for ERAD Clinic Management
-- Executed idempotently via `npm run prisma:rls` (`prisma/apply-rls.ts`).

-- STATEMENT
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erad_clinic_app') THEN
    CREATE ROLE erad_clinic_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
  END IF;
END
$$;

-- STATEMENT
GRANT USAGE ON SCHEMA public TO erad_clinic_app;

-- STATEMENT
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO erad_clinic_app;

-- STATEMENT
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO erad_clinic_app;

-- STATEMENT
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO erad_clinic_app;

-- STATEMENT
ALTER TABLE "Tenant" ENABLE ROW LEVEL SECURITY;
-- STATEMENT
ALTER TABLE "Tenant" FORCE ROW LEVEL SECURITY;
-- STATEMENT
DROP POLICY IF EXISTS tenant_isolation_tenant ON "Tenant";
-- STATEMENT
CREATE POLICY tenant_isolation_tenant ON "Tenant"
  USING ("id"::text = current_setting('app.current_tenant_id', true))
  WITH CHECK ("id"::text = current_setting('app.current_tenant_id', true));

-- STATEMENT
DO $$
DECLARE
  tbl text;
  policy_name text;
  tenant_tables text[] := ARRAY[
    'TenantSubscription',
    'Branch',
    'Department',
    'Room',
    'Role',
    'RolePermission',
    'User',
    'TenantMembership',
    'Session',
    'LoginActivity',
    'PasswordResetToken',
    'AuditLog',
    'DoctorProfile',
    'DoctorBranch',
    'StaffProfile',
    'DoctorSchedule',
    'DoctorLeave',
    'Patient',
    'PatientAttachment',
    'Appointment',
    'AppointmentStatusHistory',
    'QueueEntry',
    'Consultation',
    'MedicalRecord',
    'MedicalRecordAmendment',
    'VitalSigns',
    'Diagnosis',
    'Prescription',
    'PrescriptionItem',
    'ServiceCategory',
    'MedicalService',
    'Invoice',
    'InvoiceItem',
    'Payment',
    'Refund',
    'ExpenseCategory',
    'Expense',
    'Supplier',
    'InventoryCategory',
    'Unit',
    'InventoryItem',
    'StockBatch',
    'StockMovement',
    'StockTransfer',
    'StockTransferItem',
    'LabTestCatalog',
    'LaboratoryRequest',
    'LaboratoryResult',
    'Notification',
    'NotificationPreference',
    'ClinicSetting',
    'Device',
    'DeletedKey',
    'OutboxEvent',
    'InboxEvent',
    'SyncConflict',
    'SyncLog',
    'BackupRecord'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    policy_name := 'tenant_isolation_' || lower(tbl);
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', policy_name, tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING ("tenantId"::text = current_setting(''app.current_tenant_id'', true)) WITH CHECK ("tenantId"::text = current_setting(''app.current_tenant_id'', true))',
      policy_name,
      tbl
    );
  END LOOP;
END
$$;
