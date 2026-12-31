const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'pin',
  'pinhash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'secret',
  'chiefcomplaint',
  'symptoms',
  'historyofpresentillness',
  'medicalhistory',
  'diagnosis',
  'clinicalnotes',
  'allergies',
  'chronicconditions',
  'nationalid',
]);

/**
 * Recursively redacts credentials, tokens, and sensitive clinical/PII fields
 * before writing operational logs or error diagnostics.
 */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
