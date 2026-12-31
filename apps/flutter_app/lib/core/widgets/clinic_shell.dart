import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../features/auth/presentation/auth_provider.dart';
import '../design_system/design_system.dart';
import '../l10n/clinic_strings.dart';
import '../providers/workspace_provider.dart';
import '../sync/sync_engine.dart';
import '../theme/theme_provider.dart';

class ClinicNavItem {
  final String route;
  final IconData icon;
  final String Function(ClinicStrings s) label;
  final String? permission;

  const ClinicNavItem({
    required this.route,
    required this.icon,
    required this.label,
    this.permission,
  });
}

class ClinicNavSection {
  final String Function(ClinicStrings s) title;
  final List<ClinicNavItem> items;

  const ClinicNavSection({required this.title, required this.items});
}

List<ClinicNavSection> buildClinicNavSections() => [
      ClinicNavSection(
        title: (s) => s.secClinical,
        items: [
          ClinicNavItem(
              route: '/dashboard',
              icon: Icons.space_dashboard_outlined,
              label: (s) => s.navDashboard,
              permission: 'dashboard.view'),
          ClinicNavItem(
              route: '/patients',
              icon: Icons.personal_injury_outlined,
              label: (s) => s.navPatients,
              permission: 'patients.view'),
          ClinicNavItem(
              route: '/appointments',
              icon: Icons.calendar_month_outlined,
              label: (s) => s.navAppointments,
              permission: 'appointments.view'),
          ClinicNavItem(
              route: '/queue',
              icon: Icons.format_list_numbered_rtl_outlined,
              label: (s) => s.navQueue,
              permission: 'queue.view'),
          ClinicNavItem(
              route: '/medical-records',
              icon: Icons.medical_information_outlined,
              label: (s) => s.navMedicalRecords,
              permission: 'medical_records.view'),
          ClinicNavItem(
              route: '/prescriptions',
              icon: Icons.medication_outlined,
              label: (s) => s.navPrescriptions,
              permission: 'prescriptions.view'),
        ],
      ),
      ClinicNavSection(
        title: (s) => s.secOperations,
        items: [
          ClinicNavItem(
              route: '/staff',
              icon: Icons.medical_services_outlined,
              label: (s) => s.navStaff,
              permission: 'doctors.view'),
          ClinicNavItem(
              route: '/services',
              icon: Icons.design_services_outlined,
              label: (s) => s.navServices,
              permission: 'services.view'),
          ClinicNavItem(
              route: '/laboratory',
              icon: Icons.biotech_outlined,
              label: (s) => s.navLaboratory,
              permission: 'laboratory.view'),
          ClinicNavItem(
              route: '/inventory',
              icon: Icons.inventory_2_outlined,
              label: (s) => s.navInventory,
              permission: 'inventory.view'),
        ],
      ),
      ClinicNavSection(
        title: (s) => s.secFinance,
        items: [
          ClinicNavItem(
              route: '/billing',
              icon: Icons.receipt_long_outlined,
              label: (s) => s.navBilling,
              permission: 'invoices.view'),
          ClinicNavItem(
              route: '/expenses',
              icon: Icons.payments_outlined,
              label: (s) => s.navExpenses,
              permission: 'expenses.view'),
          ClinicNavItem(
              route: '/reports',
              icon: Icons.bar_chart_outlined,
              label: (s) => s.navReports,
              permission: 'reports.view'),
        ],
      ),
      ClinicNavSection(
        title: (s) => s.secAdmin,
        items: [
          ClinicNavItem(
              route: '/notifications',
              icon: Icons.notifications_outlined,
              label: (s) => s.navNotifications,
              permission: 'notifications.view'),
          ClinicNavItem(
              route: '/users',
              icon: Icons.admin_panel_settings_outlined,
              label: (s) => s.navUsers,
              permission: 'users.view'),
          ClinicNavItem(
              route: '/branches',
              icon: Icons.apartment_outlined,
              label: (s) => s.navBranches,
              permission: 'branches.view'),
          ClinicNavItem(
              route: '/settings',
              icon: Icons.settings_outlined,
              label: (s) => s.navSettings,
              permission: 'dashboard.view'),
        ],
      ),
    ];

class ClinicShell extends ConsumerWidget {
  final String currentLocation;
  final Widget child;

  const ClinicShell(
      {super.key, required this.currentLocation, required this.child});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final auth = ref.watch(authProvider);
    final sync = ref.watch(syncStatusProvider);
    final overviewAsync = ref.watch(organizationOverviewProvider);
    final selectedBranch = ref.watch(selectedBranchIdProvider);
    final collapsed = ref.watch(sidebarCollapsedProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final locale = ref.watch(localeProvider);
    final width = MediaQuery.sizeOf(context).width;
    final isDesktop = width >= 980;

    final visibleSections = buildClinicNavSections()
        .map((sec) => ClinicNavSection(
              title: sec.title,
              items: sec.items
                  .where((i) => auth.hasPermission(i.permission))
                  .toList(),
            ))
        .where((sec) => sec.items.isNotEmpty)
        .toList();

    final allItems = visibleSections.expand((sec) => sec.items).toList();
    final mobileDestinations = allItems.take(4).toList();

    Widget buildSidebar({required bool isDrawer}) {
      final isCompact = !isDrawer && collapsed;
      return Container(
        width: isCompact ? 74 : 256,
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [ErpColors.sidebarBgTop, ErpColors.sidebarBgBottom],
          ),
        ),
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: EdgeInsets.symmetric(
                    horizontal: isCompact ? 12 : 16, vertical: 16),
                child: Row(
                  children: [
                    Container(
                      width: 36,
                      height: 36,
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFF0D9488), Color(0xFF0891B2)],
                        ),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.local_hospital_rounded,
                          color: Colors.white, size: 20),
                    ),
                    if (!isCompact) ...[
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              s.appName,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                                fontSize: 15,
                              ),
                            ),
                            Text(
                              overviewAsync.valueOrNull?.name ?? s.appSubtitle,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                  color: ErpColors.sidebarTextMuted,
                                  fontSize: 11),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              const Divider(color: ErpColors.sidebarBorder, height: 1),
              Expanded(
                child: ListView(
                  padding:
                      const EdgeInsets.symmetric(vertical: 10, horizontal: 10),
                  children: [
                    for (final sec in visibleSections) ...[
                      if (!isCompact)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(10, 10, 10, 6),
                          child: Text(
                            sec.title(s).toUpperCase(),
                            style: const TextStyle(
                              color: ErpColors.sidebarTextMuted,
                              fontSize: 10.5,
                              fontWeight: FontWeight.w700,
                              letterSpacing: 0.7,
                            ),
                          ),
                        ),
                      for (final item in sec.items)
                        _SidebarTile(
                          item: item,
                          label: item.label(s),
                          active: currentLocation == item.route ||
                              currentLocation.startsWith('${item.route}/'),
                          compact: isCompact,
                          onTap: () {
                            if (isDrawer) Navigator.of(context).pop();
                            context.go(item.route);
                          },
                        ),
                    ],
                  ],
                ),
              ),
              const Divider(color: ErpColors.sidebarBorder, height: 1),
              Padding(
                padding: const EdgeInsets.all(10),
                child: ListTile(
                  dense: true,
                  leading: const Icon(Icons.logout,
                      color: ErpColors.sidebarText, size: 19),
                  title: isCompact
                      ? null
                      : Text(s.signOut,
                          style: const TextStyle(
                              color: ErpColors.sidebarText, fontSize: 13)),
                  onTap: () => ref.read(authProvider.notifier).logout(),
                ),
              ),
            ],
          ),
        ),
      );
    }

    final topBar = Container(
      height: 58,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      decoration: BoxDecoration(
        color: ErpColors.surface(context),
        border: Border(bottom: BorderSide(color: ErpColors.border(context))),
      ),
      child: Row(
        children: [
          if (!isDesktop)
            Builder(
              builder: (ctx) => IconButton(
                icon: const Icon(Icons.menu),
                onPressed: () => Scaffold.of(ctx).openDrawer(),
              ),
            )
          else
            IconButton(
              icon: Icon(collapsed ? Icons.menu_open : Icons.menu, size: 20),
              onPressed: () => ref
                  .read(sidebarCollapsedProvider.notifier)
                  .state = !collapsed,
            ),
          const SizedBox(width: 8),
          if (overviewAsync.hasValue)
            SizedBox(
              width: isDesktop ? 210 : 140,
              child: ErpDropdown<String?>(
                value: selectedBranch,
                items: [
                  DropdownMenuItem(value: null, child: Text(s.allBranches)),
                  for (final b in overviewAsync.value!.branches)
                    DropdownMenuItem(
                      value: b.id,
                      child: Text(s.isArabic ? (b.nameAr ?? b.name) : b.name,
                          overflow: TextOverflow.ellipsis),
                    ),
                ],
                onChanged: (v) =>
                    ref.read(selectedBranchIdProvider.notifier).state = v,
              ),
            ),
          const Spacer(),
          // Sync Status Pill
          InkWell(
            borderRadius: BorderRadius.circular(ErpRadius.pill),
            onTap: () =>
                ref.read(syncStatusProvider.notifier).triggerManualSync(),
            child: ErpBadge(
              label: sync.connectionState == SyncConnectionState.syncing
                  ? s.syncing
                  : sync.connectionState == SyncConnectionState.offline
                      ? '${s.offline} (${sync.pendingCount})'
                      : sync.pendingCount > 0
                          ? '${s.online} (${sync.pendingCount})'
                          : s.online,
              tone: sync.connectionState == SyncConnectionState.offline
                  ? ErpBadgeTone.warning
                  : ErpBadgeTone.success,
            ),
          ),
          const SizedBox(width: 8),
          IconButton(
            tooltip: isDark ? s.lightTheme : s.darkTheme,
            icon: Icon(
                isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined,
                size: 20),
            onPressed: () => ref.read(themeModeProvider.notifier).state =
                isDark ? ThemeMode.light : ThemeMode.dark,
          ),
          TextButton(
            onPressed: () => ref.read(localeProvider.notifier).state =
                locale.languageCode == 'ar'
                    ? const Locale('en')
                    : const Locale('ar'),
            child: Text(locale.languageCode == 'ar' ? 'EN' : 'عربي'),
          ),
          if (isDesktop) ...[
            const SizedBox(width: 8),
            CircleAvatar(
              radius: 15,
              backgroundColor: ErpColors.primary.withValues(alpha: 0.14),
              child: Text(
                (auth.fullName ?? 'U').substring(0, 1).toUpperCase(),
                style: const TextStyle(
                    color: ErpColors.primary,
                    fontWeight: FontWeight.w700,
                    fontSize: 13),
              ),
            ),
            const SizedBox(width: 8),
            Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.isArabic
                      ? (auth.fullNameAr ?? auth.fullName ?? '')
                      : (auth.fullName ?? ''),
                  style: ErpTypography.h3(context),
                ),
                Text(auth.role ?? '', style: ErpTypography.caption(context)),
              ],
            ),
          ],
        ],
      ),
    );

    return Scaffold(
      drawer: isDesktop ? null : Drawer(child: buildSidebar(isDrawer: true)),
      body: Row(
        children: [
          if (isDesktop) buildSidebar(isDrawer: false),
          Expanded(
            child: Column(
              children: [
                SafeArea(bottom: false, child: topBar),
                Expanded(child: child),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: (!isDesktop && mobileDestinations.length >= 2)
          ? NavigationBar(
              selectedIndex: mobileDestinations
                  .indexWhere((d) => currentLocation.startsWith(d.route))
                  .clamp(0, mobileDestinations.length - 1),
              onDestinationSelected: (idx) =>
                  context.go(mobileDestinations[idx].route),
              destinations: [
                for (final d in mobileDestinations)
                  NavigationDestination(icon: Icon(d.icon), label: d.label(s)),
              ],
            )
          : null,
    );
  }
}

class _SidebarTile extends StatelessWidget {
  final ClinicNavItem item;
  final String label;
  final bool active;
  final bool compact;
  final VoidCallback onTap;

  const _SidebarTile({
    required this.item,
    required this.label,
    required this.active,
    required this.compact,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: Material(
        color: active
            ? ErpColors.primary.withValues(alpha: 0.22)
            : Colors.transparent,
        borderRadius: BorderRadius.circular(ErpRadius.md),
        child: InkWell(
          borderRadius: BorderRadius.circular(ErpRadius.md),
          onTap: onTap,
          child: Padding(
            padding:
                EdgeInsets.symmetric(horizontal: compact ? 0 : 12, vertical: 9),
            child: Row(
              mainAxisAlignment:
                  compact ? MainAxisAlignment.center : MainAxisAlignment.start,
              children: [
                Icon(
                  item.icon,
                  size: 18,
                  color:
                      active ? ErpColors.primaryLight : ErpColors.sidebarText,
                ),
                if (!compact) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: active ? Colors.white : ErpColors.sidebarText,
                        fontWeight: active ? FontWeight.w600 : FontWeight.w400,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
