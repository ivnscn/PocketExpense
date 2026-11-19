<script setup lang="ts">
import { computed } from 'vue';
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronUp,
  Layers,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-vue-next';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore, type BudgetProgressItem } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { resolveCategoryIcon } from '@/utils/icons';

const props = defineProps<{
  items: BudgetProgressItem[];
  canReorder: boolean;
}>();

const emit = defineEmits<{
  (e: 'move', id: string, direction: -1 | 1): void;
}>();

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  isItemSelected,
  isItemHighlighted,
  handleItemClick,
  handleItemContextMenu,
  requestDeleteConfirmation,
} = useMultiSelection();

const orderedBudgetIds = computed(() => props.items.map((item) => item.budget.id));
</script>

<template>
  <section class="fintech-card rounded-3xl p-4 sm:p-6">
    <div v-if="items.length === 0" class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] space-y-3">
      <div class="mx-auto h-11 w-11 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-center text-[#0066FF]">
        <Layers class="h-5 w-5" />
      </div>
      <p class="text-sm font-medium text-[var(--ink-secondary)]">
        Nessun budget configurato con questo filtro
      </p>
      <button
        type="button"
        class="tactile-btn h-10 px-4 rounded-full bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
        @click="uiStore.openBudgetModal(null)"
      >
        <Plus class="h-4 w-4" />
        Crea budget personalizzato
      </button>
    </div>

    <div v-else class="divide-y divide-[var(--card-border)]">
      <div
        v-for="(item, idx) in items"
        :key="item.budget.id"
        :aria-selected="isItemSelected('budgets', item.budget.id)"
        :data-selected="isItemSelected('budgets', item.budget.id) || undefined"
        class="select-none py-3.5 px-2 -mx-2 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all cursor-pointer"
        :class="
          isItemHighlighted('budgets', item.budget.id)
            ? 'bg-[#0066FF]/[0.08] dark:bg-[#3B82F6]/[0.15] ring-[1.5px] ring-inset ring-[#0066FF]/60 dark:ring-[#3B82F6]/70'
            : 'hover:bg-[var(--surface-subtle)]/50'
        "
        @click="
          handleItemClick(
            'budgets',
            item.budget.id,
            $event,
            orderedBudgetIds,
            () => uiStore.openBudgetModal(item.budget.id),
          )
        "
        @contextmenu="handleItemContextMenu('budgets', item.budget.id, $event)"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="relative h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
            :style="{ backgroundColor: `${item.displayColor}1A`, color: item.displayColor }"
          >
            <component :is="resolveCategoryIcon(item.displayIcon)" class="h-4.5 w-4.5" />
            <span
              v-if="isItemSelected('budgets', item.budget.id)"
              class="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white ring-2 ring-[var(--card-surface)] flex items-center justify-center shadow-xs"
            >
              <Check class="h-2.5 w-2.5 stroke-[3]" />
            </span>
          </div>

          <div class="min-w-0">
            <div class="flex items-center flex-wrap gap-1.5">
              <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">{{ item.displayName }}</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                {{ item.periodLabel }}
              </span>
              <span
                v-if="item.budget.archived"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
              >
                Archiviato
              </span>
              <span
                v-if="item.budget.scope_type === 'multi_category'"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0066FF]/10 text-[#0066FF] dark:text-[#3B82F6]"
              >
                {{ item.scopeBadgeLabel }}
              </span>
              <span
                v-else-if="item.budget.scope_type === 'expense_type'"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0284C7]/12 text-[#0284C7]"
              >
                {{ item.scopeBadgeLabel }}
              </span>
              <span
                v-if="item.budget.rollover_unused"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0D9488]/12 text-[#0D9488]"
              >
                Rollover attivo
              </span>
            </div>
            <div class="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
              Limite base: {{ formatCentsToEUR(item.baseLimitCents) }}
              <template v-if="item.rolloverCents > 0">
                · +{{ formatCentsToEUR(item.rolloverCents) }} rollover
              </template>
            </div>
          </div>
        </div>

        <div class="flex items-center justify-end gap-1 shrink-0" @click.stop>
          <template v-if="canReorder">
            <button
              type="button"
              aria-label="Sposta su"
              :disabled="idx === 0"
              class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
              @click="emit('move', item.budget.id, -1)"
            >
              <ChevronUp class="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Sposta giù"
              :disabled="idx === items.length - 1"
              class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
              @click="emit('move', item.budget.id, 1)"
            >
              <ChevronDown class="h-4 w-4" />
            </button>
          </template>

          <button
            type="button"
            :aria-label="item.budget.archived ? 'Ripristina budget' : 'Archivia budget'"
            class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[#0066FF]"
            @click="financeStore.toggleArchiveBudget(item.budget.id)"
          >
            <ArchiveRestore v-if="item.budget.archived" class="h-4 w-4" />
            <Archive v-else class="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label="Modifica budget"
            class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[#0066FF]"
            @click="uiStore.openBudgetModal(item.budget.id)"
          >
            <Pencil class="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label="Elimina budget"
            class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
            @click="requestDeleteConfirmation('budgets', [item.budget.id])"
          >
            <Trash2 class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
