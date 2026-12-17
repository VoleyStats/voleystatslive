<script setup lang="ts">
/**
 * Franja corta "Mas apps de Clipeo" (portada). Datos de src/data/family.json,
 * la misma fuente que /familia, el footer y el prerender. Excluye la app que
 * esta web ya es (`stats`).
 */
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import family from "../data/family.json";
import { useLocalePath } from "../composables/useLocalePath";

const { t } = useI18n();
const { localeTo } = useLocalePath();
const others = family.apps.filter((a) => a.id !== "stats");
</script>

<template>
  <section class="border-t border-white/5">
    <div class="container-x py-12">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <h2 class="text-xl sm:text-2xl font-semibold">{{ t("family.stripTitle") }}</h2>
        <RouterLink :to="localeTo('/familia')" class="text-sm font-semibold text-brand-300 hover:text-brand-200 transition-colors">
          {{ t("family.stripAll") }} <i class="bi bi-arrow-right"></i>
        </RouterLink>
      </div>
      <div class="mt-6 grid gap-4 sm:grid-cols-2">
        <a
          v-for="app in others"
          :key="app.id"
          :href="app.web"
          target="_blank"
          rel="noopener"
          class="card card-hover flex items-center gap-4 p-4"
        >
          <img :src="app.icon" :alt="t('family.iconAlt', { name: app.name })" width="56" height="56" loading="lazy" class="h-14 w-14 rounded-2xl" />
          <span class="min-w-0">
            <span class="block font-display font-normal text-lg text-white">{{ app.name }}</span>
            <span class="block text-sm text-slate-400 leading-snug">{{ t(app.tagline_key) }}</span>
          </span>
        </a>
      </div>
    </div>
  </section>
</template>
