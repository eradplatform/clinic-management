import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

const _reportTypes = [
  'revenue',
  'profit-loss',
  'patients',
  'appointments',
  'doctors',
  'branches',
  'payments',
  'outstanding',
  'expenses',
  'inventory',
  'services',
  'visits',
];

final reportDataProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, String>((ref, type) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/reports/$type', queryParameters: {
    if (branchId != null) 'branchId': branchId,
  });
  return res.data as Map<String, dynamic>;
});

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});

  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> {
  String _selectedType = 'revenue';

  @override
  Widget build(BuildContext context) {
    final s = ClinicStrings.of(context);
    final asyncRep = ref.watch(reportDataProvider(_selectedType));

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navReports,
            subtitle: s.t(
                'Operational & financial analytics across all clinic modules',
                'تقارير الأداء والمالية والمرضى والمخزون'),
            trailing: ErpButton(
              label: s.refresh,
              variant: ErpButtonVariant.secondary,
              icon: Icons.refresh,
              onPressed: () =>
                  ref.invalidate(reportDataProvider(_selectedType)),
            ),
          ),
          const SizedBox(height: ErpSpacing.sm),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final t in _reportTypes)
                  Padding(
                    padding: const EdgeInsetsDirectional.only(end: 6),
                    child: ChoiceChip(
                      label: Text(t.toUpperCase()),
                      selected: _selectedType == t,
                      onSelected: (_) => setState(() => _selectedType = t),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncRep.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) =>
                  ErpErrorState(title: s.navReports, message: e.toString()),
              data: (data) {
                final summary = data['summary'] as Map<String, dynamic>? ?? {};
                final rows = (data['rows'] as List<dynamic>? ?? [])
                    .cast<Map<String, dynamic>>();
                final keys =
                    rows.isNotEmpty ? rows.first.keys.toList() : <String>[];

                return SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          for (final e in summary.entries)
                            ErpBadge(
                                label: '${e.key}: ${e.value}',
                                tone: ErpBadgeTone.info),
                        ],
                      ),
                      const SizedBox(height: ErpSpacing.md),
                      if (rows.isEmpty)
                        ErpEmptyState(title: s.noData)
                      else
                        ErpDataTable<Map<String, dynamic>>(
                          rows: rows,
                          columns: [
                            for (final k in keys)
                              ErpColumn(
                                  label: k,
                                  cellBuilder: (r) => Text('${r[k] ?? '-'}')),
                          ],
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
}
