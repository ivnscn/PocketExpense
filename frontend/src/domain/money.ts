import type { SupportedCurrency } from '@/types/models';
import { type ExprToken, tokenizeCurrencyExpression } from '@/domain/validation';

const eurFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
});

const integerFormatter = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 0,
});

export const DEFAULT_RATE_MICROS: Record<SupportedCurrency, number> = {
  EUR: 1_000_000,
  USD: 925_000,
  GBP: 1_180_000,
  CHF: 1_060_000,
};

function normalizeSafeCents(cents: number): number {
  const raw = Math.trunc(cents);
  return raw === 0 || Object.is(raw, -0) || Number.isNaN(raw) ? 0 : raw;
}

/**
 * Formats integer cents strictly at the presentation layer into an Italian EUR string.
 */
export function formatCentsToEUR(cents: number, showPlusSign = false): string {
  const safeCents = normalizeSafeCents(cents);
  const formatted = eurFormatter.format(safeCents / 100);
  return showPlusSign && safeCents > 0 ? `+${formatted}` : formatted;
}

/**
 * Formats hero balance into split Revolut-style parts (integer euros vs subdued cents).
 */
export function formatHeroBalance(cents: number): {
  sign: string;
  integerPart: string;
  decimalPart: string;
} {
  const safeCents = normalizeSafeCents(cents);
  const absCents = Math.abs(safeCents);
  return {
    sign: safeCents < 0 ? '-' : '',
    integerPart: integerFormatter.format(Math.floor(absCents / 100)),
    decimalPart: `,${String(absCents % 100).padStart(2, '0')} €`,
  };
}

/**
 * Formats integer cents into an editable decimal string (e.g. 30050 -> "300,50").
 */
export function formatCentsToInputString(cents: number): string {
  const safeCents = normalizeSafeCents(cents);
  const absCents = Math.abs(safeCents);
  return `${safeCents < 0 ? '-' : ''}${Math.floor(absCents / 100)},${String(absCents % 100).padStart(2, '0')}`;
}

/**
 * Parses a currency string or arithmetic expression directly into integer cents.
 */
export function parseCurrencyInputToCents(raw: string): number | null {
  const tokens = tokenizeCurrencyExpression(raw);
  if (!tokens) return null;

  let pos = 0;
  const peek = (): ExprToken | undefined => tokens[pos];
  const consume = (): ExprToken | undefined => {
    const t = tokens[pos];
    pos += 1;
    return t;
  };

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (true) {
      const next = peek();
      if (next?.kind === 'op' && (next.value === '+' || next.value === '-')) {
        consume();
        const right = parseTerm();
        if (right === null) return null;
        left = next.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (true) {
      const next = peek();
      if (next?.kind === 'op' && (next.value === '*' || next.value === '/')) {
        consume();
        const right = parseFactor();
        if (right === null) return null;
        if (next.value === '*') {
          left = Math.round((left * right) / 100);
        } else {
          if (right === 0) return null;
          left = Math.round((left * 100) / right);
        }
      } else {
        break;
      }
    }
    return left;
  }

  function parseFactor(): number | null {
    const next = peek();
    if (!next) return null;
    if (next.kind === 'op' && (next.value === '+' || next.value === '-')) {
      consume();
      const val = parseFactor();
      return val === null ? null : next.value === '-' ? -val : val;
    }
    if (next.kind === 'paren' && next.value === '(') {
      consume();
      const inner = parseExpr();
      const closing = consume();
      if (inner === null || closing?.kind !== 'paren' || closing.value !== ')') return null;
      return inner;
    }
    if (next.kind === 'num') {
      consume();
      return next.value;
    }
    return null;
  }

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !Number.isSafeInteger(result)) return null;
  return result;
}

export function formatForeignCents(cents: number, currency: string): string {
  const cur = (currency || 'EUR').toUpperCase();
  if (cur === 'EUR') return formatCentsToEUR(cents);

  const safeCents = normalizeSafeCents(cents);
  const sign = safeCents < 0 ? '-' : '';
  const absCents = Math.abs(safeCents);
  const num = `${integerFormatter.format(Math.floor(absCents / 100))},${String(absCents % 100).padStart(2, '0')}`;

  if (cur === 'USD') return `${sign}$${num} USD`;
  if (cur === 'GBP') return `${sign}£${num} GBP`;
  if (cur === 'CHF') return `${sign}${num} CHF`;
  return `${sign}${num} ${cur}`;
}

export function computeConvertedAmountCents(
  originalAmountCents: number,
  originalCurrency: string,
  targetCurrency: string,
  exchangeRateMicros?: number,
): number {
  const orig = Math.trunc(originalAmountCents || 0);
  if (orig < 1) return 0;

  if ((originalCurrency || 'EUR').toUpperCase() === (targetCurrency || 'EUR').toUpperCase()) {
    return orig;
  }

  const rateMicros =
    exchangeRateMicros && exchangeRateMicros > 0 ? Math.trunc(exchangeRateMicros) : 1_000_000;
  return Math.max(1, Math.round((orig * rateMicros) / 1_000_000));
}

export function parseExchangeRateToMicros(raw: string): number | null {
  const normalized = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) return null;

  const [intStr = '0', fracStr = ''] = normalized.split('.');
  const intVal = Number.parseInt(intStr, 10);
  let fracVal = Number.parseInt(fracStr.padEnd(6, '0').slice(0, 6), 10);

  if (fracStr.length > 6 && Number.parseInt(fracStr[6] ?? '0', 10) >= 5) {
    fracVal += 1;
  }

  const totalMicros = intVal * 1_000_000 + fracVal;
  return Number.isSafeInteger(totalMicros) && totalMicros >= 1 ? totalMicros : null;
}

export function formatMicrosToRateInput(micros: number): string {
  const safe = Math.max(1, Math.trunc(micros || 1_000_000));
  const intPart = Math.floor(safe / 1_000_000);
  const trimmedFrac = String(safe % 1_000_000).padStart(6, '0').replace(/0+$/, '');
  const displayFrac = trimmedFrac.length < 4 ? trimmedFrac.padEnd(4, '0') : trimmedFrac;
  return `${intPart},${displayFrac}`;
}
