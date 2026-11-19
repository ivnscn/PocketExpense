<script setup lang="ts">
import { Archive, ArchiveRestore, Trash2 } from 'lucide-vue-next';
import GlassModal from '@/components/ui/GlassModal.vue';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import type { TaxonomyEntityKind } from '@/composables/useMultiSelection';
import { ICON_GROUPS, useTaxonomyForm } from '@/composables/useTaxonomyForm';
import type { Category, CustomAccountType, CustomTransactionType } from '@/types/models';
import { CURATED_ICON_OPTIONS, FINTECH_COLOR_PALETTE, resolveCategoryIcon } from '@/utils/icons';

export type EditorEntityKind = TaxonomyEntityKind;

const props = defineProps<{
  open: boolean;
  kind: EditorEntityKind;
  editingEntity: Category | CustomAccountType | CustomTransactionType | null;
}>();

const emit = defineEmits<{ (e: 'close'): void }>();

const {
  name, direction, parentCategoryId, icon, color, includeInNetWorth, errorMsg, saving,
  iconSearch, iconGroupFilter, modalTitle, filteredIconOptions, parentCategoryOptions,
  isEditingArchived, saveEditor, toggleArchiveEditing, requestDeleteEditing,
} = useTaxonomyForm(props, () => emit('close'));
</script>

<template>
  <GlassModal :open="open" :title="modalTitle" max-width-class="md:max-w-[520px]" @close="emit('close')">
    <form class="space-y-4" @submit.prevent="saveEditor">
      <div class="flex items-center gap-3 rounded-2xl p-3 bg-[var(--surface-subtle)]">
        <div
          class="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0"
          :style="{ backgroundColor: `${color}1A`, color }"
        >
          <component :is="resolveCategoryIcon(icon)" class="h-5 w-5" />
        </div>
        <div class="min-w-0">
          <div class="text-sm font-semibold text-[var(--ink-primary)] truncate">
            {{ name.trim() || 'Anteprima elemento' }}
          </div>
          <div class="text-[11px] text-[var(--ink-muted)]">Icona e colore sincronizzati e cifrati E2EE</div>
        </div>
      </div>

      <div>
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Nome</label>
        <input
          v-model="name"
          type="text"
          maxlength="60"
          placeholder="Es. Animali, Buoni Pasto, Spesa Fissa..."
          class="w-full h-11 px-3 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
        />
      </div>

      <div v-if="kind === 'category' || kind === 'transaction_type'">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1.5">Direzione / Applicabile a</label>
        <div class="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)]">
          <button
            v-for="dir in [{ id: 'expense', label: 'Uscita' }, { id: 'income', label: 'Entrata' }, { id: 'both', label: 'Entrambe' }] as const"
            :key="dir.id"
            type="button"
            class="h-9 rounded-lg text-xs font-semibold transition-colors"
            :class="direction === dir.id ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-xs' : 'text-[var(--ink-muted)]'"
            @click="direction = dir.id"
          >
            {{ dir.label }}
          </button>
        </div>
      </div>

      <div v-if="kind === 'category'">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">Categoria genitore (opzionale)</label>
        <GlassSelect v-model="parentCategoryId" :options="parentCategoryOptions" aria-label="Categoria genitore" />
      </div>

      <label v-if="kind === 'account_type'" class="flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 bg-[var(--surface-subtle)] cursor-pointer">
        <div>
          <div class="text-xs font-semibold text-[var(--ink-primary)]">Includi nel patrimonio netto</div>
          <div class="text-[11px] text-[var(--ink-muted)]">I conti di questo tipo sommano al saldo totale principale</div>
        </div>
        <input v-model="includeInNetWorth" type="checkbox" class="h-4 w-4 accent-[#0066FF] rounded shrink-0" />
      </label>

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
            :class="color === swatch.hex ? 'scale-110 border-[var(--ink-primary)]' : 'border-transparent'"
            :style="{ backgroundColor: swatch.hex }"
            @click="color = swatch.hex"
          />
        </div>
      </div>

      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <label class="text-xs font-semibold text-[var(--ink-muted)]">Icona ({{ CURATED_ICON_OPTIONS.length }} disponibili)</label>
          <input
            v-model="iconSearch"
            type="text"
            placeholder="Filtra icona..."
            class="h-8 w-36 px-2.5 rounded-lg bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-primary)]"
          />
        </div>

        <div class="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          <button
            v-for="grp in ICON_GROUPS"
            :key="grp"
            type="button"
            class="h-7 px-2.5 rounded-full text-[11px] font-semibold shrink-0 transition-colors"
            :class="iconGroupFilter === grp ? 'bg-[#0066FF] text-white' : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'"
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
            :class="icon === opt.id ? 'bg-[var(--card-surface)] border-[#0066FF] shadow-xs' : 'border-transparent hover:bg-[var(--card-surface)]/70 text-[var(--ink-secondary)]'"
            :style="icon === opt.id ? { color } : undefined"
            @click="icon = opt.id"
          >
            <component :is="opt.component" class="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      <p v-if="errorMsg" class="text-xs font-medium text-[#E11D48]">{{ errorMsg }}</p>

      <div class="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
        <template v-if="editingEntity">
          <button
            type="button"
            :disabled="saving"
            class="tactile-btn h-11 px-3.5 rounded-xl bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            @click="toggleArchiveEditing"
          >
            <ArchiveRestore v-if="isEditingArchived" class="h-4 w-4 text-[#0D9488]" />
            <Archive v-else class="h-4 w-4" />
            <span>{{ isEditingArchived ? 'Ripristina' : 'Archivia' }}</span>
          </button>
          <button
            type="button"
            :disabled="saving"
            class="tactile-btn h-11 px-3.5 rounded-xl bg-[#E11D48]/10 text-[#E11D48] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            @click="requestDeleteEditing"
          >
            <Trash2 class="h-4 w-4" />
            <span>Elimina</span>
          </button>
        </template>
        <button
          type="submit"
          :disabled="saving"
          class="tactile-btn flex-1 min-w-[140px] h-11 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-sm font-semibold disabled:opacity-50"
        >
          {{ saving ? 'Salvataggio...' : editingEntity ? 'Salva modifiche' : 'Crea elemento' }}
        </button>
      </div>
    </form>
  </GlassModal>
</template>
