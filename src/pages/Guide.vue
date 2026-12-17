<script setup lang="ts">
/**
 * Guia indexable. El contenido vive en src/data/guides.json (no en i18n: es
 * texto largo con ES/EN lado a lado) y el MISMO fichero lo inyecta
 * scripts/prerender-head.mjs en el HTML servido, para que los rastreadores
 * sin JS lo lean. Si cambias el marcado aqui, cambia tambien `guideBodyHtml`
 * del prerender (deben quedar equivalentes).
 */
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import guidesData from "../data/guides.json";
import { useLocalePath } from "../composables/useLocalePath";
import StoreButtons from "../components/StoreButtons.vue";

interface Section { h: string; p?: string[]; ul?: string[]; ol?: string[] }
interface GuideLocale { title: string; lead: string; sections: Section[] }
interface GuideEntry { seo: string; related: string[]; es: GuideLocale; en: GuideLocale }

const route = useRoute();
const { t, locale } = useI18n();
const { localeTo } = useLocalePath();

const all = guidesData.guides as Record<string, GuideEntry>;
const slug = computed(() => String(route.params.slug))
const guide = computed(() => all[slug.value])
const content = computed<GuideLocale | null>(() => guide.value?.[locale.value === "en" ? "en" : "es"] ?? null);
const related = computed(() =>
  (guide.value?.related ?? []).map((s) => ({
    slug: s,
    title: all[s]?.[locale.value === "en" ? "en" : "es"].title ?? s,
  })),
);
</script>

<template>
  <article v-if="content" class="relative overflow-hidden">
    <div class="container-x relative pt-14 pb-20 lg:pt-16 lg:pb-28">
      <div class="max-w-3xl">
        <nav :aria-label="t('guides.navLabel')" class="text-sm text-slate-500">
          <RouterLink :to="localeTo('/')" class="hover:text-slate-300">{{ t("guides.breadcrumbHome") }}</RouterLink>
          <span class="mx-2">/</span>
          <span>{{ t("guides.breadcrumbGuides") }}</span>
        </nav>
        <h1 class="mt-5 text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1]">{{ content.title }}</h1>
        <p class="mt-3 text-sm text-slate-500">{{ t("guides.updated") }}: {{ guidesData.modified }}</p>
        <p class="mt-6 text-lg text-slate-300 leading-relaxed">{{ content.lead }}</p>

        <div class="mt-10 space-y-10">
          <section v-for="(s, i) in content.sections" :key="i">
            <h2 class="text-xl sm:text-2xl font-semibold text-white">{{ s.h }}</h2>
            <p v-for="(p, j) in s.p ?? []" :key="`p${j}`" class="mt-4 text-slate-400 leading-relaxed">{{ p }}</p>
            <ul v-if="s.ul" class="mt-4 list-disc pl-5 space-y-2 marker:text-brand-400">
              <li v-for="(li, j) in s.ul" :key="j" class="text-slate-400 leading-relaxed">{{ li }}</li>
            </ul>
            <ol v-if="s.ol" class="mt-4 list-decimal pl-5 space-y-2 marker:text-brand-400">
              <li v-for="(li, j) in s.ol" :key="j" class="text-slate-400 leading-relaxed">{{ li }}</li>
            </ol>
          </section>
        </div>

        <div class="mt-14 card p-6">
          <h2 class="text-lg font-semibold">{{ t("guides.ctaTitle") }}</h2>
          <p class="mt-2 text-sm text-slate-400">{{ t("guides.ctaText") }}</p>
          <div class="mt-4 flex flex-wrap gap-3">
            <StoreButtons size="sm" />
            <RouterLink :to="localeTo('/team-code')" class="btn-ghost text-sm">{{ t("guides.ctaLive") }}</RouterLink>
          </div>
        </div>

        <div class="mt-10">
          <h2 class="text-lg font-semibold">{{ t("guides.related") }}</h2>
          <ul class="mt-3 space-y-2">
            <li v-for="r in related" :key="r.slug">
              <RouterLink :to="localeTo(`/guias/${r.slug}`)" class="text-brand-300 hover:text-brand-200">{{ r.title }}</RouterLink>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </article>
</template>
