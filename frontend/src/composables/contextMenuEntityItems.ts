import {
  Archive,
  ArchiveRestore,
  CheckSquare,
  Pencil,
  Trash2,
  X,
} from 'lucide-vue-next';
import type { ContextMenuHeaderMeta, ContextMenuItem } from '@/composables/contextMenuItems';
import type {
  ContextMenuState,
  SelectionScope,
  TaxonomyEntityKind,
} from '@/composables/useMultiSelection';
import { useFinanceStore } from '@/stores/finance';

export type TaxonomyScope = 'categories' | 'account_types' | 'transaction_types';

const SCOPE_TO_KIND: Record<TaxonomyScope, TaxonomyEntityKind> = {
  categories: 'category',
  account_types: 'account_type',
  transaction_types: 'transaction_type',
};

export function buildTaxonomyMenuHeader(deps: {
  menu: ContextMenuState;
  selectionCount: number;
  financeStore: ReturnType<typeof useFinanceStore>;
}): ContextMenuHeaderMeta | null {
  const { menu, selectionCount, financeStore } = deps;
  if (menu.isBatch) return { title: `${selectionCount} elementi selezionati`, positive: false };

  const id = menu.targetId;
  if (menu.scope === 'categories') {
    const entity = financeStore.categoryById.get(id);
    if (!entity) return null;
    const count = financeStore.getCategoryUsageStats(id).transactionsCount;
    return { title: entity.name, badge: `${count} movimenti`, positive: false };
  }
  if (menu.scope === 'account_types') {
    const entity = financeStore.accountTypeById.get(id);
    if (!entity) return null;
    const count = financeStore.getAccountTypeUsageStats(id).accountsCount;
    return { title: entity.name, badge: `${count} conti`, positive: false };
  }
  const entity = financeStore.transactionTypeById.get(id);
  if (!entity) return null;
  const count = financeStore.getTransactionTypeUsageStats(id).transactionsCount;
  return { title: entity.name, badge: `${count} movimenti`, positive: false };
}

export function buildTaxonomyMenuItems(deps: {
  menu: ContextMenuState;
  selectedIds: Set<string>;
  selectedEntities: Array<{ id: string; archived?: boolean }>;
  isItemSelected: (scope: SelectionScope, id: string) => boolean;
  toggleSelectItem: (scope: SelectionScope, id: string) => void;
  closeContextMenu: () => void;
  clearSelection: () => void;
  openTaxonomyEditor: (kind: TaxonomyEntityKind, entityId: string | null) => void;
  requestDeleteConfirmation: (scope: SelectionScope, ids: string[]) => void;
  financeStore: ReturnType<typeof useFinanceStore>;
}): ContextMenuItem[] {
  const {
    menu, selectedIds, selectedEntities, isItemSelected, toggleSelectItem,
    closeContextMenu, clearSelection, openTaxonomyEditor, requestDeleteConfirmation, financeStore,
  } = deps;
  const scope = menu.scope as TaxonomyScope;
  const kind = SCOPE_TO_KIND[scope];

  const setBatchArchived = async (ids: string[], archived: boolean) => {
    if (scope === 'categories') await financeStore.setCategoriesArchived(ids, archived);
    else if (scope === 'account_types') await financeStore.setAccountTypesArchived(ids, archived);
    else await financeStore.setTransactionTypesArchived(ids, archived);
  };

  if (menu.isBatch) {
    const ids = Array.from(selectedIds);
    const activeCount = selectedEntities.filter((e) => !e.archived).length;
    const archivedCount = selectedEntities.filter((e) => Boolean(e.archived)).length;
    const items: ContextMenuItem[] = [];
    if (activeCount > 0) {
      items.push({
        id: 'batch-archive-taxonomy',
        label: `Archivia ${activeCount} elementi`,
        icon: Archive,
        action: async () => { await setBatchArchived(ids, true); clearSelection(); },
      });
    }
    if (archivedCount > 0) {
      items.push({
        id: 'batch-restore-taxonomy',
        label: `Ripristina ${archivedCount} elementi`,
        icon: ArchiveRestore,
        action: async () => { await setBatchArchived(ids, false); clearSelection(); },
      });
    }
    items.push({
      id: 'batch-delete-taxonomy',
      label: `Elimina ${ids.length} elementi`,
      icon: Trash2,
      destructive: true,
      dividerBefore: items.length > 0,
      action: () => requestDeleteConfirmation(scope, ids),
    });
    items.push({
      id: 'clear-selection',
      label: 'Deseleziona tutto',
      icon: X,
      dividerBefore: true,
      action: () => clearSelection(),
    });
    return items;
  }

  const id = menu.targetId;
  const entity =
    scope === 'categories'
      ? financeStore.categoryById.get(id)
      : scope === 'account_types'
        ? financeStore.accountTypeById.get(id)
        : financeStore.transactionTypeById.get(id);
  const isArchived = Boolean(entity?.archived);
  const selected = isItemSelected(scope, id);

  return [
    { id: 'edit-taxonomy', label: 'Modifica', icon: Pencil, action: () => { closeContextMenu(); openTaxonomyEditor(kind, id); } },
    {
      id: 'archive-taxonomy',
      label: isArchived ? 'Ripristina' : 'Archivia',
      icon: isArchived ? ArchiveRestore : Archive,
      action: async () => {
        closeContextMenu();
        if (scope === 'categories') await financeStore.toggleArchiveCategory(id);
        else if (scope === 'account_types') await financeStore.toggleArchiveAccountType(id);
        else await financeStore.toggleArchiveTransactionType(id);
      },
    },
    { id: 'toggle-select-taxonomy', label: selected ? 'Deseleziona' : 'Seleziona', icon: CheckSquare, action: () => { closeContextMenu(); toggleSelectItem(scope, id); } },
    { id: 'delete-taxonomy', label: 'Elimina', icon: Trash2, destructive: true, dividerBefore: true, action: () => requestDeleteConfirmation(scope, [id]) },
  ];
}
