import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';
import '../../features/auth/presentation/auth_provider.dart';
import '../config/clinic_config.dart';
import '../providers/workspace_provider.dart';

final dioProvider = Provider<Dio>((ref) {
  final dio = Dio(
    BaseOptions(
      baseUrl: ClinicConfig.apiBaseUrl,
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 20),
      headers: {'Content-Type': 'application/json'},
    ),
  );

  dio.interceptors.add(
    InterceptorsWrapper(
      onRequest: (options, handler) {
        final auth = ref.read(authProvider);
        if (auth.accessToken != null && auth.accessToken!.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer ${auth.accessToken}';
        }
        if (auth.tenantId != null && auth.tenantId!.isNotEmpty) {
          options.headers['X-Tenant-Id'] = auth.tenantId;
        }
        final branchId = ref.read(selectedBranchIdProvider);
        if (branchId != null && branchId.isNotEmpty) {
          options.headers['X-Branch-Id'] = branchId;
        }
        if (options.method != 'GET' &&
            !options.headers.containsKey('Idempotency-Key')) {
          options.headers['Idempotency-Key'] = const Uuid().v4();
        }
        handler.next(options);
      },
      onError: (err, handler) async {
        final path = err.requestOptions.path;
        if (err.response?.statusCode == 401 &&
            !path.contains('/auth/login') &&
            !path.contains('/auth/refresh') &&
            !path.contains('/tenants/register')) {
          final refreshed =
              await ref.read(authProvider.notifier).tryRefreshToken();
          if (refreshed) {
            final retryReq = err.requestOptions;
            retryReq.headers['Authorization'] =
                'Bearer ${ref.read(authProvider).accessToken}';
            try {
              final response = await dio.fetch(retryReq);
              handler.resolve(response);
              return;
            } catch (_) {}
          }
          ref.read(authProvider.notifier).clearExpiredSession();
        }
        handler.next(err);
      },
    ),
  );

  return dio;
});
