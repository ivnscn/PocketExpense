<script setup lang="ts">
import BudgetProgressCard from '@/components/BudgetProgressCard.vue';
import CashflowChartCard from '@/components/CashflowChartCard.vue';
import HeroBalanceCard from '@/components/HeroBalanceCard.vue';
import TransactionFeedCard from '@/components/TransactionFeedCard.vue';
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4 md:gap-5 items-start">
    <div class="md:col-span-1 xl:col-span-5 space-y-4 md:space-y-5">
      <HeroBalanceCard />
      <BudgetProgressCard />
    </div>
    <div class="md:col-span-1 xl:col-span-7 space-y-4 md:space-y-5">
      <CashflowChartCard />
      <TransactionFeedCard />
    </div>
  </div>
</template>
