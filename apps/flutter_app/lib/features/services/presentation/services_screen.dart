import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';

final servicesListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final res = await ref.watch(dioProvider).get('/services');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

class ServicesScreen extends ConsumerWidget {
  const ServicesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncServices = ref.watch(servicesListProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navServices,
            subtitle: s.t('Consultations, procedures, lab & imaging pricing',
                'كتالوج الخدمات الطبية والتسعير المرن'),
            trailing: ErpButton(
              label: s.t('Add Service', 'إضافة خدمة'),
              icon: Icons.add,
              onPressed: () => _showCreateService(context, ref),
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncServices.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) =>
                  ErpErrorState(title: s.navServices, message: e.toString()),
              data: (rows) => SingleChildScrollView(
                child: ErpDataTable<Map<String, dynamic>>(
                  rows: rows,
                  emptyTitle: s.noData,
                  searchFilter: (r, q) =>
                      '${r['code']} ${r['name']} ${r['nameAr']}'
                          .toLowerCase()
                          .contains(q),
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
                        label: s.t('Type', 'النوع'),
                        cellBuilder: (r) => ErpBadge(
                            label: '${r['serviceType']}',
                            tone: ErpBadgeTone.info)),
                    ErpColumn(
                        label: s.t('Price', 'السعر'),
                        cellBuilder: (r) => Text('${r['price']}'),
                        numeric: true),
                    ErpColumn(
                        label: s.t('Tax %', 'الضريبة'),
                        cellBuilder: (r) => Text('${r['taxRate']}%'),
                        numeric: true),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showCreateService(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final codeCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final nameArCtrl = TextEditingController();
    final priceCtrl = TextEditingController(text: '150.00');
    final taxCtrl = TextEditingController(text: '15.00');
    String type = 'CONSULTATION';

    await showErpDialog(
      context: context,
      title: s.t('Add Medical Service', 'إضافة خدمة طبية'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpTextField(label: s.t('Code *', 'الرمز *'), controller: codeCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Service Name *', 'اسم الخدمة *'),
                controller: nameCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Arabic Name', 'الاسم بالعربية'),
                controller: nameArCtrl),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Service Type', 'التصنيف'),
              value: type,
              items: const [
                DropdownMenuItem(
                    value: 'CONSULTATION', child: Text('CONSULTATION')),
                DropdownMenuItem(
                    value: 'EXAMINATION', child: Text('EXAMINATION')),
                DropdownMenuItem(value: 'PROCEDURE', child: Text('PROCEDURE')),
                DropdownMenuItem(
                    value: 'LABORATORY', child: Text('LABORATORY')),
                DropdownMenuItem(value: 'IMAGING', child: Text('IMAGING')),
              ],
              onChanged: (v) => setDlg(() => type = v ?? 'CONSULTATION'),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Price', 'السعر'),
                controller: priceCtrl,
                keyboardType: TextInputType.number),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Tax %', 'نسبة الضريبة %'),
                controller: taxCtrl,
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
            if (codeCtrl.text.trim().isEmpty || nameCtrl.text.trim().isEmpty) {
              return;
            }
            try {
              await ref.read(dioProvider).post('/services', data: {
                'code': codeCtrl.text.trim(),
                'name': nameCtrl.text.trim(),
                if (nameArCtrl.text.trim().isNotEmpty)
                  'nameAr': nameArCtrl.text.trim(),
                'serviceType': type,
                'price': priceCtrl.text.trim(),
                'taxRate': taxCtrl.text.trim(),
              });
              ref.invalidate(servicesListProvider);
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
