<script setup lang="ts">
/** Sección corta "Guías" de la portada: las mismas tarjetas que /guias. */
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import { useLocalePath } from "../composables/useLocalePath";
import GuideCards from "./GuideCards.vue";

const { t } = useI18n();
const { localeTo } = useLocalePath();
</script>

<template>
  <section class="border-t border-white/5">
    <div class="container-x py-12">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <h2 class="text-xl sm:text-2xl font-semibold">{{ t("guides.homeTitle") }}</h2>
        <RouterLink :to="localeTo('/guias')" class="text-sm font-semibold text-brand-300 hover:text-brand-200 transition-colors">
          {{ t("guides.homeAll") }} <i class="bi bi-arrow-right"></i>
        </RouterLink>
      </div>
      <div class="mt-6"><GuideCards /></div>
    </div>
  </section>
</template>
