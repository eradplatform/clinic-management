import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

final inventoryItemsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/inventory/items', queryParameters: {
    if (branchId != null) 'branchId': branchId,
  });
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});

final inventoryAlertsProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final res = await ref.watch(dioProvider).get('/inventory/alerts');
  return res.data as Map<String, dynamic>;
});

class InventoryScreen extends ConsumerWidget {
  const InventoryScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final itemsAsync = ref.watch(inventoryItemsProvider);
    final alertsAsync = ref.watch(inventoryAlertsProvider);

    return DefaultTabController(
      length: 2,
      child: Padding(
        padding: const EdgeInsets.all(ErpSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ErpSectionHeader(
              title: s.navInventory,
              trailing: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ErpButton(
                    label: s.t('Add Item', 'إضافة صنف'),
                    icon: Icons.add,
                    onPressed: () => _showCreateItemDialog(context, ref),
                  ),
                  const SizedBox(width: 8),
                  ErpButton(
                    label: s.t('Stock Movement', 'حركة مخزون'),
                    variant: ErpButtonVariant.secondary,
                    onPressed: () => _showAdjustDialog(context, ref),
                  ),
                ],
              ),
            ),
            const SizedBox(height: ErpSpacing.sm),
            TabBar(
              tabs: [
                Tab(text: s.t('Medicines & Supplies', 'الأدوية والمستلزمات')),
                Tab(
                    text: s.t('Low Stock & Expiry Alerts',
                        'تنبيهات النقص والصلاحية')),
              ],
            ),
            const SizedBox(height: ErpSpacing.sm),
            Expanded(
              child: TabBarView(
                children: [
                  itemsAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) => ErpErrorState(
                        title: s.navInventory, message: e.toString()),
                    data: (rows) => SingleChildScrollView(
                      child: ErpDataTable<Map<String, dynamic>>(
                        rows: rows,
                        emptyTitle: s.noData,
                        searchFilter: (r, q) =>
                            '${r['sku']} ${r['name']} ${r['nameAr']}'
                                .toLowerCase()
                                .contains(q),
                        columns: [
                          ErpColumn(
                              label: 'SKU',
                              cellBuilder: (r) => Text('${r['sku']}')),
                          ErpColumn(
                              label: s.fullName,
                              cellBuilder: (r) => Text(s.isArabic
                                  ? (r['nameAr'] ?? r['name'])
                                  : '${r['name']}')),
                          ErpColumn(
                              label: s.t('Type', 'النوع'),
                              cellBuilder: (r) => Text('${r['itemType']}')),
                          ErpColumn(
                              label: s.t('Stock', 'الرصيد'),
                              cellBuilder: (r) => Text(
                                  '${r['totalStock']} ${r['unit']?['symbol'] ?? ''}'),
                              numeric: true),
                          ErpColumn(
                            label: s.t('Status', 'الحالة'),
                            cellBuilder: (r) => ErpBadge(
                              label: r['isLowStock'] == true
                                  ? s.t('Low Stock', 'منخفض')
                                  : s.t('OK', 'متوفر'),
                              tone: r['isLowStock'] == true
                                  ? ErpBadgeTone.danger
                                  : ErpBadgeTone.success,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  alertsAsync.when(
                    loading: () => const ErpLoadingState(),
                    error: (e, _) => ErpErrorState(
                        title: s.navInventory, message: e.toString()),
                    data: (data) {
                      final low = (data['lowStock'] as List<dynamic>? ?? [])
                          .cast<Map<String, dynamic>>();
                      final exp =
                          (data['expiringBatches'] as List<dynamic>? ?? [])
                              .cast<Map<String, dynamic>>();
                      return ListView(
                        children: [
                          Text(
                              s.t('Low Stock Items (${low.length})',
                                  'أصناف منخفضة المخزون (${low.length})'),
                              style: ErpTypography.h2(context)),
                          const SizedBox(height: 8),
                          for (final l in low)
                            ListTile(
                                title: Text('${l['name']}'),
                                trailing: ErpBadge(
                                    label: '${l['totalStock']}',
                                    tone: ErpBadgeTone.danger)),
                          const Divider(height: 24),
                          Text(
                              s.t('Expiring Batches (${exp.length})',
                                  'تشغيلات قريبة الانتهاء (${exp.length})'),
                              style: ErpTypography.h2(context)),
                          const SizedBox(height: 8),
                          for (final b in exp)
                            ListTile(
                              title: Text(
                                  '${b['item']?['name'] ?? ''} (${b['batchNumber']})'),
                              subtitle: Text(b['expiryDate']
                                      ?.toString()
                                      .substring(0, 10) ??
                                  ''),
                              trailing: Text('${b['quantity']}'),
                            ),
                        ],
                      );
                    },
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showCreateItemDialog(
      BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final unitsRes = await dio.get('/inventory/units');
    final units =
        (unitsRes.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted || units.isEmpty) return;

    String unitId = units.first['id'] as String;
    String itemType = 'MEDICINE';
    final skuCtrl = TextEditingController();
    final nameCtrl = TextEditingController();
    final reorderCtrl = TextEditingController(text: '10');

    await showErpDialog(
      context: context,
      title: s.t('Add Medical Inventory Item', 'إضافة صنف طبي'),
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpTextField(label: 'SKU *', controller: skuCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Item Name *', 'اسم الصنف *'), controller: nameCtrl),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Item Type', 'التصنيف'),
              value: itemType,
              items: const [
                DropdownMenuItem(value: 'MEDICINE', child: Text('MEDICINE')),
                DropdownMenuItem(
                    value: 'MEDICAL_SUPPLY', child: Text('MEDICAL_SUPPLY')),
                DropdownMenuItem(
                    value: 'CONSUMABLE', child: Text('CONSUMABLE')),
                DropdownMenuItem(value: 'EQUIPMENT', child: Text('EQUIPMENT')),
              ],
              onChanged: (v) => setDlg(() => itemType = v ?? 'MEDICINE'),
            ),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Unit', 'الوحدة'),
              value: unitId,
              items: [
                for (final u in units)
                  DropdownMenuItem(
                      value: u['id'] as String, child: Text('${u['name']}'))
              ],
              onChanged: (v) => setDlg(() => unitId = v ?? unitId),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Reorder Level', 'حد إعادة الطلب'),
                controller: reorderCtrl,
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
            if (skuCtrl.text.trim().isEmpty || nameCtrl.text.trim().isEmpty) {
              return;
            }
            await dio.post('/inventory/items', data: {
              'sku': skuCtrl.text.trim(),
              'name': nameCtrl.text.trim(),
              'itemType': itemType,
              'unitId': unitId,
              'reorderLevel': reorderCtrl.text.trim(),
            });
            ref.invalidate(inventoryItemsProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }

  Future<void> _showAdjustDialog(BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final results = await Future.wait(
        [dio.get('/organization/current'), dio.get('/inventory/items')]);
    final branches = (results[0].data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final items =
        (results[1].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted || branches.isEmpty || items.isEmpty) return;

    String branchId = branches.first['id'] as String;
    String itemId = items.first['id'] as String;
    String type = 'PURCHASE_IN';
    final qtyCtrl = TextEditingController(text: '10');
    final batchCtrl = TextEditingController(text: 'B-001');

    await showErpDialog(
      context: context,
      title: s.t('Record Stock Movement', 'تسجيل حركة مخزون'),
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
              label: s.t('Item', 'الصنف'),
              value: itemId,
              items: [
                for (final i in items)
                  DropdownMenuItem(
                      value: i['id'] as String, child: Text('${i['name']}'))
              ],
              onChanged: (v) => setDlg(() => itemId = v ?? itemId),
            ),
            const SizedBox(height: 8),
            ErpDropdown<String>(
              label: s.t('Movement Type', 'نوع الحركة'),
              value: type,
              items: const [
                DropdownMenuItem(
                    value: 'PURCHASE_IN', child: Text('PURCHASE_IN (+)')),
                DropdownMenuItem(
                    value: 'DISPENSE_OUT', child: Text('DISPENSE_OUT (-)')),
                DropdownMenuItem(
                    value: 'ADJUSTMENT_IN', child: Text('ADJUSTMENT_IN (+)')),
                DropdownMenuItem(
                    value: 'ADJUSTMENT_OUT', child: Text('ADJUSTMENT_OUT (-)')),
                DropdownMenuItem(
                    value: 'EXPIRED_WRITE_OFF',
                    child: Text('EXPIRED_WRITE_OFF (-)')),
              ],
              onChanged: (v) => setDlg(() => type = v ?? 'PURCHASE_IN'),
            ),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Quantity', 'الكمية'),
                controller: qtyCtrl,
                keyboardType: TextInputType.number),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Batch Number', 'رقم التشغيلة'),
                controller: batchCtrl),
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
            await dio.post('/inventory/adjustments', data: {
              'branchId': branchId,
              'itemId': itemId,
              'type': type,
              'quantity': qtyCtrl.text.trim(),
              if (batchCtrl.text.trim().isNotEmpty)
                'batchNumber': batchCtrl.text.trim(),
            });
            ref.invalidate(inventoryItemsProvider);
            ref.invalidate(inventoryAlertsProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
