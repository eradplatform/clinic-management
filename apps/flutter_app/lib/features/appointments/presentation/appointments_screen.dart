import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

final appointmentsListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/appointments', queryParameters: {
    'limit': 100,
    if (branchId != null) 'branchId': branchId,
  });
  return (res.data['items'] as List<dynamic>? ?? [])
      .cast<Map<String, dynamic>>();
});

class AppointmentsScreen extends ConsumerStatefulWidget {
  const AppointmentsScreen({super.key});

  @override
  ConsumerState<AppointmentsScreen> createState() => _AppointmentsScreenState();
}

class _AppointmentsScreenState extends ConsumerState<AppointmentsScreen> {
  String _statusFilter = 'ALL';

  @override
  Widget build(BuildContext context) {
    final s = ClinicStrings.of(context);
    final asyncAppts = ref.watch(appointmentsListProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navAppointments,
            subtitle: s.t(
                'Scheduling, check-in, conflict protection & reminders',
                'جدولة المواعيد، تسجيل الحضور، منع التعارض والتذكيرات'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ErpButton(
                  label: s.refresh,
                  variant: ErpButtonVariant.secondary,
                  icon: Icons.refresh,
                  onPressed: () => ref.invalidate(appointmentsListProvider),
                ),
                const SizedBox(width: 8),
                ErpButton(
                  label: s.t('New Appointment', 'موعد جديد'),
                  icon: Icons.add,
                  onPressed: () => _showBookDialog(context),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.sm),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final st in [
                  'ALL',
                  'SCHEDULED',
                  'CONFIRMED',
                  'CHECKED_IN',
                  'IN_CONSULTATION',
                  'COMPLETED',
                  'CANCELLED',
                  'WAITLISTED'
                ])
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 6),
                    child: ChoiceChip(
                      label: Text(
                          st == 'ALL' ? s.t('All', 'الكل') : s.statusLabel(st)),
                      selected: _statusFilter == st,
                      onSelected: (_) => setState(() => _statusFilter = st),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.sm),
          Expanded(
            child: asyncAppts.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) => ErpErrorState(
                title: s.navAppointments,
                message: e.toString(),
                retryLabel: s.retry,
                onRetry: () => ref.invalidate(appointmentsListProvider),
              ),
              data: (rows) {
                final filtered = _statusFilter == 'ALL'
                    ? rows
                    : rows.where((r) => r['status'] == _statusFilter).toList();
                return SingleChildScrollView(
                  child: ErpDataTable<Map<String, dynamic>>(
                    rows: filtered,
                    emptyTitle: s.noData,
                    searchFilter: (r, q) =>
                        '${r['appointmentNumber']} ${r['patient']?['fullName'] ?? ''} ${r['doctor']?['user']?['fullName'] ?? ''}'
                            .toLowerCase()
                            .contains(q),
                    columns: [
                      ErpColumn(
                          label: '#',
                          cellBuilder: (r) =>
                              Text('${r['appointmentNumber']}')),
                      ErpColumn(
                        label: s.navPatients,
                        cellBuilder: (r) => Text(s.isArabic
                            ? (r['patient']?['fullNameAr'] ??
                                r['patient']?['fullName'] ??
                                '')
                            : (r['patient']?['fullName'] ?? '')),
                      ),
                      ErpColumn(
                        label: s.t('Doctor', 'الطبيب'),
                        cellBuilder: (r) =>
                            Text(r['doctor']?['user']?['fullName'] ?? ''),
                      ),
                      ErpColumn(
                        label: s.t('Time', 'الموعد'),
                        cellBuilder: (r) => Text(r['scheduledAt']
                                ?.toString()
                                .substring(0, 16)
                                .replaceAll('T', ' ') ??
                            ''),
                      ),
                      ErpColumn(
                        label: s.t('Status', 'الحالة'),
                        cellBuilder: (r) => ErpBadge(
                          label: s.statusLabel('${r['status']}'),
                          tone: r['status'] == 'COMPLETED'
                              ? ErpBadgeTone.success
                              : r['status'] == 'CANCELLED'
                                  ? ErpBadgeTone.danger
                                  : ErpBadgeTone.info,
                        ),
                      ),
                      ErpColumn(
                        label: s.t('Actions', 'الإجراءات'),
                        cellBuilder: (r) => PopupMenuButton<String>(
                          onSelected: (action) =>
                              _handleAction(r['id'] as String, action),
                          itemBuilder: (_) => [
                            PopupMenuItem(
                                value: 'confirm',
                                child: Text(s.t('Confirm', 'تأكيد'))),
                            PopupMenuItem(
                                value: 'check-in',
                                child: Text(s.t('Check In', 'تسجيل حضور'))),
                            PopupMenuItem(
                                value: 'start',
                                child: Text(
                                    s.t('Start Consultation', 'بدء الكشف'))),
                            PopupMenuItem(
                                value: 'complete',
                                child: Text(s.t('Complete', 'إتمام'))),
                            PopupMenuItem(
                                value: 'no-show',
                                child: Text(s.t('No Show', 'لم يحضر'))),
                            PopupMenuItem(
                                value: 'cancel', child: Text(s.cancel)),
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _handleAction(String id, String action) async {
    final s = ClinicStrings.of(context);
    try {
      await ref.read(dioProvider).post('/appointments/$id/$action', data: {});
      ref.invalidate(appointmentsListProvider);
      if (mounted) {
        ErpToast.show(context, s.t('Appointment updated', 'تم تحديث الموعد'),
            tone: ErpToastTone.success);
      }
    } on DioException catch (e) {
      if (mounted) {
        ErpToast.show(
            context, e.response?.data?['message']?.toString() ?? 'Failed',
            tone: ErpToastTone.danger);
      }
    }
  }

  Future<void> _showBookDialog(BuildContext context) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    try {
      final results = await Future.wait([
        dio.get('/organization/current'),
        dio.get('/patients', queryParameters: {'limit': 100}),
        dio.get('/doctors'),
      ]);
      final branches = (results[0].data['branches'] as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>();
      final patients = (results[1].data['items'] as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>();
      final doctors = (results[2].data as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>();
      if (!context.mounted) return;
      if (branches.isEmpty || patients.isEmpty || doctors.isEmpty) {
        ErpToast.show(
            context,
            s.t('Ensure branches, patients, and doctors exist first',
                'تأكد من وجود فرع ومريض وطبيب أولاً'),
            tone: ErpToastTone.warning);
        return;
      }

      String branchId =
          ref.read(selectedBranchIdProvider) ?? branches.first['id'] as String;
      String patientId = patients.first['id'] as String;
      String doctorId = doctors.first['id'] as String;
      DateTime selectedDate = DateTime.now().add(const Duration(hours: 1));
      final reasonCtrl = TextEditingController();

      await showErpDialog(
        context: context,
        title: s.t('Book Appointment', 'حجز موعد جديد'),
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
                        value: b['id'] as String, child: Text('${b['name']}')),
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
                        value: p['id'] as String,
                        child:
                            Text('${p['patientNumber']} - ${p['fullName']}')),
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
                        child: Text(
                            '${d['user']?['fullName'] ?? ''} (${d['specialization']})')),
                ],
                onChanged: (v) => setDlg(() => doctorId = v ?? doctorId),
              ),
              const SizedBox(height: 10),
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(s.t('Scheduled Date & Time', 'تاريخ ووقت الموعد')),
                subtitle:
                    Text(selectedDate.toLocal().toString().substring(0, 16)),
                trailing: const Icon(Icons.edit_calendar),
                onTap: () async {
                  final d = await showDatePicker(
                    context: ctx,
                    initialDate: selectedDate,
                    firstDate: DateTime.now().subtract(const Duration(days: 1)),
                    lastDate: DateTime.now().add(const Duration(days: 365)),
                  );
                  if (d != null && ctx.mounted) {
                    final t = await showTimePicker(
                      context: ctx,
                      initialTime: TimeOfDay.fromDateTime(selectedDate),
                    );
                    if (t != null) {
                      setDlg(() {
                        selectedDate =
                            DateTime(d.year, d.month, d.day, t.hour, t.minute);
                      });
                    }
                  }
                },
              ),
              ErpTextField(
                  label: s.t('Reason for Visit', 'سبب الزيارة'),
                  controller: reasonCtrl),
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
              try {
                await dio.post('/appointments', data: {
                  'branchId': branchId,
                  'patientId': patientId,
                  'doctorId': doctorId,
                  'scheduledAt': selectedDate.toUtc().toIso8601String(),
                  if (reasonCtrl.text.trim().isNotEmpty)
                    'reason': reasonCtrl.text.trim(),
                });
                ref.invalidate(appointmentsListProvider);
                if (context.mounted) {
                  Navigator.pop(context);
                  ErpToast.show(
                      context, s.t('Appointment booked', 'تم حجز الموعد بنجاح'),
                      tone: ErpToastTone.success);
                }
              } on DioException catch (e) {
                if (context.mounted) {
                  ErpToast.show(
                      context,
                      e.response?.data?['message']?.toString() ??
                          'Conflict or error',
                      tone: ErpToastTone.danger);
                }
              }
            },
          ),
        ],
      );
    } catch (e) {
      if (context.mounted) {
        ErpToast.show(context, e.toString(), tone: ErpToastTone.danger);
      }
    }
  }
}
