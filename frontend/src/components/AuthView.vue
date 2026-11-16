<script setup lang="ts">
import { ref } from 'vue';
import { ArrowRight, Lock, Mail, Moon, Sun, User, Wallet } from 'lucide-vue-next';
import { useAuthStore } from '@/stores/auth';
import { useUiStore } from '@/stores/ui';

const authStore = useAuthStore();
const uiStore = useUiStore();

const mode = ref<'login' | 'register'>('login');
const name = ref('');
const email = ref('');
const password = ref('');
const passwordConfirm = ref('');
const localError = ref<string | null>(null);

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
</script>

<template>
  <div
    class="min-h-dvh w-full flex flex-col items-center justify-center px-4 py-8 relative overflow-hidden"
    style="padding-top: max(2rem, env(safe-area-inset-top)); padding-bottom: max(2rem, env(safe-area-inset-bottom));"
  >
    <!-- Subtle non-violet ambient depth -->
    <div
      aria-hidden="true"
      class="pointer-events-none fixed inset-0 overflow-hidden"
    >
      <div
        class="absolute -top-28 -right-24 h-96 w-96 rounded-full blur-3xl opacity-20 dark:opacity-15"
        style="background: radial-gradient(circle, #0066FF 0%, transparent 70%);"
      />
      <div
        class="absolute -bottom-32 -left-24 h-96 w-96 rounded-full blur-3xl opacity-15 dark:opacity-10"
        style="background: radial-gradient(circle, #0D9488 0%, transparent 70%);"
      />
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
          <h1 class="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
            PocketExpense
          </h1>
          <p class="text-xs font-medium text-[var(--ink-muted)]">
            Local-First Personal Finance
          </p>
        </div>
      </div>

      <div class="liquid-glass rounded-3xl p-6 sm:p-7">
        <!-- Segmented mode switch -->
        <div
          class="grid grid-cols-2 gap-1 p-1 rounded-2xl mb-6"
          style="background-color: var(--surface-subtle);"
        >
          <button
            type="button"
            class="tactile-btn h-10 rounded-xl text-sm font-semibold transition-colors"
            :class="
              mode === 'login'
                ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="mode = 'login'; localError = null"
          >
            Accedi
          </button>
          <button
            type="button"
            class="tactile-btn h-10 rounded-xl text-sm font-semibold transition-colors"
            :class="
              mode === 'register'
                ? 'bg-[var(--card-surface)] text-[var(--ink-primary)] shadow-sm'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            "
            @click="mode = 'register'; localError = null"
          >
            Registrati
          </button>
        </div>

        <form class="space-y-4" @submit.prevent="handleSubmit">
          <div v-if="mode === 'register'">
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Nome
            </label>
            <div class="relative">
              <User class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="name"
                type="text"
                autocomplete="name"
                placeholder="Marco Rossi"
                class="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Email
            </label>
            <div class="relative">
              <Mail class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="email"
                type="email"
                autocomplete="email"
                placeholder="nome@esempio.it"
                class="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Password
            </label>
            <div class="relative">
              <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="password"
                type="password"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                placeholder="••••••••"
                class="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>
          </div>

          <div v-if="mode === 'register'">
            <label class="block text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)] mb-1.5">
              Conferma password
            </label>
            <div class="relative">
              <Lock class="h-4 w-4 text-[var(--ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                v-model="passwordConfirm"
                type="password"
                autocomplete="new-password"
                placeholder="••••••••"
                class="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[var(--card-surface)] border border-[var(--card-border)] text-sm text-[var(--ink-primary)] focus:outline-none focus:ring-2 focus:ring-[#0066FF]"
              />
            </div>
          </div>

          <div
            v-if="localError || authStore.authError"
            class="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/20"
          >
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
      </div>
    </div>
  </div>
</template>
