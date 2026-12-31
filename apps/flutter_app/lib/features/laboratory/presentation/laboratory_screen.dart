import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final labRequestsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/laboratory/requests');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

final labCatalogProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/laboratory/catalog');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class LaboratoryScreen extends ConsumerWidget {
  const LaboratoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final reqAsync = ref.watch(labRequestsProvider);
    final catAsync = ref.watch(labCatalogProvider);

    return DefaultTabController(
      length: 2,
      child: Padding(
        padding: const EdgeInsets.all(ErpSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ErpSectionHeader(
              title: s.navLaboratory,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ErpButton(
                    label: s.t('New Lab Request', 'طلب تحليل'),
                    icon: Icons.science,
                    onPressed: () => _showCreateRequestDialog(context, ref),
                  ),
                  const SizedBox(width: 8),
                  ErpButton(
                    label: s.t('Add Test', 'إضافة فحص'),
                    variant: ErpButtonVariant.secondary,
                    onPressed: () => _showCreateTestDialog(context, ref),
                  ),
                ],
              ),
            ),
            const SizedBox(height: ErpSpacing.sm),
            TabBar(
              tabs: [
                Tab(
                    text: s.t(
                        'Lab Requests & Results', 'طلبات المختبر والنتائج')),
                Tab(text: s.t('Test Catalog', 'دليل التحاليل')),
              ],
            ),
            const SizedBox(height: ErpSpacing.sm),
            Expanded(
              child: TabBarView(
                children: [
                  reqAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) => ErpErrorState(
                        title: s.navLaboratory, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                              label: '#',
                              cellBuilder: (r) =>
                                  Text('${r['requestNumber']}')),
                          ErpColumn(
                              label: s.navPatients,
                              cellBuilder: (r) =>
                                  Text('${r['patient']?['fullName'] ?? ''}')),
                          ErpColumn(
                              label: s.t('Test', 'الفحص'),
                              cellBuilder: (r) =>
                                  Text('${r['test']?['name'] ?? ''}')),
                          ErpColumn(
                            label: s.t('Result', 'النتيجة'),
                            cellBuilder: (r) => Text(r['result'] != null
                                ? '${r['result']['resultValue']} ${r['result']['unit'] ?? ''}'
                                : '-'),
                          ),
                          ErpColumn(
                            label: s.t('Status', 'الحالة'),
                            cellBuilder: (r) => ErpBadge(
                                label: s.statusLabel('${r['status']}'),
                                tone: ErpBadgeTone.info),
                          ),
                          ErpColumn(
                            label: s.t('Workflow', 'الإجراء'),
                            cellBuilder: (r) => PopupMenuButton<String>(
                              onSelected: (action) => _handleWorkflow(
                                  context, ref, r['id'] as String, action),
                              itemBuilder: (_) => [
                                PopupMenuItem(
                                    value: 'collect',
                                    child: Text(
                                        s.t('Collect Sample', 'سحب العينة'))),
                                PopupMenuItem(
                                    value: 'result',
                                    child: Text(
                                        s.t('Enter Result', 'إدخال النتيجة'))),
                                PopupMenuItem(
                                    value: 'review',
                                    child: Text(s.t(
                                        'Review Result', 'مراجعة النتيجة'))),
                                PopupMenuItem(
                                    value: 'approve',
                                    child: Text(s.t(
                                        'Approve Result', 'اعتماد النتيجة'))),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  catAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) => ErpErrorState(
                        title: s.navLaboratory, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                              label: s.t('Code', 'الرمز'),
                              cellBuilder: (r) => Text('${r['code']}')),
                          ErpColumn(
                              label: s.fullName,
                              cellBuilder: (r) => Text(s.isArabic
                                  ? (r['nameAr'] ?? r['name'])
                                  : '${r['name']}')),
                          ErpColumn(
                              label: s.t('Sample', 'العينة'),
                              cellBuilder: (r) =>
                                  Text('${r['sampleType'] ?? '-'}')),
                          ErpColumn(
                              label: s.t('Reference', 'المعدل الطبيعي'),
                              cellBuilder: (r) =>
                                  Text('${r['normalRange'] ?? '-'}')),
                          ErpColumn(
                              label: s.t('Price', 'السعر'),
                              cellBuilder: (r) => Text('${r['price']}'),
                              numeric: true),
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

  Future<void> _handleWorkflow(
      BuildContext context, WidgetRef ref, String id, String action) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    try {
      if (action == 'result') {
        final valCtrl = TextEditingController();
        final interpCtrl = TextEditingController();
        await showErpDialog(
          context: context,
          title: s.t('Enter Lab Result', 'إدخال نتيجة التحليل'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ErpTextField(
                  label: s.t('Result Value *', 'قيمة النتيجة *'),
                  controller: valCtrl),
              const SizedBox(height: 8),
              ErpTextField(
                  label: s.t('Interpretation', 'التفسير'),
                  controller: interpCtrl,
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
                if (valCtrl.text.trim().isEmpty) return;
                await dio.post('/laboratory/requests/$id/result', data: {
                  'resultValue': valCtrl.text.trim(),
                  if (interpCtrl.text.trim().isNotEmpty)
                    'interpretation': interpCtrl.text.trim(),
                });
                ref.invalidate(labRequestsProvider);
                if (context.mounted) Navigator.pop(context);
              },
            ),
          ],
        );
        return;
      }
      await dio.post('/laboratory/requests/$id/$action');
      ref.invalidate(labRequestsProvider);
    } on DioException catch (e) {
      if (context.mounted) {
        ErpToast.show(
            context, e.response?.data?['message']?.toString() ?? 'Error',
            tone: ErpToastTone.danger);
      }
    }
  }

  Future<void> _showCreateTestDialog(
      BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final codeCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final sampleCtrl = TextEditingController(text: 'Blood');
    final rangeCtrl = TextEditingController();
    final priceCtrl = TextEditingController(text: '100.00');

    await showErpDialog(
      context: context,
      title: s.t('Add Lab Test', 'إضافة تحليل مخبري'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ErpTextField(label: s.t('Code *', 'الرمز *'), controller: codeCtrl),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Test Name *', 'اسم التحليل *'), controller: nameCtrl),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Sample Type', 'نوع العينة'), controller: sampleCtrl),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Normal Range', 'المعدل الطبيعي'),
              controller: rangeCtrl),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Price', 'السعر'),
              controller: priceCtrl,
              keyboardType: TextInputType.number),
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
            if (codeCtrl.text.trim().isEmpty || nameCtrl.text.trim().isEmpty) {
              return;
            }
            await ref.read(dioProvider).post('/laboratory/catalog', data: {
              'code': codeCtrl.text.trim(),
              'name': nameCtrl.text.trim(),
              'sampleType': sampleCtrl.text.trim(),
              'normalRange': rangeCtrl.text.trim(),
              'price': priceCtrl.text.trim(),
            });
            ref.invalidate(labCatalogProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }

  Future<void> _showCreateRequestDialog(
      BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final results = await Future.wait([
      dio.get('/organization/current'),
      dio.get('/patients', queryParameters: {'limit': 100}),
      dio.get('/laboratory/catalog'),
    ]);
    final branches = (results[0].data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final patients = (results[1].data['items'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final tests =
        (results[2].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted ||
        branches.isEmpty ||
        patients.isEmpty ||
        tests.isEmpty) {
      return;
    }

    String branchId = branches.first['id'] as String;
    String patientId = patients.first['id'] as String;
    String testId = tests.first['id'] as String;

    await showErpDialog(
      context: context,
      title: s.t('Order Lab Test', 'طلب فحص مخبري'),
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
              label: s.t('Lab Test', 'التحليل'),
              value: testId,
              items: [
                for (final t in tests)
                  DropdownMenuItem(
                      value: t['id'] as String,
                      child: Text('${t['name']} (${t['price']})'))
              ],
              onChanged: (v) => setDlg(() => testId = v ?? testId),
            ),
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
            await dio.post('/laboratory/requests', data: {
              'branchId': branchId,
              'patientId': patientId,
              'testId': testId,
            });
            ref.invalidate(labRequestsProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
