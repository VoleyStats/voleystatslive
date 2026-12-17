// Datos y textos del preview social (WhatsApp/X/iMessage/Slack...). Lo usan
// `middleware.ts` (HTML con og:* propios para los bots) y `api/og.ts` (imagen).
// Fuera de `src/`: no se type-checkea con vue-tsc ni entra en el bundle web.
//
// Lee Firestore por REST con la config publica (`VITE_*`, la misma que el
// navegador): `live_matches/{id}` y `teams/{id}` son de lectura publica. Se
// pide solo con `mask` los campos necesarios — el doc del partido pesa ~15 KB.
//
// PRIVACIDAD: aqui NUNCA entra un nombre de jugadora; solo nombres de equipo,
// rival y marcadores. No anadas campos `player.*` a los masks.

export interface MatchPreview {
  kind: 'match'
  team: string
  opponent: string
  setsUs: number
  setsThem: number
  live: boolean
  sets: { us: number; them: number }[]
}
export interface TeamPreview { kind: 'team'; name: string }
export type Preview = MatchPreview | TeamPreview

// Los ids de Firestore son alfanumericos; validar evita colar `/`, `..` o `?`
// en la URL REST.
export const ID_RE = /^[A-Za-z0-9_-]{4,128}$/

type FsValue = Record<string, any>
function decode(v: FsValue | undefined): any {
  if (!v) return undefined
  if ('stringValue' in v) return v.stringValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return Number(v.doubleValue)
  if ('booleanValue' in v) return v.booleanValue
  if ('mapValue' in v) {
    const out: Record<string, any> = {}
    for (const [k, f] of Object.entries<FsValue>(v.mapValue.fields ?? {})) out[k] = decode(f)
    return out
  }
  if ('arrayValue' in v) return (v.arrayValue.values ?? []).map(decode)
  return null
}

async function getDoc(path: string, fields: string[]): Promise<Record<string, any> | null> {
  const project = process.env.VITE_PROJECT_ID ?? process.env.FIREBASE_PROJECT_ID
  const key = process.env.VITE_API_KEY ?? process.env.FIREBASE_API_KEY
  if (!project || !key) return null
  const qs = fields.map((f) => `mask.fieldPaths=${encodeURIComponent(f)}`).join('&')
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${path}?${qs}&key=${key}`
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 2500)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) return null
    const doc = await res.json()
    return decode({ mapValue: { fields: doc.fields ?? {} } })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function loadPreview(kind: 'match' | 'team', id: string): Promise<Preview | null> {
  if (!ID_RE.test(id)) return null
  if (kind === 'team') {
    const d = await getDoc(`teams/${id}`, ['name'])
    const name = typeof d?.name === 'string' ? d.name.trim() : ''
    return name ? { kind, name } : null
  }
  const d = await getDoc(`live_matches/${id}`, [
    'opponent', 'team.name', 'live', 'sets_us', 'sets_them', 'sets_scoreboard',
  ])
  if (!d) return null
  const sets = (Array.isArray(d.sets_scoreboard) ? d.sets_scoreboard : [])
    .filter((s: any) => s && typeof s.number === 'number')
    .sort((a: any, b: any) => a.number - b.number)
    .map((s: any) => ({ us: Number(s.score_us) || 0, them: Number(s.score_them) || 0 }))
    // Un partido terminado puede traer el set siguiente sin jugar (0-0): fuera.
    .filter((s: { us: number; them: number }, i: number, all: unknown[]) => d.live === true ? (s.us + s.them > 0 || i === all.length - 1) : s.us + s.them > 0)
  return {
    kind,
    team: String(d.team?.name ?? '').trim() || 'Clipeo',
    opponent: String(d.opponent ?? '').trim() || '—',
    setsUs: Number(d.sets_us) || 0,
    setsThem: Number(d.sets_them) || 0,
    live: d.live === true,
    sets,
  }
}

export type Lang = 'es' | 'en'

/** title/description del preview; `null` preview = texto generico del tipo de pagina. */
export function previewText(kind: 'match' | 'team', p: Preview | null, lang: Lang) {
  const es = lang === 'es'
  if (p?.kind === 'match') {
    const status = p.live ? (es ? 'EN DIRECTO' : 'LIVE') : `${p.setsUs}–${p.setsThem}`
    const board = p.sets.map((s) => `${s.us}-${s.them}`).join(', ')
    return {
      title: `${p.team} vs ${p.opponent} · ${status} · Clipeo`,
      description: es
        ? `${p.team} ${p.setsUs}–${p.setsThem} ${p.opponent}${board ? ` (${board})` : ''}. Marcador y estadísticas del partido de voleibol en Clipeo.`
        : `${p.team} ${p.setsUs}–${p.setsThem} ${p.opponent}${board ? ` (${board})` : ''}. Volleyball match score and statistics on Clipeo.`,
    }
  }
  if (p?.kind === 'team') {
    return {
      title: `${p.name} · Clipeo`,
      description: es
        ? `Partidos compartidos y estadísticas de voleibol de ${p.name} en Clipeo.`
        : `Shared matches and volleyball statistics for ${p.name} on Clipeo.`,
    }
  }
  return kind === 'match'
    ? {
        title: es ? 'Partido de voleibol en directo · Clipeo' : 'Live volleyball match · Clipeo',
        description: es ? 'Marcador y estadísticas de voleibol en directo en Clipeo.' : 'Live volleyball score and statistics on Clipeo.',
      }
    : {
        title: es ? 'Equipo de voleibol · Clipeo' : 'Volleyball team · Clipeo',
        description: es ? 'Partidos y estadísticas de voleibol de este equipo en Clipeo.' : 'Volleyball matches and statistics for this team on Clipeo.',
      }
}
