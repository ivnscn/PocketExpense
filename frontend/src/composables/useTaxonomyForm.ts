import { computed, ref, watch, type ComputedRef } from 'vue';
import type { GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import {
  useMultiSelection,
  type TaxonomyEntityKind,
} from '@/composables/useMultiSelection';
import { useFinanceStore } from '@/stores/finance';
import type {
  Category,
  CategoryType,
  CustomAccountType,
  CustomTransactionType,
} from '@/types/models';
import { CURATED_ICON_OPTIONS, resolveCategoryIcon } from '@/utils/icons';

export const ICON_GROUPS = ['Tutte', 'Finanza', 'Casa & Spesa', 'Trasporti', 'Vita & Lavoro'] as const;
export type IconGroupFilter = (typeof ICON_GROUPS)[number];

export function useTaxonomyForm(
  props: {
    open: boolean;
    kind: TaxonomyEntityKind;
    editingEntity: Category | CustomAccountType | CustomTransactionType | null;
  },
  onClose: () => void,
) {
  const financeStore = useFinanceStore();
  const { requestDeleteConfirmation } = useMultiSelection();

  const name = ref('');
  const direction = ref<CategoryType>('expense');
  const parentCategoryId = ref('');
  const icon = ref('tag');
  const color = ref('#0066FF');
  const includeInNetWorth = ref(true);
  const errorMsg = ref<string | null>(null);
  const saving = ref(false);
  const iconSearch = ref('');
  const iconGroupFilter = ref<IconGroupFilter>('Tutte');

  watch(
    () => [props.open, props.kind, props.editingEntity] as const,
    ([isOpen]) => {
      if (!isOpen) return;
      errorMsg.value = null;
      iconSearch.value = '';
      iconGroupFilter.value = 'Tutte';
      const e = props.editingEntity;
      if (!e) {
        name.value = '';
        direction.value = 'expense';
        parentCategoryId.value = '';
        icon.value =
          props.kind === 'category'
            ? 'shopping-cart'
            : props.kind === 'account_type'
              ? 'landmark'
              : 'sliders-horizontal';
        color.value = props.kind === 'transaction_type' ? '#0284C7' : '#0066FF';
        includeInNetWorth.value = true;
        return;
      }
      name.value = e.name;
      icon.value = e.icon || (props.kind === 'account_type' ? 'landmark' : 'tag');
      color.value = e.color || '#0066FF';
      if (props.kind === 'category') {
        const cat = e as Category;
        direction.value = cat.type;
        parentCategoryId.value = cat.parent || '';
      } else if (props.kind === 'account_type') {
        includeInNetWorth.value = (e as CustomAccountType).include_in_net_worth;
      } else {
        direction.value = (e as CustomTransactionType).applies_to;
      }
    },
  );

  const modalTitle = computed(() => {
    const edit = Boolean(props.editingEntity);
    if (props.kind === 'category') return edit ? 'Modifica Categoria' : 'Nuova Categoria';
    if (props.kind === 'account_type') return edit ? 'Modifica Tipo di Conto' : 'Nuovo Tipo di Conto';
    return edit ? 'Modifica Tipo di Spesa' : 'Nuovo Tipo di Spesa';
  });

  const filteredIconOptions = computed(() => {
    const q = iconSearch.value.trim().toLowerCase();
    return CURATED_ICON_OPTIONS.filter((opt) => {
      if (iconGroupFilter.value !== 'Tutte' && opt.group !== iconGroupFilter.value) return false;
      return !q || opt.label.toLowerCase().includes(q) || opt.id.toLowerCase().includes(q);
    });
  });

  const parentCategoryOptions: ComputedRef<GlassSelectOption[]> = computed(() => [
    { value: '', label: 'Categoria principale (nessun genitore)' },
    ...financeStore.activeCategories
      .filter((c) => c.id !== props.editingEntity?.id && !c.parent)
      .map((c) => ({
        value: c.id,
        label: c.name,
        icon: resolveCategoryIcon(c.icon),
        colorDot: c.color || '#0066FF',
      })),
  ]);

  const isEditingArchived = computed(() => Boolean(props.editingEntity?.archived));

  async function saveEditor(): Promise<void> {
    if (saving.value) return;
    errorMsg.value = null;
    if (!name.value.trim()) { errorMsg.value = 'Inserisci un nome valido.'; return; }

    saving.value = true;
    try {
      const id = props.editingEntity?.id;
      if (props.kind === 'category') {
        const data = { name: name.value, type: direction.value, icon: icon.value, color: color.value, parent: parentCategoryId.value };
        if (id) await financeStore.updateCategory(id, data);
        else await financeStore.createCategory(data);
      } else if (props.kind === 'account_type') {
        const data = { name: name.value, icon: icon.value, color: color.value, includeInNetWorth: includeInNetWorth.value };
        if (id) await financeStore.updateAccountType(id, data);
        else await financeStore.createAccountType(data);
      } else {
        const data = { name: name.value, appliesTo: direction.value, icon: icon.value, color: color.value };
        if (id) await financeStore.updateTransactionType(id, data);
        else await financeStore.createTransactionType(data);
      }
      onClose();
    } catch (err) {
      errorMsg.value = err instanceof Error ? err.message : 'Errore nel salvataggio.';
    } finally {
      saving.value = false;
    }
  }

  async function toggleArchiveEditing(): Promise<void> {
    if (!props.editingEntity || saving.value) return;
    saving.value = true;
    try {
      const id = props.editingEntity.id;
      if (props.kind === 'category') await financeStore.toggleArchiveCategory(id);
      else if (props.kind === 'account_type') await financeStore.toggleArchiveAccountType(id);
      else await financeStore.toggleArchiveTransactionType(id);
      onClose();
    } finally {
      saving.value = false;
    }
  }

  function requestDeleteEditing(): void {
    if (!props.editingEntity || saving.value) return;
    const scope =
      props.kind === 'category'
        ? 'categories'
        : props.kind === 'account_type'
          ? 'account_types'
          : 'transaction_types';
    const id = props.editingEntity.id;
    onClose();
    requestDeleteConfirmation(scope, [id]);
  }

  return {
    name, direction, parentCategoryId, icon, color, includeInNetWorth, errorMsg, saving,
    iconSearch, iconGroupFilter, modalTitle, filteredIconOptions, parentCategoryOptions,
    isEditingArchived, saveEditor, toggleArchiveEditing, requestDeleteEditing,
  };
}
