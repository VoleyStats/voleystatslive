// Prerender del <head> por ruta (post-build).
//
// El problema que resuelve: la app es una SPA y `vercel.json` reescribe todo a
// `/index.html`, así que TODAS las rutas se servían con el head estático de la
// portada — canonical incluido. `src/composables/useSeo.ts` lo corrige, pero
// solo después de ejecutar JS: en la primera pasada del rastreador,
// `/team-code` se autodeclaraba duplicado de `/`. Search Console lo marcaba
// como "Página alternativa con etiqueta canónica adecuada" y no la indexaba,
// pidiera uno la indexación a mano las veces que fuera.
//
// Aquí emitimos un HTML por ruta estática con su title/description/canonical/
// og:* ya escritos en el HTML servido. Vercel resuelve el sistema de ficheros
// ANTES que los `rewrites`, así que `dist/team-code.html` gana a la rewrite
// catch-all sin tocar `vercel.json` (salvo `cleanUrls`, ver abajo).
//
// Fuente de verdad de los textos: `src/i18n/es.json` → sección `seo`, la misma
// que usa `useSeo.ts` en caliente. Si divergieran, cada rastreador se llevaría
// una versión distinta del sitio.
//
// OJO: esto prerenderiza el HEAD, no el BODY. Google (que ejecuta JS) ya no
// tiene excusa para no indexar; los rastreadores de IA siguen viendo el body
// vacío + `llms.txt`. Para eso haría falta SSG real (vite-ssg).
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// Fuente única del dominio: VITE_SITE_ORIGIN (ver también src/composables/useSeo.ts).
// El fallback es solo para builds sin ese env var.
const ORIGIN = process.env.VITE_SITE_ORIGIN ?? 'https://clipeostats.com'

// Rutas ESTÁTICAS indexables. Debe cuadrar con `src/router.ts` (`meta.seo`).
// Esta lista es la FUENTE de: el HTML prerenderizado, `dist/sitemap.xml`
// (con hreflang), `dist/llms-full.txt` y la comprobación contra `vercel.json`
// (cada ruta necesita su rewrite; el build falla si falta). Las dinámicas
// (`/stats/:id`, `/team/:id`) y las `noindex` (`/overlay/:code`) no entran.
// `/` ya es `index.html`.
const guidesData = JSON.parse(readFileSync(resolve(root, 'src/data/guides.json'), 'utf8'))
const familyData = JSON.parse(readFileSync(resolve(root, 'src/data/family.json'), 'utf8'))
const GUIDE_SLUGS = Object.keys(guidesData.guides)
const ROUTES = [
  { path: '/team-code', file: 'team-code.html', seo: 'teamCode' },
  { path: '/pricing', file: 'pricing.html', seo: 'pricing', faq: 'pricing' },
  { path: '/familia', file: 'familia.html', seo: 'family', jsonld: 'family' },
  { path: '/guias', file: 'guias.html', seo: 'guides', guidesIndex: true, lastmod: guidesData.modified },
  { path: '/privacy', file: 'privacy.html', seo: 'privacy' },
  { path: '/terms', file: 'terms.html', seo: 'terms' },
  { path: '/aviso-legal', file: 'aviso-legal.html', seo: 'legalNotice' },
  { path: '/delete-account', file: 'delete-account.html', seo: 'deleteAccount' },
  { path: '/contact', file: 'contact.html', seo: 'contact' },
  ...GUIDE_SLUGS.map((slug) => ({
    path: `/guias/${slug}`,
    file: `guias/${slug}.html`,
    seo: guidesData.guides[slug].seo,
    guide: slug,
    lastmod: guidesData.modified,
  })),
]

const template = readFileSync(resolve(root, 'dist/index.html'), 'utf8')

// La CSP de `vercel.json` es `script-src 'self'`, así que todo <script> inline
// EJECUTABLE de index.html (hoy solo el que añade la clase `js` para los
// reveals) tiene que ir autorizado por su hash. Sin él el navegador lo
// bloquea en silencio: así estuvo meses, con los reveals de la portada sin
// activarse nunca y un error de CSP en la consola de cada página. Cambiar una
// coma del script cambia el hash, de ahí que se compruebe aquí en vez de
// confiar en acordarse. Los `application/ld+json` no se ejecutan y no cuentan.
{
  const csps = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8')).headers
    .flatMap((h) => h.headers)
    .filter((h) => h.key === 'Content-Security-Policy')
    .map((h) => h.value)
  const inline = [...template.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/g)]
  for (const [, body] of inline) {
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
    for (const csp of csps) {
      if (!csp.includes(hash)) {
        throw new Error(`prerender: el <script> inline de index.html no está autorizado en una CSP de vercel.json. Añade ${hash} a su script-src.`)
      }
    }
  }
}

const i18nByLocale = {
  es: JSON.parse(readFileSync(resolve(root, 'src/i18n/es.json'), 'utf8')),
  en: JSON.parse(readFileSync(resolve(root, 'src/i18n/en.json'), 'utf8')),
}
const seoByLocale = { es: i18nByLocale.es.seo, en: i18nByLocale.en.seo }
// Precios: MISMO fichero que lee la web para pintar /pricing (src/data/plans.ts).
// Estaban escritos a mano en el JSON-LD y ese es justo el sitio donde nadie
// mira cuando cambia una tarifa.
const plans = JSON.parse(readFileSync(resolve(root, 'src/data/plans.json'), 'utf8'))
// La portada tambien se prerenderiza: es la unica ruta estatica que no estaba
// en ROUTES porque ya la emite Vite como `index.html`, pero necesita su
// `hreflang` igual que las demas.
const ALL = [{ path: '/', file: 'index.html', seo: 'home', faq: 'home' }, ...ROUTES]

// Falla ruidosamente: si alguien reescribe el head de `index.html` y una de
// estas etiquetas deja de existir, prefiero romper el build a publicar en
// silencio páginas que vuelven a apuntar su canonical a la portada.
function replace(html, pattern, replacement, label, file) {
  if (!pattern.test(html)) throw new Error(`prerender: no encuentro ${label} en dist/index.html (ruta ${file})`)
  return html.replace(pattern, replacement)
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

// JSON-LD de FAQPage, generado desde `home.faq` del MISMO JSON de i18n que
// pinta el acordeón de la portada — antes se mantenía a mano en `index.html` y
// acabó describiendo unos planes que ya no existían. Solo se inyecta en la
// portada (`/` y `/en`): es el único sitio donde ese FAQ se muestra, y marcar
// contenido no visible es exactamente lo que Google penaliza.
const FAQ_MARKER = '<!-- @faq-jsonld -->'
// `index.html` deja el array vacio y aqui se rellena: asi el HTML fuente no
// tiene precios que puedan quedarse viejos.
const OFFERS_ANCHOR = '"offers": []'

function offersJson(locale) {
  const label = (id) => plain(i18nByLocale[locale].pricing[`plans${id[0].toUpperCase()}${id.slice(1)}Name`])
  const offers = []
  for (const plan of plans.plans) {
    if (plan.year === undefined) {
      offers.push({ '@type': 'Offer', name: label(plan.id), price: '0', priceCurrency: plans.currency })
      continue
    }
    for (const [amount, duration, periodKey] of [[plan.year, 'P1Y', 'yearly'], [plan.month, 'P1M', 'monthly']]) {
      offers.push({
        '@type': 'Offer',
        name: `${label(plan.id)} (${plain(i18nByLocale[locale].pricing[periodKey])})`,
        price: amount.toFixed(2),
        priceCurrency: plans.currency,
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price: amount.toFixed(2),
          priceCurrency: plans.currency,
          billingDuration: duration,
        },
      })
    }
  }
  offers.push({
    '@type': 'Offer',
    name: plain(i18nByLocale[locale].pricing.matchPassName),
    price: plans.matchPass.price.toFixed(2),
    priceCurrency: plans.currency,
  })
  // Indentado a 8 espacios para que encaje donde vive el ancla dentro del bloque.
  return `"offers": ${JSON.stringify(offers, null, 2).replace(/\n/g, '\n        ')}`
}

// vue-i18n usa `{...}` para interpolar y `{'@'}` para escapar literales; en el
// JSON-LD queremos el texto plano que lee el usuario.
const plain = (s) => s.replace(/\{'(.*?)'\}/g, '$1')

function faqJsonLd(locale, section) {
  // `home` guarda su FAQ en `home.faq`; `/pricing` la tiene en `pricing` junto
  // al resto de su copy. Cada pagina publica SOLO las preguntas que pinta.
  const faq = section === 'home' ? i18nByLocale[locale].home?.faq : i18nByLocale[locale][section]
  if (!faq) throw new Error(`prerender: falta la seccion de FAQ "${section}" en src/i18n/${locale}.json`)
  const mainEntity = []
  for (let n = 1; faq[`q${n}`]; n++) {
    const answer = faq[`a${n}`]
    if (!answer) throw new Error(`prerender: home.faq.q${n} sin a${n} en src/i18n/${locale}.json`)
    mainEntity.push({
      '@type': 'Question',
      name: plain(faq[`q${n}`]),
      acceptedAnswer: { '@type': 'Answer', text: plain(answer) },
    })
  }
  if (!mainEntity.length) throw new Error(`prerender: home.faq sin preguntas en src/i18n/${locale}.json`)
  const json = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity }, null, 2)
    // Un `</script>` dentro de una cadena cerraría el bloque; escaparlo es la
    // única forma segura de meter texto libre en un <script>.
    .replace(/</g, '\\u003c')
  return `<script type="application/ld+json">\n${json}\n    </script>`
}

// El ingles vive bajo `/en` (ver src/router.ts): mismas paginas, otra URL, y
// cada una declarando a la otra con `hreflang`. Sin esto las dos versiones
// comparten direccion y el buscador solo ve una.
const localePath = (locale, path) => (locale === 'es' ? path : path === '/' ? '/en' : `/en${path}`)

// ---------------------------------------------------------------------------
// Cuerpo prerenderizado de las guías (GEO: contenido presente en el HTML
// servido sin JS). Método: se escribe DENTRO de `<div id="app">`; Vue lo
// sustituye al montar (`createApp().mount('#app')` vacía el contenedor), así
// que el usuario con JS ve `Guide.vue` y el rastreador sin JS ve este mismo
// texto (mismas clases Tailwind, para que el salto sea mínimo). El contenido
// sale de `src/data/guides.json`, el mismo fichero que pinta `Guide.vue`.
// ---------------------------------------------------------------------------
const UI = {
  es: { home: 'Inicio', guides: 'Guías', updated: 'Actualizado', related: 'Más guías', nav: 'Migas de pan', minutes: (n) => `${n} min de lectura`, read: 'Leer la guía' },
  en: { home: 'Home', guides: 'Guides', updated: 'Updated', related: 'More guides', nav: 'Breadcrumb', minutes: (n) => `${n} min read`, read: 'Read the guide' },
}
// Misma fórmula que `readingMinutes` de src/utils/guides.ts (duplicada: un .mjs no importa TS).
const readingMinutes = (g) => {
  const text = [g.lead, ...g.sections.flatMap((s) => [s.h, ...(s.p ?? []), ...(s.ul ?? []), ...(s.ol ?? [])])].join(' ')
  return Math.max(1, Math.ceil(text.split(/\s+/).filter(Boolean).length / 220))
}
const guideText = (slug, locale) => guidesData.guides[slug][locale]

function guideBodyHtml(slug, locale) {
  const g = guideText(slug, locale)
  const ui = UI[locale]
  const sections = g.sections.map((sec) => {
    const parts = [`<h2 class="text-xl sm:text-2xl font-semibold text-white">${esc(sec.h)}</h2>`]
    for (const p of sec.p ?? []) parts.push(`<p class="mt-4 text-slate-400 leading-relaxed">${esc(p)}</p>`)
    if (sec.ul) parts.push(`<ul class="mt-4 list-disc pl-5 space-y-2">${sec.ul.map((li) => `<li class="text-slate-400 leading-relaxed">${esc(li)}</li>`).join('')}</ul>`)
    if (sec.ol) parts.push(`<ol class="mt-4 list-decimal pl-5 space-y-2">${sec.ol.map((li) => `<li class="text-slate-400 leading-relaxed">${esc(li)}</li>`).join('')}</ol>`)
    return `<section>${parts.join('')}</section>`
  })
  const related = guidesData.guides[slug].related
    .map((r) => `<li><a href="${localePath(locale, `/guias/${r}`)}" class="text-brand-300">${esc(guideText(r, locale).title)}</a></li>`)
    .join('')
  return `<article class="container-x pt-14 pb-20"><div class="max-w-3xl">
<nav aria-label="${ui.nav}" class="text-sm text-slate-500"><a href="${localePath(locale, '/')}">${ui.home}</a> / <a href="${localePath(locale, '/guias')}">${ui.guides}</a></nav>
<h1 class="mt-5 text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1]">${esc(g.title)}</h1>
<p class="mt-3 text-sm text-slate-500">${ui.updated}: ${guidesData.modified}</p>
<p class="mt-6 text-lg text-slate-300 leading-relaxed">${esc(g.lead)}</p>
<div class="mt-10 space-y-10">${sections.join('\n')}</div>
<div class="mt-10"><h2 class="text-lg font-semibold">${ui.related}</h2><ul class="mt-3 space-y-2">${related}</ul></div>
</div></article>`
}

// Cuerpo del índice /guias (equivalente a Guides.vue + GuideCards.vue).
function guidesIndexBodyHtml(locale) {
  const ui = UI[locale]
  const t = i18nByLocale[locale].guides
  const cards = GUIDE_SLUGS.map((slug) => {
    const g = guideText(slug, locale)
    const summary = plain(seoByLocale[locale][guidesData.guides[slug].seo].description)
    return `<li class="flex"><a href="${localePath(locale, `/guias/${slug}`)}" class="card card-hover p-6 flex flex-col w-full"><span class="text-xs uppercase tracking-widest text-slate-500">${ui.minutes(readingMinutes(g))}</span><h2 class="mt-3 font-display text-xl font-semibold text-white leading-snug">${esc(g.title)}</h2><p class="mt-3 text-sm text-slate-400 leading-relaxed flex-1">${esc(summary)}</p><span class="mt-5 text-sm font-semibold text-brand-300">${ui.read}</span></a></li>`
  }).join('\n')
  return `<section class="container-x pt-14 pb-20"><div>
<nav aria-label="${ui.nav}" class="text-sm text-slate-500"><a href="${localePath(locale, '/')}">${ui.home}</a> / <span>${ui.guides}</span></nav>
<div class="mt-5 max-w-3xl"><h1 class="text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.1]">${esc(plain(t.indexTitle))}</h1>
<p class="mt-6 text-lg text-slate-300 leading-relaxed">${esc(plain(t.indexSubtitle))}</p></div>
<ul class="mt-12 grid gap-5 lg:grid-cols-3 items-stretch">${cards}</ul>
</div></section>`
}

function guidesIndexJsonLd(locale, url) {
  const ui = UI[locale]
  return [
    ldScript({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: plain(i18nByLocale[locale].guides.indexTitle),
      inLanguage: locale,
      url,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: GUIDE_SLUGS.map((slug, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: guideText(slug, locale).title,
          url: ORIGIN + localePath(locale, `/guias/${slug}`),
        })),
      },
    }),
    ldScript({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: ui.home, item: ORIGIN + localePath(locale, '/') },
        { '@type': 'ListItem', position: 2, name: ui.guides, item: url },
      ],
    }),
  ].join('\n    ')
}

const ldScript = (obj) =>
  `<script type="application/ld+json">\n${JSON.stringify(obj, null, 2).replace(/</g, '\\u003c')}\n    </script>`

function guideJsonLd(slug, locale, url) {
  const g = guideText(slug, locale)
  const desc = seoByLocale[locale][guidesData.guides[slug].seo].description
  const org = { '@type': 'Organization', name: 'Clipeo', url: ORIGIN + '/', logo: `${ORIGIN}/logo.png` }
  return [
    ldScript({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: g.title,
      description: desc,
      inLanguage: locale,
      datePublished: guidesData.published,
      dateModified: guidesData.modified,
      mainEntityOfPage: url,
      image: `${ORIGIN}/og-image.png`,
      author: org,
      publisher: org,
    }),
    ldScript({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: UI[locale].home, item: ORIGIN + localePath(locale, '/') },
        { '@type': 'ListItem', position: 2, name: UI[locale].guides, item: ORIGIN + localePath(locale, '/guias') },
        { '@type': 'ListItem', position: 3, name: g.title, item: url },
      ],
    }),
  ].join('\n    ')
}

// `/familia`: la familia de apps como lista de SoftwareApplication (datos de
// src/data/family.json, los mismos que pintan la página, la portada y el footer).
function familyJsonLd(locale) {
  const t = i18nByLocale[locale].family
  const apps = familyData.apps.map((a, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    item: {
      '@type': 'SoftwareApplication',
      name: a.name,
      description: plain(a.tagline_key.split('.').reduce((o, k) => o?.[k], i18nByLocale[locale])),
      applicationCategory: 'SportsApplication',
      // rota/scoreboard tambien son app web (se usan en el navegador): se
      // declara "Web" como plataforma y la version web como UseAction, no
      // como `url` (la ficha del producto es su tarjeta en /familia).
      operatingSystem: a.id === 'stats' ? 'iPadOS, Android' : a.webApp ? 'iOS, Android, Web' : 'iOS, Android',
      url: a.id === 'stats' ? ORIGIN + '/' : `${ORIGIN}${localePath(locale, '/familia')}#${a.id}`,
      image: ORIGIN + a.icon,
      downloadUrl: a.appStore,
      sameAs: [a.appStore, a.play],
      ...(a.webApp ? { potentialAction: { '@type': 'UseAction', name: locale === 'es' ? 'Usar en el navegador' : 'Use in your browser', target: a.webApp } } : {}),
      offers: { '@type': 'Offer', price: '0', priceCurrency: plans.currency },
      publisher: { '@type': 'Organization', name: 'Clipeo', url: ORIGIN + '/' },
    },
  }))
  return ldScript({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: t.title,
    itemListElement: apps,
  })
}

for (const locale of ['es', 'en']) {
for (const route of ALL) {
  const seo = seoByLocale[locale]
  const entry = seo[route.seo]
  if (!entry) throw new Error(`prerender: falta seo.${route.seo} en src/i18n/${locale}.json`)
  const path = localePath(locale, route.path)
  const url = ORIGIN + path
  const alternates = [
    `<link rel="alternate" hreflang="es" href="${ORIGIN}${localePath('es', route.path)}" />`,
    `<link rel="alternate" hreflang="en" href="${ORIGIN}${localePath('en', route.path)}" />`,
    `<link rel="alternate" hreflang="x-default" href="${ORIGIN}${localePath('es', route.path)}" />`,
  ].join('\n    ')
  const title = esc(entry.title)
  const description = esc(entry.description)

  let html = template
  html = replace(html, /<title>[\s\S]*?<\/title>/, `<title>${title}</title>`, '<title>', route.file)
  html = replace(html, /<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${description}" />`, 'meta description', route.file)
  html = replace(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />\n    ${alternates}`, 'canonical', route.file)
  html = replace(html, /<html lang="[a-z-]+"/, `<html lang="${locale}"`, '<html lang>', route.file)
  html = html.replace(/<meta property="og:locale" content="[^"]*"/, `<meta property="og:locale" content="${locale === 'es' ? 'es_ES' : 'en_US'}"`)
  html = replace(html, /<meta property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${title}" />`, 'og:title', route.file)
  html = replace(html, /<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${description}" />`, 'og:description', route.file)
  html = replace(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`, 'og:url', route.file)
  html = replace(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${title}" />`, 'twitter:title', route.file)
  html = replace(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${description}" />`, 'twitter:description', route.file)

  // El JSON-LD de FAQPage describe el FAQ que solo pinta la portada: se inyecta
  // ahí (en su idioma) y se borra el marcador en las demás páginas, donde ese
  // contenido no se muestra.
  // Exactamente UNA aparición: `replace` con cadena sustituye solo la primera,
  // así que una segunda (p. ej. citada en un comentario del propio HTML) haría
  // que el JSON-LD se quedara con las ofertas vacías sin que nadie lo notara.
  const anchorHits = html.split(OFFERS_ANCHOR).length - 1
  if (anchorHits !== 1) throw new Error(`prerender: esperaba 1 aparición de ${OFFERS_ANCHOR} en dist/index.html, encontradas ${anchorHits} (ruta ${route.file})`)
  html = html.replace(OFFERS_ANCHOR, offersJson(locale))

  if (!html.includes(FAQ_MARKER)) throw new Error(`prerender: no encuentro ${FAQ_MARKER} en dist/index.html (ruta ${route.file})`)
  const extraLd = []
  if (route.faq) extraLd.push(faqJsonLd(locale, route.faq))
  if (route.guide) extraLd.push(guideJsonLd(route.guide, locale, url))
  if (route.jsonld === 'family') extraLd.push(familyJsonLd(locale))
  if (route.guidesIndex) extraLd.push(guidesIndexJsonLd(locale, url))
  html = html.replace(FAQ_MARKER, extraLd.join('\n    '))
  if (route.guide) {
    // Cuerpo para rastreadores sin JS (ver `guideBodyHtml`). Exactamente un contenedor.
    if (html.split('<div id="app"></div>').length !== 2) throw new Error(`prerender: esperaba un único <div id="app"></div> en dist/index.html (ruta ${route.file})`)
    html = html.replace('<div id="app"></div>', () => `<div id="app">${guideBodyHtml(route.guide, locale)}</div>`)
  }

  if (route.guidesIndex) {
    if (html.split('<div id="app"></div>').length !== 2) throw new Error(`prerender: esperaba un único <div id="app"></div> en dist/index.html (ruta ${route.file})`)
    html = html.replace('<div id="app"></div>', () => `<div id="app">${guidesIndexBodyHtml(locale)}</div>`)
  }

  const outFile = locale === 'es' ? route.file : `en/${route.file}`
  mkdirSync(dirname(resolve(root, 'dist', outFile)), { recursive: true })
  writeFileSync(resolve(root, 'dist', outFile), html)
  console.log(`prerender: dist/${outFile}  ${path}`)
}
}

// ---------------------------------------------------------------------------
// dist/404.html — Vercel lo sirve con status 404 para cualquier URL que no case
// con ningún fichero ni `rewrite` (por eso `vercel.json` ya NO tiene catch-all).
// Es index.html con noindex y sin canonical a la portada; Vue arranca y el
// router (`notFound`) pinta `NotFound.vue`.
// ---------------------------------------------------------------------------
{
  let html = template
  const t = esc(seoByLocale.es.notFound.title)
  const d = esc(seoByLocale.es.notFound.description)
  html = replace(html, /<title>[\s\S]*?<\/title>/, `<title>${t}</title>`, '<title>', '404.html')
  html = replace(html, /<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${d}" />`, 'meta description', '404.html')
  html = replace(html, /<meta\s+name="robots"[^>]*>/, '<meta name="robots" content="noindex, nofollow" />', 'meta robots', '404.html')
  html = replace(html, /<link rel="canonical"[^>]*>\s*/, '', 'canonical', '404.html')
  html = html.replace(OFFERS_ANCHOR, '"offers": []').replace(FAQ_MARKER, '')
  writeFileSync(resolve(root, 'dist/404.html'), html)
  console.log('prerender: dist/404.html')
}

// ---------------------------------------------------------------------------
// dist/sitemap.xml — generado desde ROUTES (ya no hay fichero a mano). Cada
// ruta aparece una vez por idioma, con hreflang recíproco.
// ---------------------------------------------------------------------------
{
  const today = new Date().toISOString().slice(0, 10)
  const urls = []
  for (const route of ALL) {
    for (const locale of ['es', 'en']) {
      const loc = ORIGIN + localePath(locale, route.path)
      const alts = [
        ['es', ORIGIN + localePath('es', route.path)],
        ['en', ORIGIN + localePath('en', route.path)],
        ['x-default', ORIGIN + localePath('es', route.path)],
      ]
      urls.push(
        `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${route.lastmod ?? today}</lastmod>\n` +
          alts.map(([l, h]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${h}"/>`).join('\n') +
          '\n  </url>',
      )
    }
  }
  writeFileSync(
    resolve(root, 'dist/sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generado por scripts/prerender-head.mjs desde ROUTES. No editar. -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
  )
  console.log(`prerender: dist/sitemap.xml (${urls.length} urls)`)
}

// ---------------------------------------------------------------------------
// dist/llms-full.txt — versión extensa para motores generativos, generada
// desde el FAQ de la portada y el contenido de las guías (nunca a mano).
// ---------------------------------------------------------------------------
{
  const out = [
    '# Clipeo — contenido completo / full content',
    '',
    `> Generado en el build desde src/i18n (FAQ) y src/data/guides.json. Resumen corto: ${ORIGIN}/llms.txt`,
    '',
  ]
  for (const locale of ['es', 'en']) {
    out.push(`# ${locale === 'es' ? 'ESPAÑOL' : 'ENGLISH'}`, '')
    out.push(`## ${locale === 'es' ? 'Preguntas frecuentes' : 'Frequently asked questions'}`, '')
    const faq = i18nByLocale[locale].home.faq
    for (let n = 1; faq[`q${n}`]; n++) out.push(`### ${plain(faq[`q${n}`])}`, plain(faq[`a${n}`]), '')
    out.push(`## ${locale === 'es' ? 'Guías' : 'Guides'}`, `${ORIGIN}${localePath(locale, '/guias')}`, '')
    for (const slug of GUIDE_SLUGS) {
      const g = guideText(slug, locale)
      out.push(`### ${g.title}`, `${ORIGIN}${localePath(locale, `/guias/${slug}`)}`, '', g.lead, '')
      for (const sec of g.sections) {
        out.push(`#### ${sec.h}`, '')
        for (const p of sec.p ?? []) out.push(p, '')
        for (const li of sec.ul ?? []) out.push(`- ${li}`)
        ;(sec.ol ?? []).forEach((li, i) => out.push(`${i + 1}. ${li}`))
        if (sec.ul || sec.ol) out.push('')
      }
    }
  }
  writeFileSync(resolve(root, 'dist/llms-full.txt'), out.join('\n'))
  console.log('prerender: dist/llms-full.txt')
}

// ---------------------------------------------------------------------------
// Comprobación contra vercel.json: sin catch-all, una ruta prerenderizada sin
// su rewrite devolvería 404. Falla el build en vez de romper la ruta en prod.
// ---------------------------------------------------------------------------
{
  const vercel = JSON.parse(readFileSync(resolve(root, 'vercel.json'), 'utf8'))
  // Traducción mínima de la sintaxis de `source` de Vercel (`:p+`, `:p*`, `:p`) a RegExp.
  const toRe = (src) => new RegExp('^' + src.replace(/:\w+\+/g, '.+').replace(/:\w+\*/g, '.*').replace(/:\w+/g, '[^/]+') + '$')
  const rewrites = vercel.rewrites.map((r) => ({ re: toRe(r.source), dest: r.destination }))
  const resolveRewrite = (path) => {
    for (const { re, dest } of rewrites) {
      const m = re.exec(path)
      if (m) return dest.replace(/\$(\d)/g, (_, i) => m[Number(i)])
    }
    return null
  }
  for (const route of ROUTES) {
    for (const locale of ['es', 'en']) {
      const path = localePath(locale, route.path)
      const want = '/' + (locale === 'es' ? route.file : `en/${route.file}`)
      const got = resolveRewrite(path)
      if (got !== want) throw new Error(`prerender: vercel.json no reescribe ${path} a ${want} (resuelve a ${got}). Añádela a la rewrite de rutas estáticas.`)
      if (!existsSync(resolve(root, 'dist', want.slice(1)))) throw new Error(`prerender: falta dist${want}`)
    }
  }
  if (resolveRewrite('/en') !== '/en/index.html') throw new Error('prerender: vercel.json no reescribe /en a /en/index.html')
  if (vercel.rewrites.some((r) => r.source === '/(.*)')) throw new Error('prerender: vercel.json vuelve a tener la catch-all /(.*): las URLs inventadas dejarían de dar 404')
  // Rutas dinámicas de la SPA: han de seguir llegando a index.html.
  for (const p of ['/stats/abc', '/stats/abc/players', '/en/stats/abc', '/team/abc', '/en/team/abc', '/overlay/abc', '/montaje/abc', '/en/montaje/abc', '/codigo/abc', '/en/codigo/abc', '/auth/action', '/en/auth/action', '/AbCdEfGhIjKlMnOpQrSt']) {
    if (resolveRewrite(p) !== '/index.html') throw new Error(`prerender: vercel.json no reescribe la ruta dinámica ${p} a /index.html`)
  }
  console.log('prerender: vercel.json OK (rewrites cubren ROUTES y rutas dinámicas)')
}
