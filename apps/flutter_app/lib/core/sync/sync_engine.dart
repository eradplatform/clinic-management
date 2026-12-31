import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'package:drift/drift.dart' show Value;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';
import '../database/app_database.dart';
import '../network/dio_client.dart';
import '../providers/workspace_provider.dart';

enum SyncConnectionState { online, offline, syncing }

class SyncStatus {
  final SyncConnectionState connectionState;
  final int pendingCount;
  final int conflictCount;
  final DateTime? lastSyncAt;
  final String? lastCursor;
  final String? deviceId;
  final List<SyncOutboxData> outboxItems;

  const SyncStatus({
    this.connectionState = SyncConnectionState.online,
    this.pendingCount = 0,
    this.conflictCount = 0,
    this.lastSyncAt,
    this.lastCursor,
    this.deviceId,
    this.outboxItems = const [],
  });

  SyncStatus copyWith({
    SyncConnectionState? connectionState,
    int? pendingCount,
    int? conflictCount,
    DateTime? lastSyncAt,
    String? lastCursor,
    String? deviceId,
    List<SyncOutboxData>? outboxItems,
  }) =>
      SyncStatus(
        connectionState: connectionState ?? this.connectionState,
        pendingCount: pendingCount ?? this.pendingCount,
        conflictCount: conflictCount ?? this.conflictCount,
        lastSyncAt: lastSyncAt ?? this.lastSyncAt,
        lastCursor: lastCursor ?? this.lastCursor,
        deviceId: deviceId ?? this.deviceId,
        outboxItems: outboxItems ?? this.outboxItems,
      );
}

class SyncStatusNotifier extends Notifier<SyncStatus> {
  static const _uuid = Uuid();
  bool _isSyncing = false;

  @override
  SyncStatus build() => const SyncStatus();

  void setConnectionState(SyncConnectionState next) {
    state = state.copyWith(connectionState: next);
  }

  Future<void> initialize() async {
    try {
      await restoreFromDisk();
    } catch (_) {}
  }

  Future<void> restoreFromDisk() async {
    final db = ref.read(appDatabaseProvider);
    final rows = await db.select(db.syncOutbox).get();
    final syncState = await (db.select(db.localSyncState)
          ..where((t) => t.id.equals('default')))
        .getSingleOrNull();
    final conflicts = rows.where((r) => r.status == 'FAILED_PERMANENT').length;
    state = state.copyWith(
      outboxItems: rows,
      pendingCount: rows.length,
      conflictCount: conflicts,
      deviceId: syncState?.deviceId,
      lastCursor: syncState?.lastCursor,
      lastSyncAt: syncState?.lastSyncAt,
    );
  }

  Future<void> enqueueMutation({
    required String entityType,
    required String entityId,
    required Map<String, dynamic> payload,
  }) async {
    final db = ref.read(appDatabaseProvider);
    await db.enqueueOutbox(
      id: _uuid.v4(),
      idempotencyKey: _uuid.v4(),
      entityType: entityType,
      entityId: entityId,
      payload: payload,
    );
    await restoreFromDisk();
  }

  Future<String?> _ensureRegisteredDevice() async {
    if (state.deviceId != null && state.deviceId!.isNotEmpty) {
      return state.deviceId;
    }
    final dio = ref.read(dioProvider);
    final branchId = ref.read(selectedBranchIdProvider);
    String? targetBranch = branchId;
    if (targetBranch == null) {
      final org = await dio.get('/organization/current');
      final branches = (org.data['branches'] as List<dynamic>? ?? []);
      if (branches.isNotEmpty) {
        targetBranch = branches.first['id'] as String?;
      }
    }
    if (targetBranch == null) return null;

    final res = await dio.post('/sync/devices/register', data: {
      'branchId': targetBranch,
      'deviceName': 'ERAD-Clinic-Client',
      'platform': 'flutter',
      'operatingMode': 'HYBRID',
    });
    final devId = res.data['id'] as String?;
    if (devId != null) {
      final db = ref.read(appDatabaseProvider);
      await db.into(db.localSyncState).insertOnConflictUpdate(
            LocalSyncStateCompanion(
              id: const Value('default'),
              deviceId: Value(devId),
            ),
          );
      state = state.copyWith(deviceId: devId);
    }
    return devId;
  }

  Future<void> triggerManualSync() async {
    if (_isSyncing) return;
    _isSyncing = true;
    state = state.copyWith(connectionState: SyncConnectionState.syncing);
    try {
      final db = ref.read(appDatabaseProvider);
      final dio = ref.read(dioProvider);
      final pending = await db.getPendingOutbox();

      if (pending.isNotEmpty) {
        final devId = await _ensureRegisteredDevice();
        if (devId != null) {
          final res = await dio.post('/sync/push', data: {
            'deviceId': devId,
            'items': pending
                .map((p) => {
                      'idempotencyKey': p.idempotencyKey,
                      'entityType': p.entityType,
                      'entityId': p.entityId,
                      'payload': jsonDecode(p.payload),
                    })
                .toList(),
          });

          final results = (res.data['results'] as List<dynamic>? ?? []);
          for (final r in results) {
            final key = r['idempotencyKey'] as String?;
            final status = r['status'] as String?;
            final row =
                pending.where((p) => p.idempotencyKey == key).firstOrNull;
            if (row == null) continue;
            if (status == 'ACKED') {
              await db.deleteOutbox(row.id);
            } else {
              final nextRetry = row.retryCount + 1;
              final backoffSec =
                  (5 * math.pow(2, nextRetry)).toInt().clamp(5, 300);
              await db.markOutbox(
                row.id,
                status: status ?? 'FAILED',
                retryCount: nextRetry,
                nextRetryAt:
                    DateTime.now().toUtc().add(Duration(seconds: backoffSec)),
                errorCode: r['errorCode'] as String?,
                error: r['error'] as String?,
              );
            }
          }
        }
      }

      // Pull incremental deltas into local Drift cache
      final pullRes = await dio.get('/sync/pull', queryParameters: {
        if (state.lastCursor != null) 'cursor': state.lastCursor,
      });
      final newCursor = pullRes.data['cursor'] as String?;
      final deltas = pullRes.data['deltas'] as Map<String, dynamic>? ?? {};

      final patients = (deltas['patients'] as List<dynamic>? ?? []);
      for (final p in patients) {
        await db.into(db.cachedPatients).insertOnConflictUpdate(
              CachedPatientsCompanion(
                id: Value(p['id'] as String),
                tenantId: Value(p['tenantId'] as String),
                patientNumber: Value(p['patientNumber'] as String),
                fullName: Value(p['fullName'] as String),
                fullNameAr: Value(p['fullNameAr'] as String?),
                phone: Value(p['phone'] as String? ?? ''),
                bloodGroup: Value(p['bloodGroup'] as String?),
                allergies: Value(p['allergies'] as String?),
                updatedAt: Value(
                    DateTime.tryParse(p['updatedAt']?.toString() ?? '') ??
                        DateTime.now()),
              ),
            );
      }

      final now = DateTime.now().toUtc();
      await db.into(db.localSyncState).insertOnConflictUpdate(
            LocalSyncStateCompanion(
              id: const Value('default'),
              lastCursor: Value(newCursor),
              lastSyncAt: Value(now),
            ),
          );

      await restoreFromDisk();
      state = state.copyWith(
        connectionState: SyncConnectionState.online,
        lastSyncAt: now,
        lastCursor: newCursor,
      );
    } catch (_) {
      state = state.copyWith(connectionState: SyncConnectionState.offline);
    } finally {
      _isSyncing = false;
    }
  }
}

final syncStatusProvider = NotifierProvider<SyncStatusNotifier, SyncStatus>(
  SyncStatusNotifier.new,
);
