<script setup lang="ts">
import { computed } from 'vue';
import { Check } from 'lucide-vue-next';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { formatCentsToEUR, formatForeignCents } from '@/domain/money';
import { diffDaysFromToday } from '@/domain/recurrence';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { RecurringKind, RecurringRule } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const props = defineProps<{
  rule: RecurringRule;
  orderedIds?: ReadonlyArray<string>;
}>();

const emit = defineEmits<{
  (e: 'run-due', ruleId: string): void;
}>();

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  isItemSelected,
  isItemHighlighted,
  handleItemPointerDown,
  handleItemClick,
  handleItemContextMenu,
} = useMultiSelection();

const isSelected = computed(() => isItemSelected('recurring', props.rule.id));
const isHighlighted = computed(() => isItemHighlighted('recurring', props.rule.id));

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

const cycleLabel = computed(() => {
  const r = props.rule;
  const ymd = r.next_run_date.slice(0, 10);
  const dayNum =
    r.billing_day >= 1 && r.billing_day <= 31 ? r.billing_day : Number.parseInt(ymd.split('-')[2] ?? '1', 10);

  if (r.frequency === 'weekly') {
    const dt = new Date(`${ymd}T12:00:00Z`);
    const weekday = Number.isNaN(dt.getTime()) ? '' : new Intl.DateTimeFormat('it-IT', { weekday: 'long' }).format(dt);
    return weekday ? `Ogni ${weekday}` : 'Ogni settimana';
  }
  if (r.frequency === 'monthly') return `Ogni ${dayNum} del mese`;
  if (r.frequency === 'quarterly') return `Ogni 3 mesi · giorno ${dayNum}`;
  const dt = new Date(`${ymd}T12:00:00Z`);
  const dayMonth = Number.isNaN(dt.getTime())
    ? `${dayNum}`
    : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(dt);
  return `Annuale · ${dayMonth}`;
});

const countdown = computed(() => {
  if (!props.rule.active) {
    return { label: 'In pausa', toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]', isDue: false };
  }
  const diff = diffDaysFromToday(props.rule.next_run_date);
  if (diff === null) {
    return { label: 'Pianificata', toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]', isDue: false };
  }
  if (diff < 0) {
    const abs = Math.abs(diff);
    return { label: abs === 1 ? 'Scaduta ieri' : `Scaduta da ${abs} gg`, toneClass: 'bg-[#E11D48]/12 text-[#E11D48]', isDue: true };
  }
  if (diff === 0) return { label: 'Oggi', toneClass: 'bg-[#D97706]/15 text-[#D97706]', isDue: true };
  if (diff === 1) return { label: 'Domani', toneClass: 'bg-[#D97706]/12 text-[#D97706]', isDue: false };
  if (diff <= 7) return { label: `Tra ${diff} giorni`, toneClass: 'bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6]', isDue: false };

  const dt = new Date(`${props.rule.next_run_date.slice(0, 10)}T12:00:00Z`);
  const formatted = Number.isNaN(dt.getTime())
    ? props.rule.next_run_date.slice(0, 10)
    : new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(dt);
  return { label: formatted, toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]', isDue: false };
});

const isForeign = computed(() => {
  const accCur = (financeStore.accountById.get(props.rule.account)?.currency || 'EUR').toUpperCase();
  return (props.rule.original_currency || 'EUR').toUpperCase() !== accCur;
});

const accountCents = computed(() => financeStore.getRuleAccountCents(props.rule));
const category = computed(() => financeStore.categoryById.get(props.rule.category));
const account = computed(() => financeStore.accountById.get(props.rule.account));
</script>

<template>
  <div
    role="button"
    tabindex="0"
    :aria-selected="isSelected"
    :data-selected="isSelected || undefined"
    class="select-none cursor-pointer w-[calc(100%+1rem)] -mx-2 px-2 py-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
    :class="[
      isHighlighted
        ? 'bg-[#0066FF]/[0.08] dark:bg-[#3B82F6]/[0.15] ring-[1.5px] ring-inset ring-[#0066FF]/60 dark:ring-[#3B82F6]/70 shadow-[0_2px_10px_rgba(0,102,255,0.08)]'
        : 'hover:bg-[var(--surface-subtle)]/55 active:scale-[0.995]',
      !rule.active && !isHighlighted ? 'opacity-65' : '',
    ]"
    @pointerdown="handleItemPointerDown('recurring', rule.id, $event)"
    @click="
      handleItemClick(
        'recurring',
        rule.id,
        $event,
        orderedIds ?? [rule.id],
        () => uiStore.openRecurringModal(rule.id),
      )
    "
    @contextmenu="handleItemContextMenu('recurring', rule.id, $event)"
    @keydown.enter.self="uiStore.openRecurringModal(rule.id)"
    @keydown.space.self.prevent="uiStore.openRecurringModal(rule.id)"
  >
    <div class="flex items-start sm:items-center gap-3.5 min-w-0">
      <div
        class="relative h-11 w-11 rounded-2xl flex items-center justify-center shrink-0"
        :style="{ backgroundColor: `${category?.color || '#0066FF'}1A`, color: category?.color || '#0066FF' }"
      >
        <component :is="resolveCategoryIcon(category?.icon)" class="h-5 w-5" />
        <span
          v-if="isSelected"
          class="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white ring-2 ring-[var(--card-surface)] flex items-center justify-center shadow-xs"
        >
          <Check class="h-2.5 w-2.5 stroke-[3]" />
        </span>
      </div>

      <div class="min-w-0 space-y-1">
        <div class="flex items-center flex-wrap gap-1.5">
          <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">{{ rule.name }}</span>
          <span
            v-if="financeStore.pendingOutboxIds.has(rule.id)"
            title="In attesa di sincronizzazione offline"
            class="h-1.5 w-1.5 rounded-full bg-[#D97706] shrink-0"
          />
          <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
            {{ kindLabel(rule.kind) }}
          </span>
          <span v-if="!rule.auto_post" class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#D97706]/12 text-[#D97706]">
            Conferma manuale
          </span>
        </div>

        <div class="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
          <span class="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
            <span class="h-2 w-2 rounded-full shrink-0" :style="{ backgroundColor: account?.color || '#0066FF' }" />
            {{ account?.name ?? 'Conto' }}
          </span>
          <span>·</span>
          <span class="tabular-nums">{{ cycleLabel }}</span>
          <template v-if="isForeign">
            <span>·</span>
            <span class="tabular-nums px-2 py-0.5 rounded-full bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6] font-semibold text-[11px]">
              {{ formatForeignCents(rule.original_amount, rule.original_currency) }} → ~{{ formatCentsToEUR(accountCents) }}
            </span>
          </template>
        </div>
      </div>
    </div>

    <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-14 sm:pl-0">
      <button
        v-if="!rule.auto_post && rule.active && countdown.isDue"
        type="button"
        class="tactile-btn h-9 px-3 rounded-full bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1"
        @click.stop="emit('run-due', rule.id)"
      >
        <Check class="h-3.5 w-3.5" />
        <span>Conferma</span>
      </button>

      <div class="flex flex-col sm:items-end gap-1">
        <span
          class="tabular-nums text-sm sm:text-base font-bold"
          :class="rule.type === 'income' ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
        >
          {{ formatCentsToEUR(rule.type === 'expense' ? -accountCents : accountCents, rule.type === 'income') }}
        </span>
        <span class="tabular-nums px-2 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center w-fit" :class="countdown.toneClass">
          {{ countdown.label }}
        </span>
      </div>
    </div>
  </div>
</template>
