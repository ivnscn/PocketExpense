<script setup lang="ts">
import { computed, ref } from 'vue';
import { Palette, Plus, Search, SlidersHorizontal, Tag, Target, Wallet, X } from 'lucide-vue-next';
import CustomizationBudgetsTab from '@/components/customization/CustomizationBudgetsTab.vue';
import CustomizationEntityList from '@/components/customization/CustomizationEntityList.vue';
import DeleteGuardModal from '@/components/customization/DeleteGuardModal.vue';
import TaxonomyEditorModal from '@/components/customization/TaxonomyEditorModal.vue';
import { useMultiSelection } from '@/composables/useMultiSelection';
import { swapOrderIds } from '@/domain/taxonomy';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore, type CustomizationTab } from '@/stores/ui';

const financeStore = useFinanceStore();
const uiStore = useUiStore();
const {
  taxonomyEditorState,
  deleteGuardState,
  openTaxonomyEditor,
  closeTaxonomyEditor,
  closeDeleteGuard,
  clearSelection,
} = useMultiSelection();

const searchQuery = ref('');
const categoryDirectionFilter = ref<'all' | 'expense' | 'income' | 'both' | 'archived'>('all');
const showArchivedTypes = ref(false);
const budgetScopeFilter = ref<'all' | 'multi_category' | 'expense_type' | 'rollover' | 'archived'>('all');

const TABS: ReadonlyArray<{ id: CustomizationTab; label: string; icon: typeof Tag }> = [
  { id: 'categories', label: 'Categorie', icon: Tag },
  { id: 'account_types', label: 'Tipi di Conto', icon: Wallet },
  { id: 'transaction_types', label: 'Tipi di Spesa', icon: SlidersHorizontal },
  { id: 'budget_types', label: 'Tipi di Budget', icon: Target },
];

const filteredCategories = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.categories.filter((c) => {
    if (categoryDirectionFilter.value === 'archived') { if (!c.archived) return false; }
    else { if (c.archived || (categoryDirectionFilter.value !== 'all' && c.type !== categoryDirectionFilter.value)) return false; }
    return !q || c.name.toLowerCase().includes(q);
  });
});

const filteredAccountTypes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.accountTypes.filter((t) => Boolean(t.archived) === showArchivedTypes.value && (!q || t.name.toLowerCase().includes(q)));
});

const filteredTransactionTypes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.transactionTypes.filter((t) => Boolean(t.archived) === showArchivedTypes.value && (!q || t.name.toLowerCase().includes(q)));
});

const filteredBudgets = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const source =
    budgetScopeFilter.value === 'archived'
      ? financeStore.archivedBudgetProgressList
      : financeStore.budgetProgressList;
  return source.filter((item) => {
    if (budgetScopeFilter.value === 'multi_category' && item.budget.scope_type !== 'multi_category') return false;
    if (budgetScopeFilter.value === 'expense_type' && item.budget.scope_type !== 'expense_type') return false;
    if (budgetScopeFilter.value === 'rollover' && !item.budget.rollover_unused) return false;
    return !q || item.displayName.toLowerCase().includes(q) || item.scopeBadgeLabel.toLowerCase().includes(q);
  });
});

const editingEntity = computed(() => {
  const { entityId, kind } = taxonomyEditorState.value;
  if (!entityId) return null;
  if (kind === 'category') return financeStore.categoryById.get(entityId) ?? null;
  if (kind === 'account_type') return financeStore.accountTypeById.get(entityId) ?? null;
  return financeStore.transactionTypeById.get(entityId) ?? null;
});

const canReorderActiveList = computed(
  () => !searchQuery.value.trim() && !showArchivedTypes.value && categoryDirectionFilter.value !== 'archived',
);

async function moveItem(kind: CustomizationTab, id: string, direction: -1 | 1): Promise<void> {
  if (kind === 'categories') {
    const next = swapOrderIds(financeStore.activeCategories.map((c) => c.id), id, direction);
    if (next) await financeStore.reorderCategories(next);
  } else if (kind === 'account_types') {
    const next = swapOrderIds(financeStore.activeAccountTypes.map((t) => t.id), id, direction);
    if (next) await financeStore.reorderAccountTypes(next);
  } else if (kind === 'transaction_types') {
    const next = swapOrderIds(financeStore.activeTransactionTypes.map((t) => t.id), id, direction);
    if (next) await financeStore.reorderTransactionTypes(next);
  } else {
    const next = swapOrderIds(financeStore.activeBudgets.map((b) => b.id), id, direction);
    if (next) await financeStore.reorderBudgets(next);
  }
}

function currentEntityKind() {
  if (uiStore.customizationTab === 'categories') return 'category' as const;
  if (uiStore.customizationTab === 'account_types') return 'account_type' as const;
  return 'transaction_type' as const;
}

function openCreateModal(): void {
  if (uiStore.customizationTab === 'budget_types') { uiStore.openBudgetModal(null); return; }
  openTaxonomyEditor(currentEntityKind(), null);
}

function openEditEntity(id: string): void {
  openTaxonomyEditor(currentEntityKind(), id);
}

const createButtonLabel = computed(() => {
  const labels: Record<CustomizationTab, string> = {
    categories: 'Nuova categoria',
    account_types: 'Nuovo tipo conto',
    transaction_types: 'Nuovo tipo spesa',
    budget_types: 'Nuovo budget',
  };
  return labels[uiStore.customizationTab];
});
</script>

<template>
  <div class="space-y-5">
    <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="h-10 w-10 rounded-2xl bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center shrink-0">
            <Palette class="h-5 w-5" />
          </div>
          <div class="min-w-0">
            <h1 class="text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">Personalizza</h1>
            <p class="text-xs text-[var(--ink-muted)] mt-0.5">
              Categorie, tipi di conto, classificazioni di spesa e budget cifrati end-to-end
            </p>
          </div>
        </div>
        <button
          type="button"
          class="tactile-btn h-10 px-4 rounded-full bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          @click="openCreateModal()"
        >
          <Plus class="h-4 w-4" />
          <span>{{ createButtonLabel }}</span>
        </button>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[var(--surface-subtle)]">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          class="tactile-btn h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          :class="uiStore.customizationTab === tab.id ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'"
          @click="uiStore.customizationTab = tab.id; searchQuery = ''"
        >
          <component :is="tab.icon" class="h-3.5 w-3.5 shrink-0" />
          <span>{{ tab.label }}</span>
        </button>
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="relative flex-1">
          <Search class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Cerca per nome..."
            class="w-full h-10 pl-10 pr-8 rounded-xl bg-[var(--surface-subtle)] text-xs sm:text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
          />
          <button
            v-if="searchQuery"
            type="button"
            aria-label="Svuota ricerca"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="searchQuery = ''"
          >
            <X class="h-3.5 w-3.5" />
          </button>
        </div>

        <div v-if="uiStore.customizationTab === 'categories'" class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            v-for="f in [{ id: 'all', label: 'Tutte' }, { id: 'expense', label: 'Uscite' }, { id: 'income', label: 'Entrate' }, { id: 'both', label: 'Entrambe' }, { id: 'archived', label: 'Archiviate' }] as const"
            :key="f.id"
            type="button"
            class="tactile-btn h-9 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors"
            :class="categoryDirectionFilter === f.id ? 'bg-[#0066FF] text-white' : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'"
            @click="categoryDirectionFilter = f.id; clearSelection()"
          >
            {{ f.label }}
          </button>
        </div>

        <div v-else-if="uiStore.customizationTab === 'account_types' || uiStore.customizationTab === 'transaction_types'" class="flex items-center gap-1.5">
          <button
            v-for="archivedFlag in [false, true] as const"
            :key="String(archivedFlag)"
            type="button"
            class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold transition-colors"
            :class="showArchivedTypes === archivedFlag ? 'bg-[#0066FF] text-white' : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'"
            @click="showArchivedTypes = archivedFlag; clearSelection()"
          >
            {{ archivedFlag ? 'Archiviati' : 'Attivi' }}
          </button>
        </div>

        <div v-else class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            v-for="bf in [{ id: 'all', label: 'Tutti' }, { id: 'multi_category', label: 'Multi-categoria' }, { id: 'expense_type', label: 'Per tipo spesa' }, { id: 'rollover', label: 'Con rollover' }, { id: 'archived', label: 'Archiviati' }] as const"
            :key="bf.id"
            type="button"
            class="tactile-btn h-9 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors"
            :class="budgetScopeFilter === bf.id ? 'bg-[#0066FF] text-white' : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'"
            @click="budgetScopeFilter = bf.id; clearSelection()"
          >
            {{ bf.label }}
          </button>
        </div>
      </div>
    </section>

    <CustomizationBudgetsTab
      v-if="uiStore.customizationTab === 'budget_types'"
      :items="filteredBudgets"
      :can-reorder="!searchQuery && budgetScopeFilter === 'all'"
      @move="(id, dir) => moveItem('budget_types', id, dir)"
    />

    <CustomizationEntityList
      v-else
      :tab="uiStore.customizationTab"
      :categories="filteredCategories"
      :account-types="filteredAccountTypes"
      :transaction-types="filteredTransactionTypes"
      :can-reorder="canReorderActiveList && (uiStore.customizationTab !== 'categories' || categoryDirectionFilter === 'all')"
      @move="(id, dir) => moveItem(uiStore.customizationTab, id, dir)"
      @edit="openEditEntity"
    />

    <TaxonomyEditorModal
      :open="taxonomyEditorState.open"
      :kind="taxonomyEditorState.kind"
      :editing-entity="editingEntity"
      @close="closeTaxonomyEditor()"
    />

    <DeleteGuardModal :guard="deleteGuardState" @close="closeDeleteGuard()" />
  </div>
</template>
