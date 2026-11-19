import { computed, ref } from 'vue';
import type { GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import { resolveCategoryIcon } from '@/utils/icons';

export function buildHierarchicalAccountOptions(
  financeStore: ReturnType<typeof useFinanceStore>,
  excludeId?: string,
  includeGroup = true,
): GlassSelectOption[] {
  const sortedRoots = [...financeStore.rootActiveAccounts].sort(
    (a, b) =>
      (financeStore.isAccountIncludedInNetWorth(a) ? 0 : 1) -
      (financeStore.isAccountIncludedInNetWorth(b) ? 0 : 1),
  );
  const list: GlassSelectOption[] = [];
  for (const root of sortedRoots) {
    const group = includeGroup
      ? financeStore.isAccountIncludedInNetWorth(root)
        ? 'Nel patrimonio'
        : 'Esclusi dal patrimonio'
      : undefined;
    if (root.id !== excludeId) {
      const rootType = financeStore.resolveAccountType(root);
      list.push({
        value: root.id,
        label: root.name,
        icon: resolveCategoryIcon(root.icon || rootType?.icon || 'landmark'),
        colorDot: root.color || rootType?.color || '#0066FF',
        badge: formatCentsToEUR(financeStore.accountBalancesCents.get(root.id) ?? 0),
        group,
      });
    }
    for (const child of financeStore.childrenByParentId.get(root.id) ?? []) {
      if (child.id === excludeId) continue;
      const childType = financeStore.resolveAccountType(child);
      list.push({
        value: child.id,
        label: child.name,
        subtitle: `Pocket di ${root.name}`,
        indent: root.id !== excludeId,
        icon: resolveCategoryIcon(child.icon || childType?.icon || 'piggy-bank'),
        colorDot: child.color || childType?.color || '#059669',
        badge: formatCentsToEUR(financeStore.accountBalancesCents.get(child.id) ?? 0),
        group,
      });
    }
  }
  return list;
}

export function useHeroAccountOptions() {
  const financeStore = useFinanceStore();
  const uiStore = useUiStore();

  const collapsedHeroParentIds = ref<Set<string>>(new Set());

  function toggleHeroParentCollapse(parentId: string): void {
    const next = new Set(collapsedHeroParentIds.value);
    if (next.has(parentId)) next.delete(parentId);
    else next.add(parentId);
    collapsedHeroParentIds.value = next;
  }

  const selectedAccount = computed(() =>
    uiStore.selectedAccountId === 'all'
      ? null
      : financeStore.accountById.get(uiStore.selectedAccountId) ?? null,
  );

  const selectedAccountChildren = computed(() =>
    selectedAccount.value
      ? financeStore.childrenByParentId.get(selectedAccount.value.id) ?? []
      : [],
  );

  const selectedParentAccount = computed(() =>
    selectedAccount.value?.parent_account
      ? financeStore.accountById.get(selectedAccount.value.parent_account) ?? null
      : null,
  );

  const accountOptions = computed<GlassSelectOption[]>(() => {
    const opts: GlassSelectOption[] = [
      {
        value: 'all',
        label: 'Patrimonio netto',
        badge: formatCentsToEUR(financeStore.totalNetWorthCents),
        group: 'Riepilogo',
      },
    ];
    const sortedRoots = [...financeStore.rootActiveAccounts].sort(
      (a, b) =>
        (financeStore.isAccountIncludedInNetWorth(a) ? 0 : 1) -
        (financeStore.isAccountIncludedInNetWorth(b) ? 0 : 1),
    );
    for (const root of sortedRoots) {
      const rootType = financeStore.resolveAccountType(root);
      const children = financeStore.childrenByParentId.get(root.id) ?? [];
      const hasChildren = children.length > 0;
      const group = financeStore.isAccountIncludedInNetWorth(root)
        ? 'Nel patrimonio'
        : 'Esclusi dal patrimonio';
      const ownCents = financeStore.accountBalancesCents.get(root.id) ?? 0;
      const totalCents = financeStore.accountTotalWithChildrenCents.get(root.id) ?? ownCents;
      opts.push({
        value: root.id,
        label: root.name,
        icon: resolveCategoryIcon(root.icon || rootType?.icon || 'landmark'),
        colorDot: root.color || rootType?.color || '#0066FF',
        badge: formatCentsToEUR(hasChildren ? totalCents : ownCents),
        subtitle: hasChildren ? `Disponibile: ${formatCentsToEUR(ownCents)}` : undefined,
        group,
        hasChildren,
        isCollapsed: collapsedHeroParentIds.value.has(root.id),
        onToggleCollapse: () => toggleHeroParentCollapse(root.id),
      });
      if (hasChildren && !collapsedHeroParentIds.value.has(root.id)) {
        for (const child of children) {
          const childType = financeStore.resolveAccountType(child);
          opts.push({
            value: child.id,
            label: child.name,
            icon: resolveCategoryIcon(child.icon || childType?.icon || 'piggy-bank'),
            colorDot: child.color || childType?.color || '#059669',
            badge: formatCentsToEUR(financeStore.accountBalancesCents.get(child.id) ?? 0),
            subtitle: !financeStore.isAccountIncludedInNetWorth(child)
              ? 'Escluso dal patrimonio'
              : undefined,
            group,
            indent: true,
          });
        }
      }
    }
    return opts;
  });

  const selectedAccountLabel = computed(() => {
    if (uiStore.selectedAccountId === 'all') {
      return financeStore.excludedNetWorthCents !== 0
        ? `Esclusi: ${formatCentsToEUR(financeStore.excludedNetWorthCents)}`
        : 'Patrimonio netto';
    }
    return selectedAccount.value?.name ?? 'Conto';
  });

  return {
    selectedAccount,
    selectedAccountChildren,
    selectedParentAccount,
    accountOptions,
    selectedAccountLabel,
  };
}
