<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CalendarClock,
  Check,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Trash2,
} from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { RecurringKind, RecurringRule } from '@/types/models';
import { formatCentsToEUR, formatForeignCents } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

type FilterTab = 'all' | 'subscription' | 'direct_debit' | 'recurring_income' | 'paused';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const activeFilter = ref<FilterTab>('all');
const isRunningDue = ref(false);
const runFeedback = ref<string | null>(null);

function todayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const filteredRules = computed<RecurringRule[]>(() => {
  const list = financeStore.recurringRules;
  switch (activeFilter.value) {
    case 'subscription':
      return list.filter((r) => r.active && r.kind === 'subscription');
    case 'direct_debit':
      return list.filter((r) => r.active && (r.kind === 'direct_debit' || r.kind === 'installment'));
    case 'recurring_income':
      return list.filter((r) => r.active && r.kind === 'recurring_income');
    case 'paused':
      return list.filter((r) => !r.active);
    case 'all':
    default:
      return list;
  }
});

function kindLabel(kind: RecurringKind): string {
  switch (kind) {
    case 'subscription':
      return 'Abbonamento';
    case 'direct_debit':
      return 'Domiciliazione SDD';
    case 'recurring_income':
      return 'Entrata fissa';
    case 'installment':
      return 'Rata';
  }
}

function billingCycleLabel(rule: RecurringRule): string {
  const ymd = rule.next_run_date.slice(0, 10);
  const parts = ymd.split('-');
  const dayNum =
    rule.billing_day >= 1 && rule.billing_day <= 31
      ? rule.billing_day
      : Number.parseInt(parts[2] ?? '1', 10);

  switch (rule.frequency) {
    case 'weekly': {
      const dt = new Date(`${ymd}T12:00:00Z`);
      const weekday = Number.isNaN(dt.getTime())
        ? ''
        : new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(dt);
      return weekday ? `Ogni ${weekday}` : 'Ogni settimana';
    }
    case 'monthly':
      return `Ogni ${dayNum} del mese`;
    case 'quarterly':
      return `Ogni 3 mesi · giorno ${dayNum}`;
    case 'yearly': {
      const dt = new Date(`${ymd}T12:00:00Z`);
      const dayMonth = Number.isNaN(dt.getTime())
        ? `${dayNum}`
        : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(dt);
      return `Annuale · ${dayMonth}`;
    }
  }
}

function diffDaysFromToday(ymd: string): number | null {
  const clean = ymd.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const today = todayLocalYmd();
  const [ty, tm, td] = today.split('-').map((n) => Number.parseInt(n, 10));
  const [ry, rm, rd] = clean.split('-').map((n) => Number.parseInt(n, 10));
  const todayUtc = Date.UTC(ty ?? 2026, (tm ?? 1) - 1, td ?? 1);
  const targetUtc = Date.UTC(ry ?? 2026, (rm ?? 1) - 1, rd ?? 1);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

function countdownMeta(rule: RecurringRule): {
  label: string;
  toneClass: string;
  isDue: boolean;
} {
  if (!rule.active) {
    return {
      label: 'In pausa',
      toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]',
      isDue: false,
    };
  }

  const diff = diffDaysFromToday(rule.next_run_date);
  if (diff === null) {
    return {
      label: 'Pianificata',
      toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]',
      isDue: false,
    };
  }

  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label: abs === 1 ? 'Scaduta ieri' : `Scaduta da ${abs} gg`,
      toneClass: 'bg-[#E11D48]/12 text-[#E11D48]',
      isDue: true,
    };
  }
  if (diff === 0) {
    return {
      label: 'Oggi',
      toneClass: 'bg-[#D97706]/15 text-[#D97706]',
      isDue: true,
    };
  }
  if (diff === 1) {
    return {
      label: 'Domani',
      toneClass: 'bg-[#D97706]/12 text-[#D97706]',
      isDue: false,
    };
  }
  if (diff <= 7) {
    return {
      label: `Tra ${diff} giorni`,
      toneClass: 'bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6]',
      isDue: false,
    };
  }

  const dt = new Date(`${rule.next_run_date.slice(0, 10)}T12:00:00Z`);
  const formatted = Number.isNaN(dt.getTime())
    ? rule.next_run_date.slice(0, 10)
    : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(dt);

  return {
    label: formatted,
    toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]',
    isDue: false,
  };
}

function isForeignCurrencyRule(rule: RecurringRule): boolean {
  const accCur = (financeStore.accountById.get(rule.account)?.currency || 'EUR').toUpperCase();
  return (rule.original_currency || 'EUR').toUpperCase() !== accCur;
}

async function handleRunDue(ruleId?: string): Promise<void> {
  if (isRunningDue.value) return;
  isRunningDue.value = true;
  runFeedback.value = null;
  try {
    const res = await financeStore.triggerRunDueRules(ruleId);
    if (res.createdTransactions > 0) {
      runFeedback.value =
        res.createdTransactions === 1
          ? '1 movimento ricorrente registrato'
          : `${res.createdTransactions} movimenti ricorrenti registrati`;
    } else {
      runFeedback.value = 'Tutte le scadenze sono già aggiornate';
    }
    setTimeout(() => {
      runFeedback.value = null;
    }, 3500);
  } finally {
    isRunningDue.value = false;
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Top Summary Strip (3 Revolut-style Bento Cards) -->
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <section class="fintech-card rounded-3xl p-5 flex flex-col justify-between gap-2">
        <span class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Impegno fisso mensile
        </span>
        <div class="tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
          {{ formatCentsToEUR(financeStore.recurringSummary.monthlyFixedCommitmentCents) }}
        </div>
        <div class="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <span>Normalizzato su base mensile</span>
          <span
            v-if="financeStore.recurringSummary.monthlyRecurringIncomeCents > 0"
            class="tabular-nums font-semibold text-[#0D9488]"
          >
            {{ formatCentsToEUR(financeStore.recurringSummary.monthlyRecurringIncomeCents, true) }}
          </span>
        </div>
      </section>

      <section class="fintech-card rounded-3xl p-5 flex flex-col justify-between gap-2">
        <span class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Prossimi 7 giorni
        </span>
        <div class="tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
          {{ formatCentsToEUR(financeStore.recurringSummary.upcoming7DaysCents) }}
        </div>
        <div class="flex items-center gap-1.5 text-xs">
          <CalendarClock class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
          <span class="tabular-nums font-medium text-[var(--ink-secondary)]">
            {{
              financeStore.recurringSummary.upcoming7DaysCount === 0
                ? 'Nessun addebito imminente'
                : financeStore.recurringSummary.upcoming7DaysCount === 1
                  ? '1 addebito in arrivo'
                  : `${financeStore.recurringSummary.upcoming7DaysCount} addebiti in arrivo`
            }}
          </span>
        </div>
      </section>

      <section class="fintech-card rounded-3xl p-5 flex flex-col justify-between gap-2">
        <span class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Ricorrenze attive
        </span>
        <div class="flex items-baseline gap-4">
          <div>
            <div class="tabular-nums text-2xl font-bold text-[var(--ink-primary)]">
              {{ financeStore.recurringSummary.activeSubscriptionsCount }}
            </div>
            <div class="text-[11px] font-medium text-[var(--ink-muted)]">Abbonamenti</div>
          </div>
          <div class="h-8 w-px bg-[var(--card-border)]" />
          <div>
            <div class="tabular-nums text-2xl font-bold text-[var(--ink-primary)]">
              {{ financeStore.recurringSummary.activeDirectDebitsCount }}
            </div>
            <div class="text-[11px] font-medium text-[var(--ink-muted)]">Domiciliazioni</div>
          </div>
          <template v-if="financeStore.recurringSummary.activeIncomeRulesCount > 0">
            <div class="h-8 w-px bg-[var(--card-border)]" />
            <div>
              <div class="tabular-nums text-2xl font-bold text-[#0D9488]">
                {{ financeStore.recurringSummary.activeIncomeRulesCount }}
              </div>
              <div class="text-[11px] font-medium text-[var(--ink-muted)]">Entrate</div>
            </div>
          </template>
        </div>
        <div class="text-xs text-[var(--ink-muted)]">
          Esecuzione automatica giornaliera + sync offline
        </div>
      </section>
    </div>

    <!-- Filter & Action Toolbar -->
    <section class="fintech-card rounded-3xl p-4 sm:p-5 space-y-4">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          <button
            v-for="tab in [
              { id: 'all', label: 'Tutte' },
              { id: 'subscription', label: 'Abbonamenti' },
              { id: 'direct_debit', label: 'Domiciliazioni SDD' },
              { id: 'recurring_income', label: 'Entrate fisse' },
              { id: 'paused', label: 'In pausa' },
            ] as const"
            :key="tab.id"
            type="button"
            class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold shrink-0 transition-colors"
            :class="
              activeFilter === tab.id
                ? 'bg-[#0066FF] text-white'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            "
            @click="activeFilter = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            :disabled="isRunningDue"
            class="tactile-btn h-10 px-3.5 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5 disabled:opacity-50"
            @click="handleRunDue()"
          >
            <RefreshCw class="h-3.5 w-3.5" :class="isRunningDue ? 'animate-spin text-[#0066FF]' : ''" />
            <span>Verifica scadenze</span>
          </button>
          <button
            type="button"
            class="tactile-btn h-10 px-4 rounded-full bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            @click="uiStore.openRecurringModal(null, 'subscription')"
          >
            <Plus class="h-4 w-4" />
            <span>Nuova ricorrenza</span>
          </button>
        </div>
      </div>

      <p
        v-if="runFeedback"
        class="px-3.5 py-2 rounded-2xl bg-[#0D9488]/10 text-[#0D9488] text-xs font-semibold"
      >
        {{ runFeedback }}
      </p>

      <!-- Empty State -->
      <div
        v-if="filteredRules.length === 0"
        class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] space-y-3"
      >
        <div
          class="mx-auto h-11 w-11 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-center text-[#0066FF]"
        >
          <Repeat class="h-5 w-5" />
        </div>
        <p class="text-sm font-medium text-[var(--ink-secondary)]">
          {{
            activeFilter === 'all'
              ? 'Nessun abbonamento o domiciliazione configurata'
              : 'Nessuna ricorrenza in questa vista'
          }}
        </p>
        <button
          type="button"
          class="tactile-btn h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          @click="uiStore.openRecurringModal(null, activeFilter === 'direct_debit' ? 'direct_debit' : activeFilter === 'recurring_income' ? 'recurring_income' : 'subscription')"
        >
          <Plus class="h-4 w-4" />
          Aggiungi ricorrenza
        </button>
      </div>

      <!-- Recurring Rules List -->
      <div v-else class="divide-y divide-[var(--card-border)]">
        <div
          v-for="rule in filteredRules"
          :key="rule.id"
          class="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          :class="{ 'opacity-60': !rule.active }"
        >
          <div class="flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              class="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${financeStore.categoryById.get(rule.category)?.color || '#0066FF'}1A`,
                color: financeStore.categoryById.get(rule.category)?.color || '#0066FF',
              }"
            >
              <component
                :is="resolveCategoryIcon(financeStore.categoryById.get(rule.category)?.icon)"
                class="h-5 w-5"
              />
            </div>

            <div class="min-w-0 space-y-1">
              <div class="flex items-center flex-wrap gap-1.5">
                <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                  {{ rule.name }}
                </span>
                <span
                  v-if="financeStore.pendingOutboxIds.has(rule.id)"
                  title="In attesa di sincronizzazione offline"
                  class="h-1.5 w-1.5 rounded-full bg-[#D97706] shrink-0"
                />
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--ink-secondary)]"
                >
                  {{ kindLabel(rule.kind) }}
                </span>
                <span
                  v-if="!rule.auto_post"
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#D97706]/12 text-[#D97706]"
                >
                  Conferma manuale
                </span>
              </div>

              <div class="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                <span class="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                  <span
                    class="h-2 w-2 rounded-full shrink-0"
                    :style="{
                      backgroundColor: financeStore.accountById.get(rule.account)?.color || '#0066FF',
                    }"
                  />
                  {{ financeStore.accountById.get(rule.account)?.name ?? 'Conto' }}
                </span>
                <span>·</span>
                <span class="tabular-nums">{{ billingCycleLabel(rule) }}</span>
                <template v-if="isForeignCurrencyRule(rule)">
                  <span>·</span>
                  <span
                    class="tabular-nums px-2 py-0.5 rounded-full bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6] font-semibold text-[11px]"
                  >
                    {{ formatForeignCents(rule.original_amount, rule.original_currency) }} → ~{{
                      formatCentsToEUR(financeStore.getRuleAccountCents(rule))
                    }}
                  </span>
                </template>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-14 sm:pl-0">
            <div class="flex flex-col sm:items-end gap-1">
              <span
                class="tabular-nums text-sm sm:text-base font-bold"
                :class="rule.type === 'income' ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
              >
                {{
                  formatCentsToEUR(
                    rule.type === 'expense'
                      ? -financeStore.getRuleAccountCents(rule)
                      : financeStore.getRuleAccountCents(rule),
                    rule.type === 'income',
                  )
                }}
              </span>
              <span
                class="tabular-nums px-2 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center w-fit"
                :class="countdownMeta(rule).toneClass"
              >
                {{ countdownMeta(rule).label }}
              </span>
            </div>

            <div class="flex items-center gap-1.5">
              <button
                v-if="!rule.auto_post && rule.active && countdownMeta(rule).isDue"
                type="button"
                class="tactile-btn h-9 px-3 rounded-full bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1"
                @click="handleRunDue(rule.id)"
              >
                <Check class="h-3.5 w-3.5" />
                <span>Conferma</span>
              </button>

              <button
                type="button"
                :aria-label="rule.active ? 'Metti in pausa' : 'Riattiva'"
                :title="rule.active ? 'Metti in pausa' : 'Riattiva'"
                class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                @click="financeStore.toggleRecurringRuleActive(rule.id)"
              >
                <Pause v-if="rule.active" class="h-4 w-4" />
                <Play v-else class="h-4 w-4 text-[#0D9488]" />
              </button>

              <button
                type="button"
                aria-label="Modifica ricorrenza"
                class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                @click="uiStore.openRecurringModal(rule.id)"
              >
                <Pencil class="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label="Elimina ricorrenza"
                class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
                @click="financeStore.deleteRecurringRule(rule.id)"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
