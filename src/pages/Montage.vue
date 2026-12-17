<template>
    <section class="relative px-4 py-8 sm:py-12">
        <div class="mx-auto w-full max-w-5xl">
            <!-- Cargando -->
            <div v-if="state === 'loading'" class="card p-6 animate-pulse" aria-busy="true">
                <p class="sr-only">{{ t('montage.loading') }}</p>
                <div class="h-3 w-1/4 rounded-full bg-white/10"></div>
                <div class="mt-4 h-6 w-2/3 rounded-full bg-white/10"></div>
                <div class="mt-6 aspect-video rounded-xl bg-white/[0.06]"></div>
            </div>

            <!-- Error de red / lectura -->
            <div v-else-if="state === 'error'" class="card mx-auto max-w-lg p-8 text-center">
                <i class="bi bi-wifi-off text-2xl text-slate-400"></i>
                <p class="mt-3 text-sm text-slate-300">{{ t('montage.error') }}</p>
                <button type="button" class="btn-ghost mt-6 text-sm" @click="load">
                    <i class="bi bi-arrow-clockwise"></i>
                    {{ t('montage.retry') }}
                </button>
            </div>

            <!-- Doc inexistente (dejó de compartirse o se borró) -->
            <div v-else-if="state === 'missing' || !montage" class="card mx-auto max-w-lg p-8 text-center">
                <i class="bi bi-film text-2xl text-slate-400"></i>
                <h1 class="mt-3 text-xl font-bold">{{ t('montage.notFoundTitle') }}</h1>
                <p class="mt-2 text-sm leading-relaxed text-slate-400">{{ t('montage.notFoundText') }}</p>
            </div>

            <template v-else>
                <header class="flex items-start gap-3">
                    <TeamCrest :url="montage.team.logo_url" :size="44">
                        <span class="mt-1 block h-3 w-3 shrink-0 rounded-full" :style="{ background: accent }"></span>
                    </TeamCrest>
                    <div class="min-w-0">
                        <p class="flex flex-wrap items-center gap-2 text-sm font-semibold" :style="{ color: accent }">
                            <span class="truncate">{{ montage.team.name }}</span>
                            <span v-if="isDemo" class="rounded-full border border-white/15 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-300">
                                {{ t('montage.demoBadge') }}
                            </span>
                        </p>
                        <h1 class="text-2xl font-bold leading-tight sm:text-3xl">{{ montage.title }}</h1>
                        <p class="mt-1 text-xs text-slate-400">
                            {{ montage.clips.length === 1 ? t('montage.clipsOne') : t('montage.clips', { n: montage.clips.length }) }}
                            · {{ fmt(totalSeconds) }}
                        </p>
                    </div>
                </header>

                <div class="mt-5 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                    <article class="card p-3">
                        <MontagePlayer
                            v-if="media"
                            ref="player"
                            :clips="montage.clips"
                            :bad="bad"
                            @index="current = $event"
                            @bad="onBad"
                        />
                        <VideoConsent v-else />
                        <p v-if="allBad" class="mt-2 text-xs text-yellow-300/90">{{ t('montage.noneAvailable') }}</p>
                        <p v-else-if="bad.length" class="mt-2 text-xs text-yellow-300/90">{{ t('montage.skipped') }}</p>
                    </article>

                    <article class="card flex max-h-[28rem] flex-col p-3 lg:max-h-none">
                        <h2 class="px-1 pb-2 text-sm font-semibold">
                            <i class="bi bi-list-ol mr-1.5 text-brand-400"></i>{{ t('montage.list') }}
                        </h2>
                        <ol class="flex-1 space-y-1.5 overflow-y-auto">
                            <li v-for="(c, i) in montage.clips" :key="i">
                                <button
                                    type="button"
                                    class="flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-50"
                                    :class="i === current
                                        ? 'border-brand-400/50 bg-brand-500/20'
                                        : 'border-white/10 bg-white/[0.03]'"
                                    :disabled="bad.includes(c.v)"
                                    :aria-current="i === current ? 'true' : undefined"
                                    @click="player?.goTo(i)"
                                >
                                    <span class="mt-0.5 w-6 shrink-0 text-xs font-semibold tabular-nums text-slate-400">{{ i + 1 }}</span>
                                    <span class="min-w-0">
                                        <span class="block text-sm leading-snug text-slate-100">{{ c.label || `#${i + 1}` }}</span>
                                        <span v-if="c.note" class="mt-0.5 block text-xs leading-snug text-slate-400">{{ c.note }}</span>
                                        <span v-if="bad.includes(c.v)" class="mt-0.5 block text-xs text-yellow-300/90">{{ t('montage.unavailable') }}</span>
                                    </span>
                                </button>
                            </li>
                        </ol>
                    </article>
                </div>
            </template>
        </div>
    </section>
</template>

<script setup lang="ts">
// Visor de montajes (`/montaje/:id`, VIDEO.md §8.4). Lectura única `getDoc`
// de `montages/{id}` (nunca onSnapshot: el montaje se republica entero al
// editarlo y el enlace se abre para verlo, no para seguirlo). `?demo=1` usa un
// montaje de juguete sin tocar Firestore (ni importar Firebase).
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import TeamCrest from "../components/TeamCrest.vue";
import MontagePlayer from "../components/MontagePlayer.vue";
import VideoConsent from "../components/VideoConsent.vue";
import { useConsent } from "../composables/useConsent";
import type { Montage, MontageClip } from "../interfaces/firestore";

const route = useRoute();
const { media } = useConsent();
const { t } = useI18n();

const isDemo = typeof route.query.demo === "string" || route.query.demo != null;
const state = ref<"loading" | "ready" | "missing" | "error">("loading");
const montage = ref<Montage | null>(null);
const bad = ref<string[]>([]);
const current = ref(0);
const player = ref<InstanceType<typeof MontagePlayer> | null>(null);

const accent = computed(() => {
    const raw = (montage.value?.team.color ?? "").trim();
    return /^#?[0-9a-fA-F]{6}$/.test(raw) ? (raw.startsWith("#") ? raw : `#${raw}`) : "#9CB8FF";
});
const totalSeconds = computed(() =>
    (montage.value?.clips ?? []).reduce((s, c) => s + Math.max(0, c.end - c.start), 0)
);
const allBad = computed(
    () => !!montage.value && montage.value.clips.length > 0 && montage.value.clips.every((c) => bad.value.includes(c.v))
);

const fmt = (sec: number): string => {
    const s = Math.round(sec);
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, "0")}`;
};

const onBad = (v: string) => { if (!bad.value.includes(v)) bad.value = [...bad.value, v]; };

/** Descarta clips mal formados en vez de romper el montaje entero. */
const sanitize = (d: Record<string, unknown>): Montage | null => {
    const rawClips = Array.isArray(d.clips) ? (d.clips as Partial<MontageClip>[]) : [];
    const clips: MontageClip[] = rawClips
        .filter((c) => typeof c?.v === "string" && c.v !== "" && typeof c.start === "number" && typeof c.end === "number")
        .map((c) => ({
            v: c.v as string,
            start: c.start as number,
            end: Math.max(c.end as number, (c.start as number) + 1),
            label: typeof c.label === "string" ? c.label : "",
            note: typeof c.note === "string" ? c.note : "",
        }));
    if (!clips.length) return null;
    const team = (d.team ?? {}) as Partial<Montage["team"]>;
    return {
        title: typeof d.title === "string" ? d.title : "",
        team: {
            name: typeof team.name === "string" ? team.name : "",
            color: typeof team.color === "string" ? team.color : "",
            logo_url: typeof team.logo_url === "string" ? team.logo_url : "",
        },
        clips,
        updated_at: typeof d.updated_at === "number" ? d.updated_at : undefined,
    };
};

const demoMontage = (): Montage => ({
    title: t("montage.demoTitle"),
    team: { name: t("montage.demoTeam"), color: "#3D6BFF", logo_url: "" },
    clips: [
        { v: "dQw4w9WgXcQ", start: 10, end: 16, label: t("montage.demoLabel1"), note: t("montage.demoNote1") },
        { v: "jNQXAC9IVRw", start: 2, end: 8, label: t("montage.demoLabel2"), note: "" },
        { v: "dQw4w9WgXcQ", start: 40, end: 46, label: t("montage.demoLabel3"), note: t("montage.demoNote3") },
        { v: "9bZkp7q19f0", start: 30, end: 36, label: t("montage.demoLabel4"), note: "" },
        { v: "9bZkp7q19f0", start: 60, end: 66, label: t("montage.demoLabel1"), note: "" },
        { v: "jNQXAC9IVRw", start: 8, end: 14, label: t("montage.demoLabel2"), note: "" },
    ],
});

const load = async () => {
    state.value = "loading";
    if (isDemo) {
        montage.value = demoMontage();
        state.value = "ready";
        return;
    }
    try {
        const [{ doc, getDoc }, { db }] = await Promise.all([import("firebase/firestore"), import("../firebase")]);
        const snap = await getDoc(doc(db, "montages", String(route.params.id)));
        const parsed = snap.exists() ? sanitize(snap.data()) : null;
        if (!parsed) {
            state.value = "missing";
            return;
        }
        montage.value = parsed;
        state.value = "ready";
    } catch {
        state.value = "error";
    }
};

onMounted(load);
</script>
