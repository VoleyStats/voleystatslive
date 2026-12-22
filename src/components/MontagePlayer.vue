<template>
    <div class="flex flex-col gap-2.5">
        <!-- Dos reproductores apilados: el activo (z-10, visible) reproduce el clip
             actual; el otro, oculto, tiene precargado el siguiente. Al terminar el
             clip se intercambian (opacity/z-index), sin esperar a la red. -->
        <div class="mp-stage relative w-full aspect-video overflow-hidden rounded-xl bg-black">
            <div
                v-for="k in [0, 1]"
                :key="k"
                class="absolute inset-0"
                :class="act === k ? 'z-10 opacity-100' : 'z-0 opacity-0 pointer-events-none'"
                :aria-hidden="act !== k"
            >
                <div :ref="(el) => setHost(k, el as HTMLElement | null)"></div>
            </div>
            <div v-if="loadFailed" class="absolute inset-0 z-20 flex items-center justify-center bg-ink-900/90 p-4 text-center text-sm text-slate-300">
                {{ $t('montage.playerError') }}
            </div>
            <!-- Capa transparente: los controles son los nuestros, no los de YouTube. -->
            <button
                v-else
                type="button"
                class="absolute inset-0 z-20 flex items-center justify-center"
                :aria-label="playing ? $t('montage.pause') : $t('montage.play')"
                @click="toggle"
            >
                <span
                    v-if="!playing"
                    class="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white"
                >
                    <i class="bi bi-play-fill text-4xl"></i>
                </span>
            </button>
        </div>

        <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
                <button type="button" class="ctl" :aria-label="$t('montage.prev')" @click="step(-1)">
                    <i class="bi bi-skip-start-fill"></i>
                </button>
                <button type="button" class="ctl ctl-main" :aria-label="playing ? $t('montage.pause') : $t('montage.play')" @click="toggle">
                    <i class="bi" :class="playing ? 'bi-pause-fill' : 'bi-play-fill'"></i>
                </button>
                <button type="button" class="ctl" :aria-label="$t('montage.next')" @click="step(1)">
                    <i class="bi bi-skip-end-fill"></i>
                </button>
                <button
                    type="button"
                    class="ctl"
                    :class="loop ? 'ctl-on' : ''"
                    :aria-pressed="loop"
                    :aria-label="$t('montage.loop')"
                    :title="$t('montage.loop')"
                    @click="loop = !loop"
                >
                    <i class="bi bi-repeat"></i>
                </button>
            </div>
            <p class="text-sm font-semibold tabular-nums text-slate-200">
                {{ $t('montage.clipOf', { n: idx + 1, total: clips.length }) }}
            </p>
        </div>

        <div class="flex items-center gap-2">
            <span class="text-[11px] uppercase tracking-wide text-slate-500">{{ $t('montage.rate') }}</span>
            <div class="tabstrip flex items-center gap-1.5">
                <button
                    v-for="r in RATES"
                    :key="r"
                    type="button"
                    class="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold border tabular-nums"
                    :class="r === rate
                        ? 'bg-brand-500/20 border-brand-400/50 text-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-400'"
                    @click="setRate(r)"
                >
                    {{ r }}x
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
// Reproductor de montajes: encadena clips `{v,start,end}` con DOS reproductores
// de YouTube (VIDEO.md §8.4). El activo reproduce el clip i y un sondeo de 250 ms
// sobre getCurrentTime decide cuándo avanzar (como `YouTubePlayer.playClip`); el
// oculto tiene ya cargado y en pausa el clip i+1 (loadVideoById silenciado, pausa
// al llegar a PLAYING) y se intercambian al terminar. Mismo vídeo en clips
// consecutivos → solo `seekTo` en el activo. No reutiliza `YouTubePlayer.vue`
// porque necesita controlar dos instancias a la vez.
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { loadYouTubeApi, YT_HOST, YT_STATE, type YTPlayer } from "../utils/youtubeApi";
import type { MontageClip } from "../interfaces/firestore";

const RATES = [0.25, 0.5, 1, 1.5, 2];
// onError de YouTube: vídeo no existe / privado / no embebible / restringido.
const FATAL_ERRORS = [2, 5, 100, 101, 150, 152, 153];

const props = defineProps<{
    clips: MontageClip[];
    /** videoIds que ya han fallado (se saltan). */
    bad: string[];
}>();
const emit = defineEmits<{
    (e: "index", i: number): void;
    (e: "bad", videoId: string): void;
}>();

interface Slot {
    player: YTPlayer | null;
    host: HTMLElement | null;
    ready: boolean;
    /** videoId cargado/cargándose en este reproductor. */
    vid: string;
    /** Índice de clip al que está asignado (-1 = ninguno). */
    idx: number;
    /** Precarga silenciosa en curso: al llegar a PLAYING se pausa en `start`. */
    preroll: boolean;
}
const slots: Slot[] = [0, 1].map(() => ({ player: null, host: null, ready: false, vid: "", idx: -1, preroll: false }));
const setHost = (k: number, el: HTMLElement | null) => { if (el) slots[k].host = el; };

const act = ref(0);
const idx = ref(0);
const playing = ref(false);
const loop = ref(false);
const rate = ref(1);
const loadFailed = ref(false);

let started = false; // ya se ha pulsado play alguna vez
let finished = false; // terminó el último clip sin bucle
let timer: ReturnType<typeof setInterval> | null = null;
let armed = false;
let clipStartedAt = 0;
let destroyed = false;

const isBad = (i: number) => props.bad.includes(props.clips[i].v);

/** Siguiente clip reproducible desde `from` en `dir`; con bucle da la vuelta. -1 si no hay. */
const nextPlayable = (from: number, dir: 1 | -1, wrap: boolean): number => {
    const n = props.clips.length;
    for (let k = 0; k < n; k++) {
        let i = from + dir * k;
        if (i < 0 || i >= n) {
            if (!wrap) return -1;
            i = ((i % n) + n) % n;
        }
        if (!isBad(i)) return i;
    }
    return -1;
};

const stopPoll = () => { if (timer) clearInterval(timer); timer = null; };
const startPoll = () => {
    stopPoll();
    armed = false;
    clipStartedAt = Date.now();
    timer = setInterval(() => {
        const p = slots[act.value].player;
        const c = props.clips[idx.value];
        if (!p || !c || !playing.value) return;
        const t = p.getCurrentTime();
        // Tras un seek/carga, getCurrentTime puede devolver aún la posición del
        // clip anterior (> end del nuevo): no se evalúa el final hasta ver el
        // reloj dentro del clip (o pasados 4 s, por si nunca llega).
        if (!armed) {
            if (t >= c.start - 0.5 && t < c.end) armed = true;
            else if (Date.now() - clipStartedAt > 4000) armed = true;
            else return;
        }
        if (t >= c.end) advance();
    }, 250);
};

/** Precarga (oculta, silenciada) el siguiente clip en el reproductor en reposo. */
const preloadNext = () => {
    const s = slots[1 - act.value];
    if (!s.ready || !s.player) return;
    const n = nextPlayable(idx.value + 1, 1, loop.value);
    if (n < 0 || n === idx.value || props.clips[n].v === props.clips[idx.value].v) {
        // Mismo vídeo (se hará seek en el activo) o nada que precargar.
        s.idx = -1;
        return;
    }
    if (s.idx === n && s.vid === props.clips[n].v) return;
    const c = props.clips[n];
    s.idx = n;
    s.vid = c.v;
    s.preroll = true;
    s.player.mute();
    s.player.loadVideoById({ videoId: c.v, startSeconds: c.start });
};

const applyRate = (p: YTPlayer | null) => { try { p?.setPlaybackRate(rate.value); } catch { /* aún no listo */ } };

/** Salta al clip `i`; `play=false` lo deja cargado en pausa (sin intercambio). */
const goTo = (i: number, play = true) => {
    const c = props.clips[i];
    const a = slots[act.value];
    const s = slots[1 - act.value];
    if (!c || !a.player) return;
    idx.value = i;
    emit("index", i);
    finished = false;
    stopPoll();
    if (play && s.ready && s.player && s.idx === i && s.vid === c.v) {
        // Intercambio: el reproductor oculto ya tiene el clip.
        const old = a;
        s.preroll = false;
        s.player.unMute();
        applyRate(s.player);
        s.player.seekTo(c.start, true);
        s.player.playVideo();
        try { old.player?.pauseVideo(); } catch { /* ya destruido */ }
        old.idx = -1;
        act.value = 1 - act.value;
    } else if (a.vid === c.v) {
        // Mismo vídeo: seek dentro del activo.
        a.idx = i;
        a.preroll = false;
        a.player.unMute();
        a.player.seekTo(c.start, true);
        if (play) a.player.playVideo(); else a.player.pauseVideo();
    } else {
        a.vid = c.v;
        a.idx = i;
        a.preroll = false;
        a.player.unMute();
        if (play) a.player.loadVideoById({ videoId: c.v, startSeconds: c.start });
        else a.player.cueVideoById({ videoId: c.v, startSeconds: c.start });
    }
    applyRate(slots[act.value].player);
    playing.value = play;
    if (play) {
        started = true;
        startPoll();
        preloadNext();
    }
};

const advance = () => {
    const n = nextPlayable(idx.value + 1, 1, loop.value);
    if (n < 0) {
        stopPoll();
        try { slots[act.value].player?.pauseVideo(); } catch { /* */ }
        playing.value = false;
        finished = true;
        return;
    }
    goTo(n, true);
};

const step = (dir: 1 | -1) => {
    const n = nextPlayable(idx.value + dir, dir, true);
    if (n < 0) return;
    goTo(n, playing.value || started);
};

const toggle = () => {
    const a = slots[act.value];
    if (!a.player) return;
    if (playing.value) {
        stopPoll();
        a.player.pauseVideo();
        playing.value = false;
        return;
    }
    if (finished) {
        const first = nextPlayable(0, 1, false);
        if (first >= 0) goTo(first, true);
        return;
    }
    if (!started) {
        const i = isBad(idx.value) ? nextPlayable(idx.value, 1, true) : idx.value;
        if (i < 0) return;
        // Gesto de usuario: "desbloquea" también el reproductor oculto en iOS.
        goTo(i, true);
        return;
    }
    a.player.playVideo();
    playing.value = true;
    startPoll();
};

const setRate = (r: number) => {
    rate.value = r;
    slots.forEach((s) => applyRate(s.player));
};

const onState = (k: number, state: number) => {
    const s = slots[k];
    if (s.preroll && state === YT_STATE.PLAYING && k !== act.value) {
        // Precarga lista: queda en pausa en el inicio del clip, ya con búfer.
        s.preroll = false;
        const c = props.clips[s.idx];
        s.player?.pauseVideo();
        if (c) s.player?.seekTo(c.start, true);
        return;
    }
    if (k !== act.value) {
        // VIDEO.md §16: la reserva nunca suena. Cualquier arranque suyo sin encargo se pausa.
        if (state === YT_STATE.PLAYING) { try { s.player?.pauseVideo(); } catch { /* */ } }
        return;
    }
    if (state === YT_STATE.PLAYING) applyRate(s.player);
    // El vídeo acabó antes que el `end` del clip (p. ej. clip al final del vídeo).
    if (state === YT_STATE.ENDED && playing.value) advance();
};

const onError = (k: number, code: number) => {
    if (!FATAL_ERRORS.includes(code)) return;
    const s = slots[k];
    const v = s.vid;
    if (!v) return;
    emit("bad", v);
    // `props.bad` se actualiza tras el siguiente tick; se anticipa localmente.
    if (k === act.value) {
        const bad = new Set([...props.bad, v]);
        const n = nextFrom(idx.value + 1, bad);
        if (n < 0) { stopPoll(); playing.value = false; return; }
        const wasPlaying = playing.value;
        // Salta al siguiente reproducible (aviso suave en la página vía `bad`).
        queueMicrotask(() => goTo(n, wasPlaying));
    } else {
        s.idx = -1;
        s.vid = "";
        s.preroll = false;
        queueMicrotask(preloadNext);
    }
};
const nextFrom = (from: number, bad: Set<string>): number => {
    const n = props.clips.length;
    for (let k = 0; k < n; k++) {
        let i = from + k;
        if (i >= n) { if (!loop.value) return -1; i %= n; }
        if (!bad.has(props.clips[i].v)) return i;
    }
    return -1;
};

onMounted(async () => {
    try {
        const YT = await loadYouTubeApi();
        if (destroyed) return;
        const first = props.clips[0];
        if (!first) return;
        slots.forEach((s, k) => {
            if (!s.host) return;
            s.vid = first.v;
            s.player = new YT.Player(s.host, {
                host: YT_HOST,
                videoId: first.v,
                playerVars: {
                    playsinline: 1,
                    rel: 0,
                    modestbranding: 1,
                    controls: 0,
                    disablekb: 1,
                    enablejsapi: 1,
                    autoplay: 0,
                    start: Math.floor(first.start),
                    origin: window.location.origin,
                },
                events: {
                    onReady: () => { s.ready = true; },
                    onStateChange: (e) => onState(k, e.data),
                    onError: (e) => onError(k, e.data),
                },
            });
        });
        slots[0].idx = 0;
    } catch {
        loadFailed.value = true;
    }
});

onBeforeUnmount(() => {
    destroyed = true;
    stopPoll();
    slots.forEach((s) => {
        try { s.player?.destroy(); } catch { /* ya destruido */ }
        s.player = null;
    });
});

// Con bucle activado/desactivado cambia cuál es "el siguiente" del último clip.
watch(loop, () => { if (playing.value) preloadNext(); });

defineExpose({ goTo: (i: number) => goTo(i, true) });
</script>

<style scoped>
.mp-stage :deep(iframe) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
}
.ctl {
    @apply inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-lg text-slate-200;
}
.ctl-main {
    @apply w-12 h-12 text-2xl bg-brand-500/25 border-brand-400/50 text-white;
}
.ctl-on {
    @apply bg-volt-400/20 border-volt-400/60 text-volt-400;
}
</style>
