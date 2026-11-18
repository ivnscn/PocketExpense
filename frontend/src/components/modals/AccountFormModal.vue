<script setup lang="ts">
import GlassModal from '@/components/ui/GlassModal.vue';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import { CURRENCY_OPTIONS, useAccountForm } from '@/composables/useAccountForm';
import { FINTECH_COLOR_PALETTE } from '@/utils/icons';

const ACCOUNT_COLOR_CHOICES = FINTECH_COLOR_PALETTE.slice(0, 10);

const {
  uiStore,
  accountName,
  accountTypeId,
  parentAccountId,
  accountCurrency,
  accountInitialInput,
  accountColor,
  accountIncludeInNetWorth,
  accountError,
  accountTypeOptions,
  parentAccountOptions,
  editingAccount,
  editingAccountHasChildren,
  closeAccountModal,
  submitAccount,
} = useAccountForm();
</script>

<template>
  <GlassModal
    :open="uiStore.isAccountModalOpen"
    :title="
      editingAccount
        ? (parentAccountId ? 'Modifica Pocket / Sottoconto' : 'Modifica Conto')
        : (parentAccountId ? 'Nuovo Pocket / Sottoconto' : 'Nuovo Conto')
    "
    max-width-class="md:max-w-[440px]"
    @close="closeAccountModal"
  >
    <form class="space-y-4" @submit.prevent="submitAccount">
      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Nome conto</label>
        <input
          v-model="accountName"
          type="text"
          placeholder="Es. Carta Revolut, Pocket Vacanze"
          class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Tipo di conto</label>
        <GlassSelect v-model="accountTypeId" :options="accountTypeOptions" aria-label="Tipo conto" />
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Conto principale (opzionale)
        </label>
        <GlassSelect
          v-model="parentAccountId"
          :options="parentAccountOptions"
          :disabled="editingAccountHasChildren"
          aria-label="Conto principale"
        />
        <p v-if="editingAccountHasChildren" class="mt-1 text-[11px] text-[var(--ink-muted)]">
          Questo conto ha già dei pocket collegati e non può diventare un sottoconto.
        </p>
      </div>

      <div class="grid grid-cols-3 gap-3">
        <div class="col-span-2">
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
            Saldo iniziale ({{ accountCurrency }})
          </label>
          <input
            v-model="accountInitialInput"
            type="text"
            inputmode="decimal"
            placeholder="0,00"
            class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm tabular-nums text-[var(--ink-primary)]"
          />
        </div>
        <div>
          <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Valuta</label>
          <GlassSelect
            v-model="accountCurrency"
            :options="CURRENCY_OPTIONS"
            aria-label="Valuta conto"
            :min-popover-width="150"
          />
        </div>
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">Colore</label>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="swatch in ACCOUNT_COLOR_CHOICES"
            :key="swatch.hex"
            type="button"
            :aria-label="swatch.label"
            class="h-8 w-8 rounded-full border-2 transition-transform"
            :class="accountColor === swatch.hex ? 'scale-110 border-[var(--ink-primary)]' : 'border-transparent'"
            :style="{ backgroundColor: swatch.hex }"
            @click="accountColor = swatch.hex"
          />
        </div>
      </div>

      <label class="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)] cursor-pointer">
        <div>
          <div class="text-xs font-semibold text-[var(--ink-primary)]">Includi nel patrimonio netto</div>
          <div class="text-[11px] text-[var(--ink-muted)]">
            Disattiva per buoni pasto o salvadanai separati
          </div>
        </div>
        <input
          v-model="accountIncludeInNetWorth"
          type="checkbox"
          class="h-4 w-4 accent-[#0066FF] rounded shrink-0"
        />
      </label>

      <p v-if="accountError" class="text-xs font-medium text-[#E11D48]">{{ accountError }}</p>

      <button type="submit" class="tactile-btn w-full h-11 rounded-xl bg-[#0066FF] text-white text-sm font-semibold">
        {{ editingAccount ? 'Salva modifiche' : 'Crea conto' }}
      </button>
    </form>
  </GlassModal>
</template>
