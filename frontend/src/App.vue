<script setup lang="ts">
import AccountsOverviewCard from '@/components/AccountsOverviewCard.vue';
import AnalyticsView from '@/components/AnalyticsView.vue';
import AuthView from '@/components/AuthView.vue';
import BudgetAccountModals from '@/components/BudgetAccountModals.vue';
import BudgetProgressCard from '@/components/BudgetProgressCard.vue';
import CommandPaletteModal from '@/components/CommandPaletteModal.vue';
import CustomizationView from '@/components/CustomizationView.vue';
import DashboardView from '@/components/DashboardView.vue';
import DashboardCustomizerModal from '@/components/dashboard/DashboardCustomizerModal.vue';
import DesktopSidebar from '@/components/layout/DesktopSidebar.vue';
import MobileNavigation from '@/components/layout/MobileNavigation.vue';
import QuickTransactionModal from '@/components/QuickTransactionModal.vue';
import ReceiptPreviewModal from '@/components/ReceiptPreviewModal.vue';
import RecurringRuleModal from '@/components/RecurringRuleModal.vue';
import RecurringView from '@/components/RecurringView.vue';
import SecurityVaultModal from '@/components/SecurityVaultModal.vue';
import SettingsView from '@/components/SettingsView.vue';
import TransactionFeedCard from '@/components/TransactionFeedCard.vue';
import TransactionsView from '@/components/TransactionsView.vue';
import TransactionDetailModal from '@/components/transactions/TransactionDetailModal.vue';
import FloatingBatchActionBar from '@/components/ui/FloatingBatchActionBar.vue';
import LiquidContextMenu from '@/components/ui/LiquidContextMenu.vue';
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();
const { isOffline, isSyncingOrPending, syncLabel, selectNavTab } = useKeyboardShortcuts();
</script>

<template>
  <AuthView v-if="!authStore.isAuthenticated" />

  <div v-else class="min-h-dvh w-full flex">
    <DesktopSidebar
      :is-offline="isOffline"
      :is-syncing-or-pending="isSyncingOrPending"
      :sync-label="syncLabel"
      @select-tab="selectNavTab"
    />

    <div class="flex-1 min-w-0 flex flex-col">
      <MobileNavigation
        :is-offline="isOffline"
        :is-syncing-or-pending="isSyncingOrPending"
        :sync-label="syncLabel"
        @select-tab="selectNavTab"
      />

      <main class="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-8 py-5 sm:py-6 pb-28 md:pb-8">
        <DashboardView v-if="uiStore.activeTab === 'home'" />
        <TransactionsView v-else-if="uiStore.activeTab === 'transactions'" />
        <RecurringView v-else-if="uiStore.activeTab === 'recurring'" />
        <AnalyticsView v-else-if="uiStore.activeTab === 'analytics'" />

        <div v-else-if="uiStore.activeTab === 'budgets'" class="max-w-3xl mx-auto">
          <BudgetProgressCard />
        </div>

        <div v-else-if="uiStore.activeTab === 'accounts'" class="max-w-4xl mx-auto space-y-5">
          <AccountsOverviewCard />
          <TransactionFeedCard :dashboard-limit="8" />
        </div>

        <CustomizationView v-else-if="uiStore.activeTab === 'customize'" class="max-w-5xl mx-auto" />
        <SettingsView v-else-if="uiStore.activeTab === 'settings'" class="max-w-5xl mx-auto" />
      </main>
    </div>

    <QuickTransactionModal />
    <CommandPaletteModal />
    <BudgetAccountModals />
    <RecurringRuleModal />
    <TransactionDetailModal />
    <ReceiptPreviewModal />
    <SecurityVaultModal />
    <DashboardCustomizerModal />
    <FloatingBatchActionBar />
    <LiquidContextMenu />
  </div>
</template>
