const INSECURE_PLACEHOLDERS = new Set([
  'change_me',
  'change_me_super_secret_jwt_key_min_32_chars',
  'change_me_super_secret_refresh_key_min_32_chars',
  'replace_with_cryptographically_random_secret_min_32_chars',
  'replace_with_different_random_refresh_secret_min_32_chars',
  'secret',
  'jwt_secret',
]);

/**
 * Validates critical runtime environment configuration at startup.
 * Fails fast in production if secrets are missing, short, or placeholders.
 */
export function validateRuntimeEnv(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
  const refreshSecret = process.env.JWT_REFRESH_SECRET?.trim() ?? '';

  if (isProd) {
    if (!jwtSecret || jwtSecret.length < 32 || INSECURE_PLACEHOLDERS.has(jwtSecret)) {
      throw new Error('FATAL: JWT_SECRET must be set to a strong >=32 char secret in production.');
    }
    if (!refreshSecret || refreshSecret.length < 32 || INSECURE_PLACEHOLDERS.has(refreshSecret)) {
      throw new Error(
        'FATAL: JWT_REFRESH_SECRET must be set to a strong >=32 char secret in production.',
      );
    }
    if (jwtSecret === refreshSecret) {
      throw new Error('FATAL: JWT_REFRESH_SECRET must differ from JWT_SECRET in production.');
    }
    if (!process.env.DATABASE_URL?.trim()) {
      throw new Error('FATAL: DATABASE_URL must be configured in production.');
    }
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is not configured');
  }
  return 'dev_only_non_prod_jwt_secret_key_32chars';
}

export function getJwtRefreshSecret(): string {
  const secret = process.env.JWT_REFRESH_SECRET?.trim();
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_REFRESH_SECRET is not configured');
  }
  return 'dev_only_non_prod_refresh_secret_32chars';
}
