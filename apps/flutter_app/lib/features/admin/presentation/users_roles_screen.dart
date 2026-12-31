import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final usersListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/users');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

final rolesListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/roles');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

final auditLogsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/audit-logs');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class UsersRolesScreen extends ConsumerWidget {
  const UsersRolesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final usersAsync = ref.watch(usersListProvider);
    final rolesAsync = ref.watch(rolesListProvider);
    final auditAsync = ref.watch(auditLogsProvider);

    return DefaultTabController(
      length: 3,
      child: Padding(
        padding: const EdgeInsets.all(ErpSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ErpSectionHeader(
              title: s.navUsers,
              trailing: ErpButton(
                label: s.t('Add User', 'إضافة مستخدم'),
                icon: Icons.person_add,
                onPressed: () => _showCreateUser(context, ref),
              ),
            ),
            const SizedBox(height: ErpSpacing.sm),
            TabBar(
              tabs: [
                Tab(text: s.t('Users', 'المستخدمون')),
                Tab(text: s.t('RBAC Roles', 'الأدوار والصلاحيات')),
                Tab(text: s.t('Audit Logs', 'سجل التدقيق')),
              ],
            ),
            const SizedBox(height: ErpSpacing.sm),
            Expanded(
              child: TabBarView(
                children: [
                  usersAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) =>
                        ErpErrorState(title: s.navUsers, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                              label: s.t('Username', 'المستخدم'),
                              cellBuilder: (r) => Text('${r['username']}')),
                          ErpColumn(
                              label: s.fullName,
                              cellBuilder: (r) => Text('${r['fullName']}')),
                          ErpColumn(
                              label: s.t('Role', 'الدور'),
                              cellBuilder: (r) =>
                                  Text('${r['role']?['name'] ?? ''}')),
                          ErpColumn(
                            label: s.t('Status', 'الحالة'),
                            cellBuilder: (r) => ErpBadge(
                              label: '${r['status']}',
                              tone: r['status'] == 'ACTIVE'
                                  ? ErpBadgeTone.success
                                  : ErpBadgeTone.danger,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  rolesAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) =>
                        ErpErrorState(title: s.navUsers, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                              label: s.t('Role', 'الدور'),
                              cellBuilder: (r) => Text(s.isArabic
                                  ? (r['nameAr'] ?? r['name'])
                                  : '${r['name']}')),
                          ErpColumn(
                              label: s.t('Code', 'الرمز'),
                              cellBuilder: (r) => Text('${r['code'] ?? ''}')),
                          ErpColumn(
                            label: s.t('Permissions', 'الصلاحيات'),
                            cellBuilder: (r) => Text(
                                '${(r['permissions'] as List?)?.length ?? 0}'),
                          ),
                        ],
                      ),
                    ),
                  ),
                  auditAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) =>
                        ErpErrorState(title: s.navUsers, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        columns: [
                          ErpColumn(
                              label: s.t('Action', 'الإجراء'),
                              cellBuilder: (r) => Text('${r['action']}')),
                          ErpColumn(
                              label: s.t('Entity', 'الكيان'),
                              cellBuilder: (r) => Text('${r['entityType']}')),
                          ErpColumn(
                              label: s.t('Actor', 'المستخدم'),
                              cellBuilder: (r) =>
                                  Text('${r['user']?['fullName'] ?? ''}')),
                          ErpColumn(
                              label: s.t('Time', 'الوقت'),
                              cellBuilder: (r) => Text(r['createdAt']
                                      ?.toString()
                                      .substring(0, 19)
                                      .replaceAll('T', ' ') ??
                                  '')),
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

  Future<void> _showCreateUser(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final results = await Future.wait(
        [dio.get('/roles'), dio.get('/organization/current')]);
    final roles =
        (results[0].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    final branches = (results[1].data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    if (!context.mounted || roles.isEmpty) return;

    String roleId = roles.first['id'] as String;
    String? branchId =
        branches.isNotEmpty ? branches.first['id'] as String : null;
    final userCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final emailCtrl = TextEditingController();
    final passCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Create Clinic User', 'إنشاء مستخدم جديد'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpTextField(
                label: s.t('Username *', 'اسم المستخدم *'),
                controller: userCtrl),
            const SizedBox(height: 8),
            ErpTextField(label: s.fullName, controller: nameCtrl),
            const SizedBox(height: 8),
            ErpTextField(label: s.email, controller: emailCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.password, controller: passCtrl, obscureText: true),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Role', 'الدور'),
              value: roleId,
              items: [
                for (final r in roles)
                  DropdownMenuItem(
                      value: r['id'] as String, child: Text('${r['name']}'))
              ],
              onChanged: (v) => setDlg(() => roleId = v ?? roleId),
            ),
            if (branches.isNotEmpty) ...[
              const SizedBox(height: 8),
              ErpDropdown<String?>(
                label: s.t('Branch', 'الفرع'),
                value: branchId,
                items: [
                  for (final b in branches)
                    DropdownMenuItem(
                        value: b['id'] as String, child: Text('${b['name']}'))
                ],
                onChanged: (v) => setDlg(() => branchId = v),
              ),
            ],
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
            if (userCtrl.text.trim().isEmpty ||
                nameCtrl.text.trim().isEmpty ||
                passCtrl.text.length < 8) {
              return;
            }
            try {
              await dio.post('/users', data: {
                'username': userCtrl.text.trim(),
                'fullName': nameCtrl.text.trim(),
                if (emailCtrl.text.trim().isNotEmpty)
                  'email': emailCtrl.text.trim(),
                'password': passCtrl.text,
                'roleId': roleId,
                if (branchId != null) 'branchId': branchId,
              });
              ref.invalidate(usersListProvider);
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
