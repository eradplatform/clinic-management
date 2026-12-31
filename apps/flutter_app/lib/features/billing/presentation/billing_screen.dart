import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

final invoicesListProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/invoices', queryParameters: {
    'limit': 100,
    if (branchId != null) 'branchId': branchId,
  });
  return (res.data['items'] as List<dynamic>? ?? [])
      .cast<Map<String, dynamic>>();
});

final cashSummaryProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/payments/cash-summary', queryParameters: {
    if (branchId != null) 'branchId': branchId,
  });
  return res.data as Map<String, dynamic>;
});

class BillingScreen extends ConsumerWidget {
  const BillingScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final invoicesAsync = ref.watch(invoicesListProvider);
    final summaryAsync = ref.watch(cashSummaryProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navBilling,
            subtitle: s.t(
                'Decimal-safe invoicing, partial payments, refunds & cash summary',
                'فوترة دقيقة، دفعات جزئية، استرداد وملخص النقدية'),
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ErpButton(
                  label: s.refresh,
                  variant: ErpButtonVariant.secondary,
                  icon: Icons.refresh,
                  onPressed: () {
                    ref.invalidate(invoicesListProvider);
                    ref.invalidate(cashSummaryProvider);
                  },
                ),
                const SizedBox(width: 8),
                ErpButton(
                  label: s.t('Create Invoice', 'إنشاء فاتورة'),
                  icon: Icons.receipt_long,
                  onPressed: () => _showCreateInvoiceDialog(context, ref),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.sm),
          if (summaryAsync.hasValue)
            Wrap(
              spacing: 12,
              runSpacing: 8,
              children: [
                ErpBadge(
                  label:
                      '${s.t('Collected Today', 'المحصل اليوم')}: ${summaryAsync.value!['netCollected']}',
                  tone: ErpBadgeTone.success,
                ),
                ErpBadge(
                  label:
                      '${s.kpiOutstandingPayments}: ${summaryAsync.value!['outstandingBalance']}',
                  tone: ErpBadgeTone.warning,
                ),
              ],
            ),
          const SizedBox(height: ErpSpacing.sm),
          Expanded(
            child: invoicesAsync.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) =>
                  ErpErrorState(title: s.navBilling, message: e.toString()),
              data: (rows) => SingleChildScrollView(
                child: ErpDataTable<Map<String, dynamic>>(
                  rows: rows,
                  emptyTitle: s.noData,
                  searchFilter: (r, q) =>
                      '${r['invoiceNumber']} ${r['patient']?['fullName'] ?? ''}'
                          .toLowerCase()
                          .contains(q),
                  columns: [
                    ErpColumn(
                        label: '#',
                        cellBuilder: (r) => Text('${r['invoiceNumber']}')),
                    ErpColumn(
                        label: s.navPatients,
                        cellBuilder: (r) =>
                            Text('${r['patient']?['fullName'] ?? ''}')),
                    ErpColumn(
                        label: s.t('Total', 'الإجمالي'),
                        cellBuilder: (r) => Text('${r['totalAmount']}'),
                        numeric: true),
                    ErpColumn(
                        label: s.t('Paid', 'المدفوع'),
                        cellBuilder: (r) => Text('${r['paidAmount']}'),
                        numeric: true),
                    ErpColumn(
                        label: s.t('Balance', 'المتبقي'),
                        cellBuilder: (r) => Text('${r['balanceDue']}'),
                        numeric: true),
                    ErpColumn(
                      label: s.t('Status', 'الحالة'),
                      cellBuilder: (r) => ErpBadge(
                        label: s.statusLabel('${r['status']}'),
                        tone: r['status'] == 'PAID'
                            ? ErpBadgeTone.success
                            : r['status'] == 'PARTIALLY_PAID'
                                ? ErpBadgeTone.warning
                                : ErpBadgeTone.info,
                      ),
                    ),
                    ErpColumn(
                      label: s.t('Actions', 'الإجراءات'),
                      cellBuilder: (r) => Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if ((double.tryParse('${r['balanceDue']}') ?? 0) > 0)
                            ErpButton(
                              label: s.t('Pay', 'دفع'),
                              size: ErpButtonSize.sm,
                              onPressed: () =>
                                  _showPaymentDialog(context, ref, r),
                            ),
                          if ((double.tryParse('${r['paidAmount']}') ?? 0) >
                              (double.tryParse('${r['refundedAmount'] ?? 0}') ??
                                  0))
                            IconButton(
                              tooltip: s.t('Refund', 'استرداد'),
                              icon: const Icon(Icons.undo,
                                  size: 18, color: ErpColors.danger),
                              onPressed: () =>
                                  _showRefundDialog(context, ref, r),
                            ),
                        ],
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

  Future<void> _showCreateInvoiceDialog(
      BuildContext context, WidgetRef ref) async {
    final s = ClinicStrings.of(context);
    final dio = ref.read(dioProvider);
    final results = await Future.wait([
      dio.get('/organization/current'),
      dio.get('/patients', queryParameters: {'limit': 100}),
      dio.get('/services'),
    ]);
    final branches = (results[0].data['branches'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final patients = (results[1].data['items'] as List<dynamic>? ?? [])
        .cast<Map<String, dynamic>>();
    final services =
        (results[2].data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
    if (!context.mounted || branches.isEmpty || patients.isEmpty) return;

    String branchId =
        ref.read(selectedBranchIdProvider) ?? branches.first['id'] as String;
    String patientId = patients.first['id'] as String;
    String? serviceId =
        services.isNotEmpty ? services.first['id'] as String : null;
    final descCtrl = TextEditingController(
      text: services.isNotEmpty
          ? '${services.first['name']}'
          : 'Medical Consultation',
    );
    final priceCtrl = TextEditingController(
      text: services.isNotEmpty ? '${services.first['price']}' : '150.00',
    );
    final taxCtrl = TextEditingController(
      text: services.isNotEmpty ? '${services.first['taxRate']}' : '0.00',
    );

    await showErpDialog(
      context: context,
      title: s.t('Create Patient Invoice', 'إنشاء فاتورة مريض'),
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
            if (services.isNotEmpty) ...[
              const SizedBox(height: 8),
              ErpDropdown<String?>(
                label: s.navServices,
                value: serviceId,
                items: [
                  for (final srv in services)
                    DropdownMenuItem(
                        value: srv['id'] as String,
                        child: Text('${srv['name']} (${srv['price']})')),
                ],
                onChanged: (v) {
                  final match = services.where((x) => x['id'] == v).firstOrNull;
                  setDlg(() {
                    serviceId = v;
                    if (match != null) {
                      descCtrl.text = '${match['name']}';
                      priceCtrl.text = '${match['price']}';
                      taxCtrl.text = '${match['taxRate']}';
                    }
                  });
                },
              ),
            ],
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Item Description', 'الوصف'), controller: descCtrl),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Unit Price', 'السعر'),
                controller: priceCtrl,
                keyboardType: TextInputType.number),
            const SizedBox(height: 8),
            ErpTextField(
                label: s.t('Tax %', 'الضريبة %'),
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
            await dio.post('/invoices', data: {
              'branchId': branchId,
              'patientId': patientId,
              'items': [
                {
                  if (serviceId != null) 'serviceId': serviceId,
                  'description': descCtrl.text.trim(),
                  'quantity': '1',
                  'unitPrice': priceCtrl.text.trim(),
                  'taxRate': taxCtrl.text.trim(),
                },
              ],
            });
            ref.invalidate(invoicesListProvider);
            ref.invalidate(cashSummaryProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }

  Future<void> _showPaymentDialog(
      BuildContext context, WidgetRef ref, Map<String, dynamic> inv) async {
    final s = ClinicStrings.of(context);
    final amountCtrl = TextEditingController(text: '${inv['balanceDue']}');
    String method = 'CASH';

    await showErpDialog(
      context: context,
      title: '${s.t('Record Payment', 'تسجيل دفعة')} — ${inv['invoiceNumber']}',
      content: StatefulBuilder(
        builder: (ctx, setDlg) => Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ErpTextField(
                label: s.t('Amount', 'المبلغ'),
                controller: amountCtrl,
                keyboardType: TextInputType.number),
            const SizedBox(height: 10),
            ErpDropdown<String>(
              label: s.t('Payment Method', 'طريقة الدفع'),
              value: method,
              items: const [
                DropdownMenuItem(value: 'CASH', child: Text('CASH')),
                DropdownMenuItem(value: 'CARD', child: Text('CARD')),
                DropdownMenuItem(
                    value: 'BANK_TRANSFER', child: Text('BANK_TRANSFER')),
                DropdownMenuItem(value: 'INSURANCE', child: Text('INSURANCE')),
                DropdownMenuItem(
                    value: 'MOBILE_MONEY', child: Text('MOBILE_MONEY')),
              ],
              onChanged: (v) => setDlg(() => method = v ?? 'CASH'),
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
            try {
              await ref
                  .read(dioProvider)
                  .post('/invoices/${inv['id']}/payments', data: {
                'amount': amountCtrl.text.trim(),
                'method': method,
              });
              ref.invalidate(invoicesListProvider);
              ref.invalidate(cashSummaryProvider);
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

  Future<void> _showRefundDialog(
      BuildContext context, WidgetRef ref, Map<String, dynamic> inv) async {
    final s = ClinicStrings.of(context);
    final amountCtrl = TextEditingController();
    final reasonCtrl = TextEditingController();

    await showErpDialog(
      context: context,
      title:
          '${s.t('Issue Refund', 'إصدار استرداد')} — ${inv['invoiceNumber']}',
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ErpTextField(
              label: s.t('Refund Amount', 'المبلغ المسترد'),
              controller: amountCtrl,
              keyboardType: TextInputType.number),
          const SizedBox(height: 8),
          ErpTextField(
              label: s.t('Reason *', 'السبب *'), controller: reasonCtrl),
        ],
      ),
      actions: [
        ErpButton(
            label: s.cancel,
            variant: ErpButtonVariant.ghost,
            onPressed: () => Navigator.pop(context)),
        ErpButton(
          label: s.confirm,
          variant: ErpButtonVariant.danger,
          onPressed: () async {
            if (amountCtrl.text.trim().isEmpty ||
                reasonCtrl.text.trim().isEmpty) {
              return;
            }
            await ref
                .read(dioProvider)
                .post('/invoices/${inv['id']}/refunds', data: {
              'amount': amountCtrl.text.trim(),
              'method': 'CASH',
              'reason': reasonCtrl.text.trim(),
            });
            ref.invalidate(invoicesListProvider);
            ref.invalidate(cashSummaryProvider);
            if (context.mounted) Navigator.pop(context);
          },
        ),
      ],
    );
  }
}
