import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

final patientsListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/patients', queryParameters: {
    'limit': 100,
    if (branchId != null) 'branchId': branchId,
  });
  return (res.data['items'] as List<dynamic>? ?? [])
      .cast<Map<String, dynamic>>();
});

class PatientsScreen extends ConsumerWidget {
  const PatientsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncPatients = ref.watch(patientsListProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navPatients,
            subtitle: s.t(
                'Patient registry, demographics, allergies & clinical timeline',
                'سجل المرضى، البيانات الديموغرافية، الحساسية والتاريخ المرضي'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ErpButton(
                  label: s.refresh,
                  variant: ErpButtonVariant.secondary,
                  icon: Icons.refresh,
                  onPressed: () => ref.invalidate(patientsListProvider),
                ),
                const SizedBox(width: 8),
                ErpButton(
                  label: s.t('Register Patient', 'تسجيل مريض'),
                  icon: Icons.person_add,
                  onPressed: () => _showPatientDialog(context, ref),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncPatients.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) => ErpErrorState(
                title: s.navPatients,
                message: e.toString(),
                retryLabel: s.retry,
                onRetry: () => ref.invalidate(patientsListProvider),
              ),
              data: (rows) => SingleChildScrollView(
                child: ErpDataTable<Map<String, dynamic>>(
                  rows: rows,
                  emptyTitle: s.noData,
                  searchHint: s.t(
                      'Search by name, MRN, phone, or national ID...',
                      'ابحث بالاسم أو رقم الملف أو الهاتف...'),
                  searchFilter: (r, q) =>
                      '${r['patientNumber']} ${r['fullName']} ${r['fullNameAr']} ${r['phone']} ${r['nationalId'] ?? ''}'
                          .toLowerCase()
                          .contains(q),
                  onRowTap: (r) => _showPatientTimelineDialog(
                      context, ref, r['id'] as String),
                  columns: [
                    ErpColumn(
                        label: s.t('MRN', 'رقم الملف'),
                        cellBuilder: (r) => Text('${r['patientNumber']}')),
                    ErpColumn(
                      label: s.fullName,
                      cellBuilder: (r) => Text(s.isArabic
                          ? (r['fullNameAr'] ?? r['fullName'] ?? '')
                          : (r['fullName'] ?? '')),
                    ),
                    ErpColumn(
                        label: s.phone,
                        cellBuilder: (r) => Text('${r['phone'] ?? ''}')),
                    ErpColumn(
                        label: s.t('Gender', 'الجنس'),
                        cellBuilder: (r) => Text('${r['gender'] ?? ''}')),
                    ErpColumn(
                        label: s.t('Blood', 'الفصيلة'),
                        cellBuilder: (r) => Text('${r['bloodGroup'] ?? '-'}')),
                    ErpColumn(
                      label: s.t('Allergies', 'الحساسية'),
                      cellBuilder: (r) => (r['allergies'] != null &&
                              '${r['allergies']}'.isNotEmpty)
                          ? ErpBadge(
                              label: '${r['allergies']}',
                              tone: ErpBadgeTone.danger)
                          : const Text('-'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showPatientDialog(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final formKey = GlobalKey<FormState>();
    final nameCtrl = TextEditingController();
    final nameArCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final dobCtrl = TextEditingController();
    final bloodCtrl = TextEditingController();
    final allergyCtrl = TextEditingController();
    final chronicCtrl = TextEditingController();
    final insuranceCtrl = TextEditingController();
    String gender = 'MALE';
    bool ignoreDuplicate = false;

    await showErpDialog(
      context: context,
      title: s.t('Register New Patient', 'تسجيل مريض جديد'),
      content: StatefulBuilder(
        builder: (ctx, setState) => Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ErpTextField(
                label: s.fullName,
                controller: nameCtrl,
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? s.requiredField : null,
              ),
              const SizedBox(height: 10),
              ErpTextField(label: s.fullNameAr, controller: nameArCtrl),
              const SizedBox(height: 10),
              ErpTextField(
                label: s.phone,
                controller: phoneCtrl,
                validator: (v) =>
                    (v == null || v.trim().isEmpty) ? s.requiredField : null,
              ),
              const SizedBox(height: 10),
              ErpDropdown<String>(
                label: s.t('Gender', 'الجنس'),
                value: gender,
                items: [
                  DropdownMenuItem(
                      value: 'MALE', child: Text(s.t('Male', 'ذكر'))),
                  DropdownMenuItem(
                      value: 'FEMALE', child: Text(s.t('Female', 'أنثى'))),
                ],
                onChanged: (v) => setState(() => gender = v ?? 'MALE'),
              ),
              const SizedBox(height: 10),
              ErpTextField(
                  label: s.t('Date of Birth (YYYY-MM-DD)',
                      'تاريخ الميلاد (YYYY-MM-DD)'),
                  controller: dobCtrl),
              const SizedBox(height: 10),
              ErpTextField(
                  label: s.t('Blood Group (e.g. O+)', 'فصيلة الدم'),
                  controller: bloodCtrl),
              const SizedBox(height: 10),
              ErpTextField(
                  label: s.t('Allergies', 'الحساسية'), controller: allergyCtrl),
              const SizedBox(height: 10),
              ErpTextField(
                  label: s.t('Chronic Conditions', 'الأمراض المزمنة'),
                  controller: chronicCtrl),
              const SizedBox(height: 10),
              ErpTextField(
                  label: s.t('Insurance Provider', 'شركة التأمين'),
                  controller: insuranceCtrl),
              CheckboxListTile(
                value: ignoreDuplicate,
                onChanged: (v) => setState(() => ignoreDuplicate = v ?? false),
                title: Text(
                    s.t('Allow if duplicate phone exists',
                        'السماح في حال تكرار رقم الهاتف'),
                    style: ErpTypography.caption(ctx)),
                contentPadding: EdgeInsets.zero,
                dense: true,
              ),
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
              final dio = ref.read(dioProvider);
              await dio.post('/patients', data: {
                'fullName': nameCtrl.text.trim(),
                if (nameArCtrl.text.trim().isNotEmpty)
                  'fullNameAr': nameArCtrl.text.trim(),
                'phone': phoneCtrl.text.trim(),
                'gender': gender,
                if (dobCtrl.text.trim().isNotEmpty)
                  'dateOfBirth': dobCtrl.text.trim(),
                if (bloodCtrl.text.trim().isNotEmpty)
                  'bloodGroup': bloodCtrl.text.trim(),
                if (allergyCtrl.text.trim().isNotEmpty)
                  'allergies': allergyCtrl.text.trim(),
                if (chronicCtrl.text.trim().isNotEmpty)
                  'chronicConditions': chronicCtrl.text.trim(),
                if (insuranceCtrl.text.trim().isNotEmpty)
                  'insuranceProvider': insuranceCtrl.text.trim(),
                'ignoreDuplicate': ignoreDuplicate,
              });
              ref.invalidate(patientsListProvider);
              if (context.mounted) {
                Navigator.pop(context);
                ErpToast.show(
                    context, s.t('Patient registered', 'تم تسجيل المريض بنجاح'),
                    tone: ErpToastTone.success);
              }
            } on DioException catch (e) {
              if (context.mounted) {
                ErpToast.show(
                    context,
                    e.response?.data?['message']?.toString() ??
                        e.message ??
                        'Error',
                    tone: ErpToastTone.danger);
              }
            }
          },
        ),
      ],
    );
  }

  Future<void> _showPatientTimelineDialog(
      BuildContext context, WidgetRef ref, String patientId) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    try {
      final res = await dio.get('/patients/$patientId/timeline');
      final data = res.data as Map<String, dynamic>;
      final patient = data['patient'] as Map<String, dynamic>? ?? {};
      final appts = (data['appointments'] as List<dynamic>? ?? []);
      final consults = (data['consultations'] as List<dynamic>? ?? []);
      final labs = (data['labRequests'] as List<dynamic>? ?? []);
      final invoices = (data['invoices'] as List<dynamic>? ?? []);

      if (!context.mounted) return;
      await showErpDialog(
        context: context,
        title:
            '${patient['fullName'] ?? ''} (${patient['patientNumber'] ?? ''})',
        content: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
                '${s.phone}: ${patient['phone'] ?? '-'} • ${s.t('Blood', 'الفصيلة')}: ${patient['bloodGroup'] ?? '-'}'),
            if (patient['allergies'] != null)
              Text('${s.t('Allergies', 'الحساسية')}: ${patient['allergies']}',
                  style: const TextStyle(color: ErpColors.danger)),
            if (patient['chronicConditions'] != null)
              Text(
                  '${s.t('Chronic', 'مزمن')}: ${patient['chronicConditions']}'),
            const Divider(height: 20),
            Text('${s.navAppointments}: ${appts.length}',
                style: ErpTypography.h3(context)),
            Text('${s.navMedicalRecords}: ${consults.length}',
                style: ErpTypography.h3(context)),
            Text('${s.navLaboratory}: ${labs.length}',
                style: ErpTypography.h3(context)),
            Text('${s.navBilling}: ${invoices.length}',
                style: ErpTypography.h3(context)),
          ],
        ),
        actions: [
          ErpButton(
              label: s.close,
              variant: ErpButtonVariant.secondary,
              onPressed: () => Navigator.pop(context)),
        ],
      );
    } catch (e) {
      if (context.mounted) {
        ErpToast.show(context, e.toString(), tone: ErpToastTone.danger);
      }
    }
  }
}
