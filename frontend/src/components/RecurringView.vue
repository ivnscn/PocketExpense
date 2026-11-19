<script setup lang="ts">
import { computed, ref } from 'vue';
import { Plus, RefreshCw, Repeat } from 'lucide-vue-next';
import RecurringRuleRow from '@/components/recurring/RecurringRuleRow.vue';
import RecurringSummaryStrip from '@/components/recurring/RecurringSummaryStrip.vue';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { RecurringRule } from '@/types/models';

type FilterTab = 'all' | 'subscription' | 'direct_debit' | 'recurring_income' | 'paused';

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const { clearSelection } = useMultiSelection();

const activeFilter = ref<FilterTab>('all');
const isRunningDue = ref(false);
const runFeedback = ref<string | null>(null);

const FILTER_TABS: ReadonlyArray<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'Tutte' },
  { id: 'subscription', label: 'Abbonamenti' },
  { id: 'direct_debit', label: 'Domiciliazioni SDD' },
  { id: 'recurring_income', label: 'Entrate fisse' },
  { id: 'paused', label: 'In pausa' },
];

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
    default:
      return list;
  }
});

const orderedRuleIds = computed(() => filteredRules.value.map((r) => r.id));

async function handleRunDue(ruleId?: string): Promise<void> {
  if (isRunningDue.value) return;
  isRunningDue.value = true;
  runFeedback.value = null;
  try {
    const res = await financeStore.triggerRunDueRules(ruleId);
    runFeedback.value =
      res.createdTransactions > 0
        ? res.createdTransactions === 1
          ? '1 movimento ricorrente registrato'
          : `${res.createdTransactions} movimenti ricorrenti registrati`
        : 'Tutte le scadenze sono già aggiornate';
    setTimeout(() => { runFeedback.value = null; }, 3500);
  } finally {
    isRunningDue.value = false;
  }
}
</script>

<template>
  <div class="space-y-5">
    <RecurringSummaryStrip />

    <section class="fintech-card rounded-3xl p-4 sm:p-5 space-y-4">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          <button
            v-for="tab in FILTER_TABS"
            :key="tab.id"
            type="button"
            class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold shrink-0 transition-colors"
            :class="
              activeFilter === tab.id
                ? 'bg-[#0066FF] text-white'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            "
            @click="activeFilter = tab.id; clearSelection()"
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

      <p v-if="runFeedback" class="px-3.5 py-2 rounded-2xl bg-[#0D9488]/10 text-[#0D9488] text-xs font-semibold">
        {{ runFeedback }}
      </p>

      <div v-if="filteredRules.length === 0" class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] space-y-3">
        <div class="mx-auto h-11 w-11 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-center text-[#0066FF]">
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
          @click="
            uiStore.openRecurringModal(
              null,
              activeFilter === 'direct_debit'
                ? 'direct_debit'
                : activeFilter === 'recurring_income'
                  ? 'recurring_income'
                  : 'subscription',
            )
          "
        >
          <Plus class="h-4 w-4" />
          Aggiungi ricorrenza
        </button>
      </div>

      <div v-else class="divide-y divide-[var(--card-border)]">
        <RecurringRuleRow
          v-for="rule in filteredRules"
          :key="rule.id"
          :rule="rule"
          :ordered-ids="orderedRuleIds"
          @run-due="handleRunDue"
        />
      </div>
    </section>
  </div>
</template>
