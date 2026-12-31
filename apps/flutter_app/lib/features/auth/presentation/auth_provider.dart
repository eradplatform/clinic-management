import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/demo_web_interceptor.dart';
import '../../../core/network/dio_client.dart';
import '../../../core/storage/local_kv_storage.dart';

const _sessionKey = 'erad_clinic_session_v1';

class AuthState {
  final String? accessToken;
  final String? refreshToken;
  final String? sessionId;
  final String? tenantId;
  final String? branchId;
  final String? userId;
  final String? username;
  final String? fullName;
  final String? fullNameAr;
  final String? role;
  final String? roleCode;
  final bool mustChangePassword;
  final List<String> permissions;
  final Map<String, bool> entitlements;
  final bool isLoading;
  final String? error;

  const AuthState({
    this.accessToken,
    this.refreshToken,
    this.sessionId,
    this.tenantId,
    this.branchId,
    this.userId,
    this.username,
    this.fullName,
    this.fullNameAr,
    this.role,
    this.roleCode,
    this.mustChangePassword = false,
    this.permissions = const [],
    this.entitlements = const {},
    this.isLoading = false,
    this.error,
  });

  bool hasPermission(String? code) {
    if (code == null || code.isEmpty) return true;
    if (permissions.contains('*') || roleCode == 'PLATFORM_SUPER_ADMIN') {
      return true;
    }
    return permissions.contains(code);
  }

  AuthState copyWith({
    String? accessToken,
    String? refreshToken,
    String? sessionId,
    String? tenantId,
    String? branchId,
    String? userId,
    String? username,
    String? fullName,
    String? fullNameAr,
    String? role,
    String? roleCode,
    bool? mustChangePassword,
    List<String>? permissions,
    Map<String, bool>? entitlements,
    bool? isLoading,
    String? error,
  }) =>
      AuthState(
        accessToken: accessToken ?? this.accessToken,
        refreshToken: refreshToken ?? this.refreshToken,
        sessionId: sessionId ?? this.sessionId,
        tenantId: tenantId ?? this.tenantId,
        branchId: branchId ?? this.branchId,
        userId: userId ?? this.userId,
        username: username ?? this.username,
        fullName: fullName ?? this.fullName,
        fullNameAr: fullNameAr ?? this.fullNameAr,
        role: role ?? this.role,
        roleCode: roleCode ?? this.roleCode,
        mustChangePassword: mustChangePassword ?? this.mustChangePassword,
        permissions: permissions ?? this.permissions,
        entitlements: entitlements ?? this.entitlements,
        isLoading: isLoading ?? this.isLoading,
        error: error,
      );

  Map<String, dynamic> toJson() => {
        'accessToken': accessToken,
        'refreshToken': refreshToken,
        'sessionId': sessionId,
        'tenantId': tenantId,
        'branchId': branchId,
        'userId': userId,
        'username': username,
        'fullName': fullName,
        'fullNameAr': fullNameAr,
        'role': role,
        'roleCode': roleCode,
        'mustChangePassword': mustChangePassword,
        'permissions': permissions,
        'entitlements': entitlements,
      };

  factory AuthState.fromJson(Map<String, dynamic> json) {
    final perms = (json['permissions'] as List<dynamic>? ?? [])
        .map((e) => e.toString())
        .toList();
    final ents = (json['entitlements'] as Map<String, dynamic>? ?? {})
        .map((k, v) => MapEntry(k, v == true));
    return AuthState(
      accessToken: json['accessToken'] as String?,
      refreshToken: json['refreshToken'] as String?,
      sessionId: json['sessionId'] as String?,
      tenantId: json['tenantId'] as String?,
      branchId: json['branchId'] as String?,
      userId: json['userId'] as String?,
      username: json['username'] as String?,
      fullName: json['fullName'] as String?,
      fullNameAr: json['fullNameAr'] as String?,
      role: json['role'] as String?,
      roleCode: json['roleCode'] as String?,
      mustChangePassword: json['mustChangePassword'] == true,
      permissions: perms,
      entitlements: ents,
    );
  }
}

class AuthNotifier extends Notifier<AuthState> {
  @override
  AuthState build() {
    final raw = readLocalKv(_sessionKey);
    if (raw != null && raw.isNotEmpty) {
      try {
        return AuthState.fromJson(jsonDecode(raw) as Map<String, dynamic>);
      } catch (_) {}
    }
    return const AuthState();
  }

  void _persist(AuthState next) {
    state = next;
    if (next.accessToken != null) {
      writeLocalKv(_sessionKey, jsonEncode(next.toJson()));
    } else {
      deleteLocalKv(_sessionKey);
    }
  }

  void _applyLoginResponse(Map<String, dynamic> data) {
    final user = data['user'] as Map<String, dynamic>? ?? {};
    final perms = (user['permissions'] as List<dynamic>? ?? [])
        .map((e) => e.toString())
        .toList();
    final ents = (user['entitlements'] as Map<String, dynamic>? ?? {})
        .map((k, v) => MapEntry(k, v == true));
    _persist(
      AuthState(
        accessToken: data['accessToken'] as String?,
        refreshToken: data['refreshToken'] as String?,
        sessionId: data['sessionId'] as String?,
        tenantId: user['tenantId'] as String?,
        branchId: user['branchId'] as String?,
        userId: user['id'] as String?,
        username: user['username'] as String?,
        fullName: user['fullName'] as String?,
        fullNameAr: user['fullNameAr'] as String?,
        role: user['role'] as String?,
        roleCode: user['roleCode'] as String?,
        mustChangePassword: data['mustChangePassword'] == true,
        permissions: perms,
        entitlements: ents,
      ),
    );
  }

  Future<bool> login(String username, String password,
      {bool rememberMe = false}) async {
    state = state.copyWith(isLoading: true, error: null);
    final trimmed = username.trim();
    if (kIsWeb && trimmed.toLowerCase() == 'demo' && password == 'demo123') {
      DemoClinicWebStore.instance.ensureSeeded();
      _persist(
        const AuthState(
          accessToken: demoWebAccessToken,
          tenantId: 'demo-clinic-tenant',
          branchId: 'branch-main',
          userId: 'user-demo-owner',
          username: 'demo',
          fullName: 'Dr. Demo Clinic Owner',
          fullNameAr: 'د. مدير العيادة التجريبية',
          role: 'Tenant Owner',
          roleCode: 'TENANT_OWNER',
          permissions: ['*'],
          entitlements: {
            'patients': true,
            'appointments': true,
            'queue': true,
            'medical_records': true,
            'prescriptions': true,
            'laboratory': true,
            'billing': true,
            'expenses': true,
            'inventory': true,
            'reports': true,
          },
        ),
      );
      return true;
    }
    try {
      final dio = ref.read(dioProvider);
      final res = await dio.post('/auth/login', data: {
        'username': trimmed,
        'password': password,
        'rememberMe': rememberMe,
      });
      _applyLoginResponse(res.data as Map<String, dynamic>);
      return true;
    } on DioException catch (e) {
      final msg = (e.response?.data is Map)
          ? (e.response?.data['message']?.toString() ?? 'Login failed')
          : (e.message ?? 'Network error');
      state = state.copyWith(isLoading: false, error: msg);
      return false;
    }
  }

  Future<bool> registerClinic({
    required String slug,
    required String tenantName,
    String? tenantNameAr,
    required String adminUsername,
    required String adminEmail,
    required String adminFullName,
    required String adminPassword,
  }) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final dio = ref.read(dioProvider);
      await dio.post('/tenants/register', data: {
        'slug': slug.trim().toLowerCase(),
        'tenantName': tenantName.trim(),
        if (tenantNameAr != null && tenantNameAr.trim().isNotEmpty)
          'tenantNameAr': tenantNameAr.trim(),
        'planCode': 'GROWTH',
        'adminUsername': adminUsername.trim(),
        'adminEmail': adminEmail.trim(),
        'adminFullName': adminFullName.trim(),
        'adminPassword': adminPassword,
      });
      return login(adminUsername.trim(), adminPassword);
    } on DioException catch (e) {
      final msg = (e.response?.data is Map)
          ? (e.response?.data['message']?.toString() ?? 'Registration failed')
          : (e.message ?? 'Network error');
      state = state.copyWith(isLoading: false, error: msg);
      return false;
    }
  }

  Future<bool> tryRefreshToken() async {
    if (state.accessToken == demoWebAccessToken) return false;
    final rt = state.refreshToken;
    if (rt == null || rt.isEmpty) return false;
    try {
      final dio = ref.read(dioProvider);
      final res = await dio.post('/auth/refresh', data: {'refreshToken': rt});
      _applyLoginResponse(res.data as Map<String, dynamic>);
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<bool> changePassword(
      String currentPassword, String newPassword) async {
    state = state.copyWith(isLoading: true, error: null);
    try {
      final dio = ref.read(dioProvider);
      await dio.post('/auth/change-password', data: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      });
      _persist(state.copyWith(mustChangePassword: false, isLoading: false));
      return true;
    } on DioException catch (e) {
      final msg = (e.response?.data is Map)
          ? (e.response?.data['message']?.toString() ??
              'Password change failed')
          : (e.message ?? 'Network error');
      state = state.copyWith(isLoading: false, error: msg);
      return false;
    }
  }

  Future<void> logout() async {
    try {
      if (state.accessToken != null &&
          state.accessToken != demoWebAccessToken) {
        await ref.read(dioProvider).post('/auth/logout');
      }
    } catch (_) {}
    _persist(const AuthState());
  }

  void clearExpiredSession() {
    _persist(const AuthState());
  }
}

final authProvider =
    NotifierProvider<AuthNotifier, AuthState>(AuthNotifier.new);
