<script setup lang="ts">
import { computed } from 'vue';
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
} from 'lucide-vue-next';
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
  (e: 'toggle-archive', id: string): void;
  (e: 'delete', id: string, name: string): void;
}>();

const financeStore = useFinanceStore();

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
        class="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
            :style="{ backgroundColor: `${row.color}1A`, color: row.color }"
          >
            <component :is="resolveCategoryIcon(row.icon)" class="h-4.5 w-4.5" />
          </div>

          <div class="min-w-0">
            <div class="flex items-center flex-wrap gap-1.5">
              <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">{{ row.name }}</span>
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

        <div class="flex items-center justify-end gap-1 shrink-0">
          <template v-if="canReorder">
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
          </template>

          <button
            type="button"
            aria-label="Modifica"
            class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[#0066FF]"
            @click="emit('edit', row.id)"
          >
            <Pencil class="h-4 w-4" />
          </button>

          <button
            type="button"
            :aria-label="row.archived ? 'Ripristina' : 'Archivia'"
            :title="row.archived ? 'Ripristina' : 'Archivia'"
            class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#D97706]"
            @click="emit('toggle-archive', row.id)"
          >
            <ArchiveRestore v-if="row.archived" class="h-4 w-4 text-[#0D9488]" />
            <Archive v-else class="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-label="Elimina"
            class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
            @click="emit('delete', row.id, row.name)"
          >
            <Trash2 class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
