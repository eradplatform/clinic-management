import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

final queueListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/queue', queryParameters: {
    if (branchId != null) 'branchId': branchId,
  });
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class QueueScreen extends ConsumerWidget {
  const QueueScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncQueue = ref.watch(queueListProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navQueue,
            subtitle: s.t('Live patient queue, priority triage & room calls',
                'إدارة طابور الانتظار والأولوية ونداء الغرف'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ErpButton(
                  label: s.refresh,
                  variant: ErpButtonVariant.secondary,
                  icon: Icons.refresh,
                  onPressed: () => ref.invalidate(queueListProvider),
                ),
                const SizedBox(width: 8),
                ErpButton(
                  label: s.t('Walk-in Queue', 'إضافة مريض للطابور'),
                  icon: Icons.queue,
                  onPressed: () => _showEnqueueDialog(context, ref),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncQueue.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) => ErpErrorState(
                title: s.navQueue,
                message: e.toString(),
                retryLabel: s.retry,
                onRetry: () => ref.invalidate(queueListProvider),
              ),
              data: (rows) {
                if (rows.isEmpty) {
                  return ErpEmptyState(icon: Icons.queue, title: s.noData);
                }
                return ListView.separated(
                  itemCount: rows.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final q = rows[i];
                    final status = '${q['status']}';
                    return ErpCard(
                      child: Row(
                        children: [
                          Container(
                            width: 64,
                            height: 52,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: ErpColors.primary.withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              '${q['tokenCode']}',
                              style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: ErpColors.primary),
                            ),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  s.isArabic
                                      ? (q['patient']?['fullNameAr'] ??
                                          q['patient']?['fullName'] ??
                                          '')
                                      : (q['patient']?['fullName'] ?? ''),
                                  style: ErpTypography.h3(context),
                                ),
                                Text(
                                  '${q['doctor']?['user']?['fullName'] ?? ''} • ${q['room']?['name'] ?? s.t('Unassigned Room', 'بدون غرفة')}',
                                  style: ErpTypography.caption(context),
                                ),
                              ],
                            ),
                          ),
                          ErpBadge(
                            label: '${q['priority']}',
                            tone: q['priority'] == 'EMERGENCY'
                                ? ErpBadgeTone.danger
                                : q['priority'] == 'URGENT'
                                    ? ErpBadgeTone.warning
                                    : ErpBadgeTone.neutral,
                          ),
                          const SizedBox(width: 8),
                          ErpBadge(
                              label: s.statusLabel(status),
                              tone: ErpBadgeTone.info),
                          const SizedBox(width: 8),
                          PopupMenuButton<String>(
                            onSelected: (next) => _updateStatus(
                                context, ref, q['id'] as String, next),
                            itemBuilder: (_) => [
                              PopupMenuItem(
                                  value: 'CALLED',
                                  child:
                                      Text(s.t('Call Patient', 'نداء المريض'))),
                              PopupMenuItem(
                                  value: 'IN_CONSULTATION',
                                  child: Text(
                                      s.t('Start Consultation', 'بدء الكشف'))),
                              PopupMenuItem(
                                  value: 'COMPLETED',
                                  child: Text(s.t('Complete', 'إتمام'))),
                              PopupMenuItem(
                                  value: 'SKIPPED',
                                  child: Text(s.t('Skip', 'تخطي'))),
                            ],
                          ),
                        ],
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _updateStatus(
      BuildContext context, WidgetRef ref, String id, String status) async {
    try {
      await ref
          .read(dioProvider)
          .patch('/queue/$id/status', data: {'status': status});
      ref.invalidate(queueListProvider);
    } on DioException catch (e) {
      if (context.mounted) {
        ErpToast.show(
            context, e.response?.data?['message']?.toString() ?? 'Failed',
            tone: ErpToastTone.danger);
      }
    }
  }

  Future<void> _showEnqueueDialog(BuildContext context, WidgetRef ref) async {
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

    String branchId =
        ref.read(selectedBranchIdProvider) ?? branches.first['id'] as String;
    String patientId = patients.first['id'] as String;
    String doctorId = doctors.first['id'] as String;
    String priority = 'NORMAL';

    await showErpDialog(
      context: context,
      title: s.t('Add to Queue', 'إضافة إلى قائمة الانتظار'),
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
            const SizedBox(height: 10),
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
            const SizedBox(height: 10),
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
            const SizedBox(height: 10),
            ErpDropdown<String>(
              label: s.t('Priority', 'الأولوية'),
              value: priority,
              items: const [
                DropdownMenuItem(value: 'NORMAL', child: Text('NORMAL')),
                DropdownMenuItem(value: 'URGENT', child: Text('URGENT')),
                DropdownMenuItem(value: 'EMERGENCY', child: Text('EMERGENCY')),
              ],
              onChanged: (v) => setDlg(() => priority = v ?? 'NORMAL'),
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
            await dio.post('/queue', data: {
              'branchId': branchId,
              'patientId': patientId,
              'doctorId': doctorId,
              'priority': priority,
            });
            ref.invalidate(queueListProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
