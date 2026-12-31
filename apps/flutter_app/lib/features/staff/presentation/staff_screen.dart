import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final doctorsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/doctors');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

final staffListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/staff');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class StaffScreen extends ConsumerWidget {
  const StaffScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final doctorsAsync = ref.watch(doctorsProvider);
    final staffAsync = ref.watch(staffListProvider);

    return DefaultTabController(
      length: 2,
      child: Padding(
        padding: const EdgeInsets.all(ErpSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ErpSectionHeader(
              title: s.navStaff,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ErpButton(
                    label: s.t('Add Doctor', 'إضافة طبيب'),
                    icon: Icons.medical_services,
                    onPressed: () => _showAddDoctorDialog(context, ref),
                  ),
                  const SizedBox(width: 8),
                  ErpButton(
                    label: s.t('Add Staff', 'إضافة موظف'),
                    variant: ErpButtonVariant.secondary,
                    icon: Icons.badge,
                    onPressed: () => _showAddStaffDialog(context, ref),
                  ),
                ],
              ),
            ),
            const SizedBox(height: ErpSpacing.sm),
            TabBar(
              tabs: [
                Tab(text: s.t('Doctors & Schedules', 'الأطباء والجداول')),
                Tab(
                    text: s.t(
                        'Clinical & Support Staff', 'الطاقم الطبي والإداري')),
              ],
            ),
            const SizedBox(height: ErpSpacing.sm),
            Expanded(
              child: TabBarView(
                children: [
                  doctorsAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) =>
                        ErpErrorState(title: s.navStaff, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                            label: s.fullName,
                            cellBuilder: (r) => Text(s.isArabic
                                ? (r['user']?['fullNameAr'] ??
                                    r['user']?['fullName'] ??
                                    '')
                                : (r['user']?['fullName'] ?? '')),
                          ),
                          ErpColumn(
                            label: s.t('Specialization', 'التخصص'),
                            cellBuilder: (r) => Text(s.isArabic
                                ? (r['specializationAr'] ??
                                    r['specialization'] ??
                                    '')
                                : (r['specialization'] ?? '')),
                          ),
                          ErpColumn(
                              label: s.t('License', 'الترخيص'),
                              cellBuilder: (r) =>
                                  Text('${r['licenseNumber']}')),
                          ErpColumn(
                              label: s.t('Fee', 'سعر الكشف'),
                              cellBuilder: (r) =>
                                  Text('${r['consultationFee']}'),
                              numeric: true),
                          ErpColumn(
                            label: s.t('Status', 'الحالة'),
                            cellBuilder: (r) => ErpBadge(
                              label: r['isAvailable'] == true
                                  ? s.t('Available', 'متاح')
                                  : s.t('Unavailable', 'غير متاح'),
                              tone: r['isAvailable'] == true
                                  ? ErpBadgeTone.success
                                  : ErpBadgeTone.warning,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  staffAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) =>
                        ErpErrorState(title: s.navStaff, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                              label: s.t('Code', 'الرمز'),
                              cellBuilder: (r) => Text('${r['employeeCode']}')),
                          ErpColumn(
                            label: s.fullName,
                            cellBuilder: (r) =>
                                Text(r['user']?['fullName'] ?? ''),
                          ),
                          ErpColumn(
                              label: s.t('Role Type', 'الفئة'),
                              cellBuilder: (r) => Text('${r['staffType']}')),
                          ErpColumn(
                              label: s.t('Branch', 'الفرع'),
                              cellBuilder: (r) =>
                                  Text(r['branch']?['name'] ?? '')),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showAddDoctorDialog(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final org = await dio.get('/organization/current');
    final branches = (org.data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    if (!context.mounted || branches.isEmpty) return;

    final formKey = GlobalKey<FormState>();
    String branchId = branches.first['id'] as String;
    final userCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    final specCtrl = TextEditingController();
    final licCtrl = TextEditingController();
    final feeCtrl = TextEditingController(text: '200.00');

    await showErpDialog(
      context: context,
      title: s.t('Add Doctor', 'إضافة طبيب جديد'),
      content: Form(
        key: formKey,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpDropdown<String>(
              label: s.t('Primary Branch', 'الفرع الرئيسي'),
              value: branchId,
              items: [
                for (final b in branches)
                  DropdownMenuItem(
                      value: b['id'] as String, child: Text('${b['name']}'))
              ],
              onChanged: (v) => branchId = v ?? branchId,
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.fullName,
                controller: nameCtrl,
                validator: (v) =>
                    (v == null || v.isEmpty) ? s.requiredField : null),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Username', 'اسم المستخدم'),
                controller: userCtrl,
                validator: (v) =>
                    (v == null || v.isEmpty) ? s.requiredField : null),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.password,
                controller: passCtrl,
                obscureText: true,
                validator: (v) =>
                    (v == null || v.length < 8) ? 'Min 8 chars' : null),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Specialization', 'التخصص'),
                controller: specCtrl,
                validator: (v) =>
                    (v == null || v.isEmpty) ? s.requiredField : null),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('License Number', 'رقم الترخيص الطبي'),
                controller: licCtrl,
                validator: (v) =>
                    (v == null || v.isEmpty) ? s.requiredField : null),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Consultation Fee', 'سعر الاستشارة'),
                controller: feeCtrl,
                keyboardType: TextInputType.number),
          ],
        ),
      ),
      actions: [
        ErpButton(
            label: s.cancel,
            variant: ErpButtonVariant.ghost,
            onPressed: () => Navigator.pop(context)),
        ErpButton(
          label: s.save,
          onPressed: () async {
            if (!(formKey.currentState?.validate() ?? false)) return;
            try {
              await dio.post('/doctors', data: {
                'primaryBranchId': branchId,
                'fullName': nameCtrl.text.trim(),
                'username': userCtrl.text.trim(),
                'password': passCtrl.text,
                'specialization': specCtrl.text.trim(),
                'licenseNumber': licCtrl.text.trim(),
                'consultationFee': feeCtrl.text.trim(),
              });
              ref.invalidate(doctorsProvider);
              if (context.mounted) Navigator.pop(context);
            } on DioException catch (e) {
              if (context.mounted) {
                ErpToast.show(context,
                    e.response?.data?['message']?.toString() ?? 'Error',
                    tone: ErpToastTone.danger);
              }
            }
          },
        ),
      ],
    );
  }

  Future<void> _showAddStaffDialog(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final org = await dio.get('/organization/current');
    final branches = (org.data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    if (!context.mounted || branches.isEmpty) return;

    final formKey = GlobalKey<FormState>();
    String branchId = branches.first['id'] as String;
    String staffType = 'NURSE';
    final nameCtrl = TextEditingController();
    final userCtrl = TextEditingController();
    final passCtrl = TextEditingController();
    final codeCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Add Staff Member', 'إضافة موظف'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ErpDropdown<String>(
                label: s.t('Branch', 'الفرع'),
                value: branchId,
                items: [
                  for (final b in branches)
                    DropdownMenuItem(
                        value: b['id'] as String, child: Text('${b['name']}'))
                ],
                onChanged: (v) => setDlg(() => branchId = v ?? branchId),
              ),
              const SizedBox(height: 8),
              ErpDropdown<String>(
                label: s.t('Staff Type', 'نوع الوظيفة'),
                value: staffType,
                items: const [
                  DropdownMenuItem(value: 'NURSE', child: Text('NURSE')),
                  DropdownMenuItem(
                      value: 'RECEPTIONIST', child: Text('RECEPTIONIST')),
                  DropdownMenuItem(
                      value: 'ACCOUNTANT', child: Text('ACCOUNTANT')),
                  DropdownMenuItem(
                      value: 'LAB_TECHNICIAN', child: Text('LAB_TECHNICIAN')),
                  DropdownMenuItem(
                      value: 'INVENTORY_MANAGER',
                      child: Text('INVENTORY_MANAGER')),
                  DropdownMenuItem(
                      value: 'ADMINISTRATOR', child: Text('ADMINISTRATOR')),
                ],
                onChanged: (v) => setDlg(() => staffType = v ?? 'NURSE'),
              ),
              const SizedBox(height: 8),
              ErpTextField(
                  label: s.t('Employee Code', 'الرقم الوظيفي'),
                  controller: codeCtrl,
                  validator: (v) =>
                      (v == null || v.isEmpty) ? s.requiredField : null),
              const SizedBox(height: 8),
              ErpTextField(
                  label: s.fullName,
                  controller: nameCtrl,
                  validator: (v) =>
                      (v == null || v.isEmpty) ? s.requiredField : null),
              const SizedBox(height: 8),
              ErpTextField(
                  label: s.t('Username', 'اسم المستخدم'),
                  controller: userCtrl,
                  validator: (v) =>
                      (v == null || v.isEmpty) ? s.requiredField : null),
              const SizedBox(height: 8),
              ErpTextField(
                  label: s.password,
                  controller: passCtrl,
                  obscureText: true,
                  validator: (v) =>
                      (v == null || v.length < 8) ? 'Min 8 chars' : null),
            ],
          ),
        ),
      ),
      actions: [
        ErpButton(
            label: s.cancel,
            variant: ErpButtonVariant.ghost,
            onPressed: () => Navigator.pop(context)),
        ErpButton(
          label: s.save,
          onPressed: () async {
            if (!(formKey.currentState?.validate() ?? false)) return;
            try {
              await dio.post('/staff', data: {
                'branchId': branchId,
                'staffType': staffType,
                'employeeCode': codeCtrl.text.trim(),
                'fullName': nameCtrl.text.trim(),
                'username': userCtrl.text.trim(),
                'password': passCtrl.text,
              });
              ref.invalidate(staffListProvider);
              if (context.mounted) Navigator.pop(context);
            } on DioException catch (e) {
              if (context.mounted) {
                ErpToast.show(context,
                    e.response?.data?['message']?.toString() ?? 'Error',
                    tone: ErpToastTone.danger);
              }
            }
          },
        ),
      ],
    );
  }
}
