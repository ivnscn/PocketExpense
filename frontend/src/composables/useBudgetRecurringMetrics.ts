import { computed, type ComputedRef, type Ref } from 'vue';
import type { BudgetProgressItem } from '@/composables/useAnalyticsMetrics';
import { computeConvertedAmountCents } from '@/domain/money';
import {
  getBudgetPeriodWindow,
  normalizeMonthlyCents,
  toLocalDateKey,
} from '@/domain/recurrence';
import { doesTxMatchBudgetScope } from '@/domain/taxonomy';
import type {
  Account,
  Budget,
  BudgetScopeType,
  Category,
  CustomTransactionType,
  RecurringRule,
  Transaction,
} from '@/types/models';

export function useBudgetRecurringMetrics(deps: {
  activeBudgets: ComputedRef<Budget[]>;
  archivedBudgets: ComputedRef<Budget[]>;
  transactions: Ref<Transaction[]>;
  recurringRules: Ref<RecurringRule[]>;
  accountById: ComputedRef<Map<string, Account>>;
  categoryById: ComputedRef<Map<string, Category>>;
  transactionTypeById: ComputedRef<Map<string, CustomTransactionType>>;
}) {
  function getRuleAccountCents(rule: RecurringRule): number {
    const targetCurrency = deps.accountById.value.get(rule.account)?.currency || 'EUR';
    return computeConvertedAmountCents(
      rule.original_amount,
      rule.original_currency,
      targetCurrency,
      rule.exchange_rate_micros,
    );
  }

  const recurringSummary = computed(() => {
    const plus7 = new Date();
    plus7.setDate(plus7.getDate() + 7);
    const plus7Ymd = toLocalDateKey(plus7.toISOString());

    let monthlyFixedCommitmentCents = 0;
    let monthlyRecurringIncomeCents = 0;
    let upcoming7DaysCents = 0;
    let upcoming7DaysCount = 0;
    let activeSubscriptionsCount = 0;
    let activeDirectDebitsCount = 0;
    let activeIncomeRulesCount = 0;

    for (const rule of deps.recurringRules.value) {
      if (!rule.active) continue;
      const accountCents = getRuleAccountCents(rule);
      const monthlyCents = normalizeMonthlyCents(accountCents, rule.frequency);

      if (rule.type === 'expense') {
        monthlyFixedCommitmentCents += monthlyCents;
        const nextYmd = rule.next_run_date.slice(0, 10);
        if (nextYmd && nextYmd <= plus7Ymd) {
          upcoming7DaysCents += accountCents;
          upcoming7DaysCount += 1;
        }
      } else {
        monthlyRecurringIncomeCents += monthlyCents;
      }

      if (rule.kind === 'subscription') activeSubscriptionsCount += 1;
      else if (rule.kind === 'direct_debit' || rule.kind === 'installment') activeDirectDebitsCount += 1;
      else if (rule.kind === 'recurring_income') activeIncomeRulesCount += 1;
    }

    return {
      monthlyFixedCommitmentCents,
      monthlyRecurringIncomeCents,
      upcoming7DaysCents,
      upcoming7DaysCount,
      activeSubscriptionsCount,
      activeDirectDebitsCount,
      activeIncomeRulesCount,
    };
  });

  function buildBudgetProgressItem(budget: Budget, now: Date): BudgetProgressItem {
    const win = getBudgetPeriodWindow(budget, now);
    let spentCents = 0;
    let prevSpentCents = 0;

    for (const tx of deps.transactions.value) {
      if (!doesTxMatchBudgetScope(tx, budget)) continue;
      const txDay = toLocalDateKey(tx.date);
      const amt = Math.trunc(tx.amount);
      if (txDay >= win.startYmd && txDay <= win.endYmd) {
        spentCents += amt;
      } else if (
        budget.rollover_unused &&
        win.prevStartYmd &&
        win.prevEndYmd &&
        txDay >= win.prevStartYmd &&
        txDay <= win.prevEndYmd
      ) {
        prevSpentCents += amt;
      }
    }

    const baseLimitCents = Math.max(1, Math.trunc(budget.amount_limit));
    const budgetCreatedYmd = budget.created ? budget.created.slice(0, 10) : '';
    const hasPrevHistory =
      Boolean(win.prevStartYmd && win.prevEndYmd) &&
      (prevSpentCents > 0 || (Boolean(budgetCreatedYmd) && budgetCreatedYmd <= win.prevEndYmd));

    const rolloverCents =
      budget.rollover_unused && hasPrevHistory ? Math.max(0, baseLimitCents - prevSpentCents) : 0;
    const effectiveLimitCents = baseLimitCents + rolloverCents;
    const remainingCents = Math.max(0, effectiveLimitCents - spentCents);
    const dailyAllowanceCents = Math.floor(remainingCents / win.remainingDays);
    const percent = Math.round((spentCents * 100) / effectiveLimitCents);
    const thresholdState: BudgetProgressItem['thresholdState'] =
      percent > 95 ? 'danger' : percent >= 75 ? 'warning' : 'normal';

    const scope: BudgetScopeType = budget.scope_type || 'single_category';
    const primaryCategory = deps.categoryById.value.get(budget.category);
    const scopedCategories = (
      budget.category_ids?.length ? budget.category_ids : budget.category ? [budget.category] : []
    )
      .map((cid) => deps.categoryById.value.get(cid))
      .filter((c): c is Category => Boolean(c));
    const scopedExpenseType = budget.expense_type
      ? deps.transactionTypeById.value.get(budget.expense_type)
      : undefined;

    let displayName = budget.name?.trim() || '';
    let displayIcon = budget.icon || '';
    let displayColor = budget.color || '';
    let scopeBadgeLabel = '';

    if (scope === 'expense_type') {
      displayName ||= scopedExpenseType?.name || 'Tipo spesa';
      displayIcon ||= scopedExpenseType?.icon || 'tag';
      displayColor ||= scopedExpenseType?.color || '#0066FF';
      scopeBadgeLabel = `Tipo: ${scopedExpenseType?.name || 'Personalizzato'}`;
    } else if (scope === 'multi_category') {
      const names = scopedCategories.map((c) => c.name);
      displayName ||=
        names.length > 2
          ? `${names.slice(0, 2).join(' + ')} +${names.length - 2}`
          : names.join(' + ') || 'Multi-categoria';
      displayIcon ||= scopedCategories[0]?.icon || 'layers';
      displayColor ||= scopedCategories[0]?.color || '#0066FF';
      scopeBadgeLabel = `${scopedCategories.length} categorie`;
    } else {
      displayName ||= primaryCategory?.name || 'Categoria';
      displayIcon ||= primaryCategory?.icon || 'tag';
      displayColor ||= primaryCategory?.color || '#0066FF';
      scopeBadgeLabel = primaryCategory?.name || 'Categoria';
    }

    return {
      budget,
      category: primaryCategory ?? scopedCategories[0],
      categories: scopedCategories,
      expenseType: scopedExpenseType,
      displayName,
      displayIcon,
      displayColor,
      scopeBadgeLabel,
      periodLabel: win.periodLabel,
      baseLimitCents,
      rolloverCents,
      effectiveLimitCents,
      spentCents,
      remainingCents,
      dailyAllowanceCents,
      remainingDays: win.remainingDays,
      percent,
      thresholdState,
    };
  }

  const budgetProgressList = computed<BudgetProgressItem[]>(() => {
    const now = new Date();
    return deps.activeBudgets.value.map((budget) => buildBudgetProgressItem(budget, now));
  });

  const archivedBudgetProgressList = computed<BudgetProgressItem[]>(() => {
    const now = new Date();
    return deps.archivedBudgets.value.map((budget) => buildBudgetProgressItem(budget, now));
  });

  return {
    getRuleAccountCents,
    recurringSummary,
    budgetProgressList,
    archivedBudgetProgressList,
  };
}
