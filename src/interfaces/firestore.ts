// Formas de los documentos de Firestore que esta web LEE (nunca escribe).
//
// El contrato autoritativo, campo a campo, vive en `../VoleyStatsApp/CLAUDE.md`
// y lo producen los `toJSON()` de las apps: un rename allí rompe esto EN
// SILENCIO (en runtime, no en compilación), así que todo es opcional aquí y
// todo consumidor debe tener un fallback.
//
// Estas interfaces son parciales a propósito: declaran solo lo que la web lee
// hoy. Los documentos reales traen bastantes más campos (plantilla, sets,
// temporada…) y el resto del código sigue accediendo a ellos con `?.` sobre
// `DocumentData`.

/** `Team.toJSON()` anidado como `team` dentro de `live_matches/{code}`. */
export interface LiveTeam {
    id?: string;
    name?: string;
    /** Hex sin `#`, o con él en docs antiguos — normalizar antes de usar. */
    color?: string;
    /** Escudo propio. URL pública absoluta con cache-buster `?v=`; `""` si no hay. */
    logo_url?: string;
}

/** Una entrada de `sets_scoreboard[]` en `live_matches/{code}`. */
export interface SetScore {
    number: number;
    score_us: number;
    score_them: number;
}

/** `live_matches/{code}` — solo la parte que consume el marcador/overlay. */
export interface LiveMatch {
    team?: LiveTeam;
    /** Nombre del rival: texto libre, sigue siendo la fuente de display. */
    opponent?: string;
    /**
     * Escudo del rival, ya resuelto por la app desde su ficha (`rival_team`).
     * `""` si el partido no tiene ficha de rival, si la ficha no tiene logo, o
     * si el cliente que publicó es antiguo. Nunca `null`.
     */
    opponent_logo_url?: string;
    /**
     * Color de la ficha del rival (hex sin "#"), misma vía y misma excepción
     * acotada que `opponent_logo_url`. `""` o ausente si no se puede resolver
     * o si el cliente que publicó es anterior al campo.
     */
    opponent_color?: string;
    n_sets?: number;
    sets_us?: number;
    sets_them?: number;
    current_set?: number;
    set_closed?: boolean;
    sets_scoreboard?: SetScore[];
    /** `Set.toJSON()` de cada set (sin stats). `first_serve`: 1 = sacamos nosotros, 2 = rival. */
    sets?: { number?: number; first_serve?: number }[];
}

/**
 * `teams/{id}.overlay` — config remota del marcador de OBS, publicada
 * (opcionalmente) por las apps y recargada en caliente. Ver la cascada de
 * prioridad en `Overlay.vue`: sesión > remoto > query param > default.
 */
export interface TeamOverlayConfig {
    pos?: string;
    scale?: number;
    banners?: string;
    /**
     * Mostrar escudos en el overlay. **Ausente = `true`**: un cliente antiguo
     * que nunca escriba este campo no debe apagar la feature.
     */
    logos?: boolean;
    /**
     * Idioma de los textos del overlay: "auto" | "es" | "en". **Ausente =
     * "auto"**: se detecta por el navegador, como antes de existir el campo.
     */
    lang?: string;
}

/** Índice de partidos compartidos que publica `teams/{id}.matches[]`. */
export interface TeamMatchIndexEntry {
    code: string;
    opponent: string;
    date: number;
    season?: string;
}

/** `teams/{id}` — página pública de equipo y config de overlay. */
export interface TeamDoc {
    id?: string;
    name?: string;
    color?: string;
    /** Mismo escudo que `live_matches/{code}.team.logo_url`; `""` si no hay. */
    logo_url?: string;
    current_season?: string;
    /** id de temporada -> nombre. */
    seasons?: Record<string, string>;
    matches?: TeamMatchIndexEntry[];
    overlay?: TeamOverlayConfig;
}

/**
 * `live_matches/{code}.video` — aditivo, escrito por las apps (ver
 * `../VoleyStatsApp/VIDEO.md` §4). Ausente = el partido no tiene vídeo y la
 * web no pinta nada. Solo fuentes de YouTube.
 */
export interface VideoClip {
    /** Índice en `video.sources`. */
    s: number;
    /** Segundos de vídeo (décimas). */
    start: number;
    end: number;
    /**
     * Clip «Solo juego» `[start, end]` (VIDEO.md §11.4/§11.6, aditivo): de la ventana de la primera
     * acción del punto a la de la última. Ausente en partidos publicados antes o sin hora de acciones.
     */
    g?: [number, number];
}
export interface VideoSource {
    provider: "youtube";
    id: string;
    /** La fuente era un directo (solo cambia el texto). */
    live: boolean;
}
export interface MatchVideo {
    sources: VideoSource[];
    /** Clave = id del stat terminal (`to` 1/2) del punto. */
    points: Record<string, VideoClip>;
    updated_at?: number;
}

/**
 * `montages/{id}` — escrito por las apps al "Compartir enlace" de un montaje
 * (`../VoleyStatsApp/VIDEO.md` §8.4). Lectura pública por id; solo clips de YouTube.
 */
export interface MontageClip {
    /** videoId de YouTube. */
    v: string;
    /** Segundos de vídeo (décimas). */
    start: number;
    end: number;
    label: string;
    note: string;
}
export interface Montage {
    owner?: string;
    title: string;
    team: { name: string; color: string; logo_url?: string | null };
    clips: MontageClip[];
    updated_at?: number;
}
