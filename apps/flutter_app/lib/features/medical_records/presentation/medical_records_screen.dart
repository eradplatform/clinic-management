import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final consultationsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/consultations');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class MedicalRecordsScreen extends ConsumerWidget {
  const MedicalRecordsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncConsults = ref.watch(consultationsProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navMedicalRecords,
            subtitle: s.t(
                'Structured EMR, vitals, diagnoses, finalization & audited amendments',
                'السجلات الطبية، العلامات الحيوية، التشخيص والاعتماد المحمي'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ErpButton(
                  label: s.refresh,
                  variant: ErpButtonVariant.secondary,
                  icon: Icons.refresh,
                  onPressed: () => ref.invalidate(consultationsProvider),
                ),
                const SizedBox(width: 8),
                ErpButton(
                  label: s.t('New Consultation', 'استشارة جديدة'),
                  icon: Icons.note_add,
                  onPressed: () => _showConsultationDialog(context, ref),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncConsults.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) => ErpErrorState(
                  title: s.navMedicalRecords, message: e.toString()),
              data: (rows) => SingleChildScrollView(
                child: ErpDataTable<Map<String, dynamic>>(
                  rows: rows,
                  emptyTitle: s.noData,
                  columns: [
                    ErpColumn(
                      label: s.navPatients,
                      cellBuilder: (r) => Text(
                          '${r['patient']?['fullName'] ?? ''} (${r['patient']?['patientNumber'] ?? ''})'),
                    ),
                    ErpColumn(
                      label: s.t('Doctor', 'الطبيب'),
                      cellBuilder: (r) =>
                          Text(r['doctor']?['user']?['fullName'] ?? ''),
                    ),
                    ErpColumn(
                      label: s.t('Chief Complaint', 'الشكوى الرئيسية'),
                      cellBuilder: (r) =>
                          Text(r['medicalRecord']?['chiefComplaint'] ?? '-'),
                    ),
                    ErpColumn(
                      label: s.t('Status', 'الحالة'),
                      cellBuilder: (r) => ErpBadge(
                        label: s.statusLabel('${r['status']}'),
                        tone: r['status'] == 'FINALIZED'
                            ? ErpBadgeTone.success
                            : r['status'] == 'AMENDED'
                                ? ErpBadgeTone.warning
                                : ErpBadgeTone.info,
                      ),
                    ),
                    ErpColumn(
                      label: s.t('Actions', 'الإجراءات'),
                      cellBuilder: (r) {
                        final mr = r['medicalRecord'] as Map<String, dynamic>?;
                        final isFinalized = mr?['isFinalized'] == true;
                        return Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              tooltip: s.t(
                                  'Record Vitals', 'تسجيل العلامات الحيوية'),
                              icon: const Icon(Icons.monitor_heart_outlined,
                                  size: 18),
                              onPressed: () => _showVitalsDialog(
                                  context, ref, r['id'] as String),
                            ),
                            if (mr != null && !isFinalized)
                              IconButton(
                                tooltip: s.t('Finalize EMR', 'اعتماد نهائي'),
                                icon: const Icon(Icons.verified_outlined,
                                    size: 18, color: ErpColors.success),
                                onPressed: () =>
                                    _finalize(context, ref, mr['id'] as String),
                              ),
                            if (mr != null && isFinalized)
                              IconButton(
                                tooltip:
                                    s.t('Amend Record', 'تعديل بمذكرة رسمية'),
                                icon: const Icon(Icons.edit_note,
                                    size: 18, color: ErpColors.warning),
                                onPressed: () =>
                                    _showAmendDialog(context, ref, mr),
                              ),
                          ],
                        );
                      },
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

  Future<void> _finalize(
      BuildContext context, WidgetRef ref, String recordId) async {
    final s = ClinicStrings.of(context);
    final ok = await showErpConfirmDialog(
      context: context,
      title: s.t('Finalize Medical Record', 'اعتماد السجل الطبي نهائياً'),
      message: s.t(
        'Once finalized, this record becomes immutable and future changes require an audited amendment.',
        'بعد الاعتماد النهائي يصبح السجل محمياً وأي تعديل لاحق يتطلب مذكرة تعديل موثقة.',
      ),
      confirmLabel: s.confirm,
    );
    if (!ok) return;
    try {
      await ref.read(dioProvider).post('/medical-records/$recordId/finalize');
      ref.invalidate(consultationsProvider);
    } on DioException catch (e) {
      if (context.mounted) {
        ErpToast.show(
            context, e.response?.data?['message']?.toString() ?? 'Error',
            tone: ErpToastTone.danger);
      }
    }
  }

  Future<void> _showAmendDialog(
      BuildContext context, WidgetRef ref, Map<String, dynamic> mr) async {
    final s = ClinicStrings.of(context);
    final reasonCtrl = TextEditingController();
    final notesCtrl =
        TextEditingController(text: mr['clinicalNotes']?.toString() ?? '');
    final followCtrl = TextEditingController(
        text: mr['followUpInstructions']?.toString() ?? '');

    await showErpDialog(
      context: context,
      title: s.t('Amend Finalized Medical Record (v${mr['version']})',
          'تعديل سجل طبي معتمد'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ErpTextField(
              label: s.t('Amendment Reason *', 'سبب التعديل *'),
              controller: reasonCtrl),
          const SizedBox(height: 10),
          ErpTextField(
              label: s.t('Clinical Notes', 'الملاحظات السريرية'),
              controller: notesCtrl,
              maxLines: 3),
          const SizedBox(height: 10),
          ErpTextField(
              label: s.t('Follow-up Instructions', 'تعليمات المتابعة'),
              controller: followCtrl,
              maxLines: 2),
        ],
      ),
      actions: [
        ErpButton(
            label: s.cancel,
            variant: ErpButtonVariant.ghost,
            onPressed: () => Navigator.pop(context)),
        ErpButton(
          label: s.save,
          onPressed: () async {
            if (reasonCtrl.text.trim().isEmpty) return;
            await ref
                .read(dioProvider)
                .post('/medical-records/${mr['id']}/amend', data: {
              'reason': reasonCtrl.text.trim(),
              'clinicalNotes': notesCtrl.text.trim(),
              'followUpInstructions': followCtrl.text.trim(),
            });
            ref.invalidate(consultationsProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }

  Future<void> _showVitalsDialog(
      BuildContext context, WidgetRef ref, String consultationId) async {
    final s = ClinicStrings.of(context);
    final tempCtrl = TextEditingController(text: '37.0');
    final sysCtrl = TextEditingController(text: '120');
    final diaCtrl = TextEditingController(text: '80');
    final hrCtrl = TextEditingController(text: '75');
    final spo2Ctrl = TextEditingController(text: '98');
    final weightCtrl = TextEditingController();
    final heightCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Record Vital Signs', 'تسجيل العلامات الحيوية'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ErpTextField(
              label: s.t('Temperature (°C)', 'الحرارة'),
              controller: tempCtrl,
              keyboardType: TextInputType.number),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                  child: ErpTextField(
                      label: 'BP Systolic',
                      controller: sysCtrl,
                      keyboardType: TextInputType.number)),
              const SizedBox(width: 8),
              Expanded(
                  child: ErpTextField(
                      label: 'BP Diastolic',
                      controller: diaCtrl,
                      keyboardType: TextInputType.number)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                  child: ErpTextField(
                      label: 'Heart Rate',
                      controller: hrCtrl,
                      keyboardType: TextInputType.number)),
              const SizedBox(width: 8),
              Expanded(
                  child: ErpTextField(
                      label: 'SpO2 %',
                      controller: spo2Ctrl,
                      keyboardType: TextInputType.number)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                  child: ErpTextField(
                      label: 'Weight (kg)',
                      controller: weightCtrl,
                      keyboardType: TextInputType.number)),
              const SizedBox(width: 8),
              Expanded(
                  child: ErpTextField(
                      label: 'Height (cm)',
                      controller: heightCtrl,
                      keyboardType: TextInputType.number)),
            ],
          ),
        ],
      ),
      actions: [
        ErpButton(
            label: s.cancel,
            variant: ErpButtonVariant.ghost,
            onPressed: () => Navigator.pop(context)),
        ErpButton(
          label: s.save,
          onPressed: () async {
            await ref
                .read(dioProvider)
                .post('/consultations/$consultationId/vitals', data: {
              if (tempCtrl.text.isNotEmpty)
                'temperatureC': tempCtrl.text.trim(),
              if (sysCtrl.text.isNotEmpty)
                'bloodPressureSystolic': int.tryParse(sysCtrl.text.trim()),
              if (diaCtrl.text.isNotEmpty)
                'bloodPressureDiastolic': int.tryParse(diaCtrl.text.trim()),
              if (hrCtrl.text.isNotEmpty)
                'heartRate': int.tryParse(hrCtrl.text.trim()),
              if (spo2Ctrl.text.isNotEmpty)
                'spo2': int.tryParse(spo2Ctrl.text.trim()),
              if (weightCtrl.text.isNotEmpty)
                'weightKg': weightCtrl.text.trim(),
              if (heightCtrl.text.isNotEmpty)
                'heightCm': heightCtrl.text.trim(),
            });
            ref.invalidate(consultationsProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }

  Future<void> _showConsultationDialog(
      BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final results = await Future.wait([
      dio.get('/organization/current'),
      dio.get('/patients', queryParameters: {'limit': 100}),
      dio.get('/doctors'),
    ]);
    final branches = (results[0].data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final patients = (results[1].data['items'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final doctors =
        (results[2].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted ||
        branches.isEmpty ||
        patients.isEmpty ||
        doctors.isEmpty) {
      return;
    }

    String branchId = branches.first['id'] as String;
    String patientId = patients.first['id'] as String;
    String doctorId = doctors.first['id'] as String;
    final complaintCtrl = TextEditingController();
    final examCtrl = TextEditingController();
    final diagCtrl = TextEditingController();
    final planCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Start Medical Consultation', 'بدء استشارة وسجل طبي'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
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
              label: s.navPatients,
              value: patientId,
              items: [
                for (final p in patients)
                  DropdownMenuItem(
                      value: p['id'] as String, child: Text('${p['fullName']}'))
              ],
              onChanged: (v) => setDlg(() => patientId = v ?? patientId),
            ),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Doctor', 'الطبيب'),
              value: doctorId,
              items: [
                for (final d in doctors)
                  DropdownMenuItem(
                      value: d['id'] as String,
                      child: Text('${d['user']?['fullName']}'))
              ],
              onChanged: (v) => setDlg(() => doctorId = v ?? doctorId),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Chief Complaint *', 'الشكوى الرئيسية *'),
                controller: complaintCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Physical Examination', 'الفحص السريري'),
                controller: examCtrl,
                maxLines: 2),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Primary Diagnosis', 'التشخيص المبدئي'),
                controller: diagCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Treatment Plan', 'خطة العلاج'),
                controller: planCtrl,
                maxLines: 2),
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
            if (complaintCtrl.text.trim().isEmpty) return;
            await dio.post('/consultations', data: {
              'branchId': branchId,
              'patientId': patientId,
              'doctorId': doctorId,
              'chiefComplaint': complaintCtrl.text.trim(),
              if (examCtrl.text.trim().isNotEmpty)
                'examination': examCtrl.text.trim(),
              if (planCtrl.text.trim().isNotEmpty)
                'treatmentPlan': planCtrl.text.trim(),
              if (diagCtrl.text.trim().isNotEmpty)
                'diagnoses': [
                  {'description': diagCtrl.text.trim(), 'isPrimary': true},
                ],
            });
            ref.invalidate(consultationsProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
