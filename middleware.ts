// Routing Middleware de Vercel (framework-agnostico, corre en el edge).
//
// PROBLEMA: `/stats/:id`, `/team/:id` y `/:code` son de la SPA y sirven el
// index.html de la portada, asi que WhatsApp/X/iMessage/Slack (que NO ejecutan
// JS) mostraban siempre el preview de la portada. SOLUCION: si el User-Agent es
// un bot de previsualizacion, se devuelve index.html con title/description/og:*
// propios (datos de Firestore por REST) y `og:image` apuntando a `/api/og`.
// Cualquier otro visitante (y cualquier fallo) sigue a la SPA tal cual.
//
// - Siempre `noindex`: son paginas efimeras con datos de un partido.
// - Sin nombres de jugadoras (ver api/_lib/preview.ts).
// - `Vary: User-Agent`: misma URL, dos respuestas.
import { ID_RE, loadPreview, previewText, type Lang } from './api/_lib/preview'

export const config = {
  matcher: ['/stats/:path*', '/en/stats/:path*', '/team/:path*', '/en/team/:path*', '/([A-Za-z0-9]{15,})'],
}

const BOTS = /facebookexternalhit|Facebot|Twitterbot|WhatsApp|Slackbot|Slack-ImgProxy|LinkedInBot|TelegramBot|Discordbot|Pinterest|SkypeUriPreview|Applebot|iMessage|vkShare|redditbot|Mastodon|Signal|Viber|Line\//i

const next = () => new Response(null, { headers: { 'x-middleware-next': '1' } })
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

function sub(html: string, re: RegExp, to: string) {
  return re.test(html) ? html.replace(re, () => to) : html
}

export default async function middleware(request: Request): Promise<Response> {
  if (request.method !== 'GET' || !BOTS.test(request.headers.get('user-agent') ?? '')) return next()

  const url = new URL(request.url)
  const parts = url.pathname.split('/').filter(Boolean)
  const lang: Lang = parts[0] === 'en' ? 'en' : 'es'
  if (parts[0] === 'en') parts.shift()
  let kind: 'match' | 'team'
  let id: string
  if (parts[0] === 'stats' && parts[1]) { kind = 'match'; id = parts[1] }
  else if (parts[0] === 'team' && parts[1]) { kind = 'team'; id = parts[1] }
  else if (parts.length === 1 && /^[A-Za-z0-9]{15,}$/.test(parts[0])) { kind = 'match'; id = parts[0] }
  else return next()
  if (!ID_RE.test(id)) return next()

  try {
    const [preview, shell] = await Promise.all([
      loadPreview(kind, id),
      fetch(new URL('/index.html', url)),
    ])
    if (!shell.ok) return next()
    const { title, description } = previewText(kind, preview, lang)
    const t = esc(title), d = esc(description)
    const pageUrl = `${url.origin}${url.pathname}`
    const image = preview
      ? `${url.origin}/api/og?kind=${kind}&id=${encodeURIComponent(id)}&lang=${lang}`
      : `${url.origin}/og-image.png`

    let html = await shell.text()
    html = sub(html, /<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    html = sub(html, /<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${d}" />`)
    html = sub(html, /<meta\s+name="robots"[^>]*>/, `<meta name="robots" content="noindex, nofollow" />`)
    html = sub(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(pageUrl)}" />`)
    html = html.replace(/<link rel="alternate" hreflang[^>]*>\s*/g, '')
    html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '')
    html = sub(html, /<meta property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${t}" />`)
    html = sub(html, /<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${d}" />`)
    html = sub(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(pageUrl)}" />`)
    html = sub(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(image)}" />`)
    html = sub(html, /<meta property="og:image:alt"[^>]*>/, `<meta property="og:image:alt" content="${t}" />`)
    html = sub(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${t}" />`)
    html = sub(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${d}" />`)
    html = sub(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(image)}" />`)
    html = sub(html, /<meta property="og:locale" content="[^"]*"/, `<meta property="og:locale" content="${lang === 'es' ? 'es_ES' : 'en_US'}"`)

    // En directo el marcador cambia: cache corta. Terminado: larga.
    const live = preview?.kind === 'match' && preview.live
    return new Response(html, {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': live ? 'public, s-maxage=30, stale-while-revalidate=60' : 'public, s-maxage=3600, stale-while-revalidate=86400',
        'x-robots-tag': 'noindex, nofollow',
        vary: 'User-Agent',
      },
    })
  } catch {
    return next()
  }
}
