<script setup lang="ts">
import { computed, ref } from 'vue';
import { CalendarClock, Check, ChevronRight, Plus, Repeat } from 'lucide-vue-next';
import { useAnimatedCents } from '@/composables/useAnimatedCents';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { formatCentsToEUR } from '@/domain/money';
import { diffDaysFromToday, formatShortDateLabel } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { RecurringRule } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  isItemSelected,
  isItemHighlighted,
  handleItemPointerDown,
  handleItemClick,
  handleItemContextMenu,
} = useMultiSelection();

const confirmingRuleId = ref<string | null>(null);

const animatedUpcoming7DaysCents = useAnimatedCents(
  () => financeStore.recurringSummary.upcoming7DaysCents,
);
const animatedMonthlyCommitmentCents = useAnimatedCents(
  () => financeStore.recurringSummary.monthlyFixedCommitmentCents,
);

const upcomingRules = computed<RecurringRule[]>(() =>
  financeStore.recurringRules
    .filter((r) => r.active)
    .slice()
    .sort((a, b) => a.next_run_date.slice(0, 10).localeCompare(b.next_run_date.slice(0, 10)))
    .slice(0, 4),
);

const orderedUpcomingIds = computed(() => upcomingRules.value.map((r) => r.id));

function getCountdownInfo(rule: RecurringRule): {
  label: string;
  toneClass: string;
  isDue: boolean;
} {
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
      label: abs === 1 ? 'Scaduta ieri' : `Scaduta da ${abs}g`,
      toneClass: 'bg-[#E11D48]/12 text-[#E11D48]',
      isDue: true,
    };
  }
  if (diff === 0) {
    return { label: 'Oggi', toneClass: 'bg-[#D97706]/15 text-[#D97706]', isDue: true };
  }
  if (diff === 1) {
    return { label: 'Domani', toneClass: 'bg-[#D97706]/12 text-[#D97706]', isDue: false };
  }
  if (diff <= 7) {
    return {
      label: `Tra ${diff} giorni`,
      toneClass: 'bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6]',
      isDue: false,
    };
  }
  return {
    label: formatShortDateLabel(rule.next_run_date.slice(0, 10)),
    toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]',
    isDue: false,
  };
}

async function confirmDueRule(ruleId: string): Promise<void> {
  if (confirmingRuleId.value) return;
  confirmingRuleId.value = ruleId;
  try {
    await financeStore.triggerRunDueRules(ruleId);
  } finally {
    confirmingRuleId.value = null;
  }
}
</script>

<template>
  <section class="fintech-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
    <div class="flex items-center justify-between gap-3 mb-4">
      <div class="flex items-center gap-2 min-w-0">
        <h2 class="text-base font-semibold tracking-tight text-[var(--ink-primary)] truncate">
          Prossime scadenze
        </h2>
      </div>

      <button
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] inline-flex items-center gap-1 shrink-0"
        @click="uiStore.activeTab = 'recurring'"
      >
        <span>Tutte</span>
        <ChevronRight class="h-3.5 w-3.5" />
      </button>
    </div>

    <div class="grid grid-cols-2 gap-2.5 mb-4">
      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Prossimi 7 giorni
        </div>
        <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] mt-0.5">
          {{ formatCentsToEUR(animatedUpcoming7DaysCents) }}
        </div>
        <div class="tabular-nums text-[11px] text-[var(--ink-muted)] mt-0.5 flex items-center gap-1">
          <CalendarClock class="h-3 w-3 text-[#0066FF] dark:text-[#3B82F6]" />
          <span>
            {{
              financeStore.recurringSummary.upcoming7DaysCount === 0
                ? 'Nessun addebito'
                : financeStore.recurringSummary.upcoming7DaysCount === 1
                  ? '1 addebito'
                  : `${financeStore.recurringSummary.upcoming7DaysCount} addebiti`
            }}
          </span>
        </div>
      </div>

      <div class="rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)]">
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Impegno fisso/mese
        </div>
        <div class="tabular-nums text-sm font-bold text-[var(--ink-primary)] mt-0.5">
          {{ formatCentsToEUR(animatedMonthlyCommitmentCents) }}
        </div>
        <div class="tabular-nums text-[11px] text-[var(--ink-muted)] mt-0.5">
          {{ financeStore.recurringSummary.activeSubscriptionsCount + financeStore.recurringSummary.activeDirectDebitsCount }} regole attive
        </div>
      </div>
    </div>

    <div
      v-if="upcomingRules.length === 0"
      class="rounded-2xl p-5 text-center bg-[var(--surface-subtle)] space-y-2.5"
    >
      <div class="mx-auto h-9 w-9 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-center text-[#0066FF]">
        <Repeat class="h-4 w-4" />
      </div>
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        Nessuna ricorrenza attiva
      </p>
      <button
        type="button"
        class="tactile-btn h-9 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1"
        @click="uiStore.openRecurringModal(null, 'subscription')"
      >
        <Plus class="h-3.5 w-3.5" />
        Nuova ricorrenza
      </button>
    </div>

    <div v-else class="divide-y divide-[var(--card-border)]">
      <div
        v-for="rule in upcomingRules"
        :key="rule.id"
        role="button"
        tabindex="0"
        :aria-selected="isItemSelected('recurring', rule.id)"
        :data-selected="isItemSelected('recurring', rule.id) || undefined"
        class="select-none cursor-pointer w-[calc(100%+0.5rem)] -mx-1 px-1.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
        :class="
          isItemHighlighted('recurring', rule.id)
            ? 'bg-[#0066FF]/[0.08] dark:bg-[#3B82F6]/[0.15] ring-[1.5px] ring-inset ring-[#0066FF]/60 dark:ring-[#3B82F6]/70'
            : 'hover:bg-[var(--surface-subtle)]/55 active:scale-[0.99]'
        "
        @pointerdown="handleItemPointerDown('recurring', rule.id, $event)"
        @click="
          handleItemClick(
            'recurring',
            rule.id,
            $event,
            orderedUpcomingIds,
            () => uiStore.openRecurringModal(rule.id),
          )
        "
        @contextmenu="handleItemContextMenu('recurring', rule.id, $event)"
        @keydown.enter.self="uiStore.openRecurringModal(rule.id)"
        @keydown.space.self.prevent="uiStore.openRecurringModal(rule.id)"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span
            class="relative h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
            :style="{
              backgroundColor: `${financeStore.categoryById.get(rule.category)?.color || '#0066FF'}1A`,
              color: financeStore.categoryById.get(rule.category)?.color || '#0066FF',
            }"
          >
            <component
              :is="resolveCategoryIcon(financeStore.categoryById.get(rule.category)?.icon)"
              class="h-4 w-4"
            />
            <span
              v-if="isItemSelected('recurring', rule.id)"
              class="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white ring-2 ring-[var(--card-surface)] flex items-center justify-center shadow-xs"
            >
              <Check class="h-2 w-2 stroke-[3]" />
            </span>
          </span>

          <div class="min-w-0">
            <div class="text-sm font-medium text-[var(--ink-primary)] truncate">
              {{ rule.name }}
            </div>
            <div class="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] truncate">
              <span
                class="h-1.5 w-1.5 rounded-full shrink-0"
                :style="{ backgroundColor: financeStore.accountById.get(rule.account)?.color || '#0066FF' }"
              />
              <span class="truncate">{{ financeStore.accountById.get(rule.account)?.name ?? 'Conto' }}</span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            v-if="!rule.auto_post && getCountdownInfo(rule).isDue"
            type="button"
            :disabled="confirmingRuleId === rule.id"
            class="tactile-btn h-8 px-2.5 rounded-full bg-[#0066FF] text-white text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
            @click.stop="confirmDueRule(rule.id)"
          >
            <Check class="h-3 w-3" />
            <span>Conferma</span>
          </button>

          <div class="text-right tabular-nums">
            <div
              class="text-sm font-semibold"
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
            </div>
            <span
              class="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold mt-0.5"
              :class="getCountdownInfo(rule).toneClass"
            >
              {{ getCountdownInfo(rule).label }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
