<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  FolderPlus,
  Pencil,
  Plus,
} from 'lucide-vue-next';
import AccountArchiveGuardModal from '@/components/accounts/AccountArchiveGuardModal.vue';
import AccountPocketsSection from '@/components/accounts/AccountPocketsSection.vue';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';
import { useUiStore } from '@/stores/ui';
import type { Account } from '@/types/models';
import { resolveCategoryIcon } from '@/utils/icons';

const financeStore = useFinanceStore();
const uiStore = useUiStore();

const archiveTarget = ref<Account | null>(null);
const archiveTargetChildren = computed(() =>
  archiveTarget.value ? financeStore.childrenByParentId.get(archiveTarget.value.id) ?? [] : [],
);
const canArchiveTargetWithChildren = computed(
  () => financeStore.activeAccounts.length - archiveTargetChildren.value.length > 1,
);

function accountTypeLabel(acc: Account): string {
  const customType = financeStore.resolveAccountType(acc);
  if (customType) return customType.name;
  switch (acc.type) {
    case 'checking': return 'Conto corrente';
    case 'card': return 'Carta';
    case 'cash': return 'Contanti';
    case 'savings': return 'Risparmi';
    case 'investments': return 'Investimenti';
    case 'meal_vouchers': return 'Buoni pasto';
    default: return 'Conto';
  }
}

function accountIcon(acc: Account) {
  const customType = financeStore.resolveAccountType(acc);
  return resolveCategoryIcon(acc.icon || customType?.icon || 'landmark');
}

function childrenBalanceCents(parentId: string): number {
  const children = financeStore.childrenByParentId.get(parentId) ?? [];
  return children.reduce((sum, c) => sum + (financeStore.accountBalancesCents.get(c.id) ?? 0), 0);
}

function startTransferFromAccount(accountId: string): void {
  uiStore.selectedAccountId = accountId;
  uiStore.openQuickTransaction('transfer');
}

function requestArchiveAccount(acc: Account): void {
  const children = financeStore.childrenByParentId.get(acc.id) ?? [];
  if (children.length > 0) {
    archiveTarget.value = acc;
    return;
  }
  void financeStore.toggleArchiveAccount(acc.id);
}

async function confirmArchiveGuard(strategy: 'detach' | 'archive'): Promise<void> {
  if (!archiveTarget.value) return;
  const targetId = archiveTarget.value.id;
  archiveTarget.value = null;
  await financeStore.toggleArchiveAccount(targetId, strategy);
}
</script>

<template>
  <div class="space-y-5">
    <section class="fintech-card rounded-3xl p-5 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Patrimonio netto
          </div>
          <div class="tabular-nums text-2xl font-bold tracking-tight text-[var(--ink-primary)] mt-0.5">
            {{ formatCentsToEUR(financeStore.totalNetWorthCents) }}
          </div>
          <div
            v-if="financeStore.excludedNetWorthCents !== 0"
            class="tabular-nums text-xs text-[var(--ink-muted)] mt-0.5"
          >
            + {{ formatCentsToEUR(financeStore.excludedNetWorthCents) }} in conti esclusi
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button
            v-if="financeStore.activeAccounts.length >= 2"
            type="button"
            class="tactile-btn h-10 px-3.5 rounded-full bg-[var(--surface-subtle)] hover:bg-[#0066FF]/10 text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5"
            @click="uiStore.openQuickTransaction('transfer')"
          >
            <ArrowLeftRight class="h-3.5 w-3.5" />
            Giroconto
          </button>
          <button
            type="button"
            class="tactile-btn h-10 px-3.5 rounded-full bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-xs font-semibold text-white inline-flex items-center gap-1.5"
            @click="uiStore.openAccountModal(null)"
          >
            <Plus class="h-3.5 w-3.5" />
            Nuovo conto
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        <div
          v-for="acc in financeStore.rootActiveAccounts"
          :key="acc.id"
          class="interactive-card rounded-2xl p-4 border transition-colors"
          :class="
            uiStore.selectedAccountId === acc.id
              ? 'bg-[#0066FF]/8 border-[#0066FF]/40'
              : 'bg-[var(--surface-subtle)] border-transparent'
          "
        >
          <div class="flex items-start justify-between gap-3">
            <button
              type="button"
              class="flex items-center gap-2.5 min-w-0 flex-1 text-left"
              @click="
                uiStore.selectedAccountId =
                  uiStore.selectedAccountId === acc.id ? 'all' : acc.id
              "
            >
              <span
                class="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                :style="{
                  backgroundColor: `${acc.color || '#0066FF'}1A`,
                  color: acc.color || '#0066FF',
                }"
              >
                <component :is="accountIcon(acc)" class="h-4.5 w-4.5" />
              </span>
              <div class="min-w-0">
                <div class="text-sm font-semibold text-[var(--ink-primary)] truncate">
                  {{ acc.name }}
                </div>
                <div class="flex items-center flex-wrap gap-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  <span>{{ accountTypeLabel(acc) }}</span>
                  <span
                    v-if="!financeStore.isAccountIncludedInNetWorth(acc)"
                    class="px-1.5 py-0.5 rounded bg-[#D97706]/12 text-[#D97706] text-[10px] font-semibold"
                  >
                    Escluso
                  </span>
                </div>
              </div>
            </button>

            <div class="text-right shrink-0 tabular-nums">
              <div class="text-sm font-bold text-[var(--ink-primary)]">
                {{
                  formatCentsToEUR(
                    (financeStore.childrenByParentId.get(acc.id)?.length ?? 0) > 0
                      ? (financeStore.accountTotalWithChildrenCents.get(acc.id) ?? 0)
                      : (financeStore.accountBalancesCents.get(acc.id) ?? 0),
                  )
                }}
              </div>
              <div
                v-if="(financeStore.childrenByParentId.get(acc.id)?.length ?? 0) > 0"
                class="text-[11px] text-[var(--ink-muted)] space-y-0.5 mt-0.5"
              >
                <div>Disponibile: {{ formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0) }}</div>
                <div>In Pocket: {{ formatCentsToEUR(childrenBalanceCents(acc.id)) }}</div>
              </div>
              <div v-else class="text-[11px] text-[var(--ink-muted)]">
                Iniziale: {{ formatCentsToEUR(acc.initial_balance) }}
              </div>
            </div>
          </div>

          <AccountPocketsSection
            v-if="(financeStore.childrenByParentId.get(acc.id)?.length ?? 0) > 0"
            :parent-account="acc"
            :pockets="financeStore.childrenByParentId.get(acc.id) ?? []"
          />

          <div class="flex flex-wrap items-center justify-between gap-1.5 mt-3 pt-2.5 border-t border-[var(--card-border)]">
            <button
              type="button"
              class="tactile-btn h-8 px-2.5 rounded-full text-[11px] font-semibold text-[#0066FF] dark:text-[#3B82F6] hover:bg-[var(--card-surface)] inline-flex items-center gap-1"
              @click="uiStore.openAccountModal(null, acc.id)"
            >
              <FolderPlus class="h-3.5 w-3.5" />
              Nuovo Pocket
            </button>

            <div class="flex items-center gap-1">
              <button
                v-if="financeStore.activeAccounts.length >= 2"
                type="button"
                aria-label="Giroconto da questo conto"
                class="tactile-btn h-8 px-2.5 rounded-full text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--card-surface)] inline-flex items-center gap-1"
                @click="startTransferFromAccount(acc.id)"
              >
                <ArrowLeftRight class="h-3 w-3" />
                Trasferisci
              </button>
              <button
                type="button"
                aria-label="Modifica conto"
                class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#0066FF] hover:bg-[var(--card-surface)]"
                @click="uiStore.openAccountModal(acc.id)"
              >
                <Pencil class="h-3.5 w-3.5" />
              </button>
              <button
                v-if="financeStore.activeAccounts.length > 1"
                type="button"
                aria-label="Archivia conto"
                class="tactile-btn h-8 w-8 rounded-full flex items-center justify-center text-[var(--ink-muted)] hover:text-[#D97706] hover:bg-[var(--card-surface)]"
                @click="requestArchiveAccount(acc)"
              >
                <Archive class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section v-if="financeStore.archivedAccounts.length > 0" class="fintech-card rounded-3xl p-5 sm:p-6">
      <h3 class="text-sm font-semibold text-[var(--ink-muted)] uppercase tracking-wider mb-3">
        Conti archiviati
      </h3>
      <div class="divide-y divide-[var(--card-border)]">
        <div
          v-for="acc in financeStore.archivedAccounts"
          :key="acc.id"
          class="py-3 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0 opacity-75">
            <span class="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 bg-[var(--surface-subtle)] text-[var(--ink-muted)]">
              <component :is="accountIcon(acc)" class="h-4 w-4" />
            </span>
            <div class="min-w-0">
              <div class="text-sm font-medium text-[var(--ink-primary)] truncate">{{ acc.name }}</div>
              <div class="text-xs text-[var(--ink-muted)] tabular-nums">
                {{ formatCentsToEUR(financeStore.accountBalancesCents.get(acc.id) ?? 0) }}
              </div>
            </div>
          </div>
          <button
            type="button"
            class="tactile-btn h-9 px-3 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5"
            @click="financeStore.toggleArchiveAccount(acc.id)"
          >
            <ArchiveRestore class="h-3.5 w-3.5" />
            Ripristina
          </button>
        </div>
      </div>
    </section>

    <AccountArchiveGuardModal
      :account="archiveTarget"
      :children="archiveTargetChildren"
      :can-archive-all="canArchiveTargetWithChildren"
      @close="archiveTarget = null"
      @confirm="confirmArchiveGuard"
    />
  </div>
</template>
