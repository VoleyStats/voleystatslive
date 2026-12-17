<template>
  <LegalPage base-key="privacy">
    <!-- Política de cookies: ancla #cookies (la enlaza el banner). -->
    <section id="cookies" class="mt-10 scroll-mt-24">
      <h2 class="text-xl sm:text-2xl font-semibold text-white">{{ t('consent.policyTitle') }}</h2>
      <p class="mt-4 text-slate-400 leading-relaxed">{{ t('consent.policyIntro') }}</p>
      <div class="mt-4 overflow-x-auto rounded-xl border border-white/10">
        <table class="w-full text-left text-xs sm:text-sm">
          <caption class="sr-only">{{ t('consent.policyTitle') }}</caption>
          <thead class="bg-white/[0.04] text-slate-300">
            <tr>
              <th scope="col" class="px-3 py-2 font-semibold">{{ t('consent.table.key') }}</th>
              <th scope="col" class="px-3 py-2 font-semibold">{{ t('consent.table.purposeHead') }}</th>
              <th scope="col" class="px-3 py-2 font-semibold">{{ t('consent.table.category') }}</th>
              <th scope="col" class="px-3 py-2 font-semibold">{{ t('consent.table.durationHead') }}</th>
              <th scope="col" class="px-3 py-2 font-semibold">{{ t('consent.table.party') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/5 text-slate-400">
            <tr v-for="r in rows" :key="r.key">
              <th scope="row" class="px-3 py-2 font-mono text-[11px] font-normal text-slate-200 break-all">{{ r.key }}</th>
              <td class="px-3 py-2">{{ t(`consent.table.purpose.${r.purpose}`) }}</td>
              <td class="px-3 py-2">{{ t(`consent.cat.${r.category}.name`) }}</td>
              <td class="px-3 py-2">{{ t(`consent.table.duration.${r.duration}`) }}</td>
              <td class="px-3 py-2">{{ t(`consent.table.${r.party}`) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-4 text-slate-400 leading-relaxed">
        {{ t('consent.policyYoutube') }}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" class="text-brand-300 underline hover:text-white">policies.google.com/privacy</a>
      </p>
      <p class="mt-4 text-slate-400 leading-relaxed">{{ t('consent.policyChange') }}</p>
      <button type="button" class="btn-ghost pressable mt-3 text-sm" @click="openSettings">
        {{ t('consent.configureLink') }}
      </button>
    </section>

    <p class="mt-8 text-sm">
      <RouterLink :to="localeTo('/aviso-legal')" class="text-brand-300 underline hover:text-white">
        {{ t('legalNotice.title') }}
      </RouterLink>
    </p>
  </LegalPage>
</template>

<script setup lang="ts">
import { nextTick, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import LegalPage from "../components/LegalPage.vue";
import { useLocalePath } from "../composables/useLocalePath";
import { useConsent } from "../composables/useConsent";
import { STORAGE_ROWS } from "../data/consent";

const { t } = useI18n();
const { localeTo } = useLocalePath();
const { openSettings } = useConsent();
const rows = STORAGE_ROWS;

// Entrada directa a /privacy#cookies (desde el banner): baja a la sección.
onMounted(async () => {
  if (location.hash !== "#cookies") return;
  await nextTick();
  document.getElementById("cookies")?.scrollIntoView();
});
</script>
