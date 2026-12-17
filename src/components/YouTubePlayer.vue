<template>
    <div class="yt-wrap relative w-full aspect-video overflow-hidden rounded-xl bg-black">
        <div ref="host"></div>
    </div>
</template>

<script setup lang="ts">
// Reproductor de YouTube (IFrame API) con "reproducir clip [start,end]".
// El script de la API se carga al montar este componente (una vez, ver
// `utils/youtubeApi.ts`): quien lo use debe montarlo solo cuando haga falta
// (`VideoPanel` lo monta en cuanto hay vídeo). Contrato: VIDEO.md §4/§7.
import { onBeforeUnmount, onMounted, ref } from "vue";
import { loadYouTubeApi, YT_HOST, YT_STATE, type YTPlayer } from "../utils/youtubeApi";

const props = defineProps<{
    videoId: string;
    /** Primer vídeo: si es un directo se abre en el borde en vivo (sin startSeconds). */
    autoplay?: boolean;
    /** Arranca silenciado (necesario para el autoplay en navegadores). */
    muted?: boolean;
}>();

const emit = defineEmits<{
    (e: "ready"): void;
    (e: "clipEnd"): void;
    (e: "state", state: number): void;
    (e: "error", code: number): void;
    (e: "seekFailed"): void;
}>();

const host = ref<HTMLElement | null>(null);
let player: YTPlayer | null = null;
let currentId = props.videoId;
let destroyed = false;
let timer: ReturnType<typeof setInterval> | null = null;
let clip: { end: number; pauseAtEnd: boolean } | null = null;
let seekCheck: ReturnType<typeof setTimeout> | null = null;

let resolveReady: () => void = () => {};
const ready = new Promise<void>((r) => { resolveReady = r; });

const stopPoll = () => {
    if (timer) clearInterval(timer);
    timer = null;
};
const startPoll = () => {
    stopPoll();
    timer = setInterval(() => {
        if (!player || !clip) return;
        if (player.getCurrentTime() >= clip.end) {
            const c = clip;
            clip = null;
            stopPoll();
            if (c.pauseAtEnd) player.pauseVideo();
            emit("clipEnd");
        }
    }, 250);
};

onMounted(async () => {
    try {
        const YT = await loadYouTubeApi();
        if (destroyed || !host.value) return;
        player = new YT.Player(host.value, {
            host: YT_HOST,
            videoId: props.videoId,
            playerVars: {
                playsinline: 1,
                rel: 0,
                modestbranding: 1,
                enablejsapi: 1,
                autoplay: props.autoplay ? 1 : 0,
                mute: props.muted ? 1 : 0,
                origin: window.location.origin,
            },
            events: {
                onReady: () => { resolveReady(); emit("ready"); },
                onStateChange: (e) => emit("state", e.data),
                onError: (e) => emit("error", e.data),
            },
        });
    } catch {
        emit("error", -1);
    }
});

onBeforeUnmount(() => {
    destroyed = true;
    stopPoll();
    if (seekCheck) clearTimeout(seekCheck);
    try { player?.destroy(); } catch { /* ya destruido */ }
    player = null;
});

/** Salta y reproduce desde `seconds`. Avisa (`seekFailed`) si el salto no cuajó (directo sin DVR). */
const seekTo = async (seconds: number) => {
    await ready;
    if (!player) return;
    player.seekTo(seconds, true);
    player.playVideo();
    if (seekCheck) clearTimeout(seekCheck);
    seekCheck = setTimeout(() => {
        if (!player) return;
        // Tras el salto el reloj debe estar cerca de `seconds`; un directo sin DVR lo ignora.
        if (Math.abs(player.getCurrentTime() - seconds) > 6) emit("seekFailed");
    }, 2500);
};
const play = async () => { await ready; player?.playVideo(); };
const pause = async () => { await ready; player?.pauseVideo(); };
const getCurrentTime = (): number => player?.getCurrentTime() ?? 0;
const unMute = async () => { await ready; player?.unMute(); };
const isMuted = (): boolean => player?.isMuted() ?? false;
const isPlaying = (): boolean => player?.getPlayerState() === YT_STATE.PLAYING;

/** Reproduce `[start,end]` de `videoId` (cambia de vídeo si hace falta). */
const playClip = async (videoId: string, start: number, end: number, pauseAtEnd = true) => {
    await ready;
    if (!player) return;
    clip = null;
    stopPoll();
    if (videoId !== currentId) {
        currentId = videoId;
        player.loadVideoById({ videoId, startSeconds: start });
        if (seekCheck) clearTimeout(seekCheck);
    } else {
        await seekTo(start);
    }
    clip = { end, pauseAtEnd };
    startPoll();
};
/** Cambia de vídeo sin clip (p. ej. selector de fuente); sin `start` abre en el vivo/inicio. */
const loadVideo = async (videoId: string, start?: number) => {
    await ready;
    if (!player) return;
    clip = null;
    stopPoll();
    currentId = videoId;
    player.loadVideoById(start === undefined ? { videoId } : { videoId, startSeconds: start });
};
const cancelClip = () => { clip = null; stopPoll(); };
const currentVideoId = (): string => currentId;

defineExpose({ seekTo, play, pause, getCurrentTime, isPlaying, playClip, loadVideo, unMute, isMuted, cancelClip, currentVideoId });
</script>

<style scoped>
.yt-wrap :deep(iframe) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
}
</style>
