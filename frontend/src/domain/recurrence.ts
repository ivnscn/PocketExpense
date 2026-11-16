import type { Budget, RecurringFrequency } from '@/types/models';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function extractYmd(raw: string): string {
  const s = String(raw || '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

export function todayUtcYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function dateToLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayLocalYmd(): string {
  return dateToLocalYmd(new Date());
}

export function toLocalDateKey(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  return Number.isNaN(d.getTime()) ? isoOrDate.slice(0, 10) : dateToLocalYmd(d);
}

export function daysInMonthUtc(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

export function advanceNextRunDateYmd(
  ymd: string,
  frequency: RecurringFrequency,
  billingDay: number,
): string {
  const [yStr, mStr, dStr] = ymd.split('-');
  const year = Number.parseInt(yStr ?? '2026', 10);
  const month = Number.parseInt(mStr ?? '1', 10);
  const day = Number.parseInt(dStr ?? '1', 10);

  if (frequency === 'weekly') {
    const dt = new Date(Date.UTC(year, month - 1, day + 7));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  const targetDay = billingDay >= 1 && billingDay <= 31 ? billingDay : day;
  if (frequency === 'monthly' || frequency === 'quarterly') {
    const totalMonths = year * 12 + (month - 1) + (frequency === 'quarterly' ? 3 : 1);
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    const clampedDay = Math.min(targetDay, daysInMonthUtc(nextYear, nextMonth));
    return `${nextYear}-${pad2(nextMonth)}-${pad2(clampedDay)}`;
  }

  const nextYear = year + 1;
  return `${nextYear}-${pad2(month)}-${pad2(Math.min(targetDay, daysInMonthUtc(nextYear, month)))}`;
}

export function normalizeMonthlyCents(amountCents: number, frequency: RecurringFrequency): number {
  switch (frequency) {
    case 'weekly':
      return Math.round((amountCents * 52) / 12);
    case 'monthly':
      return amountCents;
    case 'quarterly':
      return Math.round(amountCents / 3);
    case 'yearly':
      return Math.round(amountCents / 12);
  }
}

function parseYmdToUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
  return Date.UTC(y || 2026, (m || 1) - 1, d || 1);
}

function inclusiveDaysBetween(startYmd: string, endYmd: string): number {
  return Math.max(1, Math.round((parseYmdToUtcMs(endYmd) - parseYmdToUtcMs(startYmd)) / 86_400_000) + 1);
}

export function diffDaysFromToday(ymd: string): number | null {
  const clean = extractYmd(ymd);
  if (!clean) return null;
  return Math.round((parseYmdToUtcMs(clean) - parseYmdToUtcMs(todayLocalYmd())) / 86_400_000);
}

export function formatDayGroupLabel(dateKey: string): string {
  const now = new Date();
  const todayKey = dateToLocalYmd(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (dateKey === todayKey) return 'Oggi';
  if (dateKey === dateToLocalYmd(yesterday)) return 'Ieri';

  const [yStr, mStr, dStr] = dateKey.split('-');
  const year = Number.parseInt(yStr ?? '2026', 10);
  const d = new Date(year, Number.parseInt(mStr ?? '1', 10) - 1, Number.parseInt(dStr ?? '1', 10));
  const opts: Intl.DateTimeFormatOptions =
    year === now.getFullYear()
      ? { day: 'numeric', month: 'short' }
      : { day: 'numeric', month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat('it-IT', opts).format(d);
}

export function formatShortDateLabel(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
  return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(
    new Date(y || 2026, (m || 1) - 1, d || 1),
  );
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number.parseInt(yStr ?? '2026', 10), Number.parseInt(mStr ?? '1', 10) - 1, 1);
  const formatted = new Intl.DateTimeFormat(
    'it-IT',
    short ? { month: 'short' } : { month: 'long', year: 'numeric' },
  ).format(d);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function defaultMonthRange(): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  return {
    start: dateToLocalYmd(new Date(y, m, 1)),
    end: dateToLocalYmd(new Date(y, m + 1, 0)),
  };
}

export function getBudgetPeriodWindow(budget: Budget, now: Date) {
  const todayYmd = dateToLocalYmd(now);
  const year = now.getFullYear();
  const month0 = now.getMonth();

  switch (budget.period) {
    case 'weekly': {
      const dayOfWeek = (now.getDay() + 6) % 7;
      const start = new Date(year, month0, now.getDate() - dayOfWeek);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      return {
        startYmd: dateToLocalYmd(start),
        endYmd: dateToLocalYmd(end),
        prevStartYmd: dateToLocalYmd(new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7)),
        prevEndYmd: dateToLocalYmd(new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1)),
        remainingDays: Math.max(1, 7 - dayOfWeek),
        periodLabel: 'Settimanale',
      };
    }
    case 'quarterly': {
      const qStart = Math.floor(month0 / 3) * 3;
      const endYmd = dateToLocalYmd(new Date(year, qStart + 3, 0));
      return {
        startYmd: dateToLocalYmd(new Date(year, qStart, 1)),
        endYmd,
        prevStartYmd: dateToLocalYmd(new Date(year, qStart - 3, 1)),
        prevEndYmd: dateToLocalYmd(new Date(year, qStart, 0)),
        remainingDays: inclusiveDaysBetween(todayYmd, endYmd),
        periodLabel: 'Trimestrale',
      };
    }
    case 'yearly':
      return {
        startYmd: `${year}-01-01`,
        endYmd: `${year}-12-31`,
        prevStartYmd: `${year - 1}-01-01`,
        prevEndYmd: `${year - 1}-12-31`,
        remainingDays: inclusiveDaysBetween(todayYmd, `${year}-12-31`),
        periodLabel: 'Annuale',
      };
    case 'custom_range': {
      const def = defaultMonthRange();
      const startYmd = extractYmd(budget.start_date ?? '') || def.start;
      const rawEnd = extractYmd(budget.end_date ?? '') || def.end;
      const endYmd = rawEnd >= startYmd ? rawEnd : startYmd;
      const anchor = todayYmd > startYmd ? todayYmd : startYmd;
      return {
        startYmd,
        endYmd,
        prevStartYmd: '',
        prevEndYmd: '',
        remainingDays: anchor <= endYmd ? inclusiveDaysBetween(anchor, endYmd) : 1,
        periodLabel: `${formatShortDateLabel(startYmd)} – ${formatShortDateLabel(endYmd)}`,
      };
    }
    case 'monthly':
    default: {
      const end = new Date(year, month0 + 1, 0);
      return {
        startYmd: dateToLocalYmd(new Date(year, month0, 1)),
        endYmd: dateToLocalYmd(end),
        prevStartYmd: dateToLocalYmd(new Date(year, month0 - 1, 1)),
        prevEndYmd: dateToLocalYmd(new Date(year, month0, 0)),
        remainingDays: Math.max(1, end.getDate() - now.getDate() + 1),
        periodLabel: 'Mensile',
      };
    }
  }
}
