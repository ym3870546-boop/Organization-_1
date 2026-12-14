/**
 * Exact 4-decimal fixed-point arithmetic (scaled by 10,000 using BigInt)
 * matching PostgreSQL NUMERIC(18,4). Never uses IEEE-754 floating-point math.
 */

const SCALE = 10_000n;
const MAX_SCALED = 999_999_999_999_999_9999n;
const DECIMAL_INPUT_RE = /^(-)?(\d+)(?:\.(\d{1,4}))?$/;

export class MonetaryPrecisionError extends Error {
  readonly code = 'INVALID_MONETARY_AMOUNT';
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'MonetaryPrecisionError';
  }
}

function assertBounds(scaled: bigint): bigint {
  if (scaled > MAX_SCALED || scaled < -MAX_SCALED) {
    throw new MonetaryPrecisionError('Monetary amount exceeds NUMERIC(18,4) bounds.');
  }
  return scaled;
}

export function parseDecimal4(value: string | number): bigint {
  if (typeof value !== 'string') {
    throw new MonetaryPrecisionError(
      'Monetary amounts must be exact decimal strings rather than IEEE-754 numbers.'
    );
  }

  const trimmed = value.trim();
  const match = DECIMAL_INPUT_RE.exec(trimmed);
  if (!match) {
    throw new MonetaryPrecisionError(
      `Invalid monetary decimal "${value}". Up to 4 decimal places are supported (NUMERIC(18,4)).`
    );
  }

  const sign = match[1] ? -1n : 1n;
  const wholePart = BigInt(match[2]);
  const fracRaw = (match[3] || '').padEnd(4, '0');
  const fracPart = BigInt(fracRaw);
  const rawScaled = sign * (wholePart * SCALE + fracPart);
  const scaled = rawScaled === 0n ? 0n : rawScaled;

  return assertBounds(scaled);
}

export function formatDecimal4(scaled: bigint): string {
  const normalized = scaled === 0n ? 0n : scaled;
  const isNegative = normalized < 0n;
  const absVal = isNegative ? -normalized : normalized;
  const whole = absVal / SCALE;
  const frac = (absVal % SCALE).toString().padStart(4, '0');
  return `${isNegative ? '-' : ''}${whole.toString()}.${frac}`;
}

export function addDecimal4(a: string | bigint, b: string | bigint): string {
  const left = typeof a === 'bigint' ? a : parseDecimal4(a);
  const right = typeof b === 'bigint' ? b : parseDecimal4(b);
  return formatDecimal4(assertBounds(left + right));
}

export function subDecimal4(a: string | bigint, b: string | bigint): string {
  const left = typeof a === 'bigint' ? a : parseDecimal4(a);
  const right = typeof b === 'bigint' ? b : parseDecimal4(b);
  return formatDecimal4(assertBounds(left - right));
}

export function sumDecimal4(values: ReadonlyArray<string | bigint>): string {
  let total = 0n;
  for (const val of values) {
    total += typeof val === 'bigint' ? val : parseDecimal4(val);
  }
  return formatDecimal4(assertBounds(total));
}

export function compareDecimal4(a: string | bigint, b: string | bigint): -1 | 0 | 1 {
  const left = typeof a === 'bigint' ? a : parseDecimal4(a);
  const right = typeof b === 'bigint' ? b : parseDecimal4(b);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function isEqualDecimal4(a: string | bigint, b: string | bigint): boolean {
  return compareDecimal4(a, b) === 0;
}

export function isPositiveDecimal4(a: string | bigint): boolean {
  const val = typeof a === 'bigint' ? a : parseDecimal4(a);
  return val > 0n;
}

export function isNonNegativeDecimal4(a: string | bigint): boolean {
  const val = typeof a === 'bigint' ? a : parseDecimal4(a);
  return val >= 0n;
}

export function absDecimal4(a: string | bigint): string {
  const val = typeof a === 'bigint' ? a : parseDecimal4(a);
  return formatDecimal4(val < 0n ? -val : val);
}

export function minDecimal4(a: string | bigint, b: string | bigint): string {
  const left = typeof a === 'bigint' ? a : parseDecimal4(a);
  const right = typeof b === 'bigint' ? b : parseDecimal4(b);
  return formatDecimal4(left <= right ? left : right);
}

export function maxDecimal4(a: string | bigint, b: string | bigint): string {
  const left = typeof a === 'bigint' ? a : parseDecimal4(a);
  const right = typeof b === 'bigint' ? b : parseDecimal4(b);
  return formatDecimal4(left >= right ? left : right);
}

/**
 * Pure-BigInt deterministic half-away-from-zero division returning a NUMERIC(18,4) scaled BigInt.
 */
export function divideAndRoundHalfUpScaled4(numerator: bigint, divisor: bigint): bigint {
  if (divisor === 0n) {
    throw new MonetaryPrecisionError('Division by zero in monetary calculation.');
  }
  const sign = (numerator < 0n) !== (divisor < 0n) ? -1n : 1n;
  const absNum = numerator < 0n ? -numerator : numerator;
  const absDiv = divisor < 0n ? -divisor : divisor;
  const quotient = absNum / absDiv;
  const remainder = absNum % absDiv;
  const rounded = remainder * 2n >= absDiv ? quotient + 1n : quotient;
  return assertBounds(rounded === 0n ? 0n : sign * rounded);
}

/**
 * Pure-BigInt percentage calculation (`amount * ratePct / 100`) rounded half-away-from-zero to 4 decimals.
 * Example: mulPercentDecimal4("100000.0000", "5") === "5000.0000".
 */
export function mulPercentDecimal4(amount: string | bigint, ratePct: string | bigint): string {
  const amtScaled = typeof amount === 'bigint' ? amount : parseDecimal4(amount);
  const pctScaled = typeof ratePct === 'bigint' ? ratePct : parseDecimal4(ratePct);
  // amtScaled is x * 10^4, pctScaled is r * 10^4 -> product is (x*r) * 10^8 -> divide by 100 * 10^4 = 1_000_000n to remain at 10^4 scale
  const resultScaled = divideAndRoundHalfUpScaled4(amtScaled * pctScaled, 1_000_000n);
  return formatDecimal4(resultScaled);
}
