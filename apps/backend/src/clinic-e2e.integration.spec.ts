import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AppointmentStatus,
  Gender,
  LabRequestStatus,
  PaymentMethod,
  StockMovementType,
} from '@prisma/client';
import { AppointmentsService } from './appointments/appointments.service';
import { AuthService } from './auth/auth.service';
import { BillingService } from './billing/billing.service';
import { DashboardService } from './dashboard/dashboard.service';
import { ExpensesService } from './expenses/expenses.service';
import { InventoryService } from './inventory/inventory.service';
import { LaboratoryService } from './laboratory/laboratory.service';
import { MedicalRecordsService } from './medical-records/medical-records.service';
import { OrganizationService } from './organization/organization.service';
import { PatientsService } from './patients/patients.service';
import { PrescriptionsService } from './prescriptions/prescriptions.service';
import { PrismaService } from './prisma/prisma.service';
import { QueueService } from './queue/queue.service';
import { ReportsService } from './reports/reports.service';
import { ServicesService } from './services/services.service';
import { StaffService } from './staff/staff.service';
import { SyncService } from './sync/sync.service';
import { TenantsService } from './tenants/tenants.service';
import { UsersService } from './users/users.service';

describe('ERAD Clinic Full E2E, Multi-Tenant Isolation & PostgreSQL RLS Integration', () => {
  let prisma: PrismaService;
  let tenantsService: TenantsService;
  let authService: AuthService;
  let orgService: OrganizationService;
  let usersService: UsersService;
  let staffService: StaffService;
  let patientsService: PatientsService;
  let appointmentsService: AppointmentsService;
  let queueService: QueueService;
  let emrService: MedicalRecordsService;
  let prescriptionsService: PrescriptionsService;
  let servicesService: ServicesService;
  let billingService: BillingService;
  let expensesService: ExpensesService;
  let inventoryService: InventoryService;
  let labService: LaboratoryService;
  let dashboardService: DashboardService;
  let reportsService: ReportsService;
  let syncService: SyncService;

  const createdTenantIds: string[] = [];
  const suffix = Date.now();

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();

    const jwtService = new JwtService({
      secret: process.env.JWT_SECRET || 'test_only_jwt_secret_for_jest_suites_32chars',
      signOptions: { expiresIn: '15m' },
    });

    tenantsService = new TenantsService(prisma);
    authService = new AuthService(prisma, jwtService);
    orgService = new OrganizationService(prisma, tenantsService);
    usersService = new UsersService(prisma, tenantsService);
    staffService = new StaffService(prisma, tenantsService);
    patientsService = new PatientsService(prisma, tenantsService);
    appointmentsService = new AppointmentsService(prisma);
    queueService = new QueueService(prisma);
    emrService = new MedicalRecordsService(prisma);
    prescriptionsService = new PrescriptionsService(prisma);
    servicesService = new ServicesService(prisma);
    billingService = new BillingService(prisma);
    expensesService = new ExpensesService(prisma);
    inventoryService = new InventoryService(prisma);
    labService = new LaboratoryService(prisma);
    dashboardService = new DashboardService(prisma);
    reportsService = new ReportsService(prisma);
    syncService = new SyncService(
      prisma,
      tenantsService,
      patientsService,
      appointmentsService,
      billingService,
      inventoryService,
    );
  });

  afterAll(async () => {
    for (const tenantId of createdTenantIds) {
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await prisma.$disconnect();
  });

  it('executes complete clinic workflow and enforces strict PostgreSQL RLS & tenant isolation', async () => {
    // 1. Register two isolated clinic tenants
    const regA = await tenantsService.registerTenant({
      slug: `clinic-a-${suffix}`,
      tenantName: 'Al-Shifa Clinic A',
      tenantNameAr: 'عيادة الشفاء أ',
      planCode: 'STARTER',
      adminUsername: `owner_a_${suffix}`,
      adminEmail: `owner_a_${suffix}@clinic.test`,
      adminFullName: 'Owner A',
      adminPassword: 'ClinicPass@123',
    });
    createdTenantIds.push(regA.tenant.id);

    const regB = await tenantsService.registerTenant({
      slug: `clinic-b-${suffix}`,
      tenantName: 'Al-Amal Clinic B',
      tenantNameAr: 'عيادة الأمل ب',
      planCode: 'GROWTH',
      adminUsername: `owner_b_${suffix}`,
      adminEmail: `owner_b_${suffix}@clinic.test`,
      adminFullName: 'Owner B',
      adminPassword: 'ClinicPass@123',
    });
    createdTenantIds.push(regB.tenant.id);

    // 2. Login + Refresh Rotation
    const loginA = await authService.login(
      { username: `owner_a_${suffix}`, password: 'ClinicPass@123' },
      { ipAddress: '127.0.0.1' },
    );
    expect(loginA.accessToken).toBeTruthy();
    const rotated = await authService.refresh({ refreshToken: loginA.refreshToken });
    expect(rotated.sessionId).not.toBe(loginA.sessionId);

    // 3. Quota enforcement on STARTER plan (maxBranches = 1), upgrade to GROWTH unlocks branch 2
    await expect(
      orgService.createBranch(regA.tenant.id, regA.adminUser.id, {
        code: 'BR-2',
        name: 'Second Branch',
      }),
    ).rejects.toThrow(ForbiddenException);

    await tenantsService.updateSubscription(regA.tenant.id, regA.adminUser.id, {
      planCode: 'GROWTH',
    });
    const branch2 = await orgService.createBranch(regA.tenant.id, regA.adminUser.id, {
      code: 'BR-2',
      name: 'South Clinic Branch',
      nameAr: 'فرع الجنوب',
    });
    const dept2 = await orgService.createDepartment(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      code: 'CARD',
      name: 'Cardiology',
    });
    const room2 = await orgService.createRoom(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      departmentId: dept2.id,
      code: 'RM-201',
      name: 'Cardio Room 1',
    });

    // 3b. User creation & 5-attempt lockout check
    const roles = await usersService.listRoles(regA.tenant.id);
    const nurseRole = roles.find((r) => r.code === 'NURSE')!;
    const nurseUser = await usersService.createUser(regA.tenant.id, regA.adminUser.id, {
      username: `nurse_${suffix}`,
      fullName: 'Nurse Layla',
      password: 'NursePass@123',
      roleId: nurseRole.id,
      branchId: branch2.id,
      mustChangePassword: false,
    });
    for (let i = 0; i < 5; i++) {
      await expect(
        authService.login(
          { username: nurseUser.username, password: 'WrongPassword!' },
          { ipAddress: '127.0.0.1' },
        ),
      ).rejects.toThrow(UnauthorizedException);
    }
    await expect(
      authService.login(
        { username: nurseUser.username, password: 'NursePass@123' },
        { ipAddress: '127.0.0.1' },
      ),
    ).rejects.toThrow(UnauthorizedException);

    // 4. Create Doctor + Schedule
    const doctor = await staffService.createDoctor(regA.tenant.id, regA.adminUser.id, {
      username: `dr_a_${suffix}`,
      email: `dr_a_${suffix}@clinic.test`,
      fullName: 'Dr. Omar Tariq',
      fullNameAr: 'د. عمر طارق',
      password: 'DoctorPass@123',
      primaryBranchId: branch2.id,
      departmentId: dept2.id,
      defaultRoomId: room2.id,
      specialization: 'Cardiology',
      licenseNumber: `LIC-${suffix}`,
      consultationFee: '250.00',
      consultationDurationMinutes: 30,
    });
    expect(doctor).toBeTruthy();

    await staffService.addSchedule(regA.tenant.id, regA.adminUser.id, doctor!.id, {
      branchId: branch2.id,
      roomId: room2.id,
      dayOfWeek: 4, // Thursday
      startTime: '09:00',
      endTime: '17:00',
      slotMinutes: 30,
    });

    // 5. Register Patient + Duplicate detection
    const patient = await patientsService.createPatient(
      regA.tenant.id,
      regA.adminUser.id,
      branch2.id,
      {
        fullName: 'Synthetic Patient One',
        fullNameAr: 'مريض تجريبي ١',
        gender: Gender.MALE,
        phone: `+96650000${String(suffix).slice(-4)}`,
        bloodGroup: 'A+',
        allergies: 'Penicillin',
      },
    );
    await expect(
      patientsService.createPatient(regA.tenant.id, regA.adminUser.id, branch2.id, {
        fullName: 'Duplicate Patient',
        phone: patient.phone,
      }),
    ).rejects.toThrow(ConflictException);

    // 6. Appointment Creation + Overlap Conflict Prevention
    const apptTime = new Date(Date.now() + 3600_000).toISOString();
    const appt = await appointmentsService.createAppointment(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      departmentId: dept2.id,
      roomId: room2.id,
      patientId: patient.id,
      doctorId: doctor!.id,
      scheduledAt: apptTime,
      durationMinutes: 30,
      reason: 'Chest pain checkup',
    });

    // Overlapping appointment for same doctor MUST fail
    await expect(
      appointmentsService.createAppointment(regA.tenant.id, regA.adminUser.id, {
        branchId: branch2.id,
        patientId: patient.id,
        doctorId: doctor!.id,
        scheduledAt: apptTime,
        durationMinutes: 30,
      }),
    ).rejects.toThrow(ConflictException);

    // 7. Check-in -> Auto Queue -> Start Consultation
    await appointmentsService.transitionStatus(
      regA.tenant.id,
      regA.adminUser.id,
      appt.id,
      AppointmentStatus.CHECKED_IN,
    );
    const queueList = await queueService.listQueue(regA.tenant.id, { branchId: branch2.id });
    expect(queueList.length).toBe(1);
    expect(queueList[0].tokenCode).toBe('Q-001');

    // 8. EMR Consultation + Vitals + Finalize + Immutable Amendment
    const consultation = await emrService.createConsultation(regA.tenant.id, doctor!.user.id, {
      branchId: branch2.id,
      appointmentId: appt.id,
      patientId: patient.id,
      doctorId: doctor!.id,
      roomId: room2.id,
      chiefComplaint: 'Mild chest discomfort',
      diagnoses: [{ icdCode: 'R07.9', description: 'Chest pain, unspecified', isPrimary: true }],
    });
    const vitals = await emrService.recordVitals(
      regA.tenant.id,
      doctor!.user.id,
      consultation!.id,
      {
        temperatureC: '37.1',
        bloodPressureSystolic: 120,
        bloodPressureDiastolic: 80,
        heartRate: 76,
        weightKg: '80',
        heightCm: '180',
      },
    );
    expect(vitals.bmi?.toFixed(2)).toBe('24.69');

    const medicalRecordId = consultation!.medicalRecord!.id;
    await emrService.finalizeRecord(regA.tenant.id, doctor!.user.id, medicalRecordId);

    // Direct overwrite on finalized EMR MUST fail
    await expect(
      emrService.updateDraft(regA.tenant.id, doctor!.user.id, medicalRecordId, {
        chiefComplaint: 'Silent overwrite attempt',
      }),
    ).rejects.toThrow(ConflictException);

    // Amendment workflow creates snapshot history and increments version
    const amended = await emrService.amendRecord(regA.tenant.id, doctor!.user.id, medicalRecordId, {
      reason: 'Added ECG follow-up note',
      followUpInstructions: 'Return in 7 days with ECG',
    });
    expect(amended.record.version).toBe(2);
    expect(amended.amendment.reason).toBe('Added ECG follow-up note');

    // 9. Prescription + Print Template + PDF
    const rx = await prescriptionsService.createPrescription(regA.tenant.id, doctor!.user.id, {
      consultationId: consultation!.id,
      language: 'bilingual',
      items: [
        {
          medicationName: 'Paracetamol 500mg',
          medicationNameAr: 'باراسيتامول ٥٠٠ ملغ',
          dosage: '500mg',
          frequency: 'Every 8 hours',
          duration: '5 days',
          route: 'Oral',
          quantity: '15',
        },
      ],
    });
    const pdf = await prescriptionsService.generatePdfBuffer(regA.tenant.id, rx.id);
    expect(pdf.buffer.subarray(0, 4).toString('ascii')).toBe('%PDF');

    // 10. Medical Service + Invoice + Partial Payment + Full Payment + Refund (Decimal exactness)
    const srv = await servicesService.createService(regA.tenant.id, regA.adminUser.id, {
      code: 'CONS-CARD',
      name: 'Cardiology Consultation',
      nameAr: 'استشارة قلبية',
      price: '250.00',
      taxRate: '15.00',
    });
    const inv = await billingService.createInvoice(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      patientId: patient.id,
      appointmentId: appt.id,
      consultationId: consultation!.id,
      items: [
        {
          serviceId: srv.id,
          description: srv.name,
          quantity: '1',
          unitPrice: '250.00',
          taxRate: '15.00',
        },
      ],
    });
    expect(inv.totalAmount.toFixed(2)).toBe('287.50');

    const pay1 = await billingService.recordPayment(regA.tenant.id, regA.adminUser.id, inv.id, {
      amount: '100.00',
      method: PaymentMethod.CASH,
    });
    expect(pay1.invoice.balanceDue.toFixed(2)).toBe('187.50');

    // Overpayment rejected
    await expect(
      billingService.recordPayment(regA.tenant.id, regA.adminUser.id, inv.id, {
        amount: '200.00',
        method: PaymentMethod.CARD,
      }),
    ).rejects.toThrow();

    const pay2 = await billingService.recordPayment(regA.tenant.id, regA.adminUser.id, inv.id, {
      amount: '187.50',
      method: PaymentMethod.CARD,
    });
    expect(pay2.invoice.balanceDue.toFixed(2)).toBe('0.00');
    expect(pay2.invoice.status).toBe('PAID');

    // 10b. Branch Expense creation + approval -> verifies Profit & Loss calculation
    const expCats = await expensesService.listCategories(regA.tenant.id);
    const exp = await expensesService.createExpense(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      categoryId: expCats[0].id,
      title: 'Medical Consumables',
      amount: '50.00',
    });
    await expensesService.approveExpense(regA.tenant.id, regA.adminUser.id, exp.id, {
      status: 'APPROVED',
    });

    // 11. Inventory + FEFO Batch + Transfer
    const units = await inventoryService.listUnits(regA.tenant.id);
    const medItem = await inventoryService.createItem(regA.tenant.id, regA.adminUser.id, {
      unitId: units[0].id,
      sku: `SKU-${suffix}`,
      name: 'Sterile Gauze Pack',
      costPrice: '5.00',
      sellingPrice: '10.00',
      reorderLevel: '5',
    });
    await inventoryService.adjustStock(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      itemId: medItem.id,
      type: StockMovementType.PURCHASE_IN,
      quantity: '20',
      batchNumber: 'B-001',
    });
    await inventoryService.adjustStock(regA.tenant.id, regA.adminUser.id, {
      branchId: branch2.id,
      itemId: medItem.id,
      type: StockMovementType.DISPENSE_OUT,
      quantity: '5',
    });
    await expect(
      inventoryService.adjustStock(regA.tenant.id, regA.adminUser.id, {
        branchId: branch2.id,
        itemId: medItem.id,
        type: StockMovementType.DISPENSE_OUT,
        quantity: '50',
      }),
    ).rejects.toThrow(ConflictException);

    // 12. Laboratory Workflow
    const labTest = await labService.createTest(regA.tenant.id, {
      code: `CBC-${suffix}`,
      name: 'Complete Blood Count',
      price: '120.00',
    });
    const labReq = await labService.createRequest(regA.tenant.id, doctor!.user.id, {
      branchId: branch2.id,
      patientId: patient.id,
      doctorId: doctor!.id,
      consultationId: consultation!.id,
      testId: labTest.id,
    });
    await labService.collectSample(regA.tenant.id, regA.adminUser.id, labReq.id);
    await labService.enterResult(regA.tenant.id, regA.adminUser.id, labReq.id, {
      resultValue: '6.8',
      unit: 'x10^9/L',
    });
    const approvedLab = await labService.approveResult(regA.tenant.id, doctor!.user.id, labReq.id);
    expect(approvedLab.status).toBe(LabRequestStatus.APPROVED);

    // 13. Dashboard & Reports from real PostgreSQL queries
    const dash = await dashboardService.getDashboard(regA.tenant.id);
    expect(dash.kpis.totalPatients).toBe(1);
    expect(dash.kpis.completedConsultations).toBe(1);
    expect(dash.kpis.dailyRevenue).toBe('287.50');

    const plReport = await reportsService.generateReport(regA.tenant.id, 'profit-loss', {});
    expect(plReport.summary.netRevenue).toBe('287.50');
    expect(plReport.summary.approvedExpenses).toBe('50.00');
    expect(plReport.summary.netProfit).toBe('237.50');

    // 14. CROSS-TENANT ISOLATION & POSTGRESQL RLS VERIFICATION
    // Tenant B trying to read or manipulate Tenant A's patient, medical record, or invoice MUST fail
    await expect(patientsService.getPatient(regB.tenant.id, patient.id)).rejects.toThrow();
    await expect(emrService.getMedicalRecord(regB.tenant.id, medicalRecordId)).rejects.toThrow();
    await expect(billingService.getInvoice(regB.tenant.id, inv.id)).rejects.toThrow();

    // Direct PostgreSQL RLS test under Tenant B context
    const leakedPatients = await prisma.runInTenantContext(regB.tenant.id, null, async (tx) => {
      const roleCheck = await tx.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
      expect(roleCheck[0].current_user).toBe('erad_clinic_app');
      return tx.patient.findMany({ where: { id: patient.id } });
    });
    expect(leakedPatients).toHaveLength(0);

    await expect(
      prisma.runInTenantContext(regB.tenant.id, null, (tx) =>
        tx.patient.create({
          data: {
            tenantId: regA.tenant.id,
            patientNumber: 'INTRUDER-001',
            fullName: 'Intruder',
            phone: '000',
          },
        }),
      ),
    ).rejects.toThrow();

    // 15. Offline Sync Push & Pull verification
    const device = await syncService.registerDevice(regA.tenant.id, {
      branchId: branch2.id,
      deviceName: 'Clinic-FrontDesk-1',
      platform: 'windows',
    });
    const pushRes = await syncService.push(regA.tenant.id, regA.adminUser.id, branch2.id, ['*'], {
      deviceId: device.id,
      items: [
        {
          idempotencyKey: `idem-${suffix}`,
          entityType: 'PATIENT_CREATE',
          entityId: 'local-pat-1',
          payload: {
            fullName: 'Offline Queued Patient',
            phone: `+96651111${String(suffix).slice(-4)}`,
          },
        },
      ],
    });
    expect(pushRes.results[0].status).toBe('ACKED');
    const pullRes = await syncService.pull(regA.tenant.id);
    expect(pullRes.deltas.patients.length).toBeGreaterThanOrEqual(2);
  });
});
