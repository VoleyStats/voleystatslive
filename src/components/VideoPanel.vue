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

        <!-- Reproductor: con consentimiento de contenido multimedia se monta en
             cuanto hay `video` (sin clic). En directo arranca silenciado (los
             navegadores bloquean el autoplay con sonido). Sin consentimiento:
             placeholder, y nada de YouTube se descarga. -->
        <YouTubePlayer
            v-if="source && media"
            ref="player"
            :video-id="source.id"
            :autoplay="autoplayLive"
            :muted="autoplayLive"
            @state="onState"
            @clip-end="onClipEnd"
            @seek-failed="notice = 'seek'"
            @error="onError"
        />
        <VideoConsent v-else-if="!media" @accepted="onAccepted" />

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
            <div class="flex items-center gap-2">
                <button
                    v-if="muted && media"
                    type="button"
                    class="btn-primary !px-3 !py-1.5 text-xs pressable"
                    @click="unmute"
                >
                    <i class="bi bi-volume-mute-fill mr-1" aria-hidden="true"></i>{{ $t('video.unmute') }}
                </button>
                <button
                    v-if="isLiveNow"
                    type="button"
                    class="btn-ghost text-xs px-3 py-1.5"
                    @click="goLive"
                >
                    {{ $t('video.goLive') }}
                </button>
            </div>
        </div>

        <p v-if="isLiveNow && !source?.live" class="text-xs text-slate-400">{{ $t('video.upcoming') }}</p>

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
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import YouTubePlayer from "./YouTubePlayer.vue";
import VideoConsent from "./VideoConsent.vue";
import { useConsent } from "../composables/useConsent";
import type { MatchVideo } from "../interfaces/firestore";

const props = defineProps<{
    video: MatchVideo;
    /** El partido sigue en directo (para el "ir al directo"). */
    matchLive: boolean;
    /** Ids de stat terminal con clip, en orden cronológico (para encadenar). */
    queue: string[];
}>();

const emit = defineEmits<{ (e: "playing", id: string | null): void }>();

const { media } = useConsent();
const root = ref<HTMLElement | null>(null);
// ▶ / "ir al directo" pulsado antes de consentir: se ejecuta al aceptar.
let pending: { kind: "point"; id: string } | { kind: "live" } | null = null;
const player = ref<InstanceType<typeof YouTubePlayer> | null>(null);
const chain = ref(false);
const notice = ref<"" | "seek" | "error">("");
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
let currentId: string | null = null;

// En directo la fuente inicial es la más reciente (el enlace pegado el último);
// en partido terminado, la primera.
const initialSel = (): number => {
    const srcs = props.video.sources;
    if (!props.matchLive) return 0;
    for (let i = srcs.length - 1; i >= 0; i--) if (srcs[i].live) return i;
    return srcs.length - 1;
};
const sel = ref(Math.max(0, initialSel()));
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
// `source.live` es false mientras la emisión no tiene `actual_start`: el directo
// se decide por "partido en vivo + hay fuente".
const isLiveNow = computed(() => !!source.value && props.matchLive);
// Autoplay silenciado solo en directo y si el usuario no pide menos movimiento.
const reduceMotion = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const autoplayLive = props.matchLive && !reduceMotion;
const muted = ref(autoplayLive);

const onState = () => { muted.value = player.value?.isMuted() ?? false; };
const unmute = () => { player.value?.unMute(); muted.value = false; };

/** Lleva el aviso a la vista (respeta reduced-motion). */
const askConsent = async () => {
    await nextTick();
    root.value?.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
};
// El consentimiento puede llegar del placeholder o del banner/footer.
watch(media, async (ok) => {
    if (!ok) return;
    await nextTick();
    const p = pending;
    pending = null;
    if (p?.kind === "point") await startClip(p.id);
    else if (p?.kind === "live") await goLive();
});
const onAccepted = () => { /* el `watch(media)` ejecuta lo pendiente */ };

onBeforeUnmount(() => { if (noticeTimer) clearTimeout(noticeTimer); });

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
    await player.value?.loadVideo(props.video.sources[i].id);
};

const goLive = async () => {
    if (!media.value) { pending = { kind: "live" }; void askConsent(); return; }
    notice.value = "";
    currentId = null;
    emit("playing", null);
    if (source.value) await player.value?.loadVideo(source.value.id);
};

const startClip = async (id: string) => {
    const c = props.video.points[id];
    const src = c ? props.video.sources[c.s] : undefined;
    if (!c || !src) return;
    if (!media.value) { pending = { kind: "point", id }; void askConsent(); return; }
    notice.value = "";
    const si = c.s;
    if (sel.value !== si) sel.value = si;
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
