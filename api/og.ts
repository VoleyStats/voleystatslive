// Imagen Open Graph 1200x630 del preview social: /api/og?kind=match|team&id=...&lang=es|en
// Fondo ink, marca clipeo + punto azul, volt para el estado. Sin jugadoras.
// Fallback: cualquier fallo redirige a /og-image.png (nunca un preview roto).
import { readFile } from 'node:fs/promises'
import { ImageResponse } from '@vercel/og'
import { ID_RE, loadPreview, type Lang } from './_lib/preview.js'

// Runtime Node (no edge): @vercel/og + fuentes pasan de 1 MB, el límite de edge del plan.
// Firma Web estándar (GET(Request) → Response), soportada por las Node Functions de Vercel.

type El = { type: string; props: Record<string, any> }
const h = (type: string, style: Record<string, any>, children?: any, extra: Record<string, any> = {}): El => ({
  type,
  props: { style: { display: 'flex', ...style }, children, ...extra },
})

// Fuentes leídas del disco de la función (no por HTTP: en las previews la
// petición choca con la Deployment Protection y devuelve HTML). La ruta literal
// con import.meta.url permite que el trazado de ficheros de Vercel las incluya.
const FONT_URLS = {
  grotesk: new URL('./_fonts/space-grotesk-700-latin.ttf', import.meta.url),
  inter: new URL('./_fonts/inter-500-latin.ttf', import.meta.url),
}
async function font(which: keyof typeof FONT_URLS) {
  const buf = await readFile(FONT_URLS[which])
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const fallback = () => Response.redirect(`${url.origin}/og-image.png`, 302)
  try {
    const kind = url.searchParams.get('kind') === 'team' ? 'team' : 'match'
    const id = url.searchParams.get('id') ?? ''
    const lang: Lang = url.searchParams.get('lang') === 'en' ? 'en' : 'es'
    if (!ID_RE.test(id)) return fallback()
    const [preview, grotesk, inter] = await Promise.all([
      loadPreview(kind, id),
      font('grotesk'),
      font('inter'),
    ])
    if (!preview) return fallback()

    const logo = h('div', { alignItems: 'center', fontSize: 44, fontWeight: 700, color: '#fff', letterSpacing: -1.5 }, [
      h('span', {}, 'clipeo'),
      h('span', { width: 11, height: 11, borderRadius: 11, background: '#4A9FEE', marginLeft: 4, marginTop: 14 }, undefined),
    ])
    const footer = h('div', { position: 'absolute', bottom: 48, left: 72, right: 72, justifyContent: 'space-between', alignItems: 'center', fontFamily: 'Inter', fontSize: 28, color: '#94A3B8' }, [
      h('span', {}, 'clipeostats.com'),
      h('span', {}, lang === 'es' ? 'Estadísticas de voleibol' : 'Volleyball statistics'),
    ])

    let body: El
    if (preview.kind === 'match') {
      const status = preview.live
        ? h('div', { alignItems: 'center', background: '#CBFB45', color: '#070A12', borderRadius: 999, padding: '8px 26px', fontSize: 30, fontWeight: 700 }, lang === 'es' ? 'EN DIRECTO' : 'LIVE')
        : h('div', { fontFamily: 'Inter', fontSize: 30, color: '#94A3B8' }, lang === 'es' ? 'Final' : 'Final')
      const sets = preview.sets.map((s) => `${s.us}-${s.them}`).join('   ')
      body = h('div', { flexDirection: 'column', alignItems: 'center', flex: 1, justifyContent: 'center', paddingBottom: 64 }, [
        h('div', { alignItems: 'center', gap: 36, width: '100%', justifyContent: 'center' }, [
          h('div', { flex: 1, justifyContent: 'flex-end', textAlign: 'right', fontSize: 52, color: '#fff', lineHeight: 1.1 }, preview.team),
          h('div', { fontSize: 136, fontWeight: 700, color: '#CBFB45', letterSpacing: -4, lineHeight: 1 }, `${preview.setsUs}–${preview.setsThem}`),
          h('div', { flex: 1, justifyContent: 'flex-start', fontSize: 52, color: '#fff', lineHeight: 1.1 }, preview.opponent),
        ]),
        h('div', { marginTop: 16 }, status),
        sets ? h('div', { marginTop: 14, fontFamily: 'Inter', fontSize: 36, color: '#CBD5E1' }, sets) : h('div', {}, ''),
      ])
    } else {
      body = h('div', { flexDirection: 'column', flex: 1, justifyContent: 'center' }, [
        h('div', { fontSize: preview.name.length > 22 ? 84 : 112, fontWeight: 700, color: '#fff', lineHeight: 1.05, letterSpacing: -2 }, preview.name),
        h('div', { marginTop: 26, fontFamily: 'Inter', fontSize: 38, color: '#CBFB45' }, lang === 'es' ? 'Partidos y estadísticas' : 'Matches and statistics'),
      ])
    }

    const tree = h('div', { width: '100%', height: '100%', flexDirection: 'column', padding: '56px 72px', background: '#070A12', fontFamily: 'Space Grotesk' }, [logo, body, footer])
    const immutable = preview.kind === 'match' && !preview.live
    // Se renderiza ENTERO antes de responder: si satori/resvg fallan a mitad del
    // stream, la cabecera 200 ya habría salido y la CDN cachearía un PNG vacío.
    const image = new ImageResponse(tree as any, {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Space Grotesk', data: grotesk, weight: 700, style: 'normal' },
        { name: 'Inter', data: inter, weight: 500, style: 'normal' },
      ],
      headers: {
        'cache-control': immutable || preview.kind === 'team'
          ? 'public, s-maxage=86400, stale-while-revalidate=604800'
          : 'public, s-maxage=30, stale-while-revalidate=60',
      },
    })
    const png = await image.arrayBuffer()
    if (png.byteLength === 0) return fallback()
    return new Response(png, { status: 200, headers: image.headers })
  } catch {
    return fallback()
  }
}
