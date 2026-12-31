import 'package:flutter/material.dart';

/// Complete bilingual English (LTR) & Arabic (RTL) localization provider
/// for ERAD Clinic Management across all 17 modules, forms, statuses, and prints.
class ClinicStrings {
  final bool isArabic;

  const ClinicStrings._(this.isArabic);

  factory ClinicStrings.fromLocale(Locale locale) =>
      ClinicStrings._(locale.languageCode == 'ar');

  static ClinicStrings of(BuildContext context) {
    final code = Localizations.localeOf(context).languageCode;
    return ClinicStrings._(code == 'ar');
  }

  String t(String en, String ar) => isArabic ? ar : en;

  String get appName => t('ERAD Clinic', 'إراد كلينيك');
  String get appSubtitle =>
      t('Enterprise Healthcare SaaS', 'نظام إدارة العيادات الطبية');

  // Navigation Sections
  String get secClinical => t('Clinical Care', 'الرعاية السريرية');
  String get secOperations => t('Operations & Staff', 'العمليات والطاقم');
  String get secFinance => t('Billing & Finance', 'الفوترة والمالية');
  String get secAdmin => t('Administration', 'الإدارة والنظام');

  // Navigation Items (all 17 modules)
  String get navDashboard => t('Dashboard', 'لوحة التحكم');
  String get navPatients => t('Patients', 'المرضى');
  String get navAppointments => t('Appointments', 'المواعيد');
  String get navQueue => t('Queue', 'قائمة الانتظار');
  String get navStaff => t('Doctors & Staff', 'الأطباء والطاقم');
  String get navMedicalRecords => t('Medical Records', 'السجلات الطبية');
  String get navPrescriptions => t('Prescriptions', 'الوصفات الطبية');
  String get navServices => t('Services', 'الخدمات الطبية');
  String get navLaboratory => t('Laboratory', 'المختبر');
  String get navBilling => t('Billing', 'الفواتير والمدفوعات');
  String get navExpenses => t('Expenses', 'المصروفات');
  String get navInventory => t('Inventory', 'المخزون الطبي');
  String get navReports => t('Reports', 'التقارير');
  String get navNotifications => t('Notifications', 'الإشعارات');
  String get navUsers => t('Users & Permissions', 'المستخدمون والصلاحيات');
  String get navBranches => t('Branches', 'الفروع والأقسام');
  String get navSettings => t('Settings', 'الإعدادات');

  // Top Bar & Common Actions
  String get allBranches => t('All Branches', 'جميع الفروع');
  String get signOut => t('Sign Out', 'تسجيل الخروج');
  String get refresh => t('Refresh', 'تحديث');
  String get add => t('Add', 'إضافة');
  String get save => t('Save', 'حفظ');
  String get cancel => t('Cancel', 'إلغاء');
  String get close => t('Close', 'إغلاق');
  String get confirm => t('Confirm', 'تأكيد');
  String get delete => t('Delete', 'حذف');
  String get edit => t('Edit', 'تعديل');
  String get search => t('Search...', 'بحث...');
  String get retry => t('Retry', 'إعادة المحاولة');
  String get loading => t('Loading...', 'جاري التحميل...');
  String get noData => t('No records found', 'لا توجد سجلات');
  String get requiredField => t('This field is required', 'هذا الحقل مطلوب');
  String get online => t('Online', 'متصل');
  String get offline => t('Offline', 'غير متصل');
  String get syncing => t('Syncing', 'جاري المزامنة');
  String get syncNow => t('Sync Now', 'مزامنة الآن');
  String get darkTheme => t('Dark Mode', 'الوضع الداكن');
  String get lightTheme => t('Light Mode', 'الوضع الفاتح');
  String get language => t('Language', 'اللغة');

  // Auth
  String get signIn => t('Sign In', 'تسجيل الدخول');
  String get registerClinic =>
      t('Register Medical Clinic', 'تسجيل عيادة طبية جديدة');
  String get usernameOrEmail =>
      t('Username or Email', 'اسم المستخدم أو البريد');
  String get password => t('Password', 'كلمة المرور');
  String get clinicName =>
      t('Clinic / Organization Name', 'اسم العيادة / المركز الطبي');
  String get clinicSlug =>
      t('Organization Slug (a-z, 0-9, -)', 'المعرف المختصر للمنشأة');
  String get fullName => t('Full Name', 'الاسم الكامل');
  String get fullNameAr => t('Arabic Full Name', 'الاسم بالعربية');
  String get email => t('Email', 'البريد الإلكتروني');
  String get phone => t('Phone Number', 'رقم الهاتف');
  String get rememberMe =>
      t('Keep me signed in (30 days)', 'تذكرني لمدة ٣٠ يوماً');
  String get changePassword => t('Change Password', 'تغيير كلمة المرور');
  String get currentPassword => t('Current Password', 'كلمة المرور الحالية');
  String get newPassword => t('New Password', 'كلمة المرور الجديدة');

  // Dashboard KPIs
  String get kpiTodaysAppointments => t("Today's Appointments", 'مواعيد اليوم');
  String get kpiWaitingPatients => t('Waiting Patients', 'المرضى بالانتظار');
  String get kpiCompletedConsultations =>
      t('Completed Consultations', 'الاستشارات المكتملة');
  String get kpiCancelledAppointments =>
      t('Cancelled Appointments', 'المواعيد الملغاة');
  String get kpiTotalPatients => t('Total Patients', 'إجمالي المرضى');
  String get kpiNewPatients => t('New Patients', 'المرضى الجدد');
  String get kpiDailyRevenue => t('Daily Revenue', 'إيراد اليوم');
  String get kpiOutstandingPayments =>
      t('Outstanding Payments', 'الذمم المستحقة');
  String get doctorPerformance => t('Doctor Performance', 'أداء الأطباء');
  String get branchPerformance => t('Branch Performance', 'أداء الفروع');
  String get revenueChart => t('Revenue Trend', 'مؤشر الإيرادات');
  String get upcomingAppointments =>
      t('Upcoming Appointments', 'المواعيد القادمة');
  String get recentActivity => t('Recent Activity', 'النشاط الأخير');

  // Status labels
  String statusLabel(String status) {
    switch (status.toUpperCase()) {
      case 'SCHEDULED':
        return t('Scheduled', 'مجدول');
      case 'CONFIRMED':
        return t('Confirmed', 'مؤكد');
      case 'CHECKED_IN':
        return t('Checked In', 'حضر للعيادة');
      case 'IN_CONSULTATION':
        return t('In Consultation', 'في الكشف');
      case 'COMPLETED':
        return t('Completed', 'مكتمل');
      case 'CANCELLED':
        return t('Cancelled', 'ملغى');
      case 'NO_SHOW':
        return t('No Show', 'لم يحضر');
      case 'WAITING':
        return t('Waiting', 'بانتظار الدور');
      case 'CALLED':
        return t('Called', 'تم النداء');
      case 'DRAFT':
        return t('Draft', 'مسودة');
      case 'FINALIZED':
        return t('Finalized', 'معتمد نهائياً');
      case 'AMENDED':
        return t('Amended', 'معدّل بمحضر');
      case 'ISSUED':
        return t('Issued', 'صادرة');
      case 'PARTIALLY_PAID':
        return t('Partially Paid', 'مدفوعة جزئياً');
      case 'PAID':
        return t('Paid', 'مدفوعة بالكامل');
      case 'REFUNDED':
        return t('Refunded', 'مستردة');
      case 'VOIDED':
        return t('Voided', 'ملغاة');
      case 'PENDING':
        return t('Pending', 'قيد الانتظار');
      case 'APPROVED':
        return t('Approved', 'معتمد');
      case 'REJECTED':
        return t('Rejected', 'مرفوض');
      case 'REQUESTED':
        return t('Requested', 'مطلوب');
      case 'SAMPLE_COLLECTED':
        return t('Sample Collected', 'تم سحب العينة');
      case 'RESULT_ENTERED':
        return t('Result Entered', 'تم إدخال النتيجة');
      case 'REVIEWED':
        return t('Reviewed', 'تمت المراجعة');
      default:
        return status;
    }
  }
}
