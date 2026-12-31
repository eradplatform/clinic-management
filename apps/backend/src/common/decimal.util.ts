import { Prisma } from '@prisma/client';

export type DecimalLike = Prisma.Decimal | string | number | null | undefined;

/**
 * Exact decimal arithmetic helpers backed by Prisma.Decimal (Decimal.js).
 * Never uses native IEEE-754 floating-point math for money or quantities.
 */
export function dec(value: DecimalLike): Prisma.Decimal {
  if (value instanceof Prisma.Decimal) return value;
  if (value === null || value === undefined || value === '') return new Prisma.Decimal(0);
  return new Prisma.Decimal(value);
}

export function addDec(a: DecimalLike, b: DecimalLike): Prisma.Decimal {
  return dec(a).plus(dec(b));
}

export function subDec(a: DecimalLike, b: DecimalLike): Prisma.Decimal {
  return dec(a).minus(dec(b));
}

export function mulDec(a: DecimalLike, b: DecimalLike): Prisma.Decimal {
  return dec(a).times(dec(b));
}

export function divDec(a: DecimalLike, b: DecimalLike): Prisma.Decimal {
  const divisor = dec(b);
  if (divisor.isZero()) return new Prisma.Decimal(0);
  return dec(a).dividedBy(divisor);
}

export function roundMoney(value: DecimalLike, scale = 4): Prisma.Decimal {
  return dec(value).toDecimalPlaces(scale, Prisma.Decimal.ROUND_HALF_UP);
}

export function toMoneyString(value: DecimalLike, scale = 2): string {
  return dec(value).toFixed(scale);
}

export function maxZero(value: DecimalLike): Prisma.Decimal {
  const d = dec(value);
  return d.isNegative() ? new Prisma.Decimal(0) : d;
}
