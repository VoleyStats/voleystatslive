// Cargador mínimo y tipado de la YouTube IFrame API. Se carga UNA vez y solo
// cuando un partido con vídeo monta el reproductor (nunca desde main.ts).

import { hasMediaConsent } from "../composables/useConsent";

export interface YTPlayer {
    playVideo(): void;
    pauseVideo(): void;
    seekTo(seconds: number, allowSeekAhead: boolean): void;
    getCurrentTime(): number;
    getPlayerState(): number;
    getDuration(): number;
    loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
    cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
    getVideoData(): { video_id?: string; isLive?: boolean };
    mute(): void;
    unMute(): void;
    isMuted(): boolean;
    setPlaybackRate(rate: number): void;
    destroy(): void;
}

export interface YTPlayerEvent {
    data: number;
    target: YTPlayer;
}

interface YTNamespace {
    Player: new (
        el: HTMLElement,
        opts: {
            /** Dominio del iframe: `youtube-nocookie.com` evita cookies hasta que se reproduce. */
            host?: string;
            videoId: string;
            playerVars?: Record<string, string | number>;
            events?: {
                onReady?: (e: YTPlayerEvent) => void;
                onStateChange?: (e: YTPlayerEvent) => void;
                onError?: (e: YTPlayerEvent) => void;
            };
        }
    ) => YTPlayer;
}

declare global {
    interface Window {
        YT?: YTNamespace;
        onYouTubeIframeAPIReady?: () => void;
    }
}

let apiPromise: Promise<YTNamespace> | null = null;

/** Dominio "privacidad mejorada" para todos los reproductores. */
export const YT_HOST = "https://www.youtube-nocookie.com";

export function loadYouTubeApi(): Promise<YTNamespace> {
    // Sin consentimiento de contenido multimedia no se toca YouTube (ni el script).
    if (!hasMediaConsent()) return Promise.reject(new Error("YT consent missing"));
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (apiPromise) return apiPromise;
    apiPromise = new Promise<YTNamespace>((resolve, reject) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            prev?.();
            if (window.YT?.Player) resolve(window.YT);
            else reject(new Error("YT missing"));
        };
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        tag.async = true;
        tag.onerror = () => {
            apiPromise = null; // permite reintentar
            tag.remove();
            reject(new Error("YT api load failed"));
        };
        document.head.appendChild(tag);
    });
    return apiPromise;
}

/** Estados de `getPlayerState()`. */
export const YT_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const;
