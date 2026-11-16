const eurFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
});

const integerFormatter = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 0,
});

/**
 * Formats integer cents strictly at the presentation layer into an Italian EUR string.
 * Example: 1250 -> "12,50 €", -0 / 0 -> "0,00 €"
 */
export function formatCentsToEUR(cents: number, showPlusSign = false): string {
  const raw = Math.trunc(cents);
  const safeCents = raw === 0 || Object.is(raw, -0) || Number.isNaN(raw) ? 0 : raw;
  const formatted = eurFormatter.format(safeCents / 100);
  if (showPlusSign && safeCents > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

/**
 * Formats hero balance into split Revolut-style parts (integer euros vs subdued cents)
 * using pure integer division/modulo.
 */
export function formatHeroBalance(cents: number): {
  sign: string;
  integerPart: string;
  decimalPart: string;
} {
  const raw = Math.trunc(cents);
  const safeCents = raw === 0 || Object.is(raw, -0) || Number.isNaN(raw) ? 0 : raw;
  const absCents = Math.abs(safeCents);
  const euros = Math.floor(absCents / 100);
  const remCents = absCents % 100;

  return {
    sign: safeCents < 0 ? '-' : '',
    integerPart: integerFormatter.format(euros),
    decimalPart: `,${String(remCents).padStart(2, '0')} €`,
  };
}

/**
 * Formats integer cents into an editable decimal string (e.g. 30050 -> "300,50")
 * using pure integer division/modulo.
 */
export function formatCentsToInputString(cents: number): string {
  const raw = Math.trunc(cents);
  const safeCents = raw === 0 || Object.is(raw, -0) || Number.isNaN(raw) ? 0 : raw;
  const sign = safeCents < 0 ? '-' : '';
  const absCents = Math.abs(safeCents);
  const euros = Math.floor(absCents / 100);
  const remCents = absCents % 100;
  return `${sign}${euros},${String(remCents).padStart(2, '0')}`;
}

function parseSingleNumberToCents(token: string): number | null {
  let cleaned = token.replace(/[€\s]/g, '');
  if (!cleaned) return null;

  let intStr = '0';
  let fracStr = '00';

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Italian style: 1.250,50
      cleaned = cleaned.replace(/\./g, '');
      const parts = cleaned.split(',');
      intStr = parts[0] || '0';
      fracStr = parts[1] || '00';
    } else {
      // US style: 1,250.50
      cleaned = cleaned.replace(/,/g, '');
      const parts = cleaned.split('.');
      intStr = parts[0] || '0';
      fracStr = parts[1] || '00';
    }
  } else if (hasComma) {
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    if (commaCount > 1) {
      intStr = cleaned.replace(/,/g, '');
    } else {
      const parts = cleaned.split(',');
      intStr = parts[0] || '0';
      fracStr = parts[1] || '00';
    }
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount > 1) {
      intStr = cleaned.replace(/\./g, '');
    } else {
      const parts = cleaned.split('.');
      const left = parts[0] || '0';
      const right = parts[1] || '';
      if (right.length === 3 && left !== '0') {
        // Italian thousands separator e.g. 1.250
        intStr = `${left}${right}`;
        fracStr = '00';
      } else {
        intStr = left;
        fracStr = right || '00';
      }
    }
  } else {
    intStr = cleaned;
  }

  if (!/^\d+$/.test(intStr) || (fracStr !== '' && !/^\d+$/.test(fracStr))) {
    return null;
  }

  const euros = Number.parseInt(intStr, 10);
  const paddedFrac = fracStr.padEnd(2, '0');
  const twoDigits = paddedFrac.slice(0, 2);
  let centsVal = Number.parseInt(twoDigits, 10);

  // Round half-up if user provided 3+ fractional digits
  if (fracStr.length > 2) {
    const thirdDigit = Number.parseInt(fracStr[2] ?? '0', 10);
    if (thirdDigit >= 5) {
      centsVal += 1;
    }
  }

  const total = euros * 100 + centsVal;
  return Number.isSafeInteger(total) ? total : null;
}

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'op'; value: '+' | '-' | '*' | '/' }
  | { kind: 'paren'; value: '(' | ')' };

function tokenizeExpression(input: string): Token[] | null {
  const s = input.replace(/€/g, '').trim();
  if (!s) return null;

  const tokens: Token[] = [];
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

/**
 * Parses a currency string or arithmetic expression (e.g. "12.50 + 4", "20 - 3,50")
 * directly into integer cents with zero floating-point arithmetic.
 */
export function parseCurrencyInputToCents(raw: string): number | null {
  const tokens = tokenizeExpression(raw);
  if (!tokens) return null;

  let pos = 0;

  function peek(): Token | undefined {
    return tokens?.[pos];
  }

  function consume(): Token | undefined {
    const t = tokens?.[pos];
    pos += 1;
    return t;
  }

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
          // Both operands are scaled by 100 (cents); scale back down by 100 using integer math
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
      if (val === null) return null;
      return next.value === '-' ? -val : val;
    }

    if (next.kind === 'paren' && next.value === '(') {
      consume();
      const inner = parseExpr();
      if (inner === null) return null;
      const closing = consume();
      if (closing?.kind !== 'paren' || closing.value !== ')') return null;
      return inner;
    }

    if (next.kind === 'num') {
      consume();
      return next.value;
    }

    return null;
  }

  const result = parseExpr();
  if (result === null || pos !== tokens.length || !Number.isSafeInteger(result)) {
    return null;
  }
  return result;
}
