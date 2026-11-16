<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronUp,
  Layers,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Target,
  Trash2,
  Wallet,
  X,
} from 'lucide-vue-next';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore, type UsageStats } from '@/stores/finance';
import { useUiStore, type CustomizationTab } from '@/stores/ui';
import type {
  CategoryType,
  CustomAccountType,
  CustomTransactionType,
  Category,
} from '@/types/models';
import { formatCentsToEUR } from '@/utils/currency';
import {
  CURATED_ICON_OPTIONS,
  FINTECH_COLOR_PALETTE,
  resolveCategoryIcon,
} from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const searchQuery = ref('');
const categoryDirectionFilter = ref<'all' | 'expense' | 'income' | 'both' | 'archived'>('all');
const showArchivedTypes = ref(false);
const budgetScopeFilter = ref<'all' | 'multi_category' | 'expense_type' | 'rollover'>('all');

const TABS: ReadonlyArray<{ id: CustomizationTab; label: string; icon: typeof Tag }> = [
  { id: 'categories', label: 'Categorie', icon: Tag },
  { id: 'account_types', label: 'Tipi di Conto', icon: Wallet },
  { id: 'transaction_types', label: 'Tipi di Spesa', icon: SlidersHorizontal },
  { id: 'budget_types', label: 'Tipi di Budget', icon: Target },
];

// Filtered lists per tab
const filteredCategories = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.categories.filter((c) => {
    if (categoryDirectionFilter.value === 'archived') {
      if (!c.archived) return false;
    } else {
      if (c.archived) return false;
      if (categoryDirectionFilter.value !== 'all' && c.type !== categoryDirectionFilter.value) {
        return false;
      }
    }
    if (q && !c.name.toLowerCase().includes(q)) return false;
    return true;
  });
});

const filteredAccountTypes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.accountTypes.filter((t) => {
    if (Boolean(t.archived) !== showArchivedTypes.value) return false;
    if (q && !t.name.toLowerCase().includes(q)) return false;
    return true;
  });
});

const filteredTransactionTypes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.transactionTypes.filter((t) => {
    if (Boolean(t.archived) !== showArchivedTypes.value) return false;
    if (q && !t.name.toLowerCase().includes(q)) return false;
    return true;
  });
});

const filteredBudgets = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return financeStore.budgetProgressList.filter((item) => {
    if (budgetScopeFilter.value === 'multi_category' && item.budget.scope_type !== 'multi_category') {
      return false;
    }
    if (budgetScopeFilter.value === 'expense_type' && item.budget.scope_type !== 'expense_type') {
      return false;
    }
    if (budgetScopeFilter.value === 'rollover' && !item.budget.rollover_unused) {
      return false;
    }
    if (
      q &&
      !item.displayName.toLowerCase().includes(q) &&
      !item.scopeBadgeLabel.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });
});

// Can reorder only when viewing unsearched active items
const canReorderActiveList = computed(() => !searchQuery.value.trim() && !showArchivedTypes.value && categoryDirectionFilter.value !== 'archived');

async function moveItem(
  kind: 'categories' | 'account_types' | 'transaction_types' | 'budget_types',
  id: string,
  direction: -1 | 1,
): Promise<void> {
  if (kind === 'categories') {
    const ids = financeStore.activeCategories.map((c) => c.id);
    const idx = ids.indexOf(id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    const swapped = [...ids];
    const tmp = swapped[idx]!;
    swapped[idx] = swapped[targetIdx]!;
    swapped[targetIdx] = tmp;
    await financeStore.reorderCategories(swapped);
  } else if (kind === 'account_types') {
    const ids = financeStore.activeAccountTypes.map((t) => t.id);
    const idx = ids.indexOf(id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    const swapped = [...ids];
    const tmp = swapped[idx]!;
    swapped[idx] = swapped[targetIdx]!;
    swapped[targetIdx] = tmp;
    await financeStore.reorderAccountTypes(swapped);
  } else if (kind === 'transaction_types') {
    const ids = financeStore.activeTransactionTypes.map((t) => t.id);
    const idx = ids.indexOf(id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    const swapped = [...ids];
    const tmp = swapped[idx]!;
    swapped[idx] = swapped[targetIdx]!;
    swapped[targetIdx] = tmp;
    await financeStore.reorderTransactionTypes(swapped);
  } else {
    const ids = financeStore.activeBudgets.map((b) => b.id);
    const idx = ids.indexOf(id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    const swapped = [...ids];
    const tmp = swapped[idx]!;
    swapped[idx] = swapped[targetIdx]!;
    swapped[targetIdx] = tmp;
    await financeStore.reorderBudgets(swapped);
  }
}

// --- Inline Create / Edit Modal ---
type EditorEntityKind = 'category' | 'account_type' | 'transaction_type';

const isEditorOpen = ref(false);
const editorKind = ref<EditorEntityKind>('category');
const editingEntityId = ref<string | null>(null);
const editorName = ref('');
const editorDirection = ref<CategoryType>('expense');
const editorParentCategoryId = ref('');
const editorIcon = ref('tag');
const editorColor = ref('#0066FF');
const editorIncludeInNetWorth = ref(true);
const editorError = ref<string | null>(null);
const editorSaving = ref(false);

const iconSearch = ref('');
const iconGroupFilter = ref<'Tutte' | 'Finanza' | 'Casa & Spesa' | 'Trasporti' | 'Vita & Lavoro'>('Tutte');

const filteredIconOptions = computed(() => {
  const q = iconSearch.value.trim().toLowerCase();
  return CURATED_ICON_OPTIONS.filter((opt) => {
    if (iconGroupFilter.value !== 'Tutte' && opt.group !== iconGroupFilter.value) {
      return false;
    }
    if (q && !opt.label.toLowerCase().includes(q) && !opt.id.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
});

const parentCategoryOptions = computed<GlassSelectOption[]>(() => [
  { value: '', label: 'Categoria principale (nessun genitore)' },
  ...financeStore.activeCategories
    .filter((c) => c.id !== editingEntityId.value && !c.parent)
    .map((c) => ({
      value: c.id,
      label: c.name,
      icon: resolveCategoryIcon(c.icon),
      colorDot: c.color || '#0066FF',
    })),
]);

function openCreateModal(): void {
  if (uiStore.customizationTab === 'budget_types') {
    uiStore.openBudgetModal(null);
    return;
  }
  editorError.value = null;
  iconSearch.value = '';
  iconGroupFilter.value = 'Tutte';
  editingEntityId.value = null;

  if (uiStore.customizationTab === 'categories') {
    editorKind.value = 'category';
    editorName.value = '';
    editorDirection.value = 'expense';
    editorParentCategoryId.value = '';
    editorIcon.value = 'shopping-cart';
    editorColor.value = '#0066FF';
  } else if (uiStore.customizationTab === 'account_types') {
    editorKind.value = 'account_type';
    editorName.value = '';
    editorIcon.value = 'landmark';
    editorColor.value = '#0066FF';
    editorIncludeInNetWorth.value = true;
  } else {
    editorKind.value = 'transaction_type';
    editorName.value = '';
    editorDirection.value = 'expense';
    editorIcon.value = 'sliders-horizontal';
    editorColor.value = '#0284C7';
  }
  isEditorOpen.value = true;
}

function openEditCategory(cat: Category): void {
  editorError.value = null;
  iconSearch.value = '';
  iconGroupFilter.value = 'Tutte';
  editorKind.value = 'category';
  editingEntityId.value = cat.id;
  editorName.value = cat.name;
  editorDirection.value = cat.type;
  editorParentCategoryId.value = cat.parent || '';
  editorIcon.value = cat.icon || 'tag';
  editorColor.value = cat.color || '#0066FF';
  isEditorOpen.value = true;
}

function openEditAccountType(accType: CustomAccountType): void {
  editorError.value = null;
  iconSearch.value = '';
  iconGroupFilter.value = 'Tutte';
  editorKind.value = 'account_type';
  editingEntityId.value = accType.id;
  editorName.value = accType.name;
  editorIcon.value = accType.icon || 'landmark';
  editorColor.value = accType.color || '#0066FF';
  editorIncludeInNetWorth.value = accType.include_in_net_worth;
  isEditorOpen.value = true;
}

function openEditTransactionType(txType: CustomTransactionType): void {
  editorError.value = null;
  iconSearch.value = '';
  iconGroupFilter.value = 'Tutte';
  editorKind.value = 'transaction_type';
  editingEntityId.value = txType.id;
  editorName.value = txType.name;
  editorDirection.value = txType.applies_to;
  editorIcon.value = txType.icon || 'tag';
  editorColor.value = txType.color || '#0066FF';
  isEditorOpen.value = true;
}

async function saveEditor(): Promise<void> {
  if (editorSaving.value) return;
  editorError.value = null;
  if (!editorName.value.trim()) {
    editorError.value = 'Inserisci un nome valido.';
    return;
  }

  editorSaving.value = true;
  try {
    if (editorKind.value === 'category') {
      if (editingEntityId.value) {
        await financeStore.updateCategory(editingEntityId.value, {
          name: editorName.value,
          type: editorDirection.value,
          icon: editorIcon.value,
          color: editorColor.value,
          parent: editorParentCategoryId.value,
        });
      } else {
        await financeStore.createCategory({
          name: editorName.value,
          type: editorDirection.value,
          icon: editorIcon.value,
          color: editorColor.value,
          parent: editorParentCategoryId.value,
        });
      }
    } else if (editorKind.value === 'account_type') {
      if (editingEntityId.value) {
        await financeStore.updateAccountType(editingEntityId.value, {
          name: editorName.value,
          icon: editorIcon.value,
          color: editorColor.value,
          includeInNetWorth: editorIncludeInNetWorth.value,
        });
      } else {
        await financeStore.createAccountType({
          name: editorName.value,
          icon: editorIcon.value,
          color: editorColor.value,
          includeInNetWorth: editorIncludeInNetWorth.value,
        });
      }
    } else {
      if (editingEntityId.value) {
        await financeStore.updateTransactionType(editingEntityId.value, {
          name: editorName.value,
          appliesTo: editorDirection.value,
          icon: editorIcon.value,
          color: editorColor.value,
        });
      } else {
        await financeStore.createTransactionType({
          name: editorName.value,
          appliesTo: editorDirection.value,
          icon: editorIcon.value,
          color: editorColor.value,
        });
      }
    }
    isEditorOpen.value = false;
  } catch (err) {
    editorError.value = err instanceof Error ? err.message : 'Errore nel salvataggio.';
  } finally {
    editorSaving.value = false;
  }
}

// --- Safe Deletion Guard Modal ---
const deleteGuardState = ref<{
  kind: EditorEntityKind;
  id: string;
  name: string;
  usage: UsageStats;
} | null>(null);
const reassignTargetId = ref('');
const deleteGuardBusy = ref(false);

const reassignOptions = computed<GlassSelectOption[]>(() => {
  const guard = deleteGuardState.value;
  if (!guard) return [];

  if (guard.kind === 'category') {
    return financeStore.activeCategories
      .filter((c) => c.id !== guard.id)
      .map((c) => ({
        value: c.id,
        label: c.name,
        icon: resolveCategoryIcon(c.icon),
        colorDot: c.color || '#0066FF',
      }));
  }

  if (guard.kind === 'account_type') {
    return financeStore.activeAccountTypes
      .filter((t) => t.id !== guard.id)
      .map((t) => ({
        value: t.id,
        label: t.name,
        icon: resolveCategoryIcon(t.icon),
        colorDot: t.color || '#0066FF',
      }));
  }

  return financeStore.activeTransactionTypes
    .filter((t) => t.id !== guard.id)
    .map((t) => ({
      value: t.id,
      label: t.name,
      icon: resolveCategoryIcon(t.icon),
      colorDot: t.color || '#0066FF',
    }));
});

async function requestDelete(kind: EditorEntityKind, id: string, name: string): Promise<void> {
  let usage: UsageStats;
  if (kind === 'category') {
    usage = financeStore.getCategoryUsageStats(id);
    if (usage.totalCount === 0) {
      await financeStore.deleteCategory(id);
      return;
    }
  } else if (kind === 'account_type') {
    usage = financeStore.getAccountTypeUsageStats(id);
    if (usage.totalCount === 0) {
      await financeStore.deleteAccountType(id);
      return;
    }
  } else {
    usage = financeStore.getTransactionTypeUsageStats(id);
    if (usage.totalCount === 0) {
      await financeStore.deleteTransactionType(id);
      return;
    }
  }

  deleteGuardState.value = { kind, id, name, usage };
  reassignTargetId.value = reassignOptions.value[0]?.value ?? '';
}

async function confirmReassignAndDelete(): Promise<void> {
  const guard = deleteGuardState.value;
  if (!guard || !reassignTargetId.value || deleteGuardBusy.value) return;

  deleteGuardBusy.value = true;
  try {
    if (guard.kind === 'category') {
      await financeStore.deleteCategory(guard.id, reassignTargetId.value);
    } else if (guard.kind === 'account_type') {
      await financeStore.deleteAccountType(guard.id, reassignTargetId.value);
    } else {
      await financeStore.deleteTransactionType(guard.id, reassignTargetId.value);
    }
    deleteGuardState.value = null;
  } finally {
    deleteGuardBusy.value = false;
  }
}

async function archiveInsteadOfDelete(): Promise<void> {
  const guard = deleteGuardState.value;
  if (!guard || deleteGuardBusy.value) return;

  deleteGuardBusy.value = true;
  try {
    if (guard.kind === 'category') {
      await financeStore.toggleArchiveCategory(guard.id);
    } else if (guard.kind === 'account_type') {
      await financeStore.toggleArchiveAccountType(guard.id);
    } else {
      await financeStore.toggleArchiveTransactionType(guard.id);
    }
    deleteGuardState.value = null;
  } finally {
    deleteGuardBusy.value = false;
  }
}

function directionBadge(dir: CategoryType): string {
  if (dir === 'income') return 'Entrata';
  if (dir === 'both') return 'Entrambe';
  return 'Uscita';
}

const createButtonLabel = computed(() => {
  switch (uiStore.customizationTab) {
    case 'categories':
      return 'Nuova categoria';
    case 'account_types':
      return 'Nuovo tipo conto';
    case 'transaction_types':
      return 'Nuovo tipo spesa';
    case 'budget_types':
      return 'Nuovo budget';
  }
});
</script>

<template>
  <div class="space-y-5">
    <!-- Top Header & Segmented Tabs -->
    <section class="fintech-card rounded-3xl p-5 sm:p-6 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            Personalizzazione
          </h1>
          <p class="text-xs text-[var(--ink-muted)] mt-0.5">
            Categorie, tipi di conto, classificazioni di spesa e budget cifrati end-to-end
          </p>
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

      <!-- Segmented 4-Tab Bar -->
      <div class="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--surface-subtle)] overflow-x-auto no-scrollbar">
        <button
          v-for="tab in TABS"
          :key="tab.id"
          type="button"
          class="tactile-btn flex-1 min-w-fit h-10 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          :class="
            uiStore.customizationTab === tab.id
              ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          "
          @click="uiStore.customizationTab = tab.id; searchQuery = ''"
        >
          <component :is="tab.icon" class="h-3.5 w-3.5 shrink-0" />
          <span>{{ tab.label }}</span>
        </button>
      </div>

      <!-- Search + Sub-Filters -->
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

        <!-- Tab-specific filter pills -->
        <div
          v-if="uiStore.customizationTab === 'categories'"
          class="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          <button
            v-for="f in [
              { id: 'all', label: 'Tutte' },
              { id: 'expense', label: 'Uscite' },
              { id: 'income', label: 'Entrate' },
              { id: 'both', label: 'Entrambe' },
              { id: 'archived', label: 'Archiviate' },
            ] as const"
            :key="f.id"
            type="button"
            class="tactile-btn h-9 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors"
            :class="
              categoryDirectionFilter === f.id
                ? 'bg-[#0066FF] text-white'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
            "
            @click="categoryDirectionFilter = f.id"
          >
            {{ f.label }}
          </button>
        </div>

        <div
          v-else-if="
            uiStore.customizationTab === 'account_types' ||
            uiStore.customizationTab === 'transaction_types'
          "
          class="flex items-center gap-1.5"
        >
          <button
            type="button"
            class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold transition-colors"
            :class="
              !showArchivedTypes
                ? 'bg-[#0066FF] text-white'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
            "
            @click="showArchivedTypes = false"
          >
            Attivi
          </button>
          <button
            type="button"
            class="tactile-btn h-9 px-3.5 rounded-full text-xs font-semibold transition-colors"
            :class="
              showArchivedTypes
                ? 'bg-[#0066FF] text-white'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
            "
            @click="showArchivedTypes = true"
          >
            Archiviati
          </button>
        </div>

        <div
          v-else
          class="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
        >
          <button
            v-for="bf in [
              { id: 'all', label: 'Tutti' },
              { id: 'multi_category', label: 'Multi-categoria' },
              { id: 'expense_type', label: 'Per tipo spesa' },
              { id: 'rollover', label: 'Con rollover' },
            ] as const"
            :key="bf.id"
            type="button"
            class="tactile-btn h-9 px-3 rounded-full text-xs font-semibold shrink-0 transition-colors"
            :class="
              budgetScopeFilter === bf.id
                ? 'bg-[#0066FF] text-white'
                : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
            "
            @click="budgetScopeFilter = bf.id"
          >
            {{ bf.label }}
          </button>
        </div>
      </div>
    </section>

    <!-- TAB 1: CATEGORIES -->
    <section
      v-if="uiStore.customizationTab === 'categories'"
      class="fintech-card rounded-3xl p-4 sm:p-6"
    >
      <div
        v-if="filteredCategories.length === 0"
        class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] text-sm text-[var(--ink-muted)]"
      >
        Nessuna categoria trovata
      </div>

      <div v-else class="divide-y divide-[var(--card-border)]">
        <div
          v-for="(cat, idx) in filteredCategories"
          :key="cat.id"
          class="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${cat.color || '#0066FF'}1A`,
                color: cat.color || '#0066FF',
              }"
            >
              <component :is="resolveCategoryIcon(cat.icon)" class="h-4.5 w-4.5" />
            </div>

            <div class="min-w-0">
              <div class="flex items-center flex-wrap gap-1.5">
                <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                  {{ cat.name }}
                </span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="
                    cat.type === 'income'
                      ? 'bg-[#0D9488]/12 text-[#0D9488]'
                      : cat.type === 'both'
                        ? 'bg-[#0284C7]/12 text-[#0284C7]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                  "
                >
                  {{ directionBadge(cat.type) }}
                </span>
                <span
                  v-if="cat.parent && financeStore.categoryById.get(cat.parent)"
                  class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                >
                  Sotto: {{ financeStore.categoryById.get(cat.parent)?.name }}
                </span>
              </div>
              <div class="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
                {{ financeStore.getCategoryUsageStats(cat.id).transactionsCount }} movimenti ·
                {{ financeStore.getCategoryUsageStats(cat.id).budgetsCount }} budget
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <template v-if="canReorderActiveList && categoryDirectionFilter === 'all'">
              <button
                type="button"
                aria-label="Sposta su"
                :disabled="idx === 0"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('categories', cat.id, -1)"
              >
                <ChevronUp class="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Sposta giù"
                :disabled="idx === filteredCategories.length - 1"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('categories', cat.id, 1)"
              >
                <ChevronDown class="h-4 w-4" />
              </button>
            </template>

            <button
              type="button"
              aria-label="Modifica categoria"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[#0066FF]"
              @click="openEditCategory(cat)"
            >
              <Pencil class="h-4 w-4" />
            </button>

            <button
              type="button"
              :aria-label="cat.archived ? 'Ripristina categoria' : 'Archivia categoria'"
              :title="cat.archived ? 'Ripristina' : 'Archivia'"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#D97706]"
              @click="financeStore.toggleArchiveCategory(cat.id)"
            >
              <ArchiveRestore v-if="cat.archived" class="h-4 w-4 text-[#0D9488]" />
              <Archive v-else class="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Elimina categoria"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
              @click="requestDelete('category', cat.id, cat.name)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 2: ACCOUNT TYPES -->
    <section
      v-else-if="uiStore.customizationTab === 'account_types'"
      class="fintech-card rounded-3xl p-4 sm:p-6"
    >
      <div
        v-if="filteredAccountTypes.length === 0"
        class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] text-sm text-[var(--ink-muted)]"
      >
        Nessun tipo di conto trovato
      </div>

      <div v-else class="divide-y divide-[var(--card-border)]">
        <div
          v-for="(accType, idx) in filteredAccountTypes"
          :key="accType.id"
          class="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${accType.color || '#0066FF'}1A`,
                color: accType.color || '#0066FF',
              }"
            >
              <component :is="resolveCategoryIcon(accType.icon)" class="h-4.5 w-4.5" />
            </div>

            <div class="min-w-0">
              <div class="flex items-center flex-wrap gap-1.5">
                <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                  {{ accType.name }}
                </span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="
                    accType.include_in_net_worth
                      ? 'bg-[#0D9488]/12 text-[#0D9488]'
                      : 'bg-[#D97706]/12 text-[#D97706]'
                  "
                >
                  {{ accType.include_in_net_worth ? 'Incluso nel patrimonio' : 'Escluso dal patrimonio' }}
                </span>
              </div>
              <div class="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
                {{ financeStore.getAccountTypeUsageStats(accType.id).accountsCount }} conti collegati
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <template v-if="canReorderActiveList">
              <button
                type="button"
                aria-label="Sposta su"
                :disabled="idx === 0"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('account_types', accType.id, -1)"
              >
                <ChevronUp class="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Sposta giù"
                :disabled="idx === filteredAccountTypes.length - 1"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('account_types', accType.id, 1)"
              >
                <ChevronDown class="h-4 w-4" />
              </button>
            </template>

            <button
              type="button"
              aria-label="Modifica tipo conto"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[#0066FF]"
              @click="openEditAccountType(accType)"
            >
              <Pencil class="h-4 w-4" />
            </button>

            <button
              type="button"
              :aria-label="accType.archived ? 'Ripristina tipo conto' : 'Archivia tipo conto'"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#D97706]"
              @click="financeStore.toggleArchiveAccountType(accType.id)"
            >
              <ArchiveRestore v-if="accType.archived" class="h-4 w-4 text-[#0D9488]" />
              <Archive v-else class="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Elimina tipo conto"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
              @click="requestDelete('account_type', accType.id, accType.name)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 3: TRANSACTION / EXPENSE TYPES -->
    <section
      v-else-if="uiStore.customizationTab === 'transaction_types'"
      class="fintech-card rounded-3xl p-4 sm:p-6"
    >
      <div
        v-if="filteredTransactionTypes.length === 0"
        class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] text-sm text-[var(--ink-muted)]"
      >
        Nessun tipo di spesa trovato
      </div>

      <div v-else class="divide-y divide-[var(--card-border)]">
        <div
          v-for="(txType, idx) in filteredTransactionTypes"
          :key="txType.id"
          class="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${txType.color || '#0066FF'}1A`,
                color: txType.color || '#0066FF',
              }"
            >
              <component :is="resolveCategoryIcon(txType.icon)" class="h-4.5 w-4.5" />
            </div>

            <div class="min-w-0">
              <div class="flex items-center flex-wrap gap-1.5">
                <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                  {{ txType.name }}
                </span>
                <span
                  class="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                  :class="
                    txType.applies_to === 'income'
                      ? 'bg-[#0D9488]/12 text-[#0D9488]'
                      : txType.applies_to === 'both'
                        ? 'bg-[#0284C7]/12 text-[#0284C7]'
                        : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                  "
                >
                  {{ directionBadge(txType.applies_to) }}
                </span>
              </div>
              <div class="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
                {{ financeStore.getTransactionTypeUsageStats(txType.id).transactionsCount }} movimenti ·
                {{ financeStore.getTransactionTypeUsageStats(txType.id).budgetsCount }} budget
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1 shrink-0">
            <template v-if="canReorderActiveList">
              <button
                type="button"
                aria-label="Sposta su"
                :disabled="idx === 0"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('transaction_types', txType.id, -1)"
              >
                <ChevronUp class="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Sposta giù"
                :disabled="idx === filteredTransactionTypes.length - 1"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('transaction_types', txType.id, 1)"
              >
                <ChevronDown class="h-4 w-4" />
              </button>
            </template>

            <button
              type="button"
              aria-label="Modifica tipo spesa"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-secondary)] hover:text-[#0066FF]"
              @click="openEditTransactionType(txType)"
            >
              <Pencil class="h-4 w-4" />
            </button>

            <button
              type="button"
              :aria-label="txType.archived ? 'Ripristina tipo spesa' : 'Archivia tipo spesa'"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#D97706]"
              @click="financeStore.toggleArchiveTransactionType(txType.id)"
            >
              <ArchiveRestore v-if="txType.archived" class="h-4 w-4 text-[#0D9488]" />
              <Archive v-else class="h-4 w-4" />
            </button>

            <button
              type="button"
              aria-label="Elimina tipo spesa"
              class="tactile-btn h-10 w-10 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[#E11D48] hover:bg-[#E11D48]/10"
              @click="requestDelete('transaction_type', txType.id, txType.name)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- TAB 4: BUDGET TYPES & SCOPES -->
    <section
      v-else
      class="fintech-card rounded-3xl p-4 sm:p-6"
    >
      <div
        v-if="filteredBudgets.length === 0"
        class="rounded-2xl p-8 text-center bg-[var(--surface-subtle)] space-y-3"
      >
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
          v-for="(item, idx) in filteredBudgets"
          :key="item.budget.id"
          class="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="h-10 w-10 rounded-2xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${item.displayColor}1A`,
                color: item.displayColor,
              }"
            >
              <component :is="resolveCategoryIcon(item.displayIcon)" class="h-4.5 w-4.5" />
            </div>

            <div class="min-w-0">
              <div class="flex items-center flex-wrap gap-1.5">
                <span class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                  {{ item.displayName }}
                </span>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--ink-secondary)]">
                  {{ item.periodLabel }}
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

          <div class="flex items-center justify-end gap-1 shrink-0">
            <template v-if="!searchQuery && budgetScopeFilter === 'all'">
              <button
                type="button"
                aria-label="Sposta su"
                :disabled="idx === 0"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('budget_types', item.budget.id, -1)"
              >
                <ChevronUp class="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Sposta giù"
                :disabled="idx === filteredBudgets.length - 1"
                class="tactile-btn h-9 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] disabled:opacity-30"
                @click="moveItem('budget_types', item.budget.id, 1)"
              >
                <ChevronDown class="h-4 w-4" />
              </button>
            </template>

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
              @click="financeStore.deleteBudget(item.budget.id)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- Inline Create/Edit Modal for Categories, Account Types & Transaction Types -->
    <Teleport to="body">
      <div
        v-if="isEditorOpen"
        class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
        @click.self="isEditorOpen = false"
      >
        <form
          class="w-full md:max-w-[520px] max-h-[92dvh] overflow-y-auto liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
          style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
          @submit.prevent="saveEditor"
        >
          <div class="mx-auto w-10 h-1 rounded-full bg-[var(--ink-muted)]/30 md:hidden -mt-2 mb-1" />

          <div class="flex items-center justify-between">
            <h3 class="text-base font-semibold text-[var(--ink-primary)]">
              {{
                editingEntityId
                  ? editorKind === 'category'
                    ? 'Modifica Categoria'
                    : editorKind === 'account_type'
                      ? 'Modifica Tipo di Conto'
                      : 'Modifica Tipo di Spesa'
                  : editorKind === 'category'
                    ? 'Nuova Categoria'
                    : editorKind === 'account_type'
                      ? 'Nuovo Tipo di Conto'
                      : 'Nuovo Tipo di Spesa'
              }}
            </h3>
            <button
              type="button"
              aria-label="Chiudi"
              class="h-8 w-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--ink-muted)]"
              @click="isEditorOpen = false"
            >
              <X class="h-4 w-4" />
            </button>
          </div>

          <!-- Preview Header -->
          <div class="flex items-center gap-3 rounded-2xl p-3 bg-[var(--surface-subtle)]">
            <div
              class="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0"
              :style="{
                backgroundColor: `${editorColor}1A`,
                color: editorColor,
              }"
            >
              <component :is="resolveCategoryIcon(editorIcon)" class="h-5 w-5" />
            </div>
            <div class="min-w-0">
              <div class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                {{ editorName.trim() || 'Anteprima elemento' }}
              </div>
              <div class="text-[11px] text-[var(--ink-muted)]">
                Icona e colore sincronizzati e cifrati E2EE
              </div>
            </div>
          </div>

          <!-- Name -->
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Nome</label>
            <input
              v-model="editorName"
              type="text"
              maxlength="60"
              placeholder="Es. Animali, Buoni Pasto, Spesa Fissa..."
              class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
            />
          </div>

          <!-- Direction (Category & Transaction Type) -->
          <div v-if="editorKind === 'category' || editorKind === 'transaction_type'">
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">
              Direzione / Applicabile a
            </label>
            <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)]">
              <button
                v-for="dir in [
                  { id: 'expense', label: 'Uscita' },
                  { id: 'income', label: 'Entrata' },
                  { id: 'both', label: 'Entrambe' },
                ] as const"
                :key="dir.id"
                type="button"
                class="h-9 rounded-lg text-xs font-semibold transition-colors"
                :class="
                  editorDirection === dir.id
                    ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-muted)]'
                "
                @click="editorDirection = dir.id"
              >
                {{ dir.label }}
              </button>
            </div>
          </div>

          <!-- Optional Parent Category -->
          <div v-if="editorKind === 'category'">
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
              Categoria genitore (opzionale)
            </label>
            <GlassSelect
              v-model="editorParentCategoryId"
              :options="parentCategoryOptions"
              aria-label="Categoria genitore"
            />
          </div>

          <!-- Net Worth Toggle (Account Type) -->
          <label
            v-if="editorKind === 'account_type'"
            class="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)] cursor-pointer"
          >
            <div>
              <div class="text-xs font-semibold text-[var(--ink-primary)]">
                Includi nel patrimonio netto
              </div>
              <div class="text-[11px] text-[var(--ink-muted)]">
                I conti di questo tipo sommano al saldo totale principale
              </div>
            </div>
            <input
              v-model="editorIncludeInNetWorth"
              type="checkbox"
              class="h-4 w-4 accent-[#0066FF] rounded shrink-0"
            />
          </label>

          <!-- Color Swatch Picker (Zero Violet / Lavender) -->
          <div>
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">Colore</label>
            <div class="flex flex-wrap items-center gap-2">
              <button
                v-for="swatch in FINTECH_COLOR_PALETTE"
                :key="swatch.hex"
                type="button"
                :title="swatch.label"
                :aria-label="swatch.label"
                class="h-8 w-8 rounded-full border-2 transition-transform"
                :class="editorColor === swatch.hex ? 'scale-110 border-[var(--ink-primary)]' : 'border-transparent'"
                :style="{ backgroundColor: swatch.hex }"
                @click="editorColor = swatch.hex"
              />
            </div>
          </div>

          <!-- Curated 40+ Lucide Icon Picker -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-semibold text-[var(--ink-muted)]">
                Icona ({{ CURATED_ICON_OPTIONS.length }} disponibili)
              </label>
              <input
                v-model="iconSearch"
                type="text"
                placeholder="Filtra icona..."
                class="h-8 w-36 px-2.5 rounded-lg bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)]"
              />
            </div>

            <div class="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
              <button
                v-for="grp in ['Tutte', 'Finanza', 'Casa & Spesa', 'Trasporti', 'Vita & Lavoro'] as const"
                :key="grp"
                type="button"
                class="h-7 px-2.5 rounded-full text-[11px] font-semibold shrink-0 transition-colors"
                :class="
                  iconGroupFilter === grp
                    ? 'bg-[#0066FF] text-white'
                    : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                "
                @click="iconGroupFilter = grp"
              >
                {{ grp }}
              </button>
            </div>

            <div class="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-48 overflow-y-auto p-1.5 rounded-2xl bg-[var(--surface-subtle)]">
              <button
                v-for="opt in filteredIconOptions"
                :key="opt.id"
                type="button"
                :title="opt.label"
                :aria-label="opt.label"
                class="tactile-btn h-10 rounded-xl flex items-center justify-center transition-colors border"
                :class="
                  editorIcon === opt.id
                    ? 'bg-[var(--card-surface)] border-[#0066FF] shadow-xs'
                    : 'border-transparent hover:bg-[var(--card-surface)]/70 text-[var(--ink-secondary)]'
                "
                :style="editorIcon === opt.id ? { color: editorColor } : undefined"
                @click="editorIcon = opt.id"
              >
                <component :is="opt.component" class="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          <p v-if="editorError" class="text-xs font-medium text-[#E11D48]">
            {{ editorError }}
          </p>

          <button
            type="submit"
            :disabled="editorSaving"
            class="tactile-btn w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-50"
          >
            {{ editorSaving ? 'Salvataggio...' : editingEntityId ? 'Salva modifiche' : 'Crea elemento' }}
          </button>
        </form>
      </div>
    </Teleport>

    <!-- Safe Deletion Guard Modal -->
    <Teleport to="body">
      <div
        v-if="deleteGuardState"
        class="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/45 backdrop-blur-xs"
        @click.self="deleteGuardState = null"
      >
        <div
          class="w-full md:max-w-[440px] liquid-glass rounded-t-3xl md:rounded-2xl p-6 space-y-4"
          style="padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        >
          <div class="flex items-start gap-3">
            <div class="h-10 w-10 rounded-2xl bg-[#D97706]/15 text-[#D97706] flex items-center justify-center shrink-0">
              <AlertTriangle class="h-5 w-5" />
            </div>
            <div>
              <h3 class="text-base font-semibold text-[var(--ink-primary)]">
                Elemento collegato a dati esistenti
              </h3>
              <p class="text-xs text-[var(--ink-secondary)] mt-1">
                <strong>{{ deleteGuardState.name }}</strong> è attualmente utilizzato da:
                <span v-if="deleteGuardState.usage.transactionsCount > 0">
                  {{ deleteGuardState.usage.transactionsCount }} movimenti
                </span>
                <span v-if="deleteGuardState.usage.accountsCount > 0">
                  {{ deleteGuardState.usage.accountsCount }} conti
                </span>
                <span v-if="deleteGuardState.usage.recurringRulesCount > 0">
                  · {{ deleteGuardState.usage.recurringRulesCount }} ricorrenze
                </span>
                <span v-if="deleteGuardState.usage.budgetsCount > 0">
                  · {{ deleteGuardState.usage.budgetsCount }} budget
                </span>.
              </p>
            </div>
          </div>

          <div v-if="reassignOptions.length > 0">
            <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
              Riassegna tutti i record collegati a:
            </label>
            <GlassSelect
              v-model="reassignTargetId"
              :options="reassignOptions"
              aria-label="Elemento sostitutivo"
            />
          </div>

          <div class="flex flex-col gap-2 pt-1">
            <button
              v-if="reassignOptions.length > 0"
              type="button"
              :disabled="deleteGuardBusy || !reassignTargetId"
              class="tactile-btn w-full h-11 rounded-xl bg-[#E11D48] text-white text-sm font-semibold disabled:opacity-50"
              @click="confirmReassignAndDelete"
            >
              {{ deleteGuardBusy ? 'Riassegnazione...' : 'Riassegna ed elimina' }}
            </button>

            <button
              type="button"
              :disabled="deleteGuardBusy"
              class="tactile-btn w-full h-11 rounded-xl bg-[var(--surface-subtle)] text-[var(--ink-primary)] text-sm font-semibold"
              @click="archiveInsteadOfDelete"
            >
              Archivia invece (mantieni storico)
            </button>

            <button
              type="button"
              class="tactile-btn w-full h-10 rounded-xl text-xs font-semibold text-[var(--ink-muted)]"
              @click="deleteGuardState = null"
            >
              Annulla
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
