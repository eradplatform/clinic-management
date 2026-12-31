import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final expensesListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/expenses');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class ExpensesScreen extends ConsumerWidget {
  const ExpensesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncExp = ref.watch(expensesListProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navExpenses,
            trailing: ErpButton(
              label: s.t('Record Expense', 'تسجيل مصروف'),
              icon: Icons.add,
              onPressed: () => _showCreateExpense(context, ref),
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncExp.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) =>
                  ErpErrorState(title: s.navExpenses, message: e.toString()),
              data: (rows) => SingleChildScrollView(
                child: ErpDataTable<Map<String, dynamic>>(
                  rows: rows,
                  emptyTitle: s.noData,
                  columns: [
                    ErpColumn(
                        label: '#',
                        cellBuilder: (r) => Text('${r['expenseNumber']}')),
                    ErpColumn(
                        label: s.t('Title', 'البيان'),
                        cellBuilder: (r) => Text('${r['title']}')),
                    ErpColumn(
                        label: s.t('Category', 'الفئة'),
                        cellBuilder: (r) =>
                            Text('${r['category']?['name'] ?? ''}')),
                    ErpColumn(
                        label: s.t('Amount', 'المبلغ'),
                        cellBuilder: (r) => Text('${r['amount']}'),
                        numeric: true),
                    ErpColumn(
                      label: s.t('Status', 'الحالة'),
                      cellBuilder: (r) => ErpBadge(
                        label: s.statusLabel('${r['status']}'),
                        tone: r['status'] == 'APPROVED'
                            ? ErpBadgeTone.success
                            : ErpBadgeTone.warning,
                      ),
                    ),
                    ErpColumn(
                      label: s.t('Action', 'الإجراء'),
                      cellBuilder: (r) => r['status'] == 'PENDING'
                          ? ErpButton(
                              label: s.t('Approve', 'اعتماد'),
                              size: ErpButtonSize.sm,
                              onPressed: () async {
                                await ref.read(dioProvider).post(
                                    '/expenses/${r['id']}/approve',
                                    data: {'status': 'APPROVED'});
                                ref.invalidate(expensesListProvider);
                              },
                            )
                          : const SizedBox.shrink(),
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

  Future<void> _showCreateExpense(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final results = await Future.wait([
      dio.get('/organization/current'),
      dio.get('/expenses/categories'),
    ]);
    final branches = (results[0].data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final cats =
        (results[1].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted || branches.isEmpty || cats.isEmpty) return;

    String branchId = branches.first['id'] as String;
    String categoryId = cats.first['id'] as String;
    final titleCtrl = TextEditingController();
    final amountCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title: s.t('Record Clinic Expense', 'تسجيل مصروف عيادة'),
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
              label: s.t('Category', 'الفئة'),
              value: categoryId,
              items: [
                for (final c in cats)
                  DropdownMenuItem(
                      value: c['id'] as String, child: Text('${c['name']}'))
              ],
              onChanged: (v) => setDlg(() => categoryId = v ?? categoryId),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Title *', 'الوصف *'), controller: titleCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Amount *', 'المبلغ *'),
                controller: amountCtrl,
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
            if (titleCtrl.text.trim().isEmpty ||
                amountCtrl.text.trim().isEmpty) {
              return;
            }
            await dio.post('/expenses', data: {
              'branchId': branchId,
              'categoryId': categoryId,
              'title': titleCtrl.text.trim(),
              'amount': amountCtrl.text.trim(),
            });
            ref.invalidate(expensesListProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
