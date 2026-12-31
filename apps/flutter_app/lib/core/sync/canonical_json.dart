import 'dart:convert';
import 'package:crypto/crypto.dart';

String canonicalJsonEncode(Object? value) {
  if (value == null || value is bool || value is String) {
    return jsonEncode(value);
  }
  if (value is int) {
    return value.toString();
  }
  if (value is double) {
    if (!value.isFinite) return 'null';
    if (value == value.truncateToDouble() &&
        value >= -9007199254740991 &&
        value <= 9007199254740991) {
      return value.toInt().toString();
    }
    return jsonEncode(value);
  }
  if (value is List) {
    return '[${value.map(canonicalJsonEncode).join(',')}]';
  }
  if (value is Map) {
    final keys = value.keys.map((k) => k.toString()).toList()..sort();
    final parts = <String>[];
    for (final k in keys) {
      parts.add('${jsonEncode(k)}:${canonicalJsonEncode(value[k])}');
    }
    return '{${parts.join(',')}}';
  }
  return jsonEncode(value.toString());
}

String sha256Hex(String input) => sha256.convert(utf8.encode(input)).toString();

String computePayloadHash(Map<String, dynamic> payload) =>
    sha256Hex(canonicalJsonEncode(payload));
