<template>
    <div class="w-full flex flex-col items-center gap-2">
        <div class="flex flex-wrap justify-center gap-1" role="group" :aria-label="$t('courtMap.filterLabel')">
            <button
                v-for="f in OUTCOME_FILTERS"
                :key="f"
                type="button"
                class="px-2.5 py-1 rounded-full text-xs border transition-colors"
                :class="outcome === f ? 'bg-white text-ink-900 border-white' : 'border-white/15 text-slate-300 hover:border-white/40'"
                :aria-pressed="outcome === f"
                @click="outcome = f"
            >{{ $t(`courtMap.filter.${f}`) }}</button>
        </div>
        <svg :viewBox="`0 0 ${W} ${H}`" class="w-full max-w-sm select-none">
            <defs>
                <filter id="heatBlur" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="10" />
                </filter>
            </defs>

            <!-- Fuera (banda) + suelo + líneas: mismo lenguaje visual que la app -->
            <rect :x="0" :y="0" :width="W" :height="H" rx="10" fill="#0d9488" opacity="0.35" />
            <rect :x="M" :y="M" :width="W - 2 * M" :height="H - 2 * M" fill="#c2410c" opacity="0.9" />
            <rect :x="M" :y="M" :width="W - 2 * M" :height="H - 2 * M" fill="none" stroke="#fff" stroke-width="2" />
            <!-- líneas de 3 metros y red -->
            <line :x1="M" :x2="W - M" :y1="netY - third" :y2="netY - third" stroke="#fff" stroke-width="1" opacity="0.7" />
            <line :x1="M" :x2="W - M" :y1="netY + third" :y2="netY + third" stroke="#fff" stroke-width="1" opacity="0.7" />
            <rect :x="M - 6" :y="netY - 3" :width="W - 2 * M + 12" :height="6" fill="#111" rx="2" />

            <!-- retícula de zonas, sutil -->
            <line v-for="i in 2" :key="'v' + i" :x1="M + i * colW" :x2="M + i * colW" :y1="M" :y2="H - M" stroke="#fff" stroke-width="0.5" opacity="0.15" />
            <line :x1="M" :x2="W - M" :y1="M + rowH" :y2="M + rowH" stroke="#fff" stroke-width="0.5" opacity="0.15" />
            <line :x1="M" :x2="W - M" :y1="H - M - rowH" :y2="H - M - rowH" stroke="#fff" stroke-width="0.5" opacity="0.15" />

            <!-- blobs de caída (heat) -->
            <g filter="url(#heatBlur)">
                <circle
                    v-for="(blob, i) in heat"
                    :key="'h' + i"
                    :cx="blob.x"
                    :cy="blob.y"
                    :r="10 + Math.min(blob.count * 3, 18)"
                    :fill="blob.color"
                    :opacity="0.55"
                />
            </g>

            <!-- trayectorias: todas, con la frecuencia en el trazo. La punta
                 es un polígono por flecha (no un <marker> compartido) para que
                 escale con el grosor y para que la línea acabe en su BASE, no
                 debajo de ella. -->
            <g v-for="(a, i) in arrows" :key="'a' + i" :opacity="a.opacity">
                <path :d="a.d" fill="none" :stroke="a.color" :stroke-width="a.width" stroke-linecap="round" />
                <polygon :points="a.head" :fill="a.color" />
            </g>

            <!-- etiqueta del atacante -->
            <text :x="W / 2" :y="H - 6" text-anchor="middle" fill="#94a3b8" font-size="11">
                {{ attackerLabel }}
            </text>
        </svg>

        <p v-if="total === 0" class="text-xs text-slate-500">{{ $t('courtMap.noDirections') }}</p>
        <p v-else class="text-xs text-slate-500">
            {{ isAttackFamily ? $t('courtMap.summaryEff') : $t('courtMap.summary') }}
        </p>
    </div>
</template>

<script lang="ts" setup>
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { ATTACK_IDS, NO_CREDITS, directionEfficiency, attackEfficiency, efficiencyHex, shrinkRate, type DerivedCredits } from "../utils/volleyStats";
import { courtBox, directionPoints, matchesOutcome, type OutcomeFilter } from "../utils/courtGeometry";

// Pista SVG con los corredores de ataque construidos desde el formato de
// dirección de la app ("from#to", zonas "4A", red "N3", fuera "OT2/OL4",
// bloqueo "B3"). El atacante (propio o rival) siempre ataca de abajo hacia
// arriba: la vista del rival es el marco de la app girado 180º. Toda la
// geometría (celdas, subzonas, red, fuera, bloqueo, saque) vive en
// `utils/courtGeometry.ts`, copia de `CourtGeometry.swift`.

// `actionIds` acota la familia de acciones a agregar (por defecto ataque,
// como hasta ahora en GeneralStats/PlayerDetailSection). Las estadísticas de
// equipo (TeamMatches.vue) pasan la familia de saque reutilizando el mismo render:
// el saque también codifica `direction` como "S5/S6/S1#<zona-caída>" (ver
// `Capture.swift`), que `directionPoints` ya interpreta.
const props = withDefaults(
    defineProps<{
        stats: any[];
        rival: boolean;
        actionIds?: string[];
        /** Créditos derivados del ámbito (kills propios de la eficiencia por corredor). */
        derived?: DerivedCredits;
    }>(),
    { actionIds: () => [...ATTACK_IDS], derived: () => NO_CREDITS }
);

// Familia de ataque: el color de cada corredor es su EFICIENCIA
// `(puntos − errores)/ataques` (verde ≥25%, ámbar ≥10%, rojo debajo; errores
// 16/17). El saque conserva el color por resultado del rally.
const isAttackFamily = computed(() => props.actionIds.every((id) => ATTACK_IDS.includes(id)));

const { t } = useI18n();

const W = 320;
const H = 600;
const M = 24;
const netY = H / 2;
const colW = (W - 2 * M) / 3;
const rowH = (netY - M) / 3;
const third = rowH; // línea de 3 metros ≈ primera fila
const box = courtBox(W, H, M);

const aid = (s: any): string => String(s?.action?.id ?? "");

// Filtro por resultado (en juego / punto / error), como el tablero de la app.
const OUTCOME_FILTERS: OutcomeFilter[] = ["all", "inplay", "point", "error"];
const outcome = ref<OutcomeFilter>("all");

interface Corridor {
    x1: number; y1: number; x2: number; y2: number;
    // Paso por el bloqueo (blockout de 3 tramos): primer tramo recto hasta
    // aquí y la curva con punta sale de este punto.
    via: { x: number; y: number } | null;
    count: number; wins: number; fails: number;
    rows: any[];
    color: string;
    // Curva cuadrática: la flecha se arquea SIEMPRE hacia el mismo lado del
    // sentido de la marcha, así una ruta A→B y su vuelta B→A se separan en
    // dos arcos en vez de taparse. Igual que en las apps (`flowGeometry`).
    d: string;
    head: string;
    width: number;
    opacity: number;
}

// Semiángulo de apertura de la punta, medido hacia atrás desde el sentido de
// la marcha. HEAD_SIZE mantiene la punta claramente más ancha que el trazo
// (si no, un trazo grueso se la come) y su longitud sale de la propia forma.
const HEAD_SPREAD = Math.PI * 0.85;
const HEAD_AXIAL = -Math.cos(HEAD_SPREAD);
// Nunca dejar que la punta se coma más del 45% de una ruta corta, para que un
// salto entre subzonas vecinas siga enseñando algo de línea.
const headSize = (width: number, distance: number) =>
    Math.min(1.5 + 2.5 * width, (distance * 0.45) / HEAD_AXIAL);

const attacks = computed(() =>
    props.stats.filter(
        (s) =>
            props.actionIds.includes(aid(s)) &&
            (String(s.player?.id) === "0") === props.rival &&
            typeof s.direction === "string" &&
            s.direction.includes("#") &&
            matchesOutcome(s.to, props.rival, outcome.value)
    )
);

const total = computed(() => attacks.value.length);

// Regla única de color de ruta (auditoría 2026-12, B-04; igual en iOS,
// Android y PDF). Por debajo de ROUTE_FLOOR una ruta se dibuja pero en
// neutro: 1/1 no es "100%".
//  - Ataque: eficiencia (puntos − errores)/intentos, mínimo 3 intentos,
//    bandas de las tablas (verde ≥25%, ámbar ≥10%).
//  - Resto: % ganado entre los decididos, mínimo 3 decididos, suavizado hacia
//    el 50% (`shrinkRate`, k=12) como `CourtFlow.color` de iOS.
const ROUTE_FLOOR = 3;
const NEUTRAL = "#e2e8f0";
function corridorColor(wins: number, fails: number): string {
    const decided = wins + fails;
    if (decided < ROUTE_FLOOR) return NEUTRAL;
    const r = shrinkRate(wins, decided, 0.5);
    return r >= 0.66 ? "#4ade80" : r >= 0.4 ? "#facc15" : "#f87171";
}
function attackRouteColor(rows: any[]): string {
    if (rows.length < ROUTE_FLOOR) return NEUTRAL;
    return efficiencyHex(attackEfficiency(directionEfficiency(rows, props.derived)));
}

const aggregated = computed(() => {
    const map = new Map<string, Corridor>();
    for (const s of attacks.value) {
        const parts = String(s.direction).split("#");
        const { from, to, via } = directionPoints(String(s.direction), props.rival, box);
        if (!from || !to) continue;
        const key = `${parts[0]}→${via ? parts[1] + "→" : ""}${parts[parts.length - 1]}`;
        const win = props.rival ? s.to === 2 : s.to === 1;
        const fail = props.rival ? s.to === 1 : s.to === 2;
        const entry: Corridor = map.get(key) ??
            { x1: from.x, y1: from.y, x2: to.x, y2: to.y, via, count: 0, wins: 0, fails: 0, rows: [], color: "", d: "", head: "", width: 0, opacity: 0 };
        entry.count++;
        entry.rows.push(s);
        if (win) entry.wins++;
        if (fail) entry.fails++;
        map.set(key, entry);
    }
    const list = [...map.values()];
    const maxC = Math.max(...list.map((c) => c.count), 1);
    for (const c of list) {
        c.color = isAttackFamily.value ? attackRouteColor(c.rows) : corridorColor(c.wins, c.fails);
        // Peso 0..1 dentro del rango de frecuencias de este mapa. Si todas las
        // rutas valen lo mismo (lo habitual con subzonas) se pintan todas a
        // peso medio en vez de todas finas o todas gruesas.
        const t = maxC <= 1 ? 0.5 : (c.count - 1) / (maxC - 1);
        c.width = 1 + 5 * t;
        c.opacity = 0.35 + 0.6 * t;
        // Con bloqueo intermedio la curva (y su punta) nace en el bloqueo.
        const sx = c.via ? c.via.x : c.x1;
        const sy = c.via ? c.via.y : c.y1;
        const dx = c.x2 - sx;
        const dy = c.y2 - sy;
        const len = Math.max(Math.hypot(dx, dy), 0.001);
        const bow = Math.min(len * 0.12, 22);
        const cx = (sx + c.x2) / 2 + (-dy / len) * bow;
        const cy = (sy + c.y2) / 2 + (dx / len) * bow;
        const at = (u: number) => {
            const v = 1 - u;
            return {
                x: v * v * sx + 2 * v * u * cx + u * u * c.x2,
                y: v * v * sy + 2 * v * u * cy + u * u * c.y2,
            };
        };
        // La línea para en la BASE de la punta: se recorre la curva hacia
        // atrás hasta que la distancia al vértice es la longitud de la punta y
        // se parte ahí (de Casteljau: la mitad izquierda de una cuadrática
        // conserva p1 y toma lerp(p1, control, u) como control).
        const size = headSize(c.width, len);
        const hLen = HEAD_AXIAL * size;
        // Bisección: la distancia al vértice decrece de forma monótona al
        // crecer u. Un barrido a pasos fijos dejaba un hueco visible entre el
        // final de la línea y la base de la punta.
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 20; i++) {
            const mid = (lo + hi) / 2;
            const q = at(mid);
            if (Math.hypot(c.x2 - q.x, c.y2 - q.y) > hLen) lo = mid;
            else hi = mid;
        }
        const end = at(hi);
        const qx = sx + (cx - sx) * hi;
        const qy = sy + (cy - sy) * hi;
        const lead = c.via ? `M ${c.x1} ${c.y1} L ${sx} ${sy} ` : `M ${sx} ${sy} `;
        c.d = `${lead}Q ${qx} ${qy} ${end.x} ${end.y}`;
        // Vértice en el punto de caída real, apertura hacia atrás siguiendo la
        // tangente de la curva en ese extremo.
        const angle = Math.atan2(c.y2 - cy, c.x2 - cx);
        const corner = (a: number) =>
            `${c.x2 + Math.cos(a) * size},${c.y2 + Math.sin(a) * size}`;
        c.head = `${c.x2},${c.y2} ${corner(angle + HEAD_SPREAD)} ${corner(angle - HEAD_SPREAD)}`;
    }
    return list;
});

// Todas las rutas, sin tope: un `slice` oculto hacía que el dibujo no
// cuadrara con los números. La frecuencia va en el trazo (grosor + opacidad).
// De menor a mayor para que las rutas dominantes queden encima.
const arrows = computed(() =>
    [...aggregated.value].sort((a, b) => a.count - b.count)
);

const heat = computed(() =>
    aggregated.value.map((c) => ({
        x: c.x2,
        y: c.y2,
        count: c.count,
        color: isAttackFamily.value
            ? c.color
            : c.wins >= c.fails ? (c.wins > 0 ? "#4ade80" : "#38bdf8") : "#f87171",
    }))
);

const attackerLabel = computed(() =>
    props.rival ? t("courtMap.attackUpRival") : t("courtMap.attackUpUs")
);
</script>
