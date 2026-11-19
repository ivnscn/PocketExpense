<script setup lang="ts">
import { computed } from 'vue';
import { Check, ChevronDown, ChevronUp } from 'lucide-vue-next';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { useFinanceStore } from '@/stores/finance';
import type {
  Category,
  CategoryType,
  CustomAccountType,
  CustomTransactionType,
} from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const props = defineProps<{
  tab: 'categories' | 'account_types' | 'transaction_types';
  categories: Category[];
  accountTypes: CustomAccountType[];
  transactionTypes: CustomTransactionType[];
  canReorder: boolean;
}>();

const emit = defineEmits<{
  (e: 'move', id: string, direction: -1 | 1): void;
  (e: 'edit', id: string): void;
}>();

const financeStore = useFinanceStore();
const {
  isItemSelected,
  isItemHighlighted,
  handleItemPointerDown,
  handleItemClick,
  handleItemContextMenu,
} = useMultiSelection();

function directionBadge(dir: CategoryType): { text: string; toneClass: string } {
  if (dir === 'income') return { text: 'Entrata', toneClass: 'bg-[#0D9488]/12 text-[#0D9488]' };
  if (dir === 'both') return { text: 'Entrambe', toneClass: 'bg-[#0284C7]/12 text-[#0284C7]' };
  return { text: 'Uscita', toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]' };
}

const rows = computed(() => {
  if (props.tab === 'categories') {
    return props.categories.map((c) => {
      const stats = financeStore.getCategoryUsageStats(c.id);
      const parentName = c.parent ? financeStore.categoryById.get(c.parent)?.name : undefined;
      const badges = [directionBadge(c.type)];
      if (parentName) {
        badges.push({ text: `Sotto: ${parentName}`, toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink-muted)]' });
      }
      return {
        id: c.id,
        name: c.name,
        icon: c.icon,
        color: c.color || '#0066FF',
        archived: Boolean(c.archived),
        badges,
        statsText: `${stats.transactionsCount} movimenti · ${stats.budgetsCount} budget`,
      };
    });
  }
  if (props.tab === 'account_types') {
    return props.accountTypes.map((t) => ({
      id: t.id,
      name: t.name,
      icon: t.icon,
      color: t.color || '#0066FF',
      archived: Boolean(t.archived),
      badges: [
        {
          text: t.include_in_net_worth ? 'Incluso nel patrimonio' : 'Escluso dal patrimonio',
          toneClass: t.include_in_net_worth ? 'bg-[#0D9488]/12 text-[#0D9488]' : 'bg-[#D97706]/12 text-[#D97706]',
        },
      ],
      statsText: `${financeStore.getAccountTypeUsageStats(t.id).accountsCount} conti collegati`,
    }));
  }
  return props.transactionTypes.map((t) => {
    const stats = financeStore.getTransactionTypeUsageStats(t.id);
    return {
      id: t.id,
      name: t.name,
      icon: t.icon,
      color: t.color || '#0066FF',
      archived: Boolean(t.archived),
      badges: [directionBadge(t.applies_to)],
      statsText: `${stats.transactionsCount} movimenti · ${stats.budgetsCount} budget`,
    };
  });
});

const orderedRowIds = computed(() => rows.value.map((r) => r.id));

const emptyLabel = computed(() => {
  if (props.tab === 'categories') return 'Nessuna categoria trovata';
  if (props.tab === 'account_types') return 'Nessun tipo di conto trovato';
  return 'Nessun tipo di spesa trovato';
});
</script>

<template>
  <section class="fintech-card rounded-3xl p-4 sm:p-6">
    <div v-if="rows.length === 0" class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] text-sm text-[var(--ink-muted)]">
      {{ emptyLabel }}
    </div>

    <div v-else class="divide-y divide-[var(--card-border)]">
      <div
        v-for="(row, idx) in rows"
        :key="row.id"
        role="button"
        tabindex="0"
        :aria-selected="isItemSelected(tab, row.id)"
        :data-selected="isItemSelected(tab, row.id) || undefined"
        class="select-none cursor-pointer w-[calc(100%+1rem)] -mx-2 px-2 py-3 rounded-2xl flex items-center justify-between gap-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066FF]"
        :class="[
          isItemHighlighted(tab, row.id)
            ? 'bg-[#0066FF]/[0.08] dark:bg-[#3B82F6]/[0.15] ring-[1.5px] ring-inset ring-[#0066FF]/60 dark:ring-[#3B82F6]/70 shadow-[0_2px_10px_rgba(0,102,255,0.08)]'
            : 'hover:bg-[var(--surface-subtle)]/55 active:scale-[0.995]',
          row.archived && !isItemHighlighted(tab, row.id) ? 'opacity-70' : '',
        ]"
        @pointerdown="handleItemPointerDown(tab, row.id, $event)"
        @click="handleItemClick(tab, row.id, $event, orderedRowIds, () => emit('edit', row.id))"
        @contextmenu="handleItemContextMenu(tab, row.id, $event)"
        @keydown.enter.self="emit('edit', row.id)"
        @keydown.space.self.prevent="emit('edit', row.id)"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="relative h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
            :style="{ backgroundColor: `${row.color}1A`, color: row.color }"
          >
            <component :is="resolveCategoryIcon(row.icon)" class="h-4.5 w-4.5" />
            <span
              v-if="isItemSelected(tab, row.id)"
              class="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white ring-2 ring-[var(--card-surface)] flex items-center justify-center shadow-xs"
            >
              <Check class="h-2.5 w-2.5 stroke-[3]" />
            </span>
          </div>

          <div class="min-w-0">
            <div class="flex items-center flex-wrap gap-1.5">
              <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">{{ row.name }}</span>
              <span
                v-if="row.archived"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
              >
                Archiviato
              </span>
              <span
                v-for="(badge, bIdx) in row.badges"
                :key="bIdx"
                class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                :class="badge.toneClass"
              >
                {{ badge.text }}
              </span>
            </div>
            <div class="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">{{ row.statsText }}</div>
          </div>
        </div>

        <div v-if="canReorder" class="flex items-center gap-1 shrink-0" @click.stop>
          <button
            type="button"
            aria-label="Sposta su"
            :disabled="idx === 0"
            class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
            @click="emit('move', row.id, -1)"
          >
            <ChevronUp class="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Sposta giù"
            :disabled="idx === rows.length - 1"
            class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
            @click="emit('move', row.id, 1)"
          >
            <ChevronDown class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
