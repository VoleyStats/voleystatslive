<script setup lang="ts">
import { RouterLink } from "vue-router";
import { useI18n } from "vue-i18n";
import { useLocalePath } from "../composables/useLocalePath";

const { t } = useI18n();
const { localeTo } = useLocalePath();
</script>

<template>
  <section class="relative overflow-hidden">
    <div class="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-96 w-96 rounded-full bg-brand-500/20 blur-[120px]"></div>
    <div class="container-x relative pt-24 pb-28 text-center">
      <span class="eyebrow">{{ t("notFound.eyebrow") }}</span>
      <h1 class="mt-6 text-4xl sm:text-5xl font-bold leading-[1.05]">{{ t("notFound.title") }}</h1>
      <p class="mt-6 text-lg text-slate-400 leading-relaxed max-w-xl mx-auto">{{ t("notFound.text") }}</p>
      <div class="mt-8 flex flex-wrap justify-center gap-3">
        <RouterLink :to="localeTo('/')" class="btn-primary text-base">{{ t("notFound.home") }}</RouterLink>
        <RouterLink :to="localeTo('/team-code')" class="btn-ghost text-base">
          <i class="bi bi-broadcast"></i> {{ t("notFound.live") }}
        </RouterLink>
      </div>
    </div>
  </section>
</template>
