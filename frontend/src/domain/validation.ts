import type { SupportedCurrency } from '@/types/models';

export type ExprToken =
  | { kind: 'num'; value: number }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' }
  | { kind: 'paren'; value: '(' | ')' };

/**
 * Parses a single formatted decimal token (Italian or US separators) into integer cents.
 */
export function parseSingleNumberToCents(token: string): number | null {
  let cleaned = token.replace(/[€\s]/g, '');
  if (!cleaned) return null;

  let intStr = '0';
  let fracStr = '00';
  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '');
      const [l, r] = cleaned.split(',');
      intStr = l || '0';
      fracStr = r || '00';
    } else {
      cleaned = cleaned.replace(/,/g, '');
      const [l, r] = cleaned.split('.');
      intStr = l || '0';
      fracStr = r || '00';
    }
  } else if (hasComma) {
    if ((cleaned.match(/,/g) ?? []).length > 1) {
      intStr = cleaned.replace(/,/g, '');
    } else {
      const [l, r] = cleaned.split(',');
      intStr = l || '0';
      fracStr = r || '00';
    }
  } else if (hasDot) {
    if ((cleaned.match(/\./g) ?? []).length > 1) {
      intStr = cleaned.replace(/\./g, '');
    } else {
      const [l = '0', r = ''] = cleaned.split('.');
      if (r.length === 3 && l !== '0') {
        intStr = `${l}${r}`;
        fracStr = '00';
      } else {
        intStr = l;
        fracStr = r || '00';
      }
    }
  } else {
    intStr = cleaned;
  }

  if (!/^\d+$/.test(intStr) || (fracStr !== '' && !/^\d+$/.test(fracStr))) {
    return null;
  }

  const euros = Number.parseInt(intStr, 10);
  let centsVal = Number.parseInt(fracStr.padEnd(2, '0').slice(0, 2), 10);
  if (fracStr.length > 2 && Number.parseInt(fracStr[2] ?? '0', 10) >= 5) {
    centsVal += 1;
  }

  const total = euros * 100 + centsVal;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Tokenizes an arithmetic currency expression (e.g. "12.50 + 4") into validated tokens.
 */
export function tokenizeCurrencyExpression(input: string): ExprToken[] | null {
  const s = input.replace(/€/g, '').trim();
  if (!s) return null;

  const tokens: ExprToken[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i] ?? '';
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ kind: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ kind: 'paren', value: ch });
      i += 1;
      continue;
    }
    if (/[\d.,]/.test(ch)) {
      let numStr = '';
      while (i < s.length && /[\d.,]/.test(s[i] ?? '')) {
        numStr += s[i] ?? '';
        i += 1;
      }
      const cents = parseSingleNumberToCents(numStr);
      if (cents === null) return null;
      tokens.push({ kind: 'num', value: cents });
      continue;
    }
    return null;
  }

  return tokens.length > 0 ? tokens : null;
}

export function parseStringArrayField(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item ?? '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => String(item ?? '').trim()).filter(Boolean);
        }
      } catch {
        // Fallback to comma split
      }
    }
    return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export function clampBillingDay(day: number): number {
  return Math.min(31, Math.max(1, Math.trunc(day || 1)));
}

export function normalizeSupportedCurrency(val?: string): SupportedCurrency {
  const upper = (val || 'EUR').toUpperCase();
  if (upper === 'USD' || upper === 'GBP' || upper === 'CHF') return upper;
  return 'EUR';
}

export function validatePositiveCents(cents: unknown): number {
  const safe = Math.trunc(Number(cents));
  if (!Number.isSafeInteger(safe) || safe < 1) {
    throw new Error('Importo non valido');
  }
  return safe;
}
