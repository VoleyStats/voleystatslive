<script setup lang="ts">
/**
 * Índice de guías (/guias). Tarjetas en `GuideCards.vue`; el cuerpo también se
 * prerenderiza (`guidesIndexBodyHtml` en scripts/prerender-head.mjs): si
 * cambias el marcado, cambia aquello también.
 */
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import { useLocalePath } from "../composables/useLocalePath";
import GuideCards from "../components/GuideCards.vue";

const { t } = useI18n();
const { localeTo } = useLocalePath();
</script>

<template>
  <section class="relative overflow-hidden">
    <div class="container-x relative pt-14 pb-20 lg:pt-16 lg:pb-28">
      <nav :aria-label="t('guides.navLabel')" class="text-sm text-slate-500">
        <RouterLink :to="localeTo('/')" class="hover:text-slate-300">{{ t("guides.breadcrumbHome") }}</RouterLink>
        <span class="mx-2">/</span>
        <span>{{ t("guides.breadcrumbGuides") }}</span>
      </nav>
      <div class="mt-5 max-w-3xl">
        <h1 class="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1]">{{ t("guides.indexTitle") }}</h1>
        <p class="mt-6 text-lg text-slate-300 leading-relaxed">{{ t("guides.indexSubtitle") }}</p>
      </div>
      <div class="mt-12">
        <GuideCards />
      </div>
    </div>
  </section>
</template>
