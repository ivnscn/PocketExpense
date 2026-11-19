import {
  Check,
  CheckSquare,
  Copy,
  Pause,
  Pencil,
  Play,
  Trash2,
  X,
} from 'lucide-vue-next';
import type { ContextMenuHeaderMeta, ContextMenuItem } from '@/composables/contextMenuItems';
import type { ContextMenuState, SelectionScope } from '@/composables/useMultiSelection';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { RecurringRule } from '@/types/models';

export function buildRecurringMenuHeader(deps: {
  menu: ContextMenuState;
  targetRule: RecurringRule | null;
  selectionCount: number;
  monthlyNetCents: number;
  financeStore: ReturnType<typeof useFinanceStore>;
}): ContextMenuHeaderMeta | null {
  const { menu, targetRule, selectionCount, monthlyNetCents, financeStore } = deps;
  if (menu.isBatch) {
    return {
      title: `${selectionCount} ricorrenze selezionate`,
      badge: `${formatCentsToEUR(monthlyNetCents, monthlyNetCents > 0)}/mese`,
      positive: monthlyNetCents > 0,
    };
  }
  if (!targetRule) return null;
  const accCents = financeStore.getRuleAccountCents(targetRule);
  const signedCents = targetRule.type === 'expense' ? -accCents : accCents;
  return {
    title: targetRule.name,
    badge: formatCentsToEUR(signedCents, targetRule.type === 'income'),
    positive: targetRule.type === 'income',
  };
}

export function buildRecurringMenuItems(deps: {
  menu: ContextMenuState;
  targetRule: RecurringRule | null;
  selectedIds: Set<string>;
  selectedRules: RecurringRule[];
  isItemSelected: (scope: SelectionScope, id: string) => boolean;
  toggleSelectItem: (scope: SelectionScope, id: string) => void;
  closeContextMenu: () => void;
  clearSelection: () => void;
  requestDeleteConfirmation: (scope: SelectionScope, ids: string[]) => void;
  financeStore: ReturnType<typeof useFinanceStore>;
  uiStore: ReturnType<typeof useUiStore>;
}): ContextMenuItem[] {
  const {
    menu, targetRule, selectedIds, selectedRules, isItemSelected, toggleSelectItem,
    closeContextMenu, clearSelection, requestDeleteConfirmation, financeStore, uiStore,
  } = deps;

  if (menu.isBatch) {
    const ids = Array.from(selectedIds);
    const activeCount = selectedRules.filter((r) => r.active).length;
    const pausedCount = selectedRules.filter((r) => !r.active).length;
    const items: ContextMenuItem[] = [];
    if (activeCount > 0) {
      items.push({
        id: 'batch-pause-recurring',
        label: `Metti in pausa ${activeCount} ricorrenze`,
        icon: Pause,
        action: async () => { await financeStore.setRecurringRulesActive(ids, false); clearSelection(); },
      });
    }
    if (pausedCount > 0) {
      items.push({
        id: 'batch-resume-recurring',
        label: `Riattiva ${pausedCount} ricorrenze`,
        icon: Play,
        action: async () => { await financeStore.setRecurringRulesActive(ids, true); clearSelection(); },
      });
    }
    items.push({
      id: 'batch-delete-recurring',
      label: `Elimina ${ids.length} ricorrenze`,
      icon: Trash2,
      destructive: true,
      dividerBefore: items.length > 0,
      action: () => requestDeleteConfirmation('recurring', ids),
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

  const ruleId = menu.targetId;
  const selected = isItemSelected('recurring', ruleId);
  const items: ContextMenuItem[] = [];
  if (targetRule && !targetRule.auto_post && targetRule.active) {
    items.push({
      id: 'run-due-recurring',
      label: 'Registra scadenza ora',
      icon: Check,
      action: async () => { closeContextMenu(); await financeStore.triggerRunDueRules(ruleId); },
    });
  }
  items.push(
    { id: 'edit-recurring', label: 'Modifica', icon: Pencil, action: () => { closeContextMenu(); uiStore.openRecurringModal(ruleId); } },
    { id: 'toggle-recurring', label: targetRule?.active === false ? 'Riattiva' : 'Metti in pausa', icon: targetRule?.active === false ? Play : Pause, action: async () => { closeContextMenu(); await financeStore.toggleRecurringRuleActive(ruleId); } },
    { id: 'dup-recurring', label: 'Duplica', icon: Copy, action: async () => { closeContextMenu(); await financeStore.duplicateRecurringRule(ruleId); } },
    { id: 'toggle-select-recurring', label: selected ? 'Deseleziona' : 'Seleziona', icon: CheckSquare, action: () => { closeContextMenu(); toggleSelectItem('recurring', ruleId); } },
    { id: 'delete-recurring', label: 'Elimina', icon: Trash2, destructive: true, dividerBefore: true, action: () => requestDeleteConfirmation('recurring', [ruleId]) },
  );
  return items;
}
