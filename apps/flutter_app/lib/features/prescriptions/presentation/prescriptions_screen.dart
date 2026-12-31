import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final prescriptionsListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/prescriptions');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class PrescriptionsScreen extends ConsumerWidget {
  const PrescriptionsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncRx = ref.watch(prescriptionsListProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navPrescriptions,
            subtitle: s.t(
                'Electronic prescriptions & bilingual print templates',
                'الوصفات الطبية الإلكترونية ونماذج الطباعة العربية والإنجليزية'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ErpButton(
                  label: s.refresh,
                  variant: ErpButtonVariant.secondary,
                  icon: Icons.refresh,
                  onPressed: () => ref.invalidate(prescriptionsListProvider),
                ),
                const SizedBox(width: 8),
                ErpButton(
                  label: s.t('New Prescription', 'وصفة طبية جديدة'),
                  icon: Icons.medication,
                  onPressed: () => _showCreateRxDialog(context, ref),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncRx.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) => ErpErrorState(
                  title: s.navPrescriptions, message: e.toString()),
              data: (rows) => SingleChildScrollView(
                child: ErpDataTable<Map<String, dynamic>>(
                  rows: rows,
                  emptyTitle: s.noData,
                  columns: [
                    ErpColumn(
                        label: '#',
                        cellBuilder: (r) => Text('${r['prescriptionNumber']}')),
                    ErpColumn(
                        label: s.navPatients,
                        cellBuilder: (r) =>
                            Text('${r['patient']?['fullName'] ?? ''}')),
                    ErpColumn(
                        label: s.t('Doctor', 'الطبيب'),
                        cellBuilder: (r) =>
                            Text('${r['doctor']?['user']?['fullName'] ?? ''}')),
                    ErpColumn(
                        label: s.t('Items', 'الأدوية'),
                        cellBuilder: (r) =>
                            Text('${(r['items'] as List?)?.length ?? 0}')),
                    ErpColumn(
                      label: s.t('Print Preview', 'معاينة للطباعة'),
                      cellBuilder: (r) => ErpButton(
                        label: s.t('View / Print', 'عرض / طباعة'),
                        size: ErpButtonSize.sm,
                        variant: ErpButtonVariant.secondary,
                        onPressed: () =>
                            _showPrintDialog(context, ref, r['id'] as String),
                      ),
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

  Future<void> _showPrintDialog(
      BuildContext context, WidgetRef ref, String id) async {
    final s = ClinicStrings.of(context);
    final lang = s.isArabic ? 'ar' : 'en';
    final res = await ref
        .read(dioProvider)
        .get('/prescriptions/$id/print', queryParameters: {'lang': lang});
    final tpl = res.data as Map<String, dynamic>;
    final items =
        (tpl['items'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted) return;

    await showErpDialog(
      context: context,
      title:
          '${tpl['organization']?['name'] ?? ''} — ${tpl['prescription']?['prescriptionNumber'] ?? ''}',
      content: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
              '${s.t('Doctor', 'الطبيب')}: ${tpl['doctor']?['fullName'] ?? ''} (${tpl['doctor']?['licenseNumber'] ?? ''})'),
          Text(
              '${s.navPatients}: ${tpl['patient']?['fullName'] ?? ''} (${tpl['patient']?['patientNumber'] ?? ''})'),
          const Divider(height: 20),
          for (final item in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                '${item['lineNo']}. ${item['medicationName']} — ${item['dosage']} | ${item['frequency']} | ${item['duration']}'
                '${item['instructions'] != null ? '\n   ${item['instructions']}' : ''}',
              ),
            ),
        ],
      ),
      actions: [
        ErpButton(
            label: s.close,
            variant: ErpButtonVariant.secondary,
            onPressed: () => Navigator.pop(context)),
      ],
    );
  }

  Future<void> _showCreateRxDialog(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final res = await dio.get('/consultations');
    final consults =
        (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted || consults.isEmpty) {
      if (context.mounted) {
        ErpToast.show(context,
            s.t('Create a consultation first', 'يرجى إنشاء استشارة طبية أولاً'),
            tone: ErpToastTone.warning);
      }
      return;
    }

    String consultationId = consults.first['id'] as String;
    final medCtrl = TextEditingController();
    final dosageCtrl = TextEditingController(text: '500mg');
    final freqCtrl = TextEditingController(text: 'Twice daily');
    final durCtrl = TextEditingController(text: '7 days');
    final instrCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Issue Prescription', 'إصدار وصفة طبية'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpDropdown<String>(
              label: s.t('Consultation', 'الاستشارة'),
              value: consultationId,
              items: [
                for (final c in consults)
                  DropdownMenuItem(
                    value: c['id'] as String,
                    child: Text(
                        '${c['patient']?['fullName'] ?? ''} — ${c['medicalRecord']?['chiefComplaint'] ?? ''}'),
                  ),
              ],
              onChanged: (v) =>
                  setDlg(() => consultationId = v ?? consultationId),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Medication Name *', 'اسم الدواء *'),
                controller: medCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Dosage', 'الجرعة'), controller: dosageCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Frequency', 'التكرار'), controller: freqCtrl),
            const SizedBox(height: 8),
            ErpTextField(label: s.t('Duration', 'المدة'), controller: durCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Instructions', 'التعليمات'), controller: instrCtrl),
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
            if (medCtrl.text.trim().isEmpty) return;
            await dio.post('/prescriptions', data: {
              'consultationId': consultationId,
              'language': 'bilingual',
              'items': [
                {
                  'medicationName': medCtrl.text.trim(),
                  'dosage': dosageCtrl.text.trim(),
                  'frequency': freqCtrl.text.trim(),
                  'duration': durCtrl.text.trim(),
                  if (instrCtrl.text.trim().isNotEmpty)
                    'instructions': instrCtrl.text.trim(),
                }
              ],
            });
            ref.invalidate(prescriptionsListProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
