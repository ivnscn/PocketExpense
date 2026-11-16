<script setup lang="ts">
import { CalendarClock } from 'lucide-vue-next';
import { formatCentsToEUR } from '@/domain/money';
import { useFinanceStore } from '@/stores/finance';

const financeStore = useFinanceStore();
</script>

<template>
  <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
    <section class="fintech-card rounded-3xl p-5 flex flex-col justify-between gap-2">
      <span class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
        Impegno fisso mensile
      </span>
      <div class="tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
        {{ formatCentsToEUR(financeStore.recurringSummary.monthlyFixedCommitmentCents) }}
      </div>
      <div class="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
        <span>Normalizzato su base mensile</span>
        <span
          v-if="financeStore.recurringSummary.monthlyRecurringIncomeCents > 0"
          class="tabular-nums font-semibold text-[#0D9488]"
        >
          {{ formatCentsToEUR(financeStore.recurringSummary.monthlyRecurringIncomeCents, true) }}
        </span>
      </div>
    </section>

    <section class="fintech-card rounded-3xl p-5 flex flex-col justify-between gap-2">
      <span class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
        Prossimi 7 giorni
      </span>
      <div class="tabular-nums text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink-primary)]">
        {{ formatCentsToEUR(financeStore.recurringSummary.upcoming7DaysCents) }}
      </div>
      <div class="flex items-center gap-1.5 text-xs">
        <CalendarClock class="h-3.5 w-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
        <span class="tabular-nums font-medium text-[var(--ink-secondary)]">
          {{
            financeStore.recurringSummary.upcoming7DaysCount === 0
              ? 'Nessun addebito imminente'
              : financeStore.recurringSummary.upcoming7DaysCount === 1
                ? '1 addebito in arrivo'
                : `${financeStore.recurringSummary.upcoming7DaysCount} addebiti in arrivo`
          }}
        </span>
      </div>
    </section>

    <section class="fintech-card rounded-3xl p-5 flex flex-col justify-between gap-2">
      <span class="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
        Ricorrenze attive
      </span>
      <div class="flex items-baseline gap-4">
        <div>
          <div class="tabular-nums text-2xl font-bold text-[var(--ink-primary)]">
            {{ financeStore.recurringSummary.activeSubscriptionsCount }}
          </div>
          <div class="text-[11px] font-medium text-[var(--ink-muted)]">Abbonamenti</div>
        </div>
        <div class="h-8 w-px bg-[var(--card-border)]" />
        <div>
          <div class="tabular-nums text-2xl font-bold text-[var(--ink-primary)]">
            {{ financeStore.recurringSummary.activeDirectDebitsCount }}
          </div>
          <div class="text-[11px] font-medium text-[var(--ink-muted)]">Domiciliazioni</div>
        </div>
        <template v-if="financeStore.recurringSummary.activeIncomeRulesCount > 0">
          <div class="h-8 w-px bg-[var(--card-border)]" />
          <div>
            <div class="tabular-nums text-2xl font-bold text-[#0D9488]">
              {{ financeStore.recurringSummary.activeIncomeRulesCount }}
            </div>
            <div class="text-[11px] font-medium text-[var(--ink-muted)]">Entrate</div>
          </div>
        </template>
      </div>
      <div class="text-xs text-[var(--ink-muted)]">
        Esecuzione automatica giornaliera + sync offline
      </div>
    </section>
  </div>
</template>
