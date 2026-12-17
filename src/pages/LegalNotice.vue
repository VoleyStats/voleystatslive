<script setup lang="ts">
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import legal from "../data/legal.json";
import { useLocalePath } from "../composables/useLocalePath";

const { t } = useI18n();
const { localeTo } = useLocalePath();

// Datos del titular: src/data/legal.json (los valores PENDIENTE se rellenan alli).
const rows = [
  ["owner", legal.owner],
  ["nif", legal.nif],
  ["address", legal.address],
  ["email", legal.email],
  ["domain", legal.domain],
] as const;
const sections = ["purpose", "use", "ip", "liability", "data", "law"] as const;
</script>

<template>
  <section class="relative overflow-hidden">
    <div class="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-96 rounded-full bg-brand-500/15 blur-[120px]"></div>
    <div class="container-x relative pt-16 pb-20 lg:pt-20 lg:pb-28">
      <div class="max-w-3xl">
        <span class="eyebrow">{{ t("legalNotice.eyebrow") }}</span>
        <h1 class="mt-6 text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1]">{{ t("legalNotice.title") }}</h1>
        <p class="mt-4 text-sm text-slate-500">{{ t("legalNotice.lastUpdated") }}</p>
        <p class="mt-10 text-slate-400 leading-relaxed">{{ t("legalNotice.intro") }}</p>

        <h2 class="mt-10 text-xl sm:text-2xl font-semibold text-white">{{ t("legalNotice.ownerTitle") }}</h2>
        <dl class="mt-4 card p-6 grid gap-3 sm:grid-cols-[10rem_1fr]">
          <template v-for="[key, value] in rows" :key="key">
            <dt class="text-sm text-slate-500">{{ t(`legalNotice.${key}`) }}</dt>
            <dd class="text-slate-200">{{ value }}</dd>
          </template>
        </dl>
        <p class="mt-3 text-sm text-slate-500">{{ t("legalNotice.ownerNote") }}</p>

        <div class="mt-10 space-y-10">
          <section v-for="s in sections" :key="s">
            <h2 class="text-xl sm:text-2xl font-semibold text-white">{{ t(`legalNotice.${s}Title`) }}</h2>
            <p class="mt-4 text-slate-400 leading-relaxed">{{ t(`legalNotice.${s}Text`) }}</p>
          </section>
        </div>

        <p class="mt-12 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <RouterLink :to="localeTo('/privacy')" class="text-brand-300 hover:text-brand-200">{{ t("legalNotice.privacyLink") }}</RouterLink>
          <RouterLink :to="localeTo('/terms')" class="text-brand-300 hover:text-brand-200">{{ t("legalNotice.termsLink") }}</RouterLink>
        </p>
      </div>
    </div>
  </section>
</template>
