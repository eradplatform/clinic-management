import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';
import '../../features/auth/presentation/auth_provider.dart';
import '../storage/local_kv_storage.dart';

const demoWebAccessToken = 'demo-web-session';

/// Browser-local demo store activated exclusively for `demo` / `demo123` on Web.
/// Real authenticated accounts and mobile/desktop sessions bypass this completely.
class DemoClinicWebStore {
  DemoClinicWebStore._();
  static final DemoClinicWebStore instance = DemoClinicWebStore._();
  static const _uuid = Uuid();
  static const _prefix = 'demo_clinic_web_v1_';

  bool _seeded = false;

  List<Map<String, dynamic>> _readList(String key) {
    final raw = readLocalKv('$_prefix$key');
    if (raw == null || raw.isEmpty) return [];
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List) {
        return decoded
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
    } catch (_) {}
    return [];
  }

  void _writeList(String key, List<Map<String, dynamic>> items) {
    writeLocalKv('$_prefix$key', jsonEncode(items));
  }

  void ensureSeeded() {
    if (_seeded && _readList('branches').isNotEmpty) return;
    _seeded = true;
    if (_readList('branches').isNotEmpty) return;

    final now = DateTime.now();
    final todayIso = now.toIso8601String();
    final inOneHourIso = now.add(const Duration(hours: 1)).toIso8601String();
    final inTwoHoursIso = now.add(const Duration(hours: 2)).toIso8601String();
    final yestIso = now.subtract(const Duration(days: 1)).toIso8601String();

    _writeList('branches', [
      {
        'id': 'branch-main',
        'code': 'MAIN',
        'name': 'Main Medical Center',
        'nameAr': 'المركز الطبي الرئيسي',
        'isMain': true,
        'isActive': true,
      },
      {
        'id': 'branch-north',
        'code': 'NORTH',
        'name': 'North Clinic Branch',
        'nameAr': 'فرع العيادات الشمالي',
        'isMain': false,
        'isActive': true,
      },
    ]);

    _writeList('departments', [
      {
        'id': 'dept-im',
        'branchId': 'branch-main',
        'code': 'DEPT-IM',
        'name': 'Internal Medicine',
        'nameAr': 'الباطنية',
      },
      {
        'id': 'dept-ped',
        'branchId': 'branch-main',
        'code': 'DEPT-PED',
        'name': 'Pediatrics',
        'nameAr': 'طب الأطفال',
      },
      {
        'id': 'dept-card',
        'branchId': 'branch-north',
        'code': 'DEPT-CARD',
        'name': 'Cardiology',
        'nameAr': 'القلب والأوعية',
      },
    ]);

    _writeList('rooms', [
      {
        'id': 'room-101',
        'branchId': 'branch-main',
        'code': 'RM-101',
        'name': 'Clinic Room 101',
        'nameAr': 'عيادة 101',
        'roomType': 'CONSULTATION',
      },
      {
        'id': 'room-102',
        'branchId': 'branch-main',
        'code': 'RM-102',
        'name': 'Pediatrics Room 102',
        'nameAr': 'عيادة الأطفال 102',
        'roomType': 'CONSULTATION',
      },
      {
        'id': 'room-lab',
        'branchId': 'branch-main',
        'code': 'LAB-01',
        'name': 'Central Lab Room',
        'nameAr': 'غرفة المختبر المركزي',
        'roomType': 'LAB',
      },
    ]);

    _writeList('roles', [
      {
        'id': 'role-owner',
        'code': 'TENANT_OWNER',
        'name': 'Tenant Owner',
        'nameAr': 'مالك المنشأة',
        'permissionsCount': 58,
      },
      {
        'id': 'role-doctor',
        'code': 'DOCTOR',
        'name': 'Doctor',
        'nameAr': 'طبيب',
        'permissionsCount': 24,
      },
      {
        'id': 'role-nurse',
        'code': 'NURSE',
        'name': 'Nurse',
        'nameAr': 'ممرض',
        'permissionsCount': 16,
      },
      {
        'id': 'role-recep',
        'code': 'RECEPTIONIST',
        'name': 'Receptionist',
        'nameAr': 'موظف استقبال',
        'permissionsCount': 18,
      },
      {
        'id': 'role-acct',
        'code': 'ACCOUNTANT',
        'name': 'Accountant',
        'nameAr': 'محاسب',
        'permissionsCount': 14,
      },
      {
        'id': 'role-lab',
        'code': 'LAB_TECHNICIAN',
        'name': 'Laboratory Technician',
        'nameAr': 'فني مختبر',
        'permissionsCount': 10,
      },
    ]);

    _writeList('users', [
      {
        'id': 'user-demo-owner',
        'username': 'demo',
        'fullName': 'Dr. Demo Clinic Owner',
        'fullNameAr': 'د. مدير العيادة التجريبية',
        'email': 'demo@clinicos.erad.dpdns.org',
        'status': 'ACTIVE',
        'role': {'code': 'TENANT_OWNER', 'name': 'Tenant Owner'},
        'branch': {'id': 'branch-main', 'name': 'Main Medical Center'},
      },
      {
        'id': 'user-doc-1',
        'username': 'dr.tariq',
        'fullName': 'Dr. Tariq Al-Harbi',
        'fullNameAr': 'د. طارق الحربي',
        'email': 'tariq@clinicos.erad.dpdns.org',
        'status': 'ACTIVE',
        'role': {'code': 'DOCTOR', 'name': 'Doctor'},
        'branch': {'id': 'branch-main', 'name': 'Main Medical Center'},
      },
      {
        'id': 'user-doc-2',
        'username': 'dr.sara',
        'fullName': 'Dr. Sara Al-Qahtani',
        'fullNameAr': 'د. سارة القحطاني',
        'email': 'sara@clinicos.erad.dpdns.org',
        'status': 'ACTIVE',
        'role': {'code': 'DOCTOR', 'name': 'Doctor'},
        'branch': {'id': 'branch-main', 'name': 'Main Medical Center'},
      },
    ]);

    _writeList('doctors', [
      {
        'id': 'doc-1',
        'primaryBranchId': 'branch-main',
        'specialization': 'Internal Medicine',
        'specializationAr': 'الطب الباطني',
        'licenseNumber': 'MED-2026-4410',
        'consultationFee': '180.00',
        'isAvailable': true,
        'user': {
          'id': 'user-doc-1',
          'fullName': 'Dr. Tariq Al-Harbi',
          'fullNameAr': 'د. طارق الحربي',
        },
      },
      {
        'id': 'doc-2',
        'primaryBranchId': 'branch-main',
        'specialization': 'Pediatrics',
        'specializationAr': 'طب الأطفال',
        'licenseNumber': 'MED-2026-5521',
        'consultationFee': '160.00',
        'isAvailable': true,
        'user': {
          'id': 'user-doc-2',
          'fullName': 'Dr. Sara Al-Qahtani',
          'fullNameAr': 'د. سارة القحطاني',
        },
      },
    ]);

    _writeList('staff', [
      {
        'id': 'staff-1',
        'branchId': 'branch-main',
        'staffType': 'NURSE',
        'jobTitle': 'Head Triage Nurse',
        'jobTitleAr': 'رئيسة تمريض الفرز',
        'user': {
          'fullName': 'Noura Al-Otaibi',
          'fullNameAr': 'نورة العتيبي',
        },
      },
      {
        'id': 'staff-2',
        'branchId': 'branch-main',
        'staffType': 'LAB_TECHNICIAN',
        'jobTitle': 'Senior Lab Specialist',
        'jobTitleAr': 'أخصائي مختبر أول',
        'user': {
          'fullName': 'Khalid Al-Zahrani',
          'fullNameAr': 'خالد الزهراني',
        },
      },
    ]);

    _writeList('patients', [
      {
        'id': 'pat-1',
        'branchId': 'branch-main',
        'patientNumber': 'PT-1001',
        'fullName': 'Abdullah Mohammed Al-Saeed',
        'fullNameAr': 'عبدالله محمد السعيد',
        'gender': 'MALE',
        'phone': '+966501112233',
        'bloodGroup': 'O+',
        'allergies': 'Penicillin',
        'chronicConditions': 'Hypertension',
        'createdAt': todayIso,
      },
      {
        'id': 'pat-2',
        'branchId': 'branch-main',
        'patientNumber': 'PT-1002',
        'fullName': 'Fatima Hassan Al-Dosari',
        'fullNameAr': 'فاطمة حسن الدوسري',
        'gender': 'FEMALE',
        'phone': '+966504445566',
        'bloodGroup': 'A+',
        'allergies': null,
        'chronicConditions': 'Asthma',
        'createdAt': todayIso,
      },
      {
        'id': 'pat-3',
        'branchId': 'branch-main',
        'patientNumber': 'PT-1003',
        'fullName': 'Omar Khalid Al-Rashid',
        'fullNameAr': 'عمر خالد الراشد',
        'gender': 'MALE',
        'phone': '+966507778899',
        'bloodGroup': 'B+',
        'allergies': 'Sulfa drugs',
        'chronicConditions': null,
        'createdAt': yestIso,
      },
    ]);

    _writeList('appointments', [
      {
        'id': 'appt-1',
        'branchId': 'branch-main',
        'appointmentNumber': 'APT-2026-001',
        'patientId': 'pat-1',
        'doctorId': 'doc-1',
        'scheduledAt': todayIso,
        'durationMinutes': 30,
        'status': 'COMPLETED',
        'reason': 'Blood pressure follow-up',
        'patient': {
          'id': 'pat-1',
          'patientNumber': 'PT-1001',
          'fullName': 'Abdullah Mohammed Al-Saeed',
          'fullNameAr': 'عبدالله محمد السعيد',
        },
        'doctor': {
          'id': 'doc-1',
          'user': {
            'fullName': 'Dr. Tariq Al-Harbi',
            'fullNameAr': 'د. طارق الحربي',
          },
        },
      },
      {
        'id': 'appt-2',
        'branchId': 'branch-main',
        'appointmentNumber': 'APT-2026-002',
        'patientId': 'pat-2',
        'doctorId': 'doc-2',
        'scheduledAt': inOneHourIso,
        'durationMinutes': 30,
        'status': 'CONFIRMED',
        'reason': 'Respiratory checkup',
        'patient': {
          'id': 'pat-2',
          'patientNumber': 'PT-1002',
          'fullName': 'Fatima Hassan Al-Dosari',
          'fullNameAr': 'فاطمة حسن الدوسري',
        },
        'doctor': {
          'id': 'doc-2',
          'user': {
            'fullName': 'Dr. Sara Al-Qahtani',
            'fullNameAr': 'د. سارة القحطاني',
          },
        },
      },
      {
        'id': 'appt-3',
        'branchId': 'branch-main',
        'appointmentNumber': 'APT-2026-003',
        'patientId': 'pat-3',
        'doctorId': 'doc-1',
        'scheduledAt': inTwoHoursIso,
        'durationMinutes': 30,
        'status': 'CHECKED_IN',
        'reason': 'Annual wellness consultation',
        'patient': {
          'id': 'pat-3',
          'patientNumber': 'PT-1003',
          'fullName': 'Omar Khalid Al-Rashid',
          'fullNameAr': 'عمر خالد الراشد',
        },
        'doctor': {
          'id': 'doc-1',
          'user': {
            'fullName': 'Dr. Tariq Al-Harbi',
            'fullNameAr': 'د. طارق الحربي',
          },
        },
      },
    ]);

    _writeList('queue', [
      {
        'id': 'q-1',
        'branchId': 'branch-main',
        'queueNumber': 101,
        'ticketCode': 'A-101',
        'priority': 'URGENT',
        'status': 'WAITING',
        'patientId': 'pat-3',
        'doctorId': 'doc-1',
        'patient': {
          'id': 'pat-3',
          'fullName': 'Omar Khalid Al-Rashid',
          'fullNameAr': 'عمر خالد الراشد',
        },
        'doctor': {
          'id': 'doc-1',
          'user': {'fullName': 'Dr. Tariq Al-Harbi'},
        },
        'room': {'code': 'RM-101', 'nameAr': 'عيادة 101'},
      },
      {
        'id': 'q-2',
        'branchId': 'branch-main',
        'queueNumber': 102,
        'ticketCode': 'A-102',
        'priority': 'NORMAL',
        'status': 'CALLED',
        'patientId': 'pat-2',
        'doctorId': 'doc-2',
        'patient': {
          'id': 'pat-2',
          'fullName': 'Fatima Hassan Al-Dosari',
          'fullNameAr': 'فاطمة حسن الدوسري',
        },
        'doctor': {
          'id': 'doc-2',
          'user': {'fullName': 'Dr. Sara Al-Qahtani'},
        },
        'room': {'code': 'RM-102', 'nameAr': 'عيادة الأطفال 102'},
      },
    ]);

    _writeList('consultations', [
      {
        'id': 'cons-1',
        'branchId': 'branch-main',
        'patientId': 'pat-1',
        'doctorId': 'doc-1',
        'status': 'FINALIZED',
        'createdAt': todayIso,
        'patient': {
          'id': 'pat-1',
          'patientNumber': 'PT-1001',
          'fullName': 'Abdullah Mohammed Al-Saeed',
        },
        'doctor': {
          'id': 'doc-1',
          'licenseNumber': 'MED-2026-4410',
          'user': {'fullName': 'Dr. Tariq Al-Harbi'},
        },
        'medicalRecord': {
          'id': 'mr-1',
          'chiefComplaint': 'Routine blood pressure evaluation',
          'assessment': 'Controlled stage 1 hypertension',
          'treatmentPlan': 'Continue Amlodipine 5mg OD & low-sodium diet',
          'isFinalized': true,
          'version': 1,
        },
      },
    ]);

    _writeList('prescriptions', [
      {
        'id': 'rx-1',
        'prescriptionNumber': 'RX-2026-001',
        'consultationId': 'cons-1',
        'patientId': 'pat-1',
        'doctorId': 'doc-1',
        'issuedAt': todayIso,
        'patient': {
          'id': 'pat-1',
          'patientNumber': 'PT-1001',
          'fullName': 'Abdullah Mohammed Al-Saeed',
        },
        'doctor': {
          'id': 'doc-1',
          'licenseNumber': 'MED-2026-4410',
          'user': {'fullName': 'Dr. Tariq Al-Harbi'},
        },
        'items': [
          {
            'lineNo': 1,
            'medicationName': 'Amlodipine 5mg',
            'dosage': '5mg',
            'frequency': 'Once daily',
            'duration': '30 days',
            'instructions': 'Take every morning with water',
          },
          {
            'lineNo': 2,
            'medicationName': 'Paracetamol 500mg',
            'dosage': '500mg',
            'frequency': 'As needed (max 3/day)',
            'duration': '5 days',
            'instructions': 'After meals',
          },
        ],
      },
    ]);

    _writeList('services', [
      {
        'id': 'srv-1',
        'code': 'SRV-CONS',
        'name': 'Specialist Consultation',
        'nameAr': 'استشارة طبيب أخصائي',
        'serviceType': 'CONSULTATION',
        'basePrice': '180.00',
        'taxRatePercent': '0.00',
        'isActive': true,
      },
      {
        'id': 'srv-2',
        'code': 'SRV-CBC',
        'name': 'Complete Blood Count (CBC)',
        'nameAr': 'تحليل صورة دم كاملة',
        'serviceType': 'LABORATORY',
        'basePrice': '95.00',
        'taxRatePercent': '0.00',
        'isActive': true,
      },
      {
        'id': 'srv-3',
        'code': 'SRV-ECG',
        'name': '12-Lead Electrocardiogram',
        'nameAr': 'تخطيط قلب كهربائي',
        'serviceType': 'PROCEDURE',
        'basePrice': '140.00',
        'taxRatePercent': '0.00',
        'isActive': true,
      },
    ]);

    _writeList('lab_catalog', [
      {
        'id': 'lab-test-1',
        'code': 'LAB-CBC',
        'name': 'Complete Blood Count (CBC)',
        'nameAr': 'تحليل صورة دم كاملة',
        'sampleType': 'Whole Blood (EDTA)',
        'price': '95.00',
        'normalRangeText': 'WBC 4.0-11.0 x10^9/L',
      },
      {
        'id': 'lab-test-2',
        'code': 'LAB-HBA1C',
        'name': 'HbA1c Glycated Hemoglobin',
        'nameAr': 'السكر التراكمي',
        'sampleType': 'Whole Blood',
        'price': '110.00',
        'normalRangeText': '4.0% - 5.6%',
      },
    ]);

    _writeList('lab_requests', [
      {
        'id': 'lab-req-1',
        'branchId': 'branch-main',
        'requestNumber': 'LAB-2026-001',
        'patientId': 'pat-1',
        'testId': 'lab-test-2',
        'status': 'APPROVED',
        'patient': {
          'id': 'pat-1',
          'fullName': 'Abdullah Mohammed Al-Saeed',
        },
        'test': {
          'id': 'lab-test-2',
          'name': 'HbA1c Glycated Hemoglobin',
        },
        'result': {
          'resultValue': '5.4',
          'unit': '%',
          'interpretation': 'NORMAL',
          'notes': 'Within target range',
        },
      },
      {
        'id': 'lab-req-2',
        'branchId': 'branch-main',
        'requestNumber': 'LAB-2026-002',
        'patientId': 'pat-2',
        'testId': 'lab-test-1',
        'status': 'SAMPLE_COLLECTED',
        'patient': {
          'id': 'pat-2',
          'fullName': 'Fatima Hassan Al-Dosari',
        },
        'test': {
          'id': 'lab-test-1',
          'name': 'Complete Blood Count (CBC)',
        },
        'result': null,
      },
    ]);

    _writeList('invoices', [
      {
        'id': 'inv-1',
        'branchId': 'branch-main',
        'invoiceNumber': 'INV-2026-001',
        'patientId': 'pat-1',
        'totalAmount': '290.00',
        'paidAmount': '290.00',
        'refundedAmount': '0.00',
        'balanceDue': '0.00',
        'status': 'PAID',
        'issuedAt': todayIso,
        'patient': {
          'id': 'pat-1',
          'fullName': 'Abdullah Mohammed Al-Saeed',
        },
      },
      {
        'id': 'inv-2',
        'branchId': 'branch-main',
        'invoiceNumber': 'INV-2026-002',
        'patientId': 'pat-2',
        'totalAmount': '255.00',
        'paidAmount': '100.00',
        'refundedAmount': '0.00',
        'balanceDue': '155.00',
        'status': 'PARTIALLY_PAID',
        'issuedAt': todayIso,
        'patient': {
          'id': 'pat-2',
          'fullName': 'Fatima Hassan Al-Dosari',
        },
      },
    ]);

    _writeList('expense_categories', [
      {
        'id': 'exp-cat-1',
        'name': 'Medical Supplies',
        'nameAr': 'مستلزمات طبية'
      },
      {
        'id': 'exp-cat-2',
        'name': 'Utilities & Maintenance',
        'nameAr': 'المرافق والصيانة'
      },
    ]);

    _writeList('expenses', [
      {
        'id': 'exp-1',
        'branchId': 'branch-main',
        'expenseNumber': 'EXP-2026-001',
        'title': 'Sterile Gloves & Syringes Restock',
        'amount': '420.00',
        'status': 'APPROVED',
        'category': {'id': 'exp-cat-1', 'name': 'Medical Supplies'},
      },
      {
        'id': 'exp-2',
        'branchId': 'branch-main',
        'expenseNumber': 'EXP-2026-002',
        'title': 'Lab Analyzer Calibration',
        'amount': '350.00',
        'status': 'PENDING',
        'category': {'id': 'exp-cat-2', 'name': 'Utilities & Maintenance'},
      },
    ]);

    _writeList('inventory_units', [
      {'id': 'unit-box', 'symbol': 'BOX', 'name': 'Box'},
      {'id': 'unit-pcs', 'symbol': 'PCS', 'name': 'Piece'},
    ]);

    _writeList('inventory_items', [
      {
        'id': 'inv-item-1',
        'sku': 'MED-AML-5',
        'name': 'Amlodipine 5mg Tablets',
        'nameAr': 'أملوديبين 5 ملغ أقراص',
        'itemType': 'MEDICINE',
        'totalStock': 140,
        'reorderLevel': 30,
        'isLowStock': false,
        'unit': {'id': 'unit-box', 'symbol': 'BOX'},
      },
      {
        'id': 'inv-item-2',
        'sku': 'SUP-SYR-5ML',
        'name': 'Sterile Syringe 5ml',
        'nameAr': 'محقنة معقمة 5 مل',
        'itemType': 'CONSUMABLE',
        'totalStock': 18,
        'reorderLevel': 50,
        'isLowStock': true,
        'unit': {'id': 'unit-pcs', 'symbol': 'PCS'},
      },
    ]);

    _writeList('notifications', [
      {
        'id': 'notif-1',
        'title': 'Queue Ticket A-101 Waiting',
        'titleAr': 'المريض A-101 في انتظار الكشف',
        'body': 'Omar Khalid checked in for Internal Medicine (Room 101).',
        'bodyAr': 'تم تسجيل حضور عمر خالد لعيادة الباطنية (غرفة 101).',
        'isRead': false,
        'createdAt': todayIso,
      },
      {
        'id': 'notif-2',
        'title': 'Low Stock Alert: Sterile Syringe 5ml',
        'titleAr': 'تنبيه نقص مخزون: محقنة معقمة 5 مل',
        'body': 'Remaining balance is 18 PCS (below reorder threshold 50).',
        'bodyAr': 'الرصيد المتبقي 18 قطعة (أقل من حد إعادة الطلب 50).',
        'isRead': false,
        'createdAt': todayIso,
      },
    ]);

    _writeList('audit_logs', [
      {
        'id': 'aud-1',
        'action': 'TENANT_DEMO_INITIALIZED',
        'entityType': 'Tenant',
        'entityId': 'demo-clinic-tenant',
        'createdAt': todayIso,
      },
      {
        'id': 'aud-2',
        'action': 'MEDICAL_RECORD_FINALIZED',
        'entityType': 'MedicalRecord',
        'entityId': 'mr-1',
        'createdAt': todayIso,
      },
    ]);
  }

  dynamic handleRequest(RequestOptions options) {
    ensureSeeded();
    final path = options.path.split('?').first;
    final method = options.method.toUpperCase();
    final body = options.data is Map
        ? Map<String, dynamic>.from(options.data as Map)
        : <String, dynamic>{};

    // Organization & Tenant settings
    if (method == 'GET' && path == '/organization/current') {
      return {
        'tenant': {
          'id': 'demo-clinic-tenant',
          'name': 'Al-Shifa Demo Medical Center',
          'nameAr': 'مركز الشفاء الطبي (عرض تجريبي)',
          'defaultCurrency': 'SAR',
        },
        'branches': _readList('branches'),
        'departments': _readList('departments'),
        'rooms': _readList('rooms'),
      };
    }
    if (method == 'GET' && path == '/tenants/current') {
      return {
        'tenant': {
          'id': 'demo-clinic-tenant',
          'slug': 'demo-clinic',
          'name': 'Al-Shifa Demo Medical Center',
          'nameAr': 'مركز الشفاء الطبي (عرض تجريبي)',
          'defaultCurrency': 'SAR',
          'timezone': 'Asia/Riyadh',
        },
        'subscription': {
          'status': 'ACTIVE',
          'plan': {
            'code': 'ENTERPRISE',
            'name': 'Enterprise Healthcare SaaS',
            'maxBranches': 25,
            'maxUsers': 200,
            'maxDoctors': 100,
            'maxPatients': 50000,
          },
        },
        'usage': {
          'branches': _readList('branches').length,
          'users': _readList('users').length,
          'doctors': _readList('doctors').length,
          'patients': _readList('patients').length,
        },
      };
    }

    // Dashboard
    if (method == 'GET' && path == '/dashboard') {
      final appts = _readList('appointments');
      final patients = _readList('patients');
      final queue = _readList('queue');
      final invoices = _readList('invoices');
      final doctors = _readList('doctors');
      final branches = _readList('branches');
      double revenue = 0;
      double outstanding = 0;
      for (final inv in invoices) {
        revenue += double.tryParse('${inv['paidAmount']}') ?? 0;
        outstanding += double.tryParse('${inv['balanceDue']}') ?? 0;
      }
      return {
        'kpis': {
          'todaysAppointments': appts.length,
          'waitingPatients':
              queue.where((q) => q['status'] == 'WAITING').length,
          'completedConsultations':
              appts.where((a) => a['status'] == 'COMPLETED').length,
          'cancelledAppointments':
              appts.where((a) => a['status'] == 'CANCELLED').length,
          'totalPatients': patients.length,
          'newPatients': patients.length,
          'dailyRevenue': revenue.toStringAsFixed(2),
          'outstandingPayments': outstanding.toStringAsFixed(2),
        },
        'revenueChart': [
          {'date': 'D-5', 'amount': 820},
          {'date': 'D-4', 'amount': 1140},
          {'date': 'D-3', 'amount': 960},
          {'date': 'D-2', 'amount': 1420},
          {'date': 'D-1', 'amount': 1290},
          {'date': 'Today', 'amount': revenue},
        ],
        'doctorPerformance': [
          for (final d in doctors)
            {
              'name': d['user']?['fullName'] ?? '',
              'nameAr':
                  d['user']?['fullNameAr'] ?? d['user']?['fullName'] ?? '',
              'specialization': d['specialization'] ?? '',
              'specializationAr':
                  d['specializationAr'] ?? d['specialization'] ?? '',
              'consultations': appts
                  .where((a) =>
                      a['doctorId'] == d['id'] && a['status'] == 'COMPLETED')
                  .length,
              'appointments':
                  appts.where((a) => a['doctorId'] == d['id']).length,
            },
        ],
        'branchPerformance': [
          for (final b in branches)
            {
              'name': b['name'],
              'nameAr': b['nameAr'],
              'appointments':
                  appts.where((a) => a['branchId'] == b['id']).length,
              'revenue':
                  b['isMain'] == true ? revenue.toStringAsFixed(2) : '0.00',
            },
        ],
        'upcomingAppointments': appts.take(5).toList(),
        'recentActivities': _readList('audit_logs').take(5).toList(),
      };
    }

    // Patients
    if (method == 'GET' && path == '/patients') {
      final list = _readList('patients');
      return {
        'items': list,
        'meta': {'total': list.length, 'page': 1, 'limit': 100},
      };
    }
    if (method == 'POST' && path == '/patients') {
      final list = _readList('patients');
      final item = {
        'id': 'pat-${_uuid.v4().substring(0, 8)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'patientNumber': 'PT-${1001 + list.length}',
        'fullName': body['fullName'] ?? 'New Patient',
        'fullNameAr': body['fullNameAr'] ?? body['fullName'],
        'gender': body['gender'] ?? 'MALE',
        'phone': body['phone'] ?? '',
        'bloodGroup': body['bloodGroup'],
        'allergies': body['allergies'],
        'chronicConditions': body['chronicConditions'],
        'createdAt': DateTime.now().toIso8601String(),
      };
      _writeList('patients', [item, ...list]);
      return item;
    }
    final timelineMatch =
        RegExp(r'^/patients/([^/]+)/timeline$').firstMatch(path);
    if (method == 'GET' && timelineMatch != null) {
      final pid = timelineMatch.group(1)!;
      final patient = _readList('patients').firstWhere(
        (p) => p['id'] == pid,
        orElse: () => {'id': pid, 'fullName': 'Patient', 'patientNumber': '-'},
      );
      return {
        'patient': patient,
        'appointments': _readList('appointments')
            .where((a) => a['patientId'] == pid)
            .toList(),
        'consultations': _readList('consultations')
            .where((c) => c['patientId'] == pid)
            .toList(),
        'labRequests': _readList('lab_requests')
            .where((l) => l['patientId'] == pid)
            .toList(),
        'invoices':
            _readList('invoices').where((i) => i['patientId'] == pid).toList(),
      };
    }

    // Appointments
    if (method == 'GET' && path == '/appointments') {
      final list = _readList('appointments');
      return {
        'items': list,
        'meta': {'total': list.length, 'page': 1, 'limit': 100},
      };
    }
    if (method == 'POST' && path == '/appointments') {
      final list = _readList('appointments');
      final patient = _readList('patients').firstWhere(
        (p) => p['id'] == body['patientId'],
        orElse: () => {'fullName': 'Patient', 'patientNumber': '-'},
      );
      final doctor = _readList('doctors').firstWhere(
        (d) => d['id'] == body['doctorId'],
        orElse: () => {
          'user': {'fullName': 'Doctor'}
        },
      );
      final item = {
        'id': 'appt-${_uuid.v4().substring(0, 8)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'appointmentNumber':
            'APT-2026-${(list.length + 1).toString().padLeft(3, '0')}',
        'patientId': body['patientId'],
        'doctorId': body['doctorId'],
        'scheduledAt': body['scheduledAt'] ?? DateTime.now().toIso8601String(),
        'durationMinutes': body['durationMinutes'] ?? 30,
        'status': 'SCHEDULED',
        'reason': body['reason'] ?? '',
        'patient': patient,
        'doctor': doctor,
      };
      _writeList('appointments', [item, ...list]);
      return item;
    }
    final apptActionMatch =
        RegExp(r'^/appointments/([^/]+)/([^/]+)$').firstMatch(path);
    if (method == 'POST' && apptActionMatch != null) {
      final id = apptActionMatch.group(1)!;
      final action = apptActionMatch.group(2)!;
      final statusMap = {
        'confirm': 'CONFIRMED',
        'check-in': 'CHECKED_IN',
        'start': 'IN_CONSULTATION',
        'complete': 'COMPLETED',
        'cancel': 'CANCELLED',
        'no-show': 'NO_SHOW',
      };
      final list = _readList('appointments');
      for (final a in list) {
        if (a['id'] == id) a['status'] = statusMap[action] ?? a['status'];
      }
      _writeList('appointments', list);
      return list.firstWhere((a) => a['id'] == id, orElse: () => {'id': id});
    }

    // Queue
    if (method == 'GET' && path == '/queue') {
      return _readList('queue');
    }
    if (method == 'POST' && path == '/queue') {
      final list = _readList('queue');
      final patient = _readList('patients').firstWhere(
        (p) => p['id'] == body['patientId'],
        orElse: () => {'fullName': 'Patient'},
      );
      final doctor = _readList('doctors').firstWhere(
        (d) => d['id'] == body['doctorId'],
        orElse: () => {
          'user': {'fullName': 'Doctor'}
        },
      );
      final num = 101 + list.length;
      final item = {
        'id': 'q-${_uuid.v4().substring(0, 8)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'queueNumber': num,
        'ticketCode': 'A-$num',
        'priority': body['priority'] ?? 'NORMAL',
        'status': 'WAITING',
        'patientId': body['patientId'],
        'doctorId': body['doctorId'],
        'patient': patient,
        'doctor': doctor,
        'room': {'code': 'RM-101', 'nameAr': 'عيادة 101'},
      };
      _writeList('queue', [...list, item]);
      return item;
    }
    final queueStatusMatch =
        RegExp(r'^/queue/([^/]+)/status$').firstMatch(path);
    if (method == 'PATCH' && queueStatusMatch != null) {
      final id = queueStatusMatch.group(1)!;
      final list = _readList('queue');
      for (final q in list) {
        if (q['id'] == id) q['status'] = body['status'] ?? q['status'];
      }
      _writeList('queue', list);
      return list.firstWhere((q) => q['id'] == id, orElse: () => {'id': id});
    }

    // Doctors & Staff
    if (method == 'GET' && path == '/doctors') return _readList('doctors');
    if (method == 'POST' && path == '/doctors') {
      final list = _readList('doctors');
      final item = {
        'id': 'doc-${_uuid.v4().substring(0, 8)}',
        'primaryBranchId': body['primaryBranchId'] ?? 'branch-main',
        'specialization': body['specialization'] ?? 'General Practice',
        'specializationAr': body['specialization'] ?? 'طب عام',
        'licenseNumber': body['licenseNumber'] ?? 'MED-${20260 + list.length}',
        'consultationFee': body['consultationFee']?.toString() ?? '150.00',
        'isAvailable': true,
        'user': {
          'id': 'user-${_uuid.v4().substring(0, 6)}',
          'fullName': body['fullName'] ?? 'Doctor',
          'fullNameAr': body['fullName'] ?? 'طبيب',
        },
      };
      _writeList('doctors', [...list, item]);
      return item;
    }
    if (method == 'GET' && path == '/staff') return _readList('staff');
    if (method == 'POST' && path == '/staff') {
      final list = _readList('staff');
      final item = {
        'id': 'staff-${_uuid.v4().substring(0, 8)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'staffType': body['staffType'] ?? 'NURSE',
        'jobTitle': body['jobTitle'] ?? 'Staff',
        'jobTitleAr': body['jobTitle'] ?? 'موظف',
        'user': {
          'fullName': body['fullName'] ?? 'Staff Member',
          'fullNameAr': body['fullName'] ?? 'عضو طاقم',
        },
      };
      _writeList('staff', [...list, item]);
      return item;
    }

    // Consultations & EMR
    if (method == 'GET' && path == '/consultations') {
      return _readList('consultations');
    }
    if (method == 'POST' && path == '/consultations') {
      final list = _readList('consultations');
      final patient = _readList('patients').firstWhere(
        (p) => p['id'] == body['patientId'],
        orElse: () => {'fullName': 'Patient', 'patientNumber': '-'},
      );
      final doctor = _readList('doctors').firstWhere(
        (d) => d['id'] == body['doctorId'],
        orElse: () => {
          'licenseNumber': 'MED-001',
          'user': {'fullName': 'Doctor'}
        },
      );
      final mrId = 'mr-${_uuid.v4().substring(0, 8)}';
      final item = {
        'id': 'cons-${_uuid.v4().substring(0, 8)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'patientId': body['patientId'],
        'doctorId': body['doctorId'],
        'status': 'OPEN',
        'createdAt': DateTime.now().toIso8601String(),
        'patient': patient,
        'doctor': doctor,
        'medicalRecord': {
          'id': mrId,
          'chiefComplaint': body['chiefComplaint'] ?? '',
          'assessment': body['assessment'] ?? '',
          'treatmentPlan': body['treatmentPlan'] ?? '',
          'isFinalized': false,
          'version': 1,
        },
      };
      _writeList('consultations', [item, ...list]);
      return item;
    }
    final vitalsMatch =
        RegExp(r'^/consultations/([^/]+)/vitals$').firstMatch(path);
    if (method == 'POST' && vitalsMatch != null) {
      return {'ok': true, 'consultationId': vitalsMatch.group(1)};
    }
    final mrFinalizeMatch =
        RegExp(r'^/medical-records/([^/]+)/finalize$').firstMatch(path);
    if (method == 'POST' && mrFinalizeMatch != null) {
      final mrId = mrFinalizeMatch.group(1)!;
      final list = _readList('consultations');
      for (final c in list) {
        final mr = c['medicalRecord'] as Map<String, dynamic>?;
        if (mr != null && mr['id'] == mrId) {
          mr['isFinalized'] = true;
          c['status'] = 'FINALIZED';
        }
      }
      _writeList('consultations', list);
      return {'id': mrId, 'isFinalized': true};
    }
    final mrAmendMatch =
        RegExp(r'^/medical-records/([^/]+)/amend$').firstMatch(path);
    if (method == 'POST' && mrAmendMatch != null) {
      final mrId = mrAmendMatch.group(1)!;
      final list = _readList('consultations');
      for (final c in list) {
        final mr = c['medicalRecord'] as Map<String, dynamic>?;
        if (mr != null && mr['id'] == mrId) {
          mr['version'] = (mr['version'] as int? ?? 1) + 1;
          c['status'] = 'AMENDED';
          if (body['treatmentPlan'] != null) {
            mr['treatmentPlan'] = body['treatmentPlan'];
          }
        }
      }
      _writeList('consultations', list);
      return {'id': mrId, 'amended': true};
    }

    // Prescriptions
    if (method == 'GET' && path == '/prescriptions') {
      return _readList('prescriptions');
    }
    if (method == 'POST' && path == '/prescriptions') {
      final list = _readList('prescriptions');
      final cons = _readList('consultations').firstWhere(
        (c) => c['id'] == body['consultationId'],
        orElse: () => {
          'patient': {'fullName': 'Patient', 'patientNumber': '-'},
          'doctor': {
            'licenseNumber': 'MED-001',
            'user': {'fullName': 'Doctor'}
          }
        },
      );
      final item = {
        'id': 'rx-${_uuid.v4().substring(0, 8)}',
        'prescriptionNumber':
            'RX-2026-${(list.length + 1).toString().padLeft(3, '0')}',
        'consultationId': body['consultationId'],
        'issuedAt': DateTime.now().toIso8601String(),
        'patient': cons['patient'],
        'doctor': cons['doctor'],
        'items': body['items'] ?? [],
      };
      _writeList('prescriptions', [item, ...list]);
      return item;
    }
    final rxPrintMatch =
        RegExp(r'^/prescriptions/([^/]+)/print$').firstMatch(path);
    if (method == 'GET' && rxPrintMatch != null) {
      final id = rxPrintMatch.group(1)!;
      final rx = _readList('prescriptions').firstWhere(
        (r) => r['id'] == id,
        orElse: () => _readList('prescriptions').first,
      );
      return {
        'organization': {
          'name': 'Al-Shifa Demo Medical Center',
          'nameAr': 'مركز الشفاء الطبي',
        },
        'prescription': rx,
        'doctor': rx['doctor']?['user'] ?? {'fullName': 'Dr. Tariq Al-Harbi'},
        'patient':
            rx['patient'] ?? {'fullName': 'Patient', 'patientNumber': '-'},
        'items': rx['items'] ?? [],
      };
    }

    // Services
    if (method == 'GET' && path == '/services') return _readList('services');
    if (method == 'POST' && path == '/services') {
      final list = _readList('services');
      final item = {
        'id': 'srv-${_uuid.v4().substring(0, 8)}',
        'code': body['code'] ?? 'SRV-${list.length + 1}',
        'name': body['name'] ?? 'Service',
        'nameAr': body['nameAr'] ?? body['name'],
        'serviceType': body['serviceType'] ?? 'CONSULTATION',
        'basePrice': body['basePrice']?.toString() ?? '100.00',
        'taxRatePercent': body['taxRatePercent']?.toString() ?? '0.00',
        'isActive': true,
      };
      _writeList('services', [...list, item]);
      return item;
    }

    // Laboratory
    if (method == 'GET' && path == '/laboratory/catalog') {
      return _readList('lab_catalog');
    }
    if (method == 'POST' && path == '/laboratory/catalog') {
      final list = _readList('lab_catalog');
      final item = {
        'id': 'lab-test-${_uuid.v4().substring(0, 6)}',
        'code': body['code'] ?? 'LAB-${list.length + 1}',
        'name': body['name'] ?? 'Lab Test',
        'nameAr': body['nameAr'] ?? body['name'],
        'sampleType': body['sampleType'] ?? 'Serum',
        'price': body['price']?.toString() ?? '80.00',
        'normalRangeText': body['normalRangeText'] ?? '-',
      };
      _writeList('lab_catalog', [...list, item]);
      return item;
    }
    if (method == 'GET' && path == '/laboratory/requests') {
      return _readList('lab_requests');
    }
    if (method == 'POST' && path == '/laboratory/requests') {
      final list = _readList('lab_requests');
      final patient = _readList('patients').firstWhere(
        (p) => p['id'] == body['patientId'],
        orElse: () => {'fullName': 'Patient'},
      );
      final test = _readList('lab_catalog').firstWhere(
        (t) => t['id'] == body['testId'],
        orElse: () => {'name': 'Lab Test'},
      );
      final item = {
        'id': 'lab-req-${_uuid.v4().substring(0, 6)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'requestNumber':
            'LAB-2026-${(list.length + 1).toString().padLeft(3, '0')}',
        'patientId': body['patientId'],
        'testId': body['testId'],
        'status': 'REQUESTED',
        'patient': patient,
        'test': test,
        'result': null,
      };
      _writeList('lab_requests', [item, ...list]);
      return item;
    }
    final labActionMatch =
        RegExp(r'^/laboratory/requests/([^/]+)/([^/]+)$').firstMatch(path);
    if (method == 'POST' && labActionMatch != null) {
      final id = labActionMatch.group(1)!;
      final action = labActionMatch.group(2)!;
      final list = _readList('lab_requests');
      for (final r in list) {
        if (r['id'] != id) continue;
        if (action == 'collect') r['status'] = 'SAMPLE_COLLECTED';
        if (action == 'result') {
          r['status'] = 'RESULT_ENTERED';
          r['result'] = {
            'resultValue': body['resultValue'] ?? '',
            'unit': body['unit'] ?? '',
            'interpretation': body['interpretation'] ?? 'NORMAL',
          };
        }
        if (action == 'review') r['status'] = 'REVIEWED';
        if (action == 'approve') r['status'] = 'APPROVED';
      }
      _writeList('lab_requests', list);
      return list.firstWhere((r) => r['id'] == id, orElse: () => {'id': id});
    }

    // Billing & Payments
    if (method == 'GET' && path == '/invoices') {
      final list = _readList('invoices');
      return {
        'items': list,
        'meta': {'total': list.length, 'page': 1, 'limit': 100},
      };
    }
    if (method == 'GET' && path == '/payments/cash-summary') {
      final list = _readList('invoices');
      double collected = 0;
      double outstanding = 0;
      for (final inv in list) {
        collected += (double.tryParse('${inv['paidAmount']}') ?? 0) -
            (double.tryParse('${inv['refundedAmount'] ?? 0}') ?? 0);
        outstanding += double.tryParse('${inv['balanceDue']}') ?? 0;
      }
      return {
        'netCollected': collected.toStringAsFixed(2),
        'outstandingBalance': outstanding.toStringAsFixed(2),
      };
    }
    if (method == 'POST' && path == '/invoices') {
      final list = _readList('invoices');
      final patient = _readList('patients').firstWhere(
        (p) => p['id'] == body['patientId'],
        orElse: () => {'fullName': 'Patient'},
      );
      final items = (body['items'] as List<dynamic>? ?? []);
      double total = 0;
      for (final it in items) {
        final q = double.tryParse('${it['quantity'] ?? 1}') ?? 1;
        final p = double.tryParse('${it['unitPrice'] ?? 0}') ?? 0;
        total += q * p;
      }
      final disc = double.tryParse('${body['discountAmount'] ?? 0}') ?? 0;
      total = (total - disc).clamp(0, double.infinity);
      final item = {
        'id': 'inv-${_uuid.v4().substring(0, 8)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'invoiceNumber':
            'INV-2026-${(list.length + 1).toString().padLeft(3, '0')}',
        'patientId': body['patientId'],
        'totalAmount': total.toStringAsFixed(2),
        'paidAmount': '0.00',
        'refundedAmount': '0.00',
        'balanceDue': total.toStringAsFixed(2),
        'status': 'ISSUED',
        'issuedAt': DateTime.now().toIso8601String(),
        'patient': patient,
      };
      _writeList('invoices', [item, ...list]);
      return item;
    }
    final payMatch = RegExp(r'^/invoices/([^/]+)/payments$').firstMatch(path);
    if (method == 'POST' && payMatch != null) {
      final id = payMatch.group(1)!;
      final amt = double.tryParse('${body['amount'] ?? 0}') ?? 0;
      final list = _readList('invoices');
      for (final inv in list) {
        if (inv['id'] != id) continue;
        final total = double.tryParse('${inv['totalAmount']}') ?? 0;
        final paid = (double.tryParse('${inv['paidAmount']}') ?? 0) + amt;
        final bal = (total - paid).clamp(0, total);
        inv['paidAmount'] = paid.toStringAsFixed(2);
        inv['balanceDue'] = bal.toStringAsFixed(2);
        inv['status'] = bal <= 0 ? 'PAID' : 'PARTIALLY_PAID';
      }
      _writeList('invoices', list);
      return {'ok': true};
    }
    final refMatch = RegExp(r'^/invoices/([^/]+)/refunds$').firstMatch(path);
    if (method == 'POST' && refMatch != null) {
      final id = refMatch.group(1)!;
      final amt = double.tryParse('${body['amount'] ?? 0}') ?? 0;
      final list = _readList('invoices');
      for (final inv in list) {
        if (inv['id'] != id) continue;
        final ref =
            (double.tryParse('${inv['refundedAmount'] ?? 0}') ?? 0) + amt;
        inv['refundedAmount'] = ref.toStringAsFixed(2);
        inv['status'] = 'REFUNDED';
      }
      _writeList('invoices', list);
      return {'ok': true};
    }

    // Expenses
    if (method == 'GET' && path == '/expenses/categories') {
      return _readList('expense_categories');
    }
    if (method == 'GET' && path == '/expenses') return _readList('expenses');
    if (method == 'POST' && path == '/expenses') {
      final list = _readList('expenses');
      final cat = _readList('expense_categories').firstWhere(
        (c) => c['id'] == body['categoryId'],
        orElse: () => {'name': 'General'},
      );
      final item = {
        'id': 'exp-${_uuid.v4().substring(0, 6)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'expenseNumber':
            'EXP-2026-${(list.length + 1).toString().padLeft(3, '0')}',
        'title': body['title'] ?? 'Expense',
        'amount': body['amount']?.toString() ?? '0.00',
        'status': 'PENDING',
        'category': cat,
      };
      _writeList('expenses', [item, ...list]);
      return item;
    }
    final expApproveMatch =
        RegExp(r'^/expenses/([^/]+)/approve$').firstMatch(path);
    if (method == 'POST' && expApproveMatch != null) {
      final id = expApproveMatch.group(1)!;
      final list = _readList('expenses');
      for (final e in list) {
        if (e['id'] == id) e['status'] = body['status'] ?? 'APPROVED';
      }
      _writeList('expenses', list);
      return {'ok': true};
    }

    // Inventory
    if (method == 'GET' && path == '/inventory/units') {
      return _readList('inventory_units');
    }
    if (method == 'GET' && path == '/inventory/items') {
      return _readList('inventory_items');
    }
    if (method == 'POST' && path == '/inventory/items') {
      final list = _readList('inventory_items');
      final item = {
        'id': 'inv-item-${_uuid.v4().substring(0, 6)}',
        'sku': body['sku'] ?? 'SKU-${list.length + 1}',
        'name': body['name'] ?? 'Item',
        'nameAr': body['nameAr'] ?? body['name'],
        'itemType': body['itemType'] ?? 'MEDICINE',
        'totalStock': 0,
        'reorderLevel': body['reorderLevel'] ?? 10,
        'isLowStock': true,
        'unit': {'id': body['unitId'] ?? 'unit-pcs', 'symbol': 'PCS'},
      };
      _writeList('inventory_items', [...list, item]);
      return item;
    }
    if (method == 'POST' && path == '/inventory/adjustments') {
      final list = _readList('inventory_items');
      final qty = int.tryParse('${body['quantity'] ?? 0}') ?? 0;
      for (final it in list) {
        if (it['id'] != body['itemId']) continue;
        final current = (it['totalStock'] as num?)?.toInt() ?? 0;
        final next = (current + qty).clamp(0, 1000000);
        it['totalStock'] = next;
        it['isLowStock'] =
            next <= ((it['reorderLevel'] as num?)?.toInt() ?? 10);
      }
      _writeList('inventory_items', list);
      return {'ok': true};
    }
    if (method == 'GET' && path == '/inventory/alerts') {
      final items = _readList('inventory_items');
      return {
        'lowStock': items.where((i) => i['isLowStock'] == true).toList(),
        'expiringBatches': [
          {
            'item': {'name': 'Amlodipine 5mg Tablets'},
            'batchNumber': 'BCH-2026-88',
            'expiryDate':
                DateTime.now().add(const Duration(days: 20)).toIso8601String(),
            'quantity': 40,
          },
        ],
      };
    }

    // Reports
    if (method == 'GET' && path.startsWith('/reports/')) {
      final type = path.replaceFirst('/reports/', '');
      final patients = _readList('patients');
      final appts = _readList('appointments');
      final invoices = _readList('invoices');
      final expenses = _readList('expenses');
      if (type == 'patients') {
        return {
          'summary': {'totalPatients': patients.length},
          'rows': patients
              .map((p) => {
                    'patientNumber': p['patientNumber'],
                    'fullName': p['fullName'],
                    'phone': p['phone'],
                    'bloodGroup': p['bloodGroup'] ?? '-',
                  })
              .toList(),
        };
      }
      if (type == 'appointments' || type == 'visits') {
        return {
          'summary': {'totalAppointments': appts.length},
          'rows': appts
              .map((a) => {
                    'appointmentNumber': a['appointmentNumber'],
                    'patient': a['patient']?['fullName'] ?? '',
                    'doctor': a['doctor']?['user']?['fullName'] ?? '',
                    'status': a['status'],
                  })
              .toList(),
        };
      }
      if (type == 'expenses') {
        return {
          'summary': {'totalRecords': expenses.length},
          'rows': expenses
              .map((e) => {
                    'expenseNumber': e['expenseNumber'],
                    'title': e['title'],
                    'amount': e['amount'],
                    'status': e['status'],
                  })
              .toList(),
        };
      }
      return {
        'summary': {
          'reportType': type.toUpperCase(),
          'totalInvoices': invoices.length,
          'totalPatients': patients.length,
        },
        'rows': invoices
            .map((i) => {
                  'invoiceNumber': i['invoiceNumber'],
                  'patient': i['patient']?['fullName'] ?? '',
                  'totalAmount': i['totalAmount'],
                  'paidAmount': i['paidAmount'],
                  'status': i['status'],
                })
            .toList(),
      };
    }

    // Notifications
    if (method == 'GET' && path == '/notifications') {
      return _readList('notifications');
    }
    if (method == 'POST' && path == '/notifications/mark-all-read') {
      final list = _readList('notifications');
      for (final n in list) {
        n['isRead'] = true;
      }
      _writeList('notifications', list);
      return {'ok': true};
    }
    final notifReadMatch =
        RegExp(r'^/notifications/([^/]+)/read$').firstMatch(path);
    if (method == 'PATCH' && notifReadMatch != null) {
      final id = notifReadMatch.group(1)!;
      final list = _readList('notifications');
      for (final n in list) {
        if (n['id'] == id) n['isRead'] = true;
      }
      _writeList('notifications', list);
      return {'ok': true};
    }

    // Users, Roles, Audit
    if (method == 'GET' && path == '/users') return _readList('users');
    if (method == 'POST' && path == '/users') {
      final list = _readList('users');
      final item = {
        'id': 'user-${_uuid.v4().substring(0, 6)}',
        'username': body['username'] ?? 'user',
        'fullName': body['fullName'] ?? 'User',
        'fullNameAr': body['fullName'] ?? 'مستخدم',
        'email': body['email'] ?? '',
        'status': 'ACTIVE',
        'role': {
          'code': body['roleCode'] ?? 'DOCTOR',
          'name': body['roleCode'] ?? 'DOCTOR'
        },
        'branch': {
          'id': body['branchId'] ?? 'branch-main',
          'name': 'Main Medical Center'
        },
      };
      _writeList('users', [...list, item]);
      return item;
    }
    if (method == 'GET' && path == '/roles') return _readList('roles');
    if (method == 'GET' && path == '/audit-logs') {
      return _readList('audit_logs');
    }

    // Branches & Rooms
    if (method == 'POST' && path == '/branches') {
      final list = _readList('branches');
      final item = {
        'id': 'branch-${_uuid.v4().substring(0, 6)}',
        'code': body['code'] ?? 'BR-${list.length + 1}',
        'name': body['name'] ?? 'New Branch',
        'nameAr': body['nameAr'] ?? body['name'],
        'isMain': false,
        'isActive': true,
      };
      _writeList('branches', [...list, item]);
      return item;
    }
    if (method == 'POST' && path == '/rooms') {
      final list = _readList('rooms');
      final item = {
        'id': 'room-${_uuid.v4().substring(0, 6)}',
        'branchId': body['branchId'] ?? 'branch-main',
        'code': body['code'] ?? 'RM-${100 + list.length + 1}',
        'name': body['name'] ?? 'Room',
        'nameAr': body['nameAr'] ?? body['name'],
        'roomType': body['roomType'] ?? 'CONSULTATION',
      };
      _writeList('rooms', [...list, item]);
      return item;
    }

    return {'ok': true};
  }
}

/// Intercepts API calls ONLY during an explicit Web `demo` / `demo123` session.
class DemoWebInterceptor extends Interceptor {
  final Ref _ref;
  DemoWebInterceptor(this._ref);

  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    final token = _ref.read(authProvider).accessToken;
    if (kIsWeb && token == demoWebAccessToken) {
      final data = DemoClinicWebStore.instance.handleRequest(options);
      handler.resolve(
        Response<dynamic>(
          requestOptions: options,
          statusCode: 200,
          data: data,
        ),
      );
      return;
    }
    handler.next(options);
  }
}
