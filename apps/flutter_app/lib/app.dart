import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/router/app_router.dart';
import 'core/sync/sync_engine.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/theme_provider.dart';

class EradClinicApp extends ConsumerStatefulWidget {
  const EradClinicApp({super.key});

  @override
  ConsumerState<EradClinicApp> createState() => _EradClinicAppState();
}

class _EradClinicAppState extends ConsumerState<EradClinicApp> {
  StreamSubscription<List<ConnectivityResult>>? _sub;

  @override
  void initState() {
    super.initState();
    ref.read(syncStatusProvider.notifier).initialize();
    _sub = Connectivity().onConnectivityChanged.listen((results) {
      final online = results.any((r) => r != ConnectivityResult.none);
      final notifier = ref.read(syncStatusProvider.notifier);
      notifier.setConnectionState(
        online ? SyncConnectionState.online : SyncConnectionState.offline,
      );
      if (online) notifier.triggerManualSync();
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);
    final themeMode = ref.watch(themeModeProvider);
    final locale = ref.watch(localeProvider);
    final uiConfig = ref.watch(uiCustomizationProvider);

    return MaterialApp.router(
      title: 'ERAD Clinic',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(uiConfig),
      darkTheme: AppTheme.dark(uiConfig),
      themeMode: themeMode,
      locale: locale,
      supportedLocales: const [Locale('ar'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      routerConfig: router,
    );
  }
}
