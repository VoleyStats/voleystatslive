// Cambio del rival en el overlay: el stat "99" del rival trae solo la
// alineación DESPUÉS del cambio (`opponent_rotation`, 6 dorsales, "" = vacío).
// Entra/sale se deriva comparándola con la del stat anterior del mismo set.

const asRotation = (v: unknown): string[] | null =>
    Array.isArray(v) ? v.map((x) => String(x ?? "").trim()) : null

/** `opponent_rotation` del último stat anterior (por `order`) del mismo set que lo lleve. */
export function previousOpponentRotation(stats: any[], current: any): string[] | null {
    const setNumber = Number(current?.set?.number)
    const order = Number(current?.order)
    let best: { order: number; rot: string[] } | null = null
    for (const s of stats) {
        if (s === current) continue
        if (Number(s?.set?.number) !== setNumber) continue
        const o = Number(s?.order)
        if (!Number.isFinite(o) || !(o < order)) continue
        const rot = asRotation(s?.opponent_rotation)
        if (!rot) continue
        if (!best || o > best.order) best = { order: o, rot }
    }
    return best?.rot ?? null
}

export interface RivalSubstitution {
    /** Dorsales que entran (en la nueva y no en la anterior). */
    ins: string[]
    /** Dorsales que salen (en la anterior y ya no en la nueva). */
    outs: string[]
}

/** null si no se puede derivar (falta alguna de las dos alineaciones). */
export function deriveRivalSubstitution(before: unknown, after: unknown): RivalSubstitution | null {
    const b = asRotation(before)
    const a = asRotation(after)
    if (!b || !a) return null
    const bs = new Set(b.filter(Boolean))
    const as = new Set(a.filter(Boolean))
    return {
        ins: [...as].filter((d) => !bs.has(d)),
        outs: [...bs].filter((d) => !as.has(d)),
    }
}

/** "#12"; vacío si no hay dorsal. */
export const formatDorsal = (d: string): string => (d ? `#${d}` : "")
