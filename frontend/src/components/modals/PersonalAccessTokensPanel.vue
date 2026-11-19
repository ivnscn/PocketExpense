<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { Check, Copy, Download, Eye, EyeOff, KeyRound, Plus, Trash2 } from 'lucide-vue-next';
import GlassSelect from '@/components/ui/GlassSelect.vue';
import {
  type CreatePatResult,
  PAT_EXPIRY_OPTIONS,
  PAT_SCOPE_OPTIONS,
  createPersonalAccessToken,
  downloadMcpBundleFile,
  formatPatShortDate,
  listPersonalAccessTokens,
  revokePersonalAccessToken,
} from '@/services/patService';
import { useAuthStore } from '@/stores/auth';
import type { PatScope, PersonalAccessTokenRecord } from '@/types/models';

const props = defineProps<{ isOpen: boolean }>();

const authStore = useAuthStore();
const tokens = ref<PersonalAccessTokenRecord[]>([]);
const isLoading = ref(false);
const isBusy = ref(false);
const revokingId = ref<string | null>(null);

const tokenName = ref('');
const scope = ref<PatScope>('read_only');
const expiryChoice = ref<'30' | '90' | '365' | 'never'>('90');
const needsKeyConfirm = ref(false);
const confirmPassphrase = ref('');
const showConfirmPassphrase = ref(false);

const createdResult = ref<CreatePatResult | null>(null);
const revealToken = ref(false);
const copiedWhat = ref<'token' | 'bundle' | null>(null);
const errorMsg = ref<string | null>(null);

async function refreshTokens(): Promise<void> {
  if (!authStore.user?.id) return;
  isLoading.value = true;
  try {
    needsKeyConfirm.value = !(await authStore.hasCachedMasterKey());
    tokens.value = await listPersonalAccessTokens(authStore.user.id);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Impossibile caricare i token API.';
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  if (props.isOpen) void refreshTokens();
});

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      void refreshTokens();
    } else {
      createdResult.value = null;
      revealToken.value = false;
      confirmPassphrase.value = '';
      showConfirmPassphrase.value = false;
      errorMsg.value = null;
    }
  },
);

async function handleCreateToken(): Promise<void> {
  if (isBusy.value || !authStore.user) return;
  errorMsg.value = null;
  if (!tokenName.value.trim()) {
    errorMsg.value = 'Inserisci un nome per identificare il token.';
    return;
  }
  isBusy.value = true;
  try {
    if (needsKeyConfirm.value) {
      if (!confirmPassphrase.value) {
        errorMsg.value = 'Conferma la passphrase del vault per includere la chiave nel bundle.';
        return;
      }
      await authStore.exportRecoveryKey(confirmPassphrase.value);
      confirmPassphrase.value = '';
      needsKeyConfirm.value = false;
    }
    const days = expiryChoice.value === 'never' ? null : Number.parseInt(expiryChoice.value, 10);
    const res = await createPersonalAccessToken({
      userId: authStore.user.id,
      userEmail: String(authStore.user.email ?? ''),
      name: tokenName.value,
      scope: scope.value,
      expiresInDays: days,
      cryptoSalt: authStore.cryptoSalt,
      e2eeVerifier: authStore.e2eeVerifier,
    });
    createdResult.value = res;
    revealToken.value = false;
    tokens.value = [res.record, ...tokens.value];
    tokenName.value = '';
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Creazione token non riuscita.';
  } finally {
    isBusy.value = false;
  }
}

async function copyText(what: 'token' | 'bundle', text: string): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return;
  await navigator.clipboard.writeText(text);
  copiedWhat.value = what;
  setTimeout(() => {
    if (copiedWhat.value === what) copiedWhat.value = null;
  }, 2500);
}

async function handleRevoke(id: string): Promise<void> {
  if (revokingId.value) return;
  revokingId.value = id;
  errorMsg.value = null;
  try {
    await revokePersonalAccessToken(id);
    tokens.value = tokens.value.filter((t) => t.id !== id);
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : 'Revoca non riuscita.';
  } finally {
    revokingId.value = null;
  }
}
</script>

<template>
  <div class="space-y-4 pt-1">
    <form class="rounded-2xl p-3.5 bg-[var(--card-surface)] border border-[var(--card-border)] space-y-3" @submit.prevent="handleCreateToken">
      <div class="text-xs font-semibold text-[var(--ink-primary)]">Nuovo Personal Access Token (MCP / CLI)</div>

      <div>
        <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">Nome Client</label>
        <input
          v-model="tokenName"
          type="text"
          placeholder="es. Claude Desktop MCP, CLI Backup"
          class="w-full h-10 px-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
        />
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">Permessi</label>
          <GlassSelect v-model="scope" :options="PAT_SCOPE_OPTIONS" aria-label="Scope token" />
        </div>
        <div>
          <label class="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1">Scadenza</label>
          <GlassSelect v-model="expiryChoice" :options="PAT_EXPIRY_OPTIONS" aria-label="Scadenza token" />
        </div>
      </div>

      <div v-if="needsKeyConfirm">
        <label class="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">Conferma Passphrase Vault (per bundle)</label>
        <div class="relative">
          <input
            v-model="confirmPassphrase"
            :type="showConfirmPassphrase ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="••••••••"
            class="w-full h-10 pl-3 pr-10 rounded-xl bg-[var(--surface-subtle)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)]"
          />
          <button
            type="button"
            :aria-label="showConfirmPassphrase ? 'Nascondi passphrase' : 'Mostra passphrase'"
            class="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            @click="showConfirmPassphrase = !showConfirmPassphrase"
          >
            <EyeOff v-if="showConfirmPassphrase" class="h-4 w-4" />
            <Eye v-else class="h-4 w-4" />
          </button>
        </div>
      </div>

      <button
        type="submit"
        :disabled="isBusy"
        class="tactile-btn w-full h-10 rounded-xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
      >
        <Plus class="h-4 w-4" />
        <span>{{ isBusy ? 'Generazione...' : 'Genera Token & Bundle' }}</span>
      </button>
    </form>

    <div v-if="createdResult" class="rounded-2xl p-3.5 bg-[var(--card-surface)] border border-[#0D9488]/40 space-y-2.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-[11px] font-semibold uppercase tracking-wider text-[#0D9488]">Token generato · visibile una sola volta</span>
        <button type="button" class="text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)]" @click="createdResult = null; revealToken = false">Chiudi</button>
      </div>
      <div class="flex items-center gap-2 rounded-xl px-3 py-2 bg-[var(--surface-subtle)]">
        <code class="flex-1 min-w-0 font-mono text-xs break-all text-[var(--ink-primary)]">
          {{ revealToken ? createdResult.rawToken : `${createdResult.record.token_prefix}••••••••••••••••••••••••` }}
        </code>
        <button
          type="button"
          :aria-label="revealToken ? 'Nascondi token' : 'Mostra token'"
          class="h-8 w-8 rounded-lg shrink-0 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          @click="revealToken = !revealToken"
        >
          <EyeOff v-if="revealToken" class="h-4 w-4" />
          <Eye v-else class="h-4 w-4" />
        </button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button type="button" class="tactile-btn h-9 px-2.5 rounded-xl bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5" @click="copyText('token', createdResult.rawToken)">
          <Check v-if="copiedWhat === 'token'" class="h-3.5 w-3.5 text-[#0D9488]" />
          <Copy v-else class="h-3.5 w-3.5" />
          <span>{{ copiedWhat === 'token' ? 'Copiato!' : 'Copia Token' }}</span>
        </button>
        <button type="button" class="tactile-btn h-9 px-2.5 rounded-xl bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--ink-primary)] inline-flex items-center justify-center gap-1.5" @click="copyText('bundle', JSON.stringify(createdResult.bundle, null, 2))">
          <Check v-if="copiedWhat === 'bundle'" class="h-3.5 w-3.5 text-[#0D9488]" />
          <KeyRound v-else class="h-3.5 w-3.5" />
          <span>{{ copiedWhat === 'bundle' ? 'Copiato!' : 'Copia Bundle' }}</span>
        </button>
        <button type="button" class="tactile-btn h-9 px-2.5 rounded-xl bg-[#0066FF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5" @click="downloadMcpBundleFile(createdResult)">
          <Download class="h-3.5 w-3.5" />
          <span>Bundle .json</span>
        </button>
      </div>
    </div>

    <p v-if="errorMsg" class="rounded-xl px-3 py-2 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48]">{{ errorMsg }}</p>

    <div class="space-y-2">
      <div class="text-xs font-semibold text-[var(--ink-muted)]">Token Attivi ({{ tokens.length }})</div>
      <div v-if="isLoading" class="text-xs text-[var(--ink-muted)] py-2">Caricamento token...</div>
      <div v-else-if="tokens.length === 0" class="rounded-2xl p-3 bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-muted)]">
        Nessun Personal Access Token attivo.
      </div>
      <div v-for="item in tokens" :key="item.id" class="rounded-2xl p-3 bg-[var(--card-surface)] border border-[var(--card-border)] flex items-center justify-between gap-2.5">
        <div class="min-w-0 space-y-0.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs font-semibold text-[var(--ink-primary)] truncate">{{ item.name }}</span>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0" :class="item.scope === 'read_write' ? 'bg-[#0D9488]/12 text-[#0D9488]' : 'bg-[#0066FF]/12 text-[#0066FF] dark:text-[#3B82F6]'">
              {{ item.scope === 'read_write' ? 'Lettura & Scrittura' : 'Sola Lettura' }}
            </span>
          </div>
          <div class="text-[11px] text-[var(--ink-muted)] tabular-nums flex flex-wrap gap-x-2">
            <span class="font-mono">{{ item.token_prefix }}…</span>
            <span>Scade: {{ item.expires_at ? formatPatShortDate(item.expires_at) : 'Mai' }}</span>
            <span>Ultimo uso: {{ formatPatShortDate(item.last_used_at) }}</span>
          </div>
        </div>
        <button type="button" :disabled="revokingId === item.id" class="tactile-btn h-9 px-3 rounded-xl bg-[#E11D48]/10 text-[#E11D48] text-xs font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50" @click="handleRevoke(item.id)">
          <Trash2 class="h-3.5 w-3.5" />
          <span>Revoca</span>
        </button>
      </div>
    </div>
  </div>
</template>
