<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AlertTriangle } from 'lucide-vue-next';
import type { EditorEntityKind } from '@/components/customization/TaxonomyEditorModal.vue';
import GlassModal from '@/components/ui/GlassModal.vue';
import GlassSelect, { type GlassSelectOption } from '@/components/ui/GlassSelect.vue';
import { useFinanceStore, type UsageStats } from '@/stores/finance';
import { resolveCategoryIcon } from '@/utils/icons';

export interface DeleteGuardState {
  kind: EditorEntityKind;
  id: string;
  name: string;
  usage: UsageStats;
}

const props = defineProps<{
  guard: DeleteGuardState | null;
}>();

const emit = defineEmits<{ (e: 'close'): void }>();

const financeStore = useFinanceStore();
const reassignTargetId = ref('');
const busy = ref(false);

const reassignOptions = computed<GlassSelectOption[]>(() => {
  const g = props.guard;
  if (!g) return [];
  const list =
    g.kind === 'category'
      ? financeStore.activeCategories
      : g.kind === 'account_type'
        ? financeStore.activeAccountTypes
        : financeStore.activeTransactionTypes;
  return list
    .filter((item) => item.id !== g.id)
    .map((item) => ({
      value: item.id,
      label: item.name,
      icon: resolveCategoryIcon(item.icon),
      colorDot: item.color || '#0066FF',
    }));
});

watch(
  () => props.guard,
  (nextGuard) => {
    if (nextGuard) reassignTargetId.value = reassignOptions.value[0]?.value ?? '';
  },
);

async function confirmReassignAndDelete(): Promise<void> {
  if (!props.guard || !reassignTargetId.value || busy.value) return;
  busy.value = true;
  try {
    if (props.guard.kind === 'category') await financeStore.deleteCategory(props.guard.id, reassignTargetId.value);
    else if (props.guard.kind === 'account_type') await financeStore.deleteAccountType(props.guard.id, reassignTargetId.value);
    else await financeStore.deleteTransactionType(props.guard.id, reassignTargetId.value);
    emit('close');
  } finally {
    busy.value = false;
  }
}

async function archiveInsteadOfDelete(): Promise<void> {
  if (!props.guard || busy.value) return;
  busy.value = true;
  try {
    if (props.guard.kind === 'category') await financeStore.toggleArchiveCategory(props.guard.id);
    else if (props.guard.kind === 'account_type') await financeStore.toggleArchiveAccountType(props.guard.id);
    else await financeStore.toggleArchiveTransactionType(props.guard.id);
    emit('close');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <GlassModal :open="Boolean(guard)" max-width-class="md:max-w-[440px]" :closeable="true" @close="emit('close')">
    <template v-if="guard">
      <div class="flex items-start gap-3">
        <div class="h-10 w-10 rounded-2xl bg-[#D97706]/15 text-[#D97706] flex items-center justify-center shrink-0">
          <AlertTriangle class="h-5 w-5" />
        </div>
        <div>
          <h3 class="text-base font-semibold text-[var(--ink-primary)]">Elemento collegato a dati esistenti</h3>
          <p class="text-xs text-[var(--ink-secondary)] mt-1">
            <strong>{{ guard.name }}</strong> è attualmente utilizzato da:
            <span v-if="guard.usage.transactionsCount > 0">{{ guard.usage.transactionsCount }} movimenti</span>
            <span v-if="guard.usage.accountsCount > 0">{{ guard.usage.accountsCount }} conti</span>
            <span v-if="guard.usage.recurringRulesCount > 0"> · {{ guard.usage.recurringRulesCount }} ricorrenze</span>
            <span v-if="guard.usage.budgetsCount > 0"> · {{ guard.usage.budgetsCount }} budget</span>.
          </p>
        </div>
      </div>

      <div v-if="reassignOptions.length > 0">
        <label class="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
          Riassegna tutti i record collegati a:
        </label>
        <GlassSelect v-model="reassignTargetId" :options="reassignOptions" aria-label="Elemento sostitutivo" />
      </div>

      <div class="flex flex-col gap-2 pt-1">
        <button
          v-if="reassignOptions.length > 0"
          type="button"
          :disabled="busy || !reassignTargetId"
          class="tactile-btn w-full h-11 rounded-xl bg-[#E11D48] text-white text-sm font-semibold disabled:opacity-50"
          @click="confirmReassignAndDelete"
        >
          {{ busy ? 'Riassegnazione...' : 'Riassegna ed elimina' }}
        </button>
        <button
          type="button"
          :disabled="busy"
          class="tactile-btn w-full h-11 rounded-xl bg-[var(--surface-subtle)] text-[var(--ink-primary)] text-sm font-semibold"
          @click="archiveInsteadOfDelete"
        >
          Archivia invece (mantieni storico)
        </button>
        <button
          type="button"
          class="tactile-btn w-full h-10 rounded-xl text-xs font-semibold text-[var(--ink-muted)]"
          @click="emit('close')"
        >
          Annulla
        </button>
      </div>
    </template>
  </GlassModal>
</template>
