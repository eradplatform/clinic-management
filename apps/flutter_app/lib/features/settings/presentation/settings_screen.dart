import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/sync/sync_engine.dart';
import '../../../core/theme/theme_provider.dart';

final tenantSummaryProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final res = await ref.watch(dioProvider).get('/tenants/current');
  return res.data as Map<String, dynamic>;
});

class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final tenantAsync = ref.watch(tenantSummaryProvider);
    final sync = ref.watch(syncStatusProvider);
    final themeMode = ref.watch(themeModeProvider);
    final locale = ref.watch(localeProvider);

    return SingleChildScrollView(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(title: s.navSettings),
          const SizedBox(height: ErpSpacing.md),
          ErpCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                    s.t('Preferences & Localization',
                        'التفضيلات واللغة والمظهر'),
                    style: ErpTypography.h2(context)),
                const SizedBox(height: 12),
                SwitchListTile(
                  title: Text(s.darkTheme),
                  value: themeMode == ThemeMode.dark,
                  onChanged: (dark) => ref
                      .read(themeModeProvider.notifier)
                      .state = dark ? ThemeMode.dark : ThemeMode.light,
                ),
                ListTile(
                  title: Text(s.language),
                  trailing: DropdownButton<String>(
                    value: locale.languageCode,
                    items: const [
                      DropdownMenuItem(
                          value: 'ar', child: Text('العربية (RTL)')),
                      DropdownMenuItem(
                          value: 'en', child: Text('English (LTR)')),
                    ],
                    onChanged: (code) {
                      if (code != null) {
                        ref.read(localeProvider.notifier).state = Locale(code);
                      }
                    },
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          ErpCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(s.t('Offline Sync Status', 'حالة المزامنة دون اتصال'),
                    style: ErpTypography.h2(context)),
                const SizedBox(height: 8),
                Text(
                    '${s.t('Pending Outbox', 'العمليات المعلقة')}: ${sync.pendingCount}'),
                Text('${s.t('Conflicts', 'التعارضات')}: ${sync.conflictCount}'),
                Text(
                    '${s.t('Last Sync', 'آخر مزامنة')}: ${sync.lastSyncAt?.toLocal().toString() ?? '-'}'),
                const SizedBox(height: 12),
                ErpButton(
                  label: s.syncNow,
                  icon: Icons.sync,
                  onPressed: () =>
                      ref.read(syncStatusProvider.notifier).triggerManualSync(),
                ),
              ],
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          tenantAsync.when(
            loading: () => const ErpLoadingState(),
            error: (e, _) =>
                ErpErrorState(title: s.navSettings, message: e.toString()),
            data: (data) {
              final tenant = data['tenant'] as Map<String, dynamic>? ?? {};
              final sub = data['subscription'] as Map<String, dynamic>? ?? {};
              final plan = sub['plan'] as Map<String, dynamic>? ?? {};
              final usage = data['usage'] as Map<String, dynamic>? ?? {};
              return ErpCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                        s.t('Organization & Subscription',
                            'بيانات المؤسسة والاشتراك'),
                        style: ErpTypography.h2(context)),
                    const SizedBox(height: 8),
                    Text(
                        '${s.clinicName}: ${tenant['name']} (${tenant['slug']})'),
                    Text(
                        '${s.t('Active Plan', 'الباقة الحالية')}: ${plan['name'] ?? '-'} (${plan['code'] ?? ''})'),
                    Text(
                        '${s.t('Currency', 'العملة')}: ${tenant['defaultCurrency']} • ${s.t('Timezone', 'المنطقة الزمنية')}: ${tenant['timezone']}'),
                    const Divider(height: 20),
                    Text(
                        '${s.navBranches}: ${usage['branches']} / ${plan['maxBranches']}'),
                    Text(
                        '${s.navUsers}: ${usage['users']} / ${plan['maxUsers']}'),
                    Text(
                        '${s.t('Doctors', 'الأطباء')}: ${usage['doctors']} / ${plan['maxDoctors']}'),
                    Text(
                        '${s.navPatients}: ${usage['patients']} / ${plan['maxPatients']}'),
                  ],
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}
