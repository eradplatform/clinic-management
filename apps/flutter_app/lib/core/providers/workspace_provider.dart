import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../network/dio_client.dart';

class BranchOption {
  final String id;
  final String code;
  final String name;
  final String? nameAr;
  final bool isMain;

  const BranchOption({
    required this.id,
    required this.code,
    required this.name,
    this.nameAr,
    this.isMain = false,
  });

  factory BranchOption.fromJson(Map<String, dynamic> json) => BranchOption(
        id: json['id'] as String? ?? '',
        code: json['code'] as String? ?? '',
        name: json['name'] as String? ?? '',
        nameAr: json['nameAr'] as String?,
        isMain: json['isMain'] == true,
      );
}

class TenantOverview {
  final String tenantId;
  final String name;
  final String? nameAr;
  final String currency;
  final List<BranchOption> branches;
  final List<Map<String, dynamic>> departments;
  final List<Map<String, dynamic>> rooms;

  const TenantOverview({
    required this.tenantId,
    required this.name,
    this.nameAr,
    this.currency = 'SAR',
    this.branches = const [],
    this.departments = const [],
    this.rooms = const [],
  });

  factory TenantOverview.fromJson(Map<String, dynamic> json) {
    final tenant = json['tenant'] as Map<String, dynamic>? ?? {};
    return TenantOverview(
      tenantId: tenant['id'] as String? ?? '',
      name: tenant['name'] as String? ?? 'ERAD Clinic',
      nameAr: tenant['nameAr'] as String?,
      currency: tenant['defaultCurrency'] as String? ?? 'SAR',
      branches: (json['branches'] as List<dynamic>? ?? [])
          .map((e) => BranchOption.fromJson(e as Map<String, dynamic>))
          .toList(),
      departments: (json['departments'] as List<dynamic>? ?? [])
          .cast<Map<String, dynamic>>(),
      rooms:
          (json['rooms'] as List<dynamic>? ?? []).cast<Map<String, dynamic>>(),
    );
  }
}

final organizationOverviewProvider =
    FutureProvider.autoDispose<TenantOverview>((ref) async {
  final dio = ref.watch(dioProvider);
  final res = await dio.get('/organization/current');
  return TenantOverview.fromJson(res.data as Map<String, dynamic>);
});

final selectedBranchIdProvider = StateProvider<String?>((ref) => null);
final sidebarCollapsedProvider = StateProvider<bool>((ref) => false);

final notificationsProvider =
    FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final dio = ref.watch(dioProvider);
  final res = await dio.get('/notifications');
  return (res.data as List<dynamic>? ?? []).cast<Map<String, dynamic>>();
});
