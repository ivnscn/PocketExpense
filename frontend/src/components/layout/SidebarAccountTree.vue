<script setup lang="ts">
import { ref } from 'vue';
import { ChevronDown, ChevronRight } from 'lucide-vue-next';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const collapsedParentIds = ref<Set<string>>(new Set());

function toggleParentCollapse(parentId: string): void {
  const next = new Set(collapsedParentIds.value);
  if (next.has(parentId)) next.delete(parentId);
  else next.add(parentId);
  collapsedParentIds.value = next;
}
</script>

<template>
  <div class="space-y-1.5">
    <div class="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
      Conti
    </div>
    <button
      type="button"
      class="w-full h-9 px-3 rounded-xl text-xs font-medium flex items-center justify-between transition-colors"
      :class="
        uiStore.selectedAccountId === 'all'
          ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-semibold'
          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
      "
      @click="uiStore.selectedAccountId = 'all'"
    >
      <span>Tutti i conti</span>
    </button>

    <div v-for="acc in financeStore.rootActiveAccounts" :key="acc.id" class="space-y-1">
      <div class="flex items-center gap-0.5">
        <button
          v-if="(financeStore.childrenByParentId.get(acc.id)?.length ?? 0) > 0"
          type="button"
          :aria-label="collapsedParentIds.has(acc.id) ? 'Espandi pocket' : 'Comprimi pocket'"
          class="h-7 w-5 rounded-lg flex items-center justify-center shrink-0 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
          @click.stop="toggleParentCollapse(acc.id)"
        >
          <ChevronRight v-if="collapsedParentIds.has(acc.id)" class="h-3.5 w-3.5" />
          <ChevronDown v-else class="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          class="flex-1 min-w-0 h-9 px-2 rounded-xl text-xs font-medium flex items-center justify-between gap-1.5 transition-colors"
          :class="[
            (financeStore.childrenByParentId.get(acc.id)?.length ?? 0) === 0 ? 'pl-2.5' : '',
            uiStore.selectedAccountId === acc.id
              ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-semibold'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]',
          ]"
          @click="uiStore.selectedAccountId = acc.id"
        >
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="truncate">{{ acc.name }}</span>
            <span
              v-if="(financeStore.childrenByParentId.get(acc.id)?.length ?? 0) > 0"
              class="px-1.5 rounded-full bg-[var(--card-surface)] border border-[var(--card-border)] text-[10px] font-semibold tabular-nums text-[var(--ink-muted)] shrink-0"
            >
              {{ financeStore.childrenByParentId.get(acc.id)?.length }}
            </span>
          </span>
          <span class="text-[11px] font-semibold tabular-nums shrink-0">
            {{ formatCentsToEUR(financeStore.accountTotalWithChildrenCents.get(acc.id) ?? 0) }}
          </span>
        </button>
      </div>

      <div
        v-if="
          (financeStore.childrenByParentId.get(acc.id)?.length ?? 0) > 0 &&
          !collapsedParentIds.has(acc.id)
        "
        class="ml-2.5 pl-2 border-l border-[var(--card-border)] space-y-0.5"
      >
        <button
          v-for="child in financeStore.childrenByParentId.get(acc.id)"
          :key="child.id"
          type="button"
          class="w-full h-8 px-2 rounded-lg text-[11px] font-medium flex items-center justify-between gap-1.5 transition-colors"
          :class="
            uiStore.selectedAccountId === child.id
              ? 'bg-[var(--surface-subtle)] text-[var(--ink-primary)] font-semibold'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          "
          @click="uiStore.selectedAccountId = child.id"
        >
          <span class="flex items-center gap-1.5 min-w-0">
            <span
              class="h-1.5 w-1.5 rounded-full shrink-0"
              :style="{ backgroundColor: child.color || '#059669' }"
            />
            <span class="truncate">{{ child.name }}</span>
          </span>
          <span class="text-[11px] font-semibold tabular-nums shrink-0">
            {{ formatCentsToEUR(financeStore.accountBalancesCents.get(child.id) ?? 0) }}
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
