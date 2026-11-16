<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Search, X } from 'lucide-vue-next';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { formatCentsToEUR } from '@/utils/currency';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const query = ref('');
const searchInputRef = ref<HTMLInputElement | null>(null);

watch(
  () => uiStore.isCommandPaletteOpen,
  async (open) => {
    if (open) {
      query.value = '';
      await nextTick();
      searchInputRef.value?.focus();
    }
  },
);

const matchingTransactions = computed(() => {
  const q = query.value.trim().toLowerCase();
  const list = financeStore.transactions;
  if (!q) return list.slice(0, 6);

  return list
    .filter((tx) => {
      const cat = financeStore.categoryById.get(tx.category)?.name.toLowerCase() ?? '';
      const acc = financeStore.accountById.get(tx.account)?.name.toLowerCase() ?? '';
      const note = tx.note.toLowerCase();
      return note.includes(q) || cat.includes(q) || acc.includes(q);
    })
    .slice(0, 8);
});

function triggerNewTx(type: 'expense' | 'income' | 'transfer'): void {
  uiStore.isCommandPaletteOpen = false;
  uiStore.openQuickTransaction(type);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="uiStore.isCommandPaletteOpen"
      class="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/45 backdrop-blur-xs"
      @click.self="uiStore.isCommandPaletteOpen = false"
    >
      <div class="w-full max-w-[520px] liquid-glass rounded-2xl overflow-hidden shadow-2xl">
        <div class="flex items-center gap-3 px-4 h-13 border-b border-[var(--card-border)]">
          <Search class="h-4 w-4 text-[var(--ink-muted)] shrink-0" />
          <input
            ref="searchInputRef"
            v-model="query"
            type="text"
            placeholder="Cerca transazioni, categorie o conti..."
            class="flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <button
            type="button"
            class="h-7 w-7 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="uiStore.isCommandPaletteOpen = false"
          >
            <X class="h-4 w-4" />
          </button>
        </div>

        <div class="p-3 space-y-3 max-h-[60dvh] overflow-y-auto">
          <div>
            <div class="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Azioni rapide
            </div>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                class="tactile-btn h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                @click="triggerNewTx('expense')"
              >
                <ArrowUpRight class="h-3.5 w-3.5 text-[#0066FF]" />
                + Spesa
              </button>
              <button
                type="button"
                class="tactile-btn h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                @click="triggerNewTx('income')"
              >
                <ArrowDownLeft class="h-3.5 w-3.5 text-[#0D9488]" />
                + Entrata
              </button>
              <button
                type="button"
                class="tactile-btn h-10 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-xs font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                @click="triggerNewTx('transfer')"
              >
                <ArrowLeftRight class="h-3.5 w-3.5" />
                Giroconto
              </button>
            </div>
          </div>

          <div>
            <div class="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Movimenti
            </div>
            <div
              v-if="matchingTransactions.length === 0"
              class="px-3 py-4 text-center text-xs text-[var(--ink-muted)]"
            >
              Nessun risultato trovato
            </div>
            <div v-else class="space-y-1">
              <div
                v-for="tx in matchingTransactions"
                :key="tx.id"
                class="h-12 px-2.5 rounded-xl flex items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <span
                    class="h-8 w-8 rounded-xl flex items-center justify-center shrink-0 bg-[var(--surface-subtle)]"
                  >
                    <component
                      :is="resolveCategoryIcon(financeStore.categoryById.get(tx.category)?.icon)"
                      class="h-4 w-4 text-[var(--ink-primary)]"
                    />
                  </span>
                  <div class="min-w-0">
                    <div class="text-xs font-medium text-[var(--ink-primary)] truncate">
                      {{ tx.note || financeStore.categoryById.get(tx.category)?.name || 'Movimento' }}
                    </div>
                    <div class="text-[11px] text-[var(--ink-muted)] truncate">
                      {{ financeStore.accountById.get(tx.account)?.name }} · {{ tx.date.slice(0, 10) }}
                    </div>
                  </div>
                </div>
                <span
                  class="tabular-nums text-xs font-semibold shrink-0"
                  :class="tx.type === 'income' ? 'text-[#0D9488]' : 'text-[var(--ink-primary)]'"
                >
                  {{ formatCentsToEUR(tx.type === 'expense' ? -tx.amount : tx.amount, tx.type === 'income') }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
