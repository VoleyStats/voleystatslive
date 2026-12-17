// CMP propio, sin dependencias. Estado en localStorage `vsl-consent`:
// `{ v, media, analytics, ts }`. Cualquier recurso de terceros (YouTube hoy,
// analítica mañana) debe esperar a este estado: nada se carga sin `media`/
// `analytics` en true. "Necesarias" no se guarda: siempre activas.
import { computed, ref } from "vue";
import {
    CONSENT_CATEGORIES, CONSENT_KEY, CONSENT_MAX_AGE_MS, CONSENT_VERSION, LEGACY_VIDEO_KEY,
} from "../data/consent";

export interface ConsentState {
    v: number;
    media: boolean;
    analytics: boolean;
    ts: number;
}

const enabled = (id: "media" | "analytics") => CONSENT_CATEGORIES.some((c) => c.id === id && c.enabled);

const write = (s: ConsentState) => {
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(s)); } catch { /* modo privado: vale para esta sesión */ }
};

const read = (): ConsentState | null => {
    try {
        const raw = localStorage.getItem(CONSENT_KEY);
        if (raw) {
            const s = JSON.parse(raw) as Partial<ConsentState>;
            const fresh = typeof s.ts === "number" && Date.now() - s.ts < CONSENT_MAX_AGE_MS;
            if (s.v === CONSENT_VERSION && fresh) return { v: s.v, media: !!s.media, analytics: !!s.analytics, ts: s.ts as number };
            return null; // versión distinta o caducado: se vuelve a preguntar
        }
        // Migración del antiguo "clic para cargar".
        if (localStorage.getItem(LEGACY_VIDEO_KEY) === "1") {
            const s: ConsentState = { v: CONSENT_VERSION, media: true, analytics: false, ts: Date.now() };
            write(s);
            localStorage.removeItem(LEGACY_VIDEO_KEY);
            return s;
        }
    } catch { /* sin localStorage */ }
    return null;
};

// Singleton de módulo: compartido por banner, vídeo y footer.
const state = ref<ConsentState | null>(read());
const settingsOpen = ref(false);

/** Lectura síncrona fuera de Vue (cargador de la API de YouTube). */
export const hasMediaConsent = (): boolean => !!state.value?.media;

export function useConsent() {
    const save = (c: { media: boolean; analytics: boolean }) => {
        const s: ConsentState = {
            v: CONSENT_VERSION,
            media: c.media && enabled("media"),
            analytics: c.analytics && enabled("analytics"),
            ts: Date.now(),
        };
        state.value = s;
        write(s);
        settingsOpen.value = false;
    };
    return {
        state,
        decided: computed(() => state.value !== null),
        media: computed(() => !!state.value?.media),
        analytics: computed(() => !!state.value?.analytics),
        settingsOpen,
        save,
        acceptAll: () => save({ media: true, analytics: true }),
        rejectAll: () => save({ media: false, analytics: false }),
        /** Concede solo el contenido de YouTube (botón del placeholder), conservando el resto. */
        allowMedia: () => save({ media: true, analytics: !!state.value?.analytics }),
        openSettings: () => { settingsOpen.value = true; },
        closeSettings: () => { settingsOpen.value = false; },
    };
}
