<script setup lang="ts">
import { ShieldCheck } from 'lucide-vue-next';
import BackupExportCard from '@/components/backup/BackupExportCard.vue';
import BackupImportCard from '@/components/backup/BackupImportCard.vue';
</script>

<template>
  <div class="space-y-5">
    <section class="fintech-card rounded-3xl p-4 sm:p-5 flex items-start gap-3">
      <div class="h-9 w-9 rounded-2xl bg-[#0D9488]/12 text-[#0D9488] flex items-center justify-center shrink-0">
        <ShieldCheck class="h-4.5 w-4.5" />
      </div>
      <div class="text-xs text-[var(--ink-secondary)] leading-relaxed">
        <strong class="font-semibold text-[var(--ink-primary)]">Portabilità Zero-Knowledge Lato Client:</strong>
        decifratura, verifica SHA-256, rimappatura delle relazioni (conti, sottoconti, categorie, budget, ricorrenti, ricevute)
        e ricifratura con il Master Encryption Key dell’istanza di destinazione avvengono interamente nel browser.
      </div>
    </section>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      <BackupExportCard />
      <BackupImportCard />
    </div>
  </div>
</template>
