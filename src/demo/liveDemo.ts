// Modo demo de /stats/demo?demo=live: un partido en directo simulado, en memoria,
// con los MISMOS shapes que publican las apps (live_matches/{code} + stats), para
// grabar vídeos sin tocar Firestore. Lo consume `useLiveMatchData` como sustituto
// del origen real; el resto de la página no sabe que es un mock.
//
// Equipo y plantilla = los de la demo de la app iPad ("Demo team" naranja vs
// "Demo opponent"). Arranca en el set 3 (sets 1-1, 18-16) con historial en los 3 sets.
//
// Expone `window.__clipeoDemo` para guiarlo desde Playwright.
import { reactive, ref, type Ref } from "vue";

type Json = Record<string, any>;

// ---------------------------------------------------------------- plantilla
const ROSTER: Record<string, number> = {
    Cindy: 9, Donna: 11, Beth: 7, Kate: 19, Irene: 13, Lulu: 20, Laura: 26,
    Erin: 12, Jacky: 18, Helen: 10, Fran: 14, Grace: 16, Abby: 3,
};
const player = (name: string): Json => ({ id: `demo-p-${name.toLowerCase()}`, name, number: ROSTER[name] });
const RIVAL: Json = { id: "0", name: "", number: 0 };
const SETTER = "Beth";
const LIBERO = "Laura";

// ---------------------------------------------------------------- acciones
// id -> shape de `Action.toJSON()` (area: 0 Recepción, 1 Bloqueo, 2 Defensa,
// 3 Colocación, 4 Saque, 5 Ataque, 6 Falta).
const ACTION_DEFS: Record<string, { area: number; type: string; name: string }> = {
    "1": { area: 0, type: "in.play", name: "Reception" },
    "2": { area: 0, type: "in.play", name: "1-Reception" },
    "3": { area: 0, type: "in.play", name: "2-Reception" },
    "4": { area: 0, type: "in.play", name: "3-Reception" },
    "5": { area: 2, type: "in.play", name: "Dig" },
    "6": { area: 5, type: "in.play", name: "Attack" },
    "7": { area: 1, type: "in.play", name: "Block" },
    "8": { area: 4, type: "earn", name: "Ace" },
    "9": { area: 5, type: "earn", name: "Spike" },
    "10": { area: 5, type: "earn", name: "Tip" },
    "11": { area: 5, type: "earn", name: "Block-out" },
    "13": { area: 1, type: "earn", name: "Block point" },
    "15": { area: 4, type: "error", name: "Serve error" },
    "16": { area: 5, type: "error", name: "Attack error" },
    "20": { area: 1, type: "error", name: "Block error" },
    "22": { area: 0, type: "error", name: "Reception error" },
    "23": { area: 2, type: "error", name: "Dig error" },
    "24": { area: 3, type: "error", name: "Set error" },
    "40": { area: 4, type: "in.play", name: "2-Serve" },
};
const actionJson = (id: string): Json => ({ id, ...ACTION_DEFS[id] });

// Nombres que acepta `punto({accion})` -> id y si PUNTÚA (true) o es error/pierde (false)
// para quien la ejecuta.
const ACTION_NAMES: Record<string, { id: string; scores: boolean }> = {
    remate: { id: "9", scores: true },
    ataque: { id: "9", scores: true },
    finta: { id: "10", scores: true },
    blockout: { id: "11", scores: true },
    "block-out": { id: "11", scores: true },
    ace: { id: "8", scores: true },
    saque: { id: "8", scores: true },
    "saque directo": { id: "8", scores: true },
    bloqueo: { id: "13", scores: true },
    "punto de bloqueo": { id: "13", scores: true },
    "error de saque": { id: "15", scores: false },
    "error de ataque": { id: "16", scores: false },
    "error de bloqueo": { id: "20", scores: false },
    "error de recepcion": { id: "22", scores: false },
    "error de defensa": { id: "23", scores: false },
    "error de colocacion": { id: "24", scores: false },
};
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

// ---------------------------------------------------------------- PRNG
function mulberry32(seed: number) {
    let a = seed;
    return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const rng = mulberry32(20261207);
const pickW = <T>(items: [T, number][]): T => {
    const total = items.reduce((n, [, w]) => n + w, 0);
    let r = rng() * total;
    for (const [v, w] of items) { if ((r -= w) <= 0) return v; }
    return items[items.length - 1][0];
};

// ---------------------------------------------------------------- motor
const TEAM = { id: "", name: "Demo team", color: "F97316", logo_url: "" };
const OPPONENT = "Demo opponent";
const N_SETS = 5;

interface SetPlan { number: number; us: number; them: number; weOpenServing: boolean; lineup: string[] }
// 1-1 en sets: ganamos el 1º (25-21), perdemos el 2º (20-25), el 3º en juego 18-16.
const PLAN: SetPlan[] = [
    { number: 1, us: 25, them: 21, weOpenServing: true, lineup: ["Beth", "Kate", "Irene", "Erin", "Donna", "Lulu"] },
    { number: 2, us: 20, them: 25, weOpenServing: false, lineup: ["Beth", "Kate", "Irene", "Cindy", "Donna", "Lulu"] },
    { number: 3, us: 18, them: 16, weOpenServing: true, lineup: ["Beth", "Kate", "Irene", "Cindy", "Donna", "Lulu"] },
];

const ATTACKERS: [string, number][] = [["Kate", 5], ["Donna", 3], ["Lulu", 3], ["Irene", 2], ["Cindy", 2], ["Beth", 0.4]];
const RECEIVERS: [string, number][] = [[LIBERO, 5], ["Kate", 3], ["Donna", 2], ["Lulu", 2], ["Cindy", 1]];
const BLOCKERS: [string, number][] = [["Irene", 3], ["Cindy", 2], ["Beth", 1], ["Kate", 1]];
const DEFENDERS: [string, number][] = [[LIBERO, 5], ["Lulu", 2], ["Kate", 2], ["Donna", 1]];

interface Engine {
    match: Json;
    stats: Json[];
    setNumber: number;
    order: number;
    us: number;
    them: number;
    weServe: boolean;
    lineup: string[];
    rotationTurns: number;
    seq: number;
}

function createEngine(): Engine {
    const eng: Engine = {
        match: {
            code: "demo", live: true, n_sets: N_SETS, team: TEAM, opponent: OPPONENT,
            opponent_logo_url: "", opponent_color: "", home: true, league: false,
            date: Math.floor(Date.now() / 1000),
            sets_us: 0, sets_them: 0, current_set: 1, set_closed: false, sets_scoreboard: [], sets: [],
        },
        stats: [], setNumber: 1, order: 0, us: 0, them: 0, weServe: true,
        lineup: [...PLAN[0].lineup], rotationTurns: 0, seq: 0,
    };
    return eng;
}

function rotationJson(e: Engine): Json {
    const [one, two, three, four, five, six] = e.lineup.map(player);
    return { id: "demo-rot", name: "", team: TEAM.id, one, two, three, four, five, six };
}

function emit(e: Engine, to: 0 | 1 | 2, who: string | null, actionId: string, stage: 1 | 2 | 3, extra: Json = {}): Json {
    if (to === 1) e.us++;
    else if (to === 2) e.them++;
    const server = e.weServe ? player(e.lineup[0]) : RIVAL;
    const s: Json = {
        id: `demo-stat-${++e.seq}`,
        order: e.order++,
        to, stage,
        score_us: e.us, score_them: e.them,
        set: { id: `demo-set-${e.setNumber}`, number: e.setNumber },
        server,
        player: who ? player(who) : RIVAL,
        action: actionJson(actionId),
        rotation: rotationJson(e),
        rotationCount: (e.rotationTurns % 6) + 1,
        rotationTurns: e.rotationTurns,
        setter: player(SETTER),
        player_in: null,
        direction: "", detail: "", date: null,
        ...extra,
    };
    e.stats.push(s);
    return s;
}

// Tras cerrarse el rally: saque, rotación y marcador de sets (como `updateLiveScoreboard`).
function settle(e: Engine, winnerUs: boolean) {
    if (winnerUs && !e.weServe) {
        e.lineup = [e.lineup[1], e.lineup[2], e.lineup[3], e.lineup[4], e.lineup[5], e.lineup[0]];
        e.rotationTurns++;
    }
    e.weServe = winnerUs;
    publishScoreboard(e);
}

function publishScoreboard(e: Engine) {
    const sb: Json[] = (e.match.sets_scoreboard as Json[]).filter((x) => x.number !== e.setNumber);
    sb.push({ number: e.setNumber, score_us: e.us, score_them: e.them });
    sb.sort((a, b) => a.number - b.number);
    e.match = { ...e.match, sets_scoreboard: sb, current_set: e.setNumber };
}

// Cuerpo de un rally que ganamos (`us`) o perdemos. Devuelve nada: empuja stats.
function playRally(e: Engine, weWin: boolean, forced?: { who: string | null; id: string }) {
    const serving = e.weServe;
    const long = !forced && rng() < 0.2;
    const baseStage: 1 | 2 = serving ? 2 : 1;
    const server = e.lineup[0];

    // Saque / recepción: abre el rally.
    const opening = (stage: 1 | 2 | 3) => {
        if (serving) emit(e, 0, server, "40", stage);
        else emit(e, 0, pickW(RECEIVERS), pickW([["4", 5], ["3", 3], ["2", 1.5]] as [string, number][]), stage);
    };

    if (forced) {
        const def = Object.values(ACTION_NAMES).find((a) => a.id === forced.id);
        const scores = def?.scores ?? true;
        // Si es un error propio/rival con jugador, el servidor del stat es el actual.
        if (forced.id === "8") {
            emit(e, 1, forced.who, "8", 2);
        } else if (forced.id === "15" && forced.who) {
            emit(e, weWin ? 1 : 2, forced.who, "15", 2);
        } else {
            // Prefijo mínimo para que el motor de créditos derivados lo lea bien.
            if (scores && forced.who !== null && !serving) opening(1);
            emit(e, weWin ? 1 : 2, forced.who, forced.id, serving ? 2 : 1);
        }
        return;
    }

    if (weWin) {
        const kind = pickW([["kill", 55], ["ace", serving ? 11 : 0], ["block", 12], ["rivalErr", 16], ["tip", 8]] as [string, number][]);
        if (kind === "ace") { emit(e, 1, server, "8", 2); return; }
        if (kind === "rivalErr") {
            if (serving) {
                // Saque en juego + error de recepción del rival (ace derivado).
                emit(e, 0, server, "40", 2);
                emit(e, 1, null, "22", 2);
            } else if (rng() < 0.5) {
                emit(e, 1, null, "15", 1, { server: RIVAL });
            } else {
                opening(1);
                emit(e, 1, null, "16", 1);
            }
            return;
        }
        opening(baseStage);
        if (long) { emit(e, 0, pickW(ATTACKERS), "6", 3); emit(e, 0, pickW(DEFENDERS), "5", 3); }
        const stage: 1 | 2 | 3 = long ? 3 : baseStage;
        if (kind === "block") emit(e, 1, pickW(BLOCKERS), "13", stage);
        else emit(e, 1, pickW(ATTACKERS), kind === "tip" ? "10" : pickW([["9", 9], ["11", 1]] as [string, number][]), stage, { setter: player(SETTER) });
        return;
    }

    const kind = pickW([
        ["rivalKill", 32], ["atkErr", 22], ["recErr", serving ? 0 : 22], ["srvErr", serving ? 28 : 0],
        ["digErr", 9], ["blkErr", 5],
    ] as [string, number][]);
    if (kind === "srvErr") { emit(e, 2, server, "15", 2); return; }
    if (kind === "recErr") { emit(e, 2, pickW(RECEIVERS), "22", 1); return; }
    opening(baseStage);
    if (long) { emit(e, 0, pickW(ATTACKERS), "6", 3); emit(e, 0, pickW(DEFENDERS), "5", 3); }
    const stage: 1 | 2 | 3 = long ? 3 : baseStage;
    if (kind === "rivalKill") emit(e, 2, null, "9", stage);
    else if (kind === "atkErr") emit(e, 2, pickW(ATTACKERS), "16", stage, rng() < 0.4 ? { detail: "Blocked" } : {});
    else if (kind === "digErr") emit(e, 2, pickW(DEFENDERS), "23", stage);
    else emit(e, 2, pickW(BLOCKERS), "20", stage);
}

// Historial: rellena un set entero (o parcial) hasta el marcador del plan.
function buildSet(e: Engine, plan: SetPlan, current = 3) {
    e.setNumber = plan.number;
    e.order = 0; e.us = 0; e.them = 0;
    e.weServe = plan.weOpenServing;
    e.lineup = [...plan.lineup];
    e.rotationTurns = 0;
    // El último punto de los sets cerrados lo decide quien lo ganó.
    const tokens: boolean[] = [
        ...Array(plan.us).fill(true), ...Array(plan.them).fill(false),
    ];
    const closed = plan.number < current;
    const last = closed ? (plan.us > plan.them) : null;
    if (last !== null) tokens.splice(tokens.lastIndexOf(last), 1);
    // Barajado con rachas (hipergeométrico simple).
    const bag = tokens.slice();
    const seqOut: boolean[] = [];
    while (bag.length) {
        const i = Math.floor(rng() * bag.length);
        // Pequeña inercia: repite el último si aún hay de ese tipo.
        const prev = seqOut.at(-1);
        const j = prev !== undefined && rng() < 0.3 ? bag.indexOf(prev) : -1;
        seqOut.push(bag.splice(j >= 0 ? j : i, 1)[0]);
    }
    if (last !== null) seqOut.push(last);
    for (const w of seqOut) {
        playRally(e, w);
        settle(e, w);
    }
    if (closed) {
        // set_closed solo importa para el set en curso; los cerrados quedan en el scoreboard.
        e.match = { ...e.match, set_closed: false };
    }
}

// Estado de arranque configurable por URL, para casar la web con lo que se graba en
// la tablet: `?set=4&sets=2-1&marcador=0-0` (set en juego, sets ganados nosotros-rival,
// marcador del set en juego). Sin parámetros: set 3, 1-1, 18-16 (PLAN).
function planFromQuery(): SetPlan[] {
    const q = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);
    const set = Number(q?.get("set"));
    if (!q || !set || set < 1 || set > N_SETS) return PLAN;
    const [su, st] = (q.get("sets") ?? "").split("-").map(Number);
    const [mu, mt] = (q.get("marcador") ?? "0-0").split("-").map(Number);
    const wins = Math.max(0, su || 0), losses = Math.max(0, st || 0);
    if (wins + losses !== set - 1 || wins > 2 || losses > 2) return PLAN;
    // Sets cerrados alternando resultados plausibles; el último cerrado, ganado si se puede.
    const order: boolean[] = [];
    for (let w = wins, l = losses; w + l > 0;) {
        const weWin = l === 0 || (w > 0 && order.length % 2 === 0);
        order.push(weWin); if (weWin) w--; else l--;
    }
    const scoresWin = [[25, 21], [25, 23], [26, 24]], scoresLose = [[20, 25], [23, 25]];
    const lineup = PLAN[0].lineup;
    const plans: SetPlan[] = order.map((weWin, i) => {
        const [a, b] = weWin ? scoresWin[i % 3] : scoresLose[i % 2];
        return { number: i + 1, us: a, them: b, weOpenServing: i % 2 === 0, lineup };
    });
    plans.push({ number: set, us: mu || 0, them: mt || 0, weOpenServing: true, lineup: PLAN[2].lineup });
    return plans;
}

export function buildInitialState(): Engine {
    const e = createEngine();
    const finished: Json[] = [];
    const plansIn = planFromQuery();
    const current = plansIn[plansIn.length - 1].number;
    for (const plan of plansIn) {
        buildSet(e, plan, current);
        if (plan.number < current) {
            // Cierra el set: sets_us/sets_them solo cuentan los previos al `current_set`.
            const sets_us = plan.us > plan.them ? (e.match.sets_us as number) + 1 : (e.match.sets_us as number);
            const sets_them = plan.us < plan.them ? (e.match.sets_them as number) + 1 : (e.match.sets_them as number);
            e.match = { ...e.match, sets_us, sets_them };
            finished.push({ number: plan.number });
        }
    }
    e.match = { ...e.match, current_set: current, set_closed: false };
    return e;
}

// ---------------------------------------------------------------- API reactiva
export interface DemoSource {
    match: Ref<any>;
    baseStats: { data: any[]; loaded: boolean };
}

let installed: { source: DemoSource; stopAuto: () => void } | null = null;

const AUTO_SEQUENCE: { who: string | null; action: string; us: boolean }[] = [
    { who: "Kate", action: "Remate", us: true },
    { who: null, action: "Remate", us: false },
    { who: "Donna", action: "Remate", us: true },
    { who: "Irene", action: "Bloqueo", us: true },
    { who: "Lulu", action: "Remate", us: true },
    { who: null, action: "Remate", us: false },
    { who: "Kate", action: "Remate", us: true },
    { who: "Beth", action: "Saque Directo", us: true },
    { who: "Cindy", action: "Error de ataque", us: true },
    { who: "Kate", action: "Remate", us: true },
    { who: null, action: "Error de saque", us: false },
    { who: "Donna", action: "Remate", us: true },
];

export function useDemoSource(): DemoSource {
    if (installed) return installed.source;
    const eng = buildInitialState();
    const match = ref<any>(eng.match);
    const baseStats = reactive({ data: [...eng.stats] as any[], loaded: true });

    const commit = () => {
        // Nuevas referencias, como cada snapshot real: la página recalcula todo.
        match.value = { ...eng.match };
        baseStats.data = [...eng.stats];
    };

    const checkSetEnd = () => {
        const lead = Math.abs(eng.us - eng.them);
        const target = eng.setNumber >= N_SETS ? 15 : 25;
        if (Math.max(eng.us, eng.them) < target || lead < 2) return;
        const weWon = eng.us > eng.them;
        eng.match = { ...eng.match, set_closed: true };
        commit();
        // Pasa al siguiente set (como la app al abrirlo): sets previos contados, marcador a 0.
        eng.match = {
            ...eng.match,
            sets_us: (eng.match.sets_us as number) + (weWon ? 1 : 0),
            sets_them: (eng.match.sets_them as number) + (weWon ? 0 : 1),
        };
        if (eng.match.sets_us >= 3 || eng.match.sets_them >= 3) {
            eng.match = { ...eng.match, live: false };
            commit();
            return;
        }
        eng.setNumber += 1;
        eng.order = 0; eng.us = 0; eng.them = 0;
        eng.match = { ...eng.match, set_closed: false, current_set: eng.setNumber };
        publishScoreboard(eng);
    };

    const score = (weWin: boolean, who: string | null, actionName: string) => {
        if (eng.match.live === false) return;
        const def = ACTION_NAMES[norm(actionName)] ?? (ACTION_DEFS[actionName] ? { id: actionName, scores: true } : undefined);
        if (!def) throw new Error(`__clipeoDemo: acción desconocida "${actionName}". Válidas: ${Object.keys(ACTION_NAMES).join(", ")}`);
        // `weWin` = quién ejecuta la acción; si es un error, el punto va al otro bando.
        const pointUs = def.scores ? weWin : !weWin;
        if (who && !(who in ROSTER)) throw new Error(`__clipeoDemo: jugadora desconocida "${who}". Válidas: ${Object.keys(ROSTER).join(", ")}`);
        // Ejecuta la acción por el bando `weWin`: jugadora propia o rival ("0").
        playRally(eng, pointUs, { who: weWin ? who ?? pickW(ATTACKERS) : null, id: def.id });
        settle(eng, pointUs);
        commit();
        checkSetEnd();
    };

    let timer: ReturnType<typeof setInterval> | null = null;
    const stopAuto = () => { if (timer) clearInterval(timer); timer = null; };
    let autoIdx = 0;
    const auto = (seconds: number) => {
        stopAuto();
        if (!(seconds > 0)) return;
        timer = setInterval(() => {
            const step = AUTO_SEQUENCE[autoIdx++ % AUTO_SEQUENCE.length];
            score(step.us, step.who, step.action);
        }, seconds * 1000);
    };

    const api = {
        /** Punto con acción: `nuestro` = la ejecuta nuestro equipo (por defecto true). Los errores dan el punto al otro bando. */
        punto(o: { jugadora?: string; accion?: string; nuestro?: boolean } = {}) {
            score(o.nuestro !== false, o.jugadora ?? null, o.accion ?? "Remate");
        },
        /** Punto del rival (remate por defecto). Con `accion: 'Error de saque'` etc. es un error rival que nos da el punto. */
        puntoRival(accion: string = "Remate") { score(false, null, accion); },
        auto,
        stop: stopAuto,
        /** Marcador actual `{ set, nosotros, rival, sets: [us, them] }`. */
        estado: () => ({ set: eng.setNumber, nosotros: eng.us, rival: eng.them, sets: [eng.match.sets_us, eng.match.sets_them] }),
        jugadoras: Object.keys(ROSTER),
        acciones: Object.keys(ACTION_NAMES),
    };
    (window as any).__clipeoDemo = api;

    const q = new URLSearchParams(window.location.search).get("auto");
    if (q !== null) auto(Number(q) || 4);

    installed = { source: { match, baseStats }, stopAuto };
    return installed.source;
}
