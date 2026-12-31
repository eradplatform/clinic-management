import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncNotifs = ref.watch(notificationsProvider);

    return Padding(
      padding: const EdgeInsets.all(ErpSpacing.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ErpSectionHeader(
            title: s.navNotifications,
            trailing: ErpButton(
              label: s.t('Mark All Read', 'تحديد الكل كمقروء'),
              variant: ErpButtonVariant.secondary,
              onPressed: () async {
                await ref
                    .read(dioProvider)
                    .post('/notifications/mark-all-read');
                ref.invalidate(notificationsProvider);
              },
            ),
          ),
          const SizedBox(height: ErpSpacing.md),
          Expanded(
            child: asyncNotifs.when(
              loading: () => const ErpLoadingState(),
              error: (e, _) => ErpErrorState(
                  title: s.navNotifications, message: e.toString()),
              data: (rows) {
                if (rows.isEmpty) {
                  return ErpEmptyState(
                      icon: Icons.notifications_none, title: s.noData);
                }
                return ListView.separated(
                  itemCount: rows.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (_, i) {
                    final n = rows[i];
                    final isRead = n['isRead'] == true;
                    return ErpCard(
                      child: ListTile(
                        leading: Icon(
                          isRead
                              ? Icons.notifications_none
                              : Icons.notifications_active,
                          color: isRead
                              ? ErpColors.textMuted(context)
                              : ErpColors.primary,
                        ),
                        title: Text(s.isArabic
                            ? (n['titleAr'] ?? n['title'] ?? '')
                            : (n['title'] ?? '')),
                        subtitle: Text(s.isArabic
                            ? (n['bodyAr'] ?? n['body'] ?? '')
                            : (n['body'] ?? '')),
                        trailing: isRead
                            ? null
                            : TextButton(
                                onPressed: () async {
                                  await ref
                                      .read(dioProvider)
                                      .patch('/notifications/${n['id']}/read');
                                  ref.invalidate(notificationsProvider);
                                },
                                child: Text(s.t('Read', 'مقروء')),
                              ),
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
}
