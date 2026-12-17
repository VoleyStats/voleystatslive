// Configuración del CMP propio (ver `composables/useConsent.ts`).
// Para añadir una categoría: nueva entrada aquí + `consent.cat.<id>.{name,desc}`
// en es/en + su campo en `ConsentState`. Para activar la analítica el día que
// exista: `enabled: true` y que el script espere a `useConsent().analytics`.

/** Sube `CONSENT_VERSION` para volver a pedir el consentimiento a todo el mundo. */
export const CONSENT_VERSION = 1;
export const CONSENT_KEY = "vsl-consent";
/** Clave antigua del "clic para cargar": se migra a `media: true`. */
export const LEGACY_VIDEO_KEY = "vsl-yt-consent";
/** Caducidad de la decisión: 13 meses (guía AEPD 2023). */
export const CONSENT_MAX_AGE_MS = 395 * 24 * 60 * 60 * 1000;

export type ConsentCategory = "media" | "analytics";

export interface ConsentCategoryConfig {
    id: ConsentCategory;
    /** `false` = categoría definida pero oculta e inactiva. */
    enabled: boolean;
}

export const CONSENT_CATEGORIES: ConsentCategoryConfig[] = [
    { id: "media", enabled: true },
    { id: "analytics", enabled: false },
];

/** Tabla de la política de cookies (`/privacy#cookies`). Textos en `consent.table.*`. */
export interface StorageRow {
    key: string;
    purpose: string; // clave i18n bajo consent.table.purpose
    category: "necessary" | ConsentCategory;
    duration: string; // clave i18n bajo consent.table.duration
    party: "first" | "third";
}

export const STORAGE_ROWS: StorageRow[] = [
    { key: "vsl-consent", purpose: "consent", category: "necessary", duration: "months13", party: "first" },
    { key: "vsl-locale", purpose: "locale", category: "necessary", duration: "persistent", party: "first" },
    { key: "vsl-team-match-v*", purpose: "cache", category: "necessary", duration: "persistent", party: "first" },
    { key: "vsl-course-done:*", purpose: "course", category: "necessary", duration: "persistent", party: "first" },
    { key: "youtube-nocookie.com / youtube.com", purpose: "youtube", category: "media", duration: "youtube", party: "third" },
];
