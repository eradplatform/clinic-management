import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:erad_clinic/app.dart';
import 'package:erad_clinic/core/l10n/clinic_strings.dart';
import 'package:erad_clinic/core/network/demo_web_interceptor.dart';
import 'package:erad_clinic/core/sync/canonical_json.dart';
import 'package:erad_clinic/core/widgets/clinic_shell.dart';
import 'package:erad_clinic/features/auth/presentation/auth_provider.dart';

void main() {
  test('ClinicStrings resolves Arabic and English translations cleanly', () {
    final ar = ClinicStrings.fromLocale(const Locale('ar'));
    final en = ClinicStrings.fromLocale(const Locale('en'));

    expect(ar.isArabic, true);
    expect(en.isArabic, false);
    expect(ar.navPatients, 'المرضى');
    expect(en.navPatients, 'Patients');
    expect(ar.statusLabel('FINALIZED'), 'معتمد نهائياً');
    expect(en.statusLabel('FINALIZED'), 'Finalized');
  });

  test('AuthState RBAC permission filtering controls visible navigation items',
      () {
    const receptionistAuth = AuthState(
      accessToken: 'jwt-token',
      roleCode: 'RECEPTIONIST',
      permissions: [
        'dashboard.view',
        'patients.view',
        'appointments.view',
        'queue.view'
      ],
    );
    const doctorAuth = AuthState(
      accessToken: 'jwt-token',
      roleCode: 'DOCTOR',
      permissions: [
        'dashboard.view',
        'patients.view',
        'medical_records.view',
        'prescriptions.view'
      ],
    );

    final sections = buildClinicNavSections();
    final allItems = sections.expand((s) => s.items).toList();

    final receptionistRoutes = allItems
        .where((i) => receptionistAuth.hasPermission(i.permission))
        .map((i) => i.route)
        .toSet();
    final doctorRoutes = allItems
        .where((i) => doctorAuth.hasPermission(i.permission))
        .map((i) => i.route)
        .toSet();

    expect(receptionistRoutes.contains('/patients'), true);
    expect(receptionistRoutes.contains('/medical-records'), false);
    expect(receptionistRoutes.contains('/users'), false);

    expect(doctorRoutes.contains('/medical-records'), true);
    expect(doctorRoutes.contains('/prescriptions'), true);
    expect(doctorRoutes.contains('/billing'), false);
  });

  test('canonicalJsonEncode sorts map keys deterministically', () {
    final a = canonicalJsonEncode({'b': 2, 'a': 1});
    final b = canonicalJsonEncode({'a': 1, 'b': 2});
    expect(a, b);
    expect(a, '{"a":1,"b":2}');
  });

  testWidgets(
      'EradClinicApp renders Login screen in Arabic RTL and switches to English LTR',
      (tester) async {
    await tester.pumpWidget(const ProviderScope(child: EradClinicApp()));
    await tester.pumpAndSettle();

    expect(find.text('تسجيل الدخول'), findsWidgets);
    expect(find.text('EN'), findsOneWidget);

    await tester.tap(find.text('EN'));
    await tester.pumpAndSettle();

    expect(find.text('Sign In'), findsWidgets);
    expect(find.text('عربي'), findsOneWidget);
  });

  test('DemoClinicWebStore seeds realistic clinic records and supports CRUD',
      () {
    final store = DemoClinicWebStore.instance;
    final dash = store.handleRequest(RequestOptions(path: '/dashboard'))
        as Map<String, dynamic>;
    final kpis = dash['kpis'] as Map<String, dynamic>;
    expect((kpis['totalPatients'] as num) >= 3, true);
    expect(double.parse('${kpis['dailyRevenue']}') > 0, true);

    final created = store.handleRequest(
      RequestOptions(
        path: '/patients',
        method: 'POST',
        data: {'fullName': 'Demo Created Patient', 'phone': '+966509990001'},
      ),
    ) as Map<String, dynamic>;
    expect(created['fullName'], 'Demo Created Patient');

    final listed = store.handleRequest(RequestOptions(path: '/patients'))
        as Map<String, dynamic>;
    final items = listed['items'] as List<dynamic>;
    expect(items.any((p) => (p as Map)['fullName'] == 'Demo Created Patient'),
        true);
  });
}
