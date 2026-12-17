/**
 * Utilidades de las guías. `readingMinutes` se duplica a propósito en
 * `scripts/prerender-head.mjs` (un .mjs de Node no importa TypeScript): si
 * cambias la fórmula, cámbiala también allí o el HTML servido y la SPA
 * dirán tiempos distintos.
 */
export interface GuideSection { h: string; p?: string[]; ul?: string[]; ol?: string[] }
export interface GuideLocale { title: string; lead: string; sections: GuideSection[] }
export interface GuideEntry { seo: string; related: string[]; es: GuideLocale; en: GuideLocale }

const WORDS_PER_MINUTE = 220;

export function readingMinutes(g: GuideLocale): number {
  const text = [g.lead, ...g.sections.flatMap((s) => [s.h, ...(s.p ?? []), ...(s.ul ?? []), ...(s.ol ?? [])])].join(" ");
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}
