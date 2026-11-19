<script setup lang="ts">
import { onMounted, ref } from 'vue';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Wallet,
} from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();

const mode = ref<'login' | 'register'>('login');
const name = ref('');
const email = ref('');
const password = ref('');
const passwordConfirm = ref('');
const showPassword = ref(false);
const showPasswordConfirm = ref(false);
const showOidcGuide = ref(false);
const localError = ref<string | null>(null);

onMounted(() => {
  void authStore.loadAuthMethods();
});

async function handleSubmit(): Promise<void> {
  localError.value = null;
  if (!email.value.trim() || !password.value) {
    localError.value = 'Inserisci email e password.';
    return;
  }
  if (mode.value === 'register') {
    if (!name.value.trim()) {
      localError.value = 'Inserisci il tuo nome.';
      return;
    }
    if (password.value.length < 8) {
      localError.value = 'La password deve avere almeno 8 caratteri.';
      return;
    }
    if (password.value !== passwordConfirm.value) {
      localError.value = 'Le password non corrispondono.';
      return;
    }
    await authStore.register(name.value, email.value, password.value, passwordConfirm.value);
  } else {
    await authStore.login(email.value, password.value);
  }
}

async function handleSsoLogin(providerName?: string): Promise<void> {
  localError.value = null;
  if (providerName) {
    await authStore.loginWithOAuth2(providerName);
    return;
  }
  await authStore.loadAuthMethods();
  const first = authStore.oauthProviders[0];
  if (first) {
    showOidcGuide.value = false;
    await authStore.loginWithOAuth2(first.name);
    return;
  }
  showOidcGuide.value = !showOidcGuide.value;
}
</script>

<template>
  <div
    class="min-h-dvh w-full flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden"
    style="padding-top: max(2rem, env(safe-area-inset-top)); padding-bottom: max(2rem, env(safe-area-inset-bottom));"
  >
    <div aria-hidden="true" class="pointer-events-none fixed inset-0 overflow-hidden">
      <div class="absolute -top-28 -right-24 h-96 w-96 rounded-full blur-3xl opacity-20 dark:opacity-15" style="background: radial-gradient(circle, #0066FF 0%, transparent 70%);" />
      <div class="absolute -bottom-32 -left-24 h-96 w-96 rounded-full blur-3xl opacity-15 dark:opacity-10" style="background: radial-gradient(circle, #0D9488 0%, transparent 70%);" />
    </div>

    <button
      type="button"
      aria-label="Cambia tema"
      class="tactile-btn fixed top-4 right-4 z-20 h-11 w-11 rounded-full liquid-glass flex items-center justify-center text-[var(--ink-primary)]"
      style="top: max(1rem, env(safe-area-inset-top));"
      @click="uiStore.cycleThemeMode()"
    >
      <Sun v-if="uiStore.isDark" class="h-5 w-5" />
      <Moon v-else class="h-5 w-5" />
    </button>

    <div class="w-full max-w-[420px] relative z-10">
      <div class="flex items-center gap-3 mb-7 justify-center">
        <div class="h-12 w-12 rounded-2xl bg-[#0066FF] flex items-center justify-center text-white shadow-lg shadow-[#0066FF]/25">
          <Wallet class="h-6 w-6" />
        </div>
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">PocketExpense</h1>
          <p class="text-xs font-medium text-[var(--ink-muted)]">Local-First Personal Finance</p>
        </div>
      </div>

      <div class="liquid-glass rounded-3xl p-6 sm:p-7">
        <div class="grid grid-cols-2 gap-1 p-1 rounded-2xl mb-6" style="background-color: var(--surface-subtle);">
          <button
            type="button"
            class="tactile-btn h-10 rounded-xl text-sm font-semibold transition-colors"
            :class="mode === 'login' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-sm' : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'"
            @click="mode = 'login'; localError = null"
          >
            Accedi
          </button>
          <button
            type="button"
            class="tactile-btn h-10 rounded-xl text-sm font-semibold transition-colors"
            :class="mode === 'register' ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-sm' : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'"
            @click="mode = 'register'; localError = null"
          >
            Registrati
          </button>
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div v-if="mode === 'register'">
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">Nome</label>
            <div class="relative">
              <User class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input v-model="name" type="text" autocomplete="name" placeholder="Marco Rossi" class="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">Email</label>
            <div class="relative">
              <Mail class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input v-model="email" type="email" autocomplete="email" placeholder="nome@esempio.it" class="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]" />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">Password</label>
            <div class="relative">
              <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                placeholder="••••••••"
                class="w-full h-11 pl-10 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
              <button
                type="button"
                :aria-label="showPassword ? 'Nascondi password' : 'Mostra password'"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div v-if="mode === 'register'">
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">Conferma password</label>
            <div class="relative">
              <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="passwordConfirm"
                :type="showPasswordConfirm ? 'text' : 'password'"
                autocomplete="new-password"
                placeholder="••••••••"
                class="w-full h-11 pl-10 pr-11 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
              <button
                type="button"
                :aria-label="showPasswordConfirm ? 'Nascondi conferma password' : 'Mostra conferma password'"
                class="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                @click="showPasswordConfirm = !showPasswordConfirm"
              >
                <EyeOff v-if="showPasswordConfirm" class="h-4 w-4" />
                <Eye v-else class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div v-if="localError || authStore.authError" class="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/20">
            {{ localError || authStore.authError }}
          </div>

          <button
            type="submit"
            :disabled="authStore.isSubmitting"
            class="tactile-btn w-full h-12 rounded-2xl bg-[#0066FF] hover:bg-[#0057DB] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-[#0066FF]/20 disabled:opacity-50"
          >
            <span>{{ mode === 'login' ? 'Entra in PocketExpense' : 'Crea account' }}</span>
            <ArrowRight class="h-4 w-4" />
          </button>
        </form>

        <div v-if="authStore.oauth2Enabled" class="mt-5 space-y-3">
          <div class="flex items-center gap-3">
            <div class="h-px flex-1 bg-[var(--card-border)]" />
            <span class="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">oppure accedi con SSO</span>
            <div class="h-px flex-1 bg-[var(--card-border)]" />
          </div>

          <template v-if="authStore.oauthProviders.length > 0">
            <button
              v-for="provider in authStore.oauthProviders"
              :key="provider.name"
              type="button"
              :disabled="authStore.isSubmitting"
              class="tactile-btn w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-2.5 disabled:opacity-50"
              @click="handleSsoLogin(provider.name)"
            >
              <ShieldCheck class="h-4 w-4 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
              <span class="truncate">Continua con {{ provider.displayName }}</span>
            </button>
          </template>

          <button
            v-else
            type="button"
            :disabled="authStore.isSubmitting"
            class="tactile-btn w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[var(--card-surface)] border border-[var(--card-border)] text-left flex items-center justify-between gap-2 disabled:opacity-50"
            @click="handleSsoLogin()"
          >
            <span class="flex items-center gap-2.5 min-w-0">
              <KeyRound class="h-4 w-4 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
              <span class="text-sm font-semibold text-[var(--ink-primary)]">Accedi con Single Sign-On</span>
            </span>
            <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--ink-muted)] shrink-0">OIDC</span>
          </button>

          <div v-if="showOidcGuide" class="rounded-2xl p-3 bg-[var(--card-surface)] border border-[var(--card-border)] text-xs text-[var(--ink-muted)] space-y-1 leading-relaxed">
            <p class="font-semibold text-[var(--ink-primary)]">Provider OIDC non ancora configurato sul server</p>
            <p>
              Imposta <code class="font-mono text-[11px]">OIDC_CLIENT_ID</code>, <code class="font-mono text-[11px]">OIDC_CLIENT_SECRET</code>, <code class="font-mono text-[11px]">OIDC_AUTH_URL</code>, <code class="font-mono text-[11px]">OIDC_TOKEN_URL</code> e <code class="font-mono text-[11px]">OIDC_USERINFO_URL</code> (Authentik, Keycloak, Pocket ID) o abilita OIDC da <code class="font-mono text-[11px]">/_/</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
