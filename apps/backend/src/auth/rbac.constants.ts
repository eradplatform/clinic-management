export interface PermissionDefinition {
  code: string;
  module: string;
  description: string;
}

export interface RoleDefinition {
  code: string;
  name: string;
  nameAr: string;
  description: string;
  permissions: string[];
}

export interface PlanDefinition {
  code: string;
  name: string;
  nameAr: string;
  maxBranches: number;
  maxUsers: number;
  maxDoctors: number;
  maxPatients: number;
  maxDevices: number;
  monthlyPrice: string;
  annualPrice: string;
  featuresJson: Record<string, boolean>;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  { code: '*', module: 'system', description: 'Wildcard full platform & tenant access' },
  { code: 'dashboard.view', module: 'dashboard', description: 'View clinic dashboard & analytics' },

  // Patients
  { code: 'patients.view', module: 'patients', description: 'View patient profiles and timelines' },
  { code: 'patients.create', module: 'patients', description: 'Register new patients' },
  {
    code: 'patients.update',
    module: 'patients',
    description: 'Update patient demographics and clinical summary',
  },
  {
    code: 'patients.delete',
    module: 'patients',
    description: 'Archive/deactivate patient records',
  },

  // Appointments & Queue
  { code: 'appointments.view', module: 'appointments', description: 'View appointment schedules' },
  { code: 'appointments.create', module: 'appointments', description: 'Book appointments' },
  {
    code: 'appointments.update',
    module: 'appointments',
    description: 'Reschedule, confirm, check-in, and complete appointments',
  },
  {
    code: 'appointments.cancel',
    module: 'appointments',
    description: 'Cancel or mark no-show appointments',
  },
  { code: 'queue.view', module: 'queue', description: 'View waiting room queue' },
  {
    code: 'queue.manage',
    module: 'queue',
    description: 'Call, prioritize, and update patient queue',
  },

  // Doctors & Staff
  { code: 'doctors.view', module: 'staff', description: 'View doctors, schedules, and leaves' },
  {
    code: 'doctors.manage',
    module: 'staff',
    description: 'Manage doctor profiles, schedules, and leaves',
  },
  { code: 'staff.view', module: 'staff', description: 'View clinic staff directory' },
  {
    code: 'staff.manage',
    module: 'staff',
    description: 'Manage nurses, receptionists, and clinic staff',
  },

  // EMR & Prescriptions
  {
    code: 'medical_records.view',
    module: 'emr',
    description: 'View consultations, vital signs, and medical records',
  },
  {
    code: 'medical_records.create',
    module: 'emr',
    description: 'Create consultations, vitals, diagnoses, and finalize EMR',
  },
  {
    code: 'medical_records.amend',
    module: 'emr',
    description: 'Amend finalized medical records with audit trail',
  },
  {
    code: 'prescriptions.view',
    module: 'prescriptions',
    description: 'View and print prescriptions',
  },
  {
    code: 'prescriptions.create',
    module: 'prescriptions',
    description: 'Issue medical prescriptions',
  },

  // Services, Billing & Expenses
  {
    code: 'services.view',
    module: 'services',
    description: 'View medical services and price list',
  },
  {
    code: 'services.manage',
    module: 'services',
    description: 'Manage medical service categories and pricing',
  },
  { code: 'invoices.view', module: 'billing', description: 'View patient invoices' },
  { code: 'invoices.create', module: 'billing', description: 'Create and issue invoices' },
  { code: 'invoices.void', module: 'billing', description: 'Void unpaid invoices' },
  {
    code: 'payments.view',
    module: 'billing',
    description: 'View payment history and cash summaries',
  },
  { code: 'payments.record', module: 'billing', description: 'Record patient payments' },
  { code: 'payments.refund', module: 'billing', description: 'Issue payment refunds' },
  { code: 'expenses.view', module: 'expenses', description: 'View branch expenses' },
  { code: 'expenses.manage', module: 'expenses', description: 'Create and edit expenses' },
  {
    code: 'expenses.approve',
    module: 'expenses',
    description: 'Approve or reject expense records',
  },

  // Inventory & Suppliers
  {
    code: 'inventory.view',
    module: 'inventory',
    description: 'View medicines, supplies, batches, and stock balances',
  },
  {
    code: 'inventory.manage',
    module: 'inventory',
    description: 'Manage inventory items and categories',
  },
  {
    code: 'inventory.adjust',
    module: 'inventory',
    description: 'Record stock receipts, adjustments, and write-offs',
  },
  {
    code: 'inventory.transfer',
    module: 'inventory',
    description: 'Transfer stock between branches',
  },
  { code: 'suppliers.view', module: 'inventory', description: 'View medical suppliers' },
  {
    code: 'suppliers.manage',
    module: 'inventory',
    description: 'Create and edit medical suppliers',
  },

  // Laboratory
  {
    code: 'laboratory.view',
    module: 'laboratory',
    description: 'View lab catalog, requests, and results',
  },
  { code: 'laboratory.request', module: 'laboratory', description: 'Order laboratory tests' },
  { code: 'laboratory.collect', module: 'laboratory', description: 'Record sample collection' },
  { code: 'laboratory.result', module: 'laboratory', description: 'Enter laboratory test results' },
  {
    code: 'laboratory.approve',
    module: 'laboratory',
    description: 'Review and approve laboratory results',
  },

  // Reports, Notifications & Governance
  {
    code: 'reports.view',
    module: 'reports',
    description: 'View operational and financial reports',
  },
  { code: 'reports.export', module: 'reports', description: 'Export reports to PDF and Excel' },
  { code: 'notifications.view', module: 'notifications', description: 'View notifications' },
  {
    code: 'notifications.manage',
    module: 'notifications',
    description: 'Manage notification preferences and dispatch',
  },
  { code: 'users.view', module: 'users', description: 'View user accounts and login activity' },
  {
    code: 'users.manage',
    module: 'users',
    description: 'Create, suspend, unlock, and reset user accounts',
  },
  { code: 'roles.view', module: 'roles', description: 'View RBAC roles and permissions' },
  { code: 'roles.manage', module: 'roles', description: 'Manage custom roles and permissions' },
  {
    code: 'branches.view',
    module: 'organization',
    description: 'View branches, departments, and rooms',
  },
  {
    code: 'branches.manage',
    module: 'organization',
    description: 'Manage branches, departments, and rooms',
  },
  {
    code: 'settings.manage',
    module: 'settings',
    description: 'Manage clinic profile, branding, and settings',
  },
  { code: 'audit.view', module: 'audit', description: 'View immutable audit logs' },
  { code: 'backups.manage', module: 'backups', description: 'Create and verify database backups' },
  { code: 'sync.access', module: 'sync', description: 'Register devices and perform offline sync' },
  { code: 'sync.manage', module: 'sync', description: 'Resolve sync conflicts' },
];

const ALL_NON_WILDCARD = PERMISSION_CATALOG.filter((p) => p.code !== '*').map((p) => p.code);

export const BASELINE_ROLES: RoleDefinition[] = [
  {
    code: 'PLATFORM_SUPER_ADMIN',
    name: 'Platform Super Admin',
    nameAr: 'مدير المنصة الأعلى',
    description: 'Platform-wide super administrator with unrestricted access',
    permissions: ['*', ...ALL_NON_WILDCARD],
  },
  {
    code: 'TENANT_OWNER',
    name: 'Tenant Owner',
    nameAr: 'مالك المؤسسة الطبية',
    description:
      'Medical organization owner with full administrative and clinical governance access',
    permissions: ALL_NON_WILDCARD,
  },
  {
    code: 'ORG_ADMIN',
    name: 'Organization Administrator',
    nameAr: 'مدير المؤسسة',
    description: 'Organization administrator managing branches, users, settings, and operations',
    permissions: ALL_NON_WILDCARD.filter((c) => c !== 'backups.manage'),
  },
  {
    code: 'BRANCH_MANAGER',
    name: 'Branch Manager',
    nameAr: 'مدير الفرع',
    description:
      'Branch manager overseeing daily operations, staff schedules, billing, and reports',
    permissions: [
      'dashboard.view',
      'patients.view',
      'patients.create',
      'patients.update',
      'appointments.view',
      'appointments.create',
      'appointments.update',
      'appointments.cancel',
      'queue.view',
      'queue.manage',
      'doctors.view',
      'doctors.manage',
      'staff.view',
      'staff.manage',
      'services.view',
      'services.manage',
      'invoices.view',
      'invoices.create',
      'invoices.void',
      'payments.view',
      'payments.record',
      'payments.refund',
      'expenses.view',
      'expenses.manage',
      'expenses.approve',
      'inventory.view',
      'inventory.adjust',
      'inventory.transfer',
      'suppliers.view',
      'laboratory.view',
      'reports.view',
      'reports.export',
      'notifications.view',
      'users.view',
      'branches.view',
      'branches.manage',
      'audit.view',
      'sync.access',
    ],
  },
  {
    code: 'DOCTOR',
    name: 'Doctor',
    nameAr: 'طبيب',
    description:
      'Licensed physician managing consultations, medical records, prescriptions, and lab orders',
    permissions: [
      'dashboard.view',
      'patients.view',
      'patients.update',
      'appointments.view',
      'appointments.update',
      'queue.view',
      'queue.manage',
      'doctors.view',
      'medical_records.view',
      'medical_records.create',
      'medical_records.amend',
      'prescriptions.view',
      'prescriptions.create',
      'services.view',
      'inventory.view',
      'laboratory.view',
      'laboratory.request',
      'laboratory.approve',
      'notifications.view',
      'branches.view',
      'sync.access',
    ],
  },
  {
    code: 'NURSE',
    name: 'Nurse',
    nameAr: 'ممرض / ممرضة',
    description:
      'Clinical nurse handling triage, vital signs, patient intake, and sample collection',
    permissions: [
      'dashboard.view',
      'patients.view',
      'patients.create',
      'patients.update',
      'appointments.view',
      'appointments.update',
      'queue.view',
      'queue.manage',
      'doctors.view',
      'medical_records.view',
      'medical_records.create',
      'prescriptions.view',
      'inventory.view',
      'laboratory.view',
      'laboratory.collect',
      'notifications.view',
      'branches.view',
      'sync.access',
    ],
  },
  {
    code: 'RECEPTIONIST',
    name: 'Receptionist',
    nameAr: 'موظف استقبال',
    description:
      'Front-desk receptionist managing patient registration, appointments, queue, and billing',
    permissions: [
      'dashboard.view',
      'patients.view',
      'patients.create',
      'patients.update',
      'appointments.view',
      'appointments.create',
      'appointments.update',
      'appointments.cancel',
      'queue.view',
      'queue.manage',
      'doctors.view',
      'services.view',
      'invoices.view',
      'invoices.create',
      'payments.view',
      'payments.record',
      'notifications.view',
      'branches.view',
      'sync.access',
    ],
  },
  {
    code: 'ACCOUNTANT',
    name: 'Accountant',
    nameAr: 'محاسب',
    description:
      'Financial accountant managing invoices, payments, refunds, expenses, and financial reports',
    permissions: [
      'dashboard.view',
      'patients.view',
      'services.view',
      'services.manage',
      'invoices.view',
      'invoices.create',
      'invoices.void',
      'payments.view',
      'payments.record',
      'payments.refund',
      'expenses.view',
      'expenses.manage',
      'expenses.approve',
      'reports.view',
      'reports.export',
      'notifications.view',
      'branches.view',
      'audit.view',
    ],
  },
  {
    code: 'INVENTORY_MANAGER',
    name: 'Inventory Manager',
    nameAr: 'مسؤول المخزون والصيدلية',
    description: 'Manages medicines, consumables, suppliers, batch expiry, and branch transfers',
    permissions: [
      'dashboard.view',
      'inventory.view',
      'inventory.manage',
      'inventory.adjust',
      'inventory.transfer',
      'suppliers.view',
      'suppliers.manage',
      'reports.view',
      'reports.export',
      'notifications.view',
      'branches.view',
      'sync.access',
    ],
  },
  {
    code: 'LAB_TECHNICIAN',
    name: 'Laboratory Technician',
    nameAr: 'فني مختبر',
    description:
      'Manages lab test catalog, sample collection, result entry, and laboratory approval',
    permissions: [
      'dashboard.view',
      'patients.view',
      'laboratory.view',
      'laboratory.collect',
      'laboratory.result',
      'laboratory.approve',
      'notifications.view',
      'branches.view',
      'sync.access',
    ],
  },
];

export const DEFAULT_PLANS: PlanDefinition[] = [
  {
    code: 'STARTER',
    name: 'Starter Clinic',
    nameAr: 'الباقة الأساسية',
    maxBranches: 1,
    maxUsers: 10,
    maxDoctors: 5,
    maxPatients: 2000,
    maxDevices: 3,
    monthlyPrice: '79.00',
    annualPrice: '790.00',
    featuresJson: {
      emr: true,
      prescriptions: true,
      laboratory: false,
      inventory: true,
      multiBranch: false,
      offlineSync: true,
      advancedReports: false,
      customRoles: false,
      automatedBackups: false,
    },
  },
  {
    code: 'GROWTH',
    name: 'Medical Center',
    nameAr: 'باقة المراكز الطبية',
    maxBranches: 5,
    maxUsers: 50,
    maxDoctors: 25,
    maxPatients: 25000,
    maxDevices: 15,
    monthlyPrice: '199.00',
    annualPrice: '1990.00',
    featuresJson: {
      emr: true,
      prescriptions: true,
      laboratory: true,
      inventory: true,
      multiBranch: true,
      offlineSync: true,
      advancedReports: true,
      customRoles: true,
      automatedBackups: true,
    },
  },
  {
    code: 'ENTERPRISE',
    name: 'Healthcare Enterprise',
    nameAr: 'باقة المؤسسات الصحية',
    maxBranches: 999,
    maxUsers: 999,
    maxDoctors: 999,
    maxPatients: 999999,
    maxDevices: 999,
    monthlyPrice: '499.00',
    annualPrice: '4990.00',
    featuresJson: {
      emr: true,
      prescriptions: true,
      laboratory: true,
      inventory: true,
      multiBranch: true,
      offlineSync: true,
      advancedReports: true,
      customRoles: true,
      automatedBackups: true,
    },
  },
];
