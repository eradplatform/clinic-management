import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../sync/canonical_json.dart';
import 'connection/connection.dart';

part 'app_database.g.dart';

class CachedPatients extends Table {
  TextColumn get id => text()();
  TextColumn get tenantId => text()();
  TextColumn get patientNumber => text()();
  TextColumn get fullName => text()();
  TextColumn get fullNameAr => text().nullable()();
  TextColumn get phone => text()();
  TextColumn get bloodGroup => text().nullable()();
  TextColumn get allergies => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class CachedServices extends Table {
  TextColumn get id => text()();
  TextColumn get tenantId => text()();
  TextColumn get code => text()();
  TextColumn get name => text()();
  TextColumn get nameAr => text().nullable()();
  TextColumn get serviceType => text()();
  TextColumn get price => text()();
  TextColumn get taxRate => text()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class SyncOutbox extends Table {
  TextColumn get id => text()();
  TextColumn get idempotencyKey => text()();
  TextColumn get entityType => text()();
  TextColumn get entityId => text()();
  TextColumn get payload => text()();
  TextColumn get status => text().withDefault(const Constant('PENDING'))();
  IntColumn get retryCount => integer().withDefault(const Constant(0))();
  DateTimeColumn get nextRetryAt => dateTime().nullable()();
  TextColumn get payloadHash => text().withDefault(const Constant(''))();
  TextColumn get lastErrorCode => text().nullable()();
  TextColumn get lastError => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class LocalSyncState extends Table {
  TextColumn get id => text()();
  TextColumn get deviceId => text().nullable()();
  TextColumn get lastCursor => text().nullable()();
  DateTimeColumn get lastSyncAt => dateTime().nullable()();

  @override
  Set<Column> get primaryKey => {id};
}

@DriftDatabase(
    tables: [CachedPatients, CachedServices, SyncOutbox, LocalSyncState])
class AppDatabase extends _$AppDatabase {
  AppDatabase(super.e);

  @override
  int get schemaVersion => 1;

  Future<List<SyncOutboxData>> getPendingOutbox({int limit = 50}) {
    return (select(syncOutbox)
          ..where((t) => t.status.isIn(['PENDING', 'FAILED']))
          ..orderBy([(t) => OrderingTerm.asc(t.createdAt)])
          ..limit(limit))
        .get();
  }

  Future<int> countUnacked() async {
    final rows = await (select(syncOutbox)
          ..where(
              (t) => t.status.isIn(['PENDING', 'FAILED', 'FAILED_PERMANENT'])))
        .get();
    return rows.length;
  }

  Future<void> enqueueOutbox({
    required String id,
    required String idempotencyKey,
    required String entityType,
    required String entityId,
    required Map<String, dynamic> payload,
  }) {
    return into(syncOutbox).insert(
      SyncOutboxCompanion.insert(
        id: id,
        idempotencyKey: idempotencyKey,
        entityType: entityType,
        entityId: entityId,
        payload: canonicalJsonEncode(payload),
        payloadHash: Value(computePayloadHash(payload)),
        createdAt: DateTime.now().toUtc(),
      ),
    );
  }

  Future<void> markOutbox(
    String id, {
    required String status,
    int? retryCount,
    DateTime? nextRetryAt,
    String? errorCode,
    String? error,
  }) {
    return (update(syncOutbox)..where((t) => t.id.equals(id))).write(
      SyncOutboxCompanion(
        status: Value(status),
        retryCount:
            retryCount == null ? const Value.absent() : Value(retryCount),
        nextRetryAt: Value(nextRetryAt),
        lastErrorCode: Value(errorCode),
        lastError: Value(error),
      ),
    );
  }

  Future<void> deleteOutbox(String id) {
    return (delete(syncOutbox)..where((t) => t.id.equals(id))).go();
  }
}

final appDatabaseProvider = Provider<AppDatabase>((ref) {
  final db = AppDatabase(openConnection());
  ref.onDispose(db.close);
  return db;
});
