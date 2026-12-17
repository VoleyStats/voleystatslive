<script setup lang="ts">
import { useI18n } from "vue-i18n";
import family from "../data/family.json";

const { t } = useI18n();
</script>

<template>
  <section class="relative overflow-hidden">
    <div class="pointer-events-none absolute inset-0 bg-grid bg-grid [mask-image:radial-gradient(ellipse_70%_50%_at_50%_0%,#000_50%,transparent_100%)]"></div>
    <div class="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-96 rounded-full bg-brand-500/20 blur-[120px]"></div>

    <div class="container-x relative pt-16 pb-20 lg:pt-24 lg:pb-28">
      <div class="max-w-2xl mx-auto text-center">
        <span class="eyebrow">{{ t("family.eyebrow") }}</span>
        <h1 class="mt-6 text-4xl sm:text-5xl font-bold leading-[1.05]">{{ t("family.title") }}</h1>
        <p class="mt-6 text-lg text-slate-400 leading-relaxed">{{ t("family.subtitle") }}</p>
      </div>

      <div class="mt-14 grid gap-5 lg:grid-cols-3 items-stretch">
        <article v-for="app in family.apps" :key="app.id" :id="app.id" class="card p-7 flex flex-col scroll-mt-24">
          <img :src="app.icon" :alt="t('family.iconAlt', { name: app.name })" width="72" height="72" class="h-[72px] w-[72px] rounded-[1.1rem]" />
          <h2 class="mt-5 font-display font-normal text-2xl text-white">{{ app.name }}</h2>
          <p class="mt-3 text-sm text-slate-400 leading-relaxed flex-1">{{ t(app.tagline_key) }}</p>
          <div class="mt-6 flex flex-wrap gap-2">
            <a :href="app.appStore" target="_blank" rel="noopener" class="btn-ghost text-sm">
              <i class="bi bi-apple"></i> {{ t("family.appStore") }}
            </a>
            <a :href="app.play" target="_blank" rel="noopener" class="btn-ghost text-sm">
              <i class="bi bi-google-play"></i> {{ t("family.googlePlay") }}
            </a>
          </div>
          <!-- rota y scoreboard tambien existen como app web (se usan en el
               navegador, no son webs de marketing): accion secundaria, detras
               de las tiendas. -->
          <a
            v-if="'webApp' in app"
            :href="app.webApp"
            target="_blank"
            rel="noopener"
            class="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-300 hover:text-brand-200 transition-colors"
          >
            <i class="bi bi-window-desktop"></i> {{ t("family.webApp") }}
          </a>
        </article>
      </div>

      <div class="mt-14 max-w-2xl mx-auto">
        <h2 class="text-xl font-semibold">{{ t("family.faqTitle") }}</h2>
        <h3 class="mt-4 font-semibold text-white">{{ t("family.q1") }}</h3>
        <p class="mt-2 text-slate-400 leading-relaxed">{{ t("family.a1") }}</p>
      </div>
    </div>
  </section>
</template>
