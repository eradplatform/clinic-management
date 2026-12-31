import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

class BranchesScreen extends ConsumerWidget {
  const BranchesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncOrg = ref.watch(organizationOverviewProvider);

    return DefaultTabController(
      length: 3,
      child: Padding(
        padding: const EdgeInsets.all(ErpSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ErpSectionHeader(
              title: s.navBranches,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ErpButton(
                    label: s.t('Add Branch', 'إضافة فرع'),
                    icon: Icons.add_business,
                    onPressed: () => _showAddBranch(context, ref),
                  ),
                  const SizedBox(width: 8),
                  ErpButton(
                    label: s.t('Add Room', 'إضافة غرفة'),
                    variant: ErpButtonVariant.secondary,
                    onPressed: () => _showAddRoom(context, ref),
                  ),
                ],
              ),
            ),
            const SizedBox(height: ErpSpacing.sm),
            TabBar(
              tabs: [
                Tab(text: s.t('Branches', 'الفروع')),
                Tab(text: s.t('Departments', 'الأقسام الطبية')),
                Tab(text: s.t('Rooms', 'الغرف والعيادات')),
              ],
            ),
            const SizedBox(height: ErpSpacing.sm),
            Expanded(
              child: asyncOrg.when(
                loading: () => const ErpLoadingState(),
                error: (e, _) =>
                    ErpErrorState(title: s.navBranches, message: e.toString()),
                data: (org) => TabBarView(
                  children: [
                    ListView(
                      children: [
                        for (final b in org.branches)
                          ListTile(
                            leading: const Icon(Icons.apartment),
                            title: Text(
                                s.isArabic ? (b.nameAr ?? b.name) : b.name),
                            subtitle: Text(b.code),
                            trailing: b.isMain
                                ? ErpBadge(
                                    label: s.t('Main', 'رئيسي'),
                                    tone: ErpBadgeTone.info)
                                : null,
                          ),
                      ],
                    ),
                    ListView(
                      children: [
                        for (final d in org.departments)
                          ListTile(
                            leading: const Icon(Icons.local_hospital_outlined),
                            title: Text(s.isArabic
                                ? (d['nameAr'] ?? d['name'] ?? '')
                                : (d['name'] ?? '')),
                            subtitle: Text('${d['code']}'),
                          ),
                      ],
                    ),
                    ListView(
                      children: [
                        for (final r in org.rooms)
                          ListTile(
                            leading: const Icon(Icons.meeting_room_outlined),
                            title: Text(s.isArabic
                                ? (r['nameAr'] ?? r['name'] ?? '')
                                : (r['name'] ?? '')),
                            subtitle: Text('${r['code']} • ${r['roomType']}'),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showAddBranch(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final codeCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final nameArCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Add Clinic Branch', 'إضافة فرع جديد'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ErpTextField(
              label: s.t('Branch Code *', 'رمز الفرع *'), controller: codeCtrl),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Branch Name *', 'اسم الفرع *'), controller: nameCtrl),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Arabic Name', 'الاسم بالعربية'),
              controller: nameArCtrl),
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
            try {
              await ref.read(dioProvider).post('/branches', data: {
                'code': codeCtrl.text.trim(),
                'name': nameCtrl.text.trim(),
                if (nameArCtrl.text.trim().isNotEmpty)
                  'nameAr': nameArCtrl.text.trim(),
              });
              ref.invalidate(organizationOverviewProvider);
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

  Future<void> _showAddRoom(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final org = ref.read(organizationOverviewProvider).valueOrNull;
    if (org == null || org.branches.isEmpty) return;

    String branchId = org.branches.first.id;
    String roomType = 'CONSULTATION';
    final codeCtrl = TextEditingController();
    final nameCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Add Room', 'إضافة غرفة عيادة'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpDropdown<String>(
              label: s.t('Branch', 'الفرع'),
              value: branchId,
              items: [
                for (final b in org.branches)
                  DropdownMenuItem(value: b.id, child: Text(b.name))
              ],
              onChanged: (v) => setDlg(() => branchId = v ?? branchId),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Room Code *', 'رمز الغرفة *'),
                controller: codeCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Room Name *', 'اسم الغرفة *'),
                controller: nameCtrl),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Room Type', 'نوع الغرفة'),
              value: roomType,
              items: const [
                DropdownMenuItem(
                    value: 'CONSULTATION', child: Text('CONSULTATION')),
                DropdownMenuItem(
                    value: 'EXAMINATION', child: Text('EXAMINATION')),
                DropdownMenuItem(value: 'PROCEDURE', child: Text('PROCEDURE')),
                DropdownMenuItem(value: 'LAB', child: Text('LAB')),
                DropdownMenuItem(value: 'IMAGING', child: Text('IMAGING')),
              ],
              onChanged: (v) => setDlg(() => roomType = v ?? 'CONSULTATION'),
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
            if (codeCtrl.text.trim().isEmpty || nameCtrl.text.trim().isEmpty) {
              return;
            }
            await ref.read(dioProvider).post('/rooms', data: {
              'branchId': branchId,
              'code': codeCtrl.text.trim(),
              'name': nameCtrl.text.trim(),
              'roomType': roomType,
            });
            ref.invalidate(organizationOverviewProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
