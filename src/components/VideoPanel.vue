<template>
    <article ref="root" class="card w-full p-3 flex flex-col gap-2.5">
        <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-semibold flex items-center gap-2">
                <i class="bi bi-play-btn text-brand-400"></i>{{ $t('video.title') }}
            </p>
            <span
                v-if="isLiveNow"
                class="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-red-400"
            >
                <span class="h-1.5 w-1.5 rounded-full bg-red-400"></span>{{ $t('video.liveBadge') }}
            </span>
        </div>

        <!-- Selector de fuente (solo si hay más de una) -->
        <div v-if="video.sources.length > 1" class="tabstrip flex items-center gap-1.5">
            <button
                v-for="(src, i) in video.sources"
                :key="src.id + i"
                type="button"
                class="shrink-0 rounded-full px-3 py-1 text-xs font-semibold border"
                :class="i === sel
                    ? 'bg-brand-500/20 border-brand-400/50 text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-400'"
                @click="pickSource(i)"
            >
                {{ src.live ? $t('video.sourceLive', { n: i + 1 }) : $t('video.sourceVideo', { n: i + 1 }) }}
            </button>
        </div>

        <!-- Reproductor: no se monta (ni carga la API de YouTube) hasta que el
             panel entra en pantalla o se pulsa un ▶/el placeholder. -->
        <YouTubePlayer
            v-if="mounted && source"
            ref="player"
           
            :video-id="source.id"
            @clip-end="onClipEnd"
            @seek-failed="notice = 'seek'"
            @error="onError"
        />
        <button
            v-else
            type="button"
            class="w-full aspect-video rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-slate-300"
            :aria-label="$t('video.play')"
            @click="mount()"
        >
            <i class="bi bi-play-circle text-5xl"></i>
        </button>

        <!-- Partido completo / Solo juego (VIDEO.md §11.4): solo si el partido publica clips «g». -->
        <div v-if="hasPlayClips" class="flex flex-col gap-1">
            <div class="tabstrip flex items-center gap-1.5" role="group">
                <button
                    v-for="m in (['play', 'full'] as const)"
                    :key="m"
                    type="button"
                    class="shrink-0 rounded-full px-3 py-1 text-xs font-semibold border"
                    :class="m === mode
                        ? 'bg-brand-500/20 border-brand-400/50 text-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-400'"
                    :aria-pressed="m === mode"
                    @click="setMode(m)"
                >
                    {{ m === 'play' ? $t('video.modePlay') : $t('video.modeFull') }}
                </button>
            </div>
            <p v-if="mode === 'play'" class="text-[11px] text-slate-500">{{ $t('video.modeHint') }}</p>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input v-model="chain" type="checkbox" class="accent-[#7ac943]" />
                {{ $t('video.chain') }}
            </label>
            <button
                v-if="isLiveNow"
                type="button"
                class="btn-ghost text-xs px-3 py-1.5"
                @click="goLive"
            >
                {{ $t('video.goLive') }}
            </button>
        </div>

        <p v-if="notice === 'seek'" class="text-xs text-yellow-300/90">{{ $t('video.noDvr') }}</p>
        <p v-else-if="notice === 'error'" class="text-xs text-yellow-300/90">
            {{ $t('video.embedError') }}
            <a
                v-if="source"
                :href="`https://www.youtube.com/watch?v=${source.id}`"
                target="_blank"
                rel="noopener noreferrer"
                class="underline"
            >{{ $t('video.openYoutube') }}</a>
        </p>
    </article>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import YouTubePlayer from "./YouTubePlayer.vue";
import type { MatchVideo } from "../interfaces/firestore";

const props = defineProps<{
    video: MatchVideo;
    /** El partido sigue en directo (para el "ir al directo"). */
    matchLive: boolean;
    /** Ids de stat terminal con clip, en orden cronológico (para encadenar). */
    queue: string[];
}>();

const emit = defineEmits<{ (e: "playing", id: string | null): void }>();

const root = ref<HTMLElement | null>(null);
const player = ref<InstanceType<typeof YouTubePlayer> | null>(null);
const mounted = ref(false);
const sel = ref(0);
const chain = ref(false);
const notice = ref<"" | "seek" | "error">("");
let io: IntersectionObserver | null = null;
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
let currentId: string | null = null;

const source = computed(() => props.video.sources[sel.value] ?? props.video.sources[0]);

// «Solo juego» (VIDEO.md §11.4): por defecto cuando el partido lo publica; la elección se recuerda
// en este navegador (comodidad: si el almacenamiento falla, se vuelve al defecto).
const MODE_KEY = "clipeo.video.mode";
const hasPlayClips = computed(() => Object.values(props.video.points).some((p) => Array.isArray(p.g)));
const readMode = (): "play" | "full" => {
    try { return localStorage.getItem(MODE_KEY) === "full" ? "full" : "play"; } catch { return "play"; }
};
const mode = ref<"play" | "full">(readMode());
const setMode = (m: "play" | "full") => {
    mode.value = m;
    try { localStorage.setItem(MODE_KEY, m); } catch { /* sin almacenamiento */ }
};
/** Tramo a reproducir de un punto según el modo (el «g» solo si existe). */
const clipRange = (c: { start: number; end: number; g?: [number, number] }): [number, number] =>
    mode.value === "play" && c.g ? c.g : [c.start, c.end];
const isLiveNow = computed(() => !!source.value?.live && props.matchLive);

const mount = async () => {
    if (mounted.value) return;
    mounted.value = true;
    io?.disconnect();
    await nextTick();
};

onMounted(() => {
    if (typeof IntersectionObserver === "undefined") { mounted.value = true; return; }
    io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) void mount();
    }, { rootMargin: "200px" });
    if (root.value) io.observe(root.value);
});
onBeforeUnmount(() => { io?.disconnect(); if (noticeTimer) clearTimeout(noticeTimer); });

// Los avisos suaves se apagan solos.
watch(notice, (n) => {
    if (noticeTimer) clearTimeout(noticeTimer);
    if (n) noticeTimer = setTimeout(() => { notice.value = ""; }, 9000);
});

const onError = (code: number) => {
    // 2/5 = parámetro/HTML5; 100 no existe; 101/150/152/153 = no embebible; -1 = no cargó la API.
    if (code !== 0) notice.value = "error";
};

const pickSource = async (i: number) => {
    sel.value = i;
    notice.value = "";
    currentId = null;
    emit("playing", null);
    await nextTick();
    // Sin clip: abre la fuente nueva en su inicio (VOD) o en el vivo.
    if (mounted.value) await player.value?.loadVideo(props.video.sources[i].id);
};

const goLive = async () => {
    notice.value = "";
    await mount();
    currentId = null;
    emit("playing", null);
    if (source.value) await player.value?.loadVideo(source.value.id);
};

const startClip = async (id: string) => {
    const c = props.video.points[id];
    const src = c ? props.video.sources[c.s] : undefined;
    if (!c || !src) return;
    notice.value = "";
    const si = c.s;
    if (sel.value !== si) sel.value = si;
    await mount();
    await nextTick();
    currentId = id;
    emit("playing", id);
    const [start, end] = clipRange(c);
    await player.value?.playClip(src.id, start, end, !chain.value);
};

const onClipEnd = () => {
    const i = currentId ? props.queue.indexOf(currentId) : -1;
    const next = i >= 0 ? props.queue[i + 1] : undefined;
    if (chain.value && next) {
        void startClip(next);
        return;
    }
    if (chain.value) void player.value?.pause();
    currentId = null;
    emit("playing", null);
};

/** Reproduce el clip del punto `id` (clave = id del stat terminal). */
const playPoint = (id: string) => startClip(id);

defineExpose({ playPoint });
</script>
