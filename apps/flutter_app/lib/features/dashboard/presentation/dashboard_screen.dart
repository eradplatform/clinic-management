import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/design_system/design_system.dart';
import '../../../core/l10n/clinic_strings.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/providers/workspace_provider.dart';

final dashboardDataProvider =
    FutureProvider.autoDispose<Map<String, dynamic>>((ref) async {
  final dio = ref.watch(dioProvider);
  final branchId = ref.watch(selectedBranchIdProvider);
  final res = await dio.get('/dashboard', queryParameters: {
    if (branchId != null) 'branchId': branchId,
  });
  return res.data as Map<String, dynamic>;
});

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ClinicStrings.of(context);
    final asyncData = ref.watch(dashboardDataProvider);

    return RefreshIndicator(
      onRefresh: () async => ref.invalidate(dashboardDataProvider),
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(ErpSpacing.md),
        child: asyncData.when(
          loading: () => const ErpLoadingState(),
          error: (err, _) => ErpErrorState(
            title: s.navDashboard,
            message: err.toString(),
            retryLabel: s.retry,
            onRetry: () => ref.invalidate(dashboardDataProvider),
          ),
          data: (data) {
            final kpis = data['kpis'] as Map<String, dynamic>? ?? {};
            final chart = (data['revenueChart'] as List<dynamic>? ?? [])
                .cast<Map<String, dynamic>>();
            final doctors = (data['doctorPerformance'] as List<dynamic>? ?? [])
                .cast<Map<String, dynamic>>();
            final branches = (data['branchPerformance'] as List<dynamic>? ?? [])
                .cast<Map<String, dynamic>>();
            final upcoming =
                (data['upcomingAppointments'] as List<dynamic>? ?? [])
                    .cast<Map<String, dynamic>>();
            final activities =
                (data['recentActivities'] as List<dynamic>? ?? [])
                    .cast<Map<String, dynamic>>();

            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ErpSectionHeader(
                  title: s.navDashboard,
                  subtitle: s.appSubtitle,
                  trailing: ErpButton(
                    label: s.refresh,
                    variant: ErpButtonVariant.secondary,
                    icon: Icons.refresh,
                    onPressed: () => ref.invalidate(dashboardDataProvider),
                  ),
                ),
                const SizedBox(height: ErpSpacing.md),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final cols = constraints.maxWidth >= 1100
                        ? 4
                        : constraints.maxWidth >= 650
                            ? 2
                            : 1;
                    final cardWidth =
                        (constraints.maxWidth - (cols - 1) * 12) / cols;
                    final cards = [
                      ErpKpiCard(
                        label: s.kpiTodaysAppointments,
                        value: '${kpis['todaysAppointments'] ?? 0}',
                        icon: Icons.calendar_today_outlined,
                        iconColor: ErpColors.primary,
                      ),
                      ErpKpiCard(
                        label: s.kpiWaitingPatients,
                        value: '${kpis['waitingPatients'] ?? 0}',
                        icon: Icons.hourglass_top_outlined,
                        iconColor: ErpColors.warning,
                      ),
                      ErpKpiCard(
                        label: s.kpiCompletedConsultations,
                        value: '${kpis['completedConsultations'] ?? 0}',
                        icon: Icons.check_circle_outline,
                        iconColor: ErpColors.success,
                      ),
                      ErpKpiCard(
                        label: s.kpiCancelledAppointments,
                        value: '${kpis['cancelledAppointments'] ?? 0}',
                        icon: Icons.cancel_outlined,
                        iconColor: ErpColors.danger,
                      ),
                      ErpKpiCard(
                        label: s.kpiTotalPatients,
                        value: '${kpis['totalPatients'] ?? 0}',
                        icon: Icons.groups_outlined,
                        iconColor: ErpColors.info,
                      ),
                      ErpKpiCard(
                        label: s.kpiNewPatients,
                        value: '${kpis['newPatients'] ?? 0}',
                        icon: Icons.person_add_outlined,
                        iconColor: ErpColors.indigo,
                      ),
                      ErpKpiCard(
                        label: s.kpiDailyRevenue,
                        value: '${kpis['dailyRevenue'] ?? '0.00'}',
                        icon: Icons.payments_outlined,
                        iconColor: ErpColors.success,
                      ),
                      ErpKpiCard(
                        label: s.kpiOutstandingPayments,
                        value: '${kpis['outstandingPayments'] ?? '0.00'}',
                        icon: Icons.account_balance_wallet_outlined,
                        iconColor: ErpColors.violet,
                      ),
                    ];
                    return Wrap(
                      spacing: 12,
                      runSpacing: 12,
                      children: [
                        for (final c in cards)
                          SizedBox(width: cardWidth, child: c),
                      ],
                    );
                  },
                ),
                const SizedBox(height: ErpSpacing.md),
                ErpCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(s.revenueChart, style: ErpTypography.h2(context)),
                      const SizedBox(height: ErpSpacing.md),
                      SizedBox(
                        height: 220,
                        child: chart.isEmpty
                            ? ErpEmptyState(title: s.noData)
                            : LineChart(
                                LineChartData(
                                  gridData: const FlGridData(
                                      show: true, drawVerticalLine: false),
                                  borderData: FlBorderData(show: false),
                                  titlesData: const FlTitlesData(
                                    rightTitles: AxisTitles(
                                        sideTitles:
                                            SideTitles(showTitles: false)),
                                    topTitles: AxisTitles(
                                        sideTitles:
                                            SideTitles(showTitles: false)),
                                  ),
                                  lineBarsData: [
                                    LineChartBarData(
                                      isCurved: true,
                                      color: ErpColors.primary,
                                      barWidth: 3,
                                      dotData: const FlDotData(show: true),
                                      spots: [
                                        for (var i = 0; i < chart.length; i++)
                                          FlSpot(
                                            i.toDouble(),
                                            double.tryParse(chart[i]['amount']
                                                        ?.toString() ??
                                                    '0') ??
                                                0,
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
                const SizedBox(height: ErpSpacing.md),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final wide = constraints.maxWidth >= 900;
                    final docCard = ErpCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(s.doctorPerformance,
                              style: ErpTypography.h2(context)),
                          const SizedBox(height: ErpSpacing.sm),
                          if (doctors.isEmpty)
                            ErpEmptyState(title: s.noData)
                          else
                            for (final d in doctors)
                              ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text(s.isArabic
                                    ? (d['nameAr'] ?? d['name'] ?? '')
                                    : (d['name'] ?? '')),
                                subtitle: Text(s.isArabic
                                    ? (d['specializationAr'] ??
                                        d['specialization'] ??
                                        '')
                                    : (d['specialization'] ?? '')),
                                trailing: ErpBadge(
                                  label:
                                      '${d['consultations'] ?? 0} / ${d['appointments'] ?? 0}',
                                  tone: ErpBadgeTone.info,
                                ),
                              ),
                        ],
                      ),
                    );
                    final branchCard = ErpCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(s.branchPerformance,
                              style: ErpTypography.h2(context)),
                          const SizedBox(height: ErpSpacing.sm),
                          if (branches.isEmpty)
                            ErpEmptyState(title: s.noData)
                          else
                            for (final b in branches)
                              ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text(s.isArabic
                                    ? (b['nameAr'] ?? b['name'] ?? '')
                                    : (b['name'] ?? '')),
                                subtitle: Text(
                                    '${s.navAppointments}: ${b['appointments'] ?? 0}'),
                                trailing: Text('${b['revenue'] ?? '0.00'}',
                                    style: ErpTypography.tabular(context)),
                              ),
                        ],
                      ),
                    );
                    if (wide) {
                      return Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: docCard),
                          const SizedBox(width: 12),
                          Expanded(child: branchCard),
                        ],
                      );
                    }
                    return Column(
                      children: [
                        docCard,
                        const SizedBox(height: 12),
                        branchCard
                      ],
                    );
                  },
                ),
                const SizedBox(height: ErpSpacing.md),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final wide = constraints.maxWidth >= 900;
                    final upcomingCard = ErpCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(s.upcomingAppointments,
                              style: ErpTypography.h2(context)),
                          const SizedBox(height: ErpSpacing.sm),
                          if (upcoming.isEmpty)
                            ErpEmptyState(title: s.noData)
                          else
                            for (final a in upcoming)
                              ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text(a['patient']?['fullName'] ?? ''),
                                subtitle: Text(
                                    '${a['appointmentNumber']} • ${a['scheduledAt']?.toString().substring(0, 16) ?? ''}'),
                                trailing: ErpBadge(
                                    label: s.statusLabel(a['status'] ?? ''),
                                    tone: ErpBadgeTone.info),
                              ),
                        ],
                      ),
                    );
                    final activityCard = ErpCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(s.recentActivity,
                              style: ErpTypography.h2(context)),
                          const SizedBox(height: ErpSpacing.sm),
                          if (activities.isEmpty)
                            ErpEmptyState(title: s.noData)
                          else
                            for (final act in activities.take(8))
                              ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text(act['action'] ?? ''),
                                subtitle: Text(
                                    '${act['entityType']} • ${act['user']?['fullName'] ?? ''}'),
                                trailing: Text(
                                  act['createdAt']
                                          ?.toString()
                                          .substring(11, 16) ??
                                      '',
                                  style: ErpTypography.caption(context),
                                ),
                              ),
                        ],
                      ),
                    );
                    if (wide) {
                      return Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: upcomingCard),
                          const SizedBox(width: 12),
                          Expanded(child: activityCard),
                        ],
                      );
                    }
                    return Column(
                      children: [
                        upcomingCard,
                        const SizedBox(height: 12),
                        activityCard
                      ],
                    );
                  },
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}
