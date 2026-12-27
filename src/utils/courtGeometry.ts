// Geometría de la pista para las direcciones (`direction` = "<from>#<to>").
//
// Copia de `CourtGeometry.swift` + `DirectionsCourt.CaptureCourt.layout` (iOS,
// la referencia). Los tokens de dirección se guardan en el MARCO DE LA APP:
// pista vertical, campo rival ARRIBA, el nuestro ABAJO. Las celdas no dicen
// de qué lado de la red están (eso solo vive en memoria en la app), así que
// quien llama indica el lado de cada token (`side`).
//
// Todo se resuelve primero en ese marco y, para la vista del rival (que la
// web dibuja atacando de abajo arriba), se gira 180º el punto entero. Antes
// la web resolvía cada tipo de token por su cuenta y algunos se quedaban sin
// girar (auditoría 2026-12, B-01/B-02/B-03).

export type Side = "own" | "rival";
export interface Pt { x: number; y: number }

// Zonas por fila, en el orden de pantalla del marco de la app.
// Rival: fila 0 = la del fondo (arriba), crece hacia la red.
// Propio: fila 0 = la de la red, crece hacia el fondo (abajo).
export const OWN_ROWS = [["4", "3", "2"], ["7", "8", "9"], ["5", "6", "1"]];
export const RIVAL_ROWS = [["1", "6", "5"], ["9", "8", "7"], ["2", "3", "4"]];
// Subzonas, en el mismo orden de pantalla que las filas de cada lado.
// A/B = mitad de red, D/C = mitad de fondo, en el marco del equipo dueño
// de la celda (por eso la del rival es la propia girada 180º).
export const OWN_SUBZONES = [["A", "B"], ["D", "C"]];
export const RIVAL_SUBZONES = [["C", "D"], ["B", "A"]];
// Columnas de izquierda a derecha en pantalla.
export const OWN_SERVE = ["5", "6", "1"];
export const RIVAL_SERVE = ["1", "6", "5"];
export const OWN_BLOCK = ["4", "3", "2"];
export const RIVAL_BLOCK = ["2", "3", "4"];
export const NET = ["4", "3", "2"];

export interface CourtBox {
    W: number; H: number; M: number;
    netY: number; colW: number; rowH: number;
}

export function courtBox(W: number, H: number, M: number): CourtBox {
    const netY = H / 2;
    return { W, H, M, netY, colW: (W - 2 * M) / 3, rowH: (netY - M) / 3 };
}

const colOf = (list: string[], z: string, fallback = 1) => {
    const i = list.indexOf(z);
    return i < 0 ? fallback : i;
};

// = CourtGeometry.cellCenterFraction, en unidades de la caja.
function cellPoint(token: string, side: Side, b: CourtBox): Pt | null {
    const rows = side === "own" ? OWN_ROWS : RIVAL_ROWS;
    const subs = side === "own" ? OWN_SUBZONES : RIVAL_SUBZONES;
    const zone = token[0];
    for (let r = 0; r < 3; r++) {
        const c = rows[r].indexOf(zone);
        if (c < 0) continue;
        let dc = 0.5;
        let dr = 0.5;
        const letter = token[1];
        if (letter) {
            for (let sr = 0; sr < 2; sr++) {
                const sc = subs[sr].indexOf(letter);
                if (sc >= 0) {
                    dc = sc * 0.5 + 0.25;
                    dr = sr * 0.5 + 0.25;
                    break;
                }
            }
        }
        const top = side === "own" ? b.netY : b.M;
        return { x: b.M + (c + dc) * b.colW, y: top + (r + dr) * b.rowH };
    }
    return null;
}

/**
 * Punto de un token en el MARCO DE LA APP.
 * `side` = lado de la red al que pertenece el token: para el origen, el del
 * equipo que actúa; para la caída de un ataque/saque, el del otro equipo.
 * Red (N*) y fuera (O*) son absolutos y no dependen de `side`.
 */
export function appPoint(token: string, side: Side, b: CourtBox): Pt | null {
    if (!token || token === "-") return null;
    const colX = (c: number) => b.M + c * b.colW + b.colW / 2;
    if (token.startsWith("S")) {
        const z = token.slice(1);
        return side === "own"
            ? { x: colX(colOf(OWN_SERVE, z)), y: b.H - b.M / 2 }
            : { x: colX(colOf(RIVAL_SERVE, z)), y: b.M / 2 };
    }
    if (token.startsWith("N")) return { x: colX(colOf(NET, token.slice(1))), y: b.netY };
    if (token.startsWith("B")) {
        // El bloqueo sale del CENTRO de la celda de su zona delantera (4/3/2)
        // en el campo de quien bloquea, como el PDF de la app, no de la red.
        const z = token.slice(1);
        const cell = (side === "own" ? OWN_BLOCK : RIVAL_BLOCK).includes(z) ? cellPoint(z, side, b) : null;
        if (cell) return cell;
        return side === "own"
            ? { x: colX(colOf(OWN_BLOCK, z)), y: b.netY + b.rowH / 2 }
            : { x: colX(colOf(RIVAL_BLOCK, z)), y: b.netY - b.rowH / 2 };
    }
    if (token.startsWith("OT")) return { x: colX((Number(token.slice(2)) || 2) - 1), y: b.M / 2 };
    if (token.startsWith("OB")) return { x: colX((Number(token.slice(2)) || 2) - 1), y: b.H - b.M / 2 };
    if (token.startsWith("OL") || token.startsWith("OR")) {
        // 1-3 junto a la mitad rival (arriba), 4-6 junto a la nuestra.
        const r = (Number(token.slice(2)) || 3) - 1;
        const y = r < 3 ? b.M + (r + 0.5) * b.rowH : b.netY + (r - 3 + 0.5) * b.rowH;
        return { x: token.startsWith("OL") ? b.M / 2 : b.W - b.M / 2, y };
    }
    return cellPoint(token, side, b);
}

/** Gira 180º un punto del marco de la app (vista del rival). */
export const rotate180 = (p: Pt, b: CourtBox): Pt => ({ x: b.W - p.x, y: b.H - p.y });

/**
 * Origen y caída de una dirección tal como se dibujan: el equipo que actúa
 * siempre abajo. `rival` = la acción es del rival (vista girada 180º).
 */
export function directionPoints(direction: string, rival: boolean, b: CourtBox): { from: Pt | null; to: Pt | null; via: Pt | null } {
    const parts = direction.split("#");
    const actor: Side = rival ? "rival" : "own";
    const other: Side = rival ? "own" : "rival";
    const view = (p: Pt | null) => (p && rival ? rotate180(p, b) : p);
    // Blockout "origen#B<z>#caída": el balón pasa por el bloqueo del equipo
    // que defiende antes de caer (auditoría 2026-12). Otros tramos
    // intermedios no se dibujan.
    const mid = parts.length === 3 && parts[1].startsWith("B") ? parts[1] : "";
    return {
        from: view(appPoint(parts[0], actor, b)),
        to: view(appPoint(parts[parts.length - 1], other, b)),
        via: mid ? view(appPoint(mid, other, b)) : null,
    };
}

export type OutcomeFilter = "all" | "inplay" | "point" | "error";
/** Filtro por resultado, relativo al equipo que actúa (`rival`). */
export function matchesOutcome(to: unknown, rival: boolean, f: OutcomeFilter): boolean {
    if (f === "all") return true;
    const t = Number(to ?? 0);
    if (f === "inplay") return t === 0;
    if (f === "point") return t === (rival ? 2 : 1);
    return t === (rival ? 1 : 2);
}
