<script setup lang="ts">
/**
 * Tarjetas de guías (título, resumen, tiempo de lectura). Las usan el índice
 * /guias y la sección de la portada. El HTML prerenderizado de /guias
 * (`guidesIndexBodyHtml` en scripts/prerender-head.mjs) debe quedar equivalente.
 */
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import guidesData from "../data/guides.json";
import { useLocalePath } from "../composables/useLocalePath";
import { readingMinutes, type GuideEntry } from "../utils/guides";

const { t, locale } = useI18n();
const { localeTo } = useLocalePath();

const cards = computed(() =>
  Object.entries(guidesData.guides as Record<string, GuideEntry>).map(([slug, g]) => {
    const c = g[locale.value === "en" ? "en" : "es"];
    return {
      slug,
      title: c.title,
      summary: t(`seo.${g.seo}.description`),
      minutes: readingMinutes(c),
    };
  }),
);
</script>

<template>
  <ul class="grid gap-5 lg:grid-cols-3 items-stretch">
    <li v-for="g in cards" :key="g.slug" class="flex">
      <RouterLink :to="localeTo(`/guias/${g.slug}`)" class="card card-hover p-6 flex flex-col w-full">
        <span class="text-xs uppercase tracking-widest text-slate-500">{{ t("guides.minutes", { n: g.minutes }) }}</span>
        <h2 class="mt-3 font-display text-xl font-semibold text-white leading-snug">{{ g.title }}</h2>
        <p class="mt-3 text-sm text-slate-400 leading-relaxed flex-1">{{ g.summary }}</p>
        <span class="mt-5 text-sm font-semibold text-brand-300">
          {{ t("guides.readGuide") }} <i class="bi bi-arrow-right"></i>
        </span>
      </RouterLink>
    </li>
  </ul>
</template>
