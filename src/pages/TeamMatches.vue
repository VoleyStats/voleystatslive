<template>
    <EmptyState
        v-if="notFound"
        :title="$t('team.notFoundTitle')"
        :message="$t('team.notFoundMessage')"
    />

    <section v-else class="min-h-screen px-4 pb-16 flex flex-col gap-4 items-center max-w-3xl mx-auto">
        <!-- Cabecera del equipo: skeleton mientras `teams/{id}` está cargando
             (undefined, distinto de null = no existe, ya cubierto por `notFound`). -->
        <article v-if="teamLoading" class="card w-full p-5 flex flex-col gap-4 animate-pulse">
            <div class="flex items-center gap-4">
                <div class="h-12 w-12 shrink-0 rounded-2xl bg-white/[0.06]"></div>
                <div class="flex-1 min-w-0 space-y-2">
                    <div class="h-4 w-1/2 rounded bg-white/[0.06]"></div>
                    <div class="h-3 w-1/3 rounded bg-white/[0.06]"></div>
                </div>
            </div>
        </article>

        <article v-else class="card w-full p-5 flex flex-col gap-4 vsl-fade-in">
            <div class="flex items-center gap-4">
                <TeamCrest :url="teamLogo" :size="48" :alt="teamName">
                    <span
                        class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 font-display font-bold text-lg"
                        :style="{ background: teamColor + '33', color: teamColor }"
                    >
                        {{ initials }}
                    </span>
                </TeamCrest>
                <span class="flex-1 min-w-0">
                    <span class="block text-lg font-bold truncate">{{ teamName }}</span>
                    <span class="block text-xs text-slate-400">{{ $t('team.sharedMatches', matchRows.length) }}</span>
                </span>
                <ShareButton :path="`/team/${teamId}`" :title="teamName" :text="$t('share.teamText', { team: teamName })" />
            </div>

            <!-- Selector de temporada (global: afecta a Partidos y Estadísticas) -->
            <!-- solo si el equipo ya publica current_season -->
            <div v-if="hasSeasons" v-edge-fade class="tabstrip w-full flex items-center gap-2">
                <button
                    class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                    :class="selectedSeason === 'all'
                        ? 'bg-white text-slate-900 border-white font-semibold'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                    @click="selectedSeason = 'all'"
                >
                    {{ $t('team.allSeasons') }}
                </button>
                <button
                    v-for="sid in seasonIds"
                    :key="sid"
                    class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                    :class="selectedSeason === sid
                        ? 'bg-white text-slate-900 border-white font-semibold'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                    @click="selectedSeason = sid"
                >
                    {{ seasonsMap?.[sid] ?? sid }}
                </button>
                <button
                    v-if="hasUnseasonedMatches"
                    class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                    :class="selectedSeason === '__none__'
                        ? 'bg-white text-slate-900 border-white font-semibold'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                    @click="selectedSeason = '__none__'"
                >
                    {{ $t('team.noSeason') }}
                </button>
            </div>
        </article>

        <!-- Pestañas: partidos / estadísticas agregadas -->
        <div class="w-full flex items-center gap-2">
            <button
                class="flex-1 rounded-full px-3 py-2 text-sm border pressable"
                :class="view === 'matches'
                    ? 'bg-white text-slate-900 border-white font-semibold'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                @click="view = 'matches'"
            >
                {{ $t('team.tabMatches') }}
            </button>
            <button
                class="flex-1 rounded-full px-3 py-2 text-sm border pressable"
                :class="view === 'stats'
                    ? 'bg-white text-slate-900 border-white font-semibold'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                @click="view = 'stats'"
            >
                {{ $t('team.tabStats') }}
            </button>
        </div>

        <!-- Progreso de carga de partidos (pestaña Partidos; en Estadísticas
             el mismo contador se muestra bajo su propio skeleton, más abajo). -->
        <p v-if="progress.loading && view === 'matches'" class="text-xs text-slate-500">
            {{ $t('team.loadingProgress', { done: progress.done, total: progress.total }) }}
        </p>

        <EmptyState
            v-if="!progress.loading && matchRows.length === 0"
            :title="$t('team.emptyTitle')"
            :message="$t('team.emptyMessage')"
        />

        <!-- ============ PARTIDOS ============ -->
        <template v-if="view === 'matches'">
            <template v-if="progress.loading">
                <article v-for="n in 4" :key="n" class="card w-full p-4">
                    <SkeletonRow trailing />
                </article>
            </template>
            <template v-else>
                <!-- Entrada escalonada al relevar al skeleton: 40ms por fila y
                     tope a las 8 primeras (una temporada entera son decenas de
                     partidos y el escalonado no puede convertirse en una espera).
                     Es puro `opacity`, así que la fila se puede pulsar desde el
                     primer fotograma aunque todavía no se vea del todo. -->
                <RouterLink
                    v-for="(m, i) in matchRows"
                    :key="m.code"
                    :to="{ name: 'stats', params: { id: m.code } }"
                    class="card w-full p-4 flex items-center gap-3 hover:border-brand-500/40 pressable vsl-fade-in"
                    :style="{ animationDelay: `${Math.min(i, 8) * 40}ms` }"
                >
                    <span class="flex-1 min-w-0">
                        <span class="block font-semibold truncate">{{ $t('team.vs', { opponent: m.opponent }) }}</span>
                        <span class="block text-xs text-slate-400">{{ m.dateLabel }}</span>
                    </span>
                    <span
                        v-if="m.live"
                        class="inline-flex items-center gap-1.5 rounded-full bg-volt-400 px-2.5 py-1 text-xs font-bold text-ink-950"
                    >
                        <span class="h-1.5 w-1.5 rounded-full bg-ink-950 animate-pulse"></span>
                        {{ $t('team.live') }}
                    </span>
                    <span
                        v-else-if="m.notStarted"
                        class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-slate-300"
                    >
                        <i class="bi bi-calendar-event"></i>
                        {{ $t('team.scheduled') }}
                    </span>
                    <span
                        v-else-if="m.result"
                        class="rounded-full border px-2.5 py-1 font-display text-sm font-bold"
                        :class="m.won ? 'border-brand-500/40 bg-brand-500/15 text-brand-300' : 'border-red-500/40 bg-red-500/15 text-red-400'"
                    >
                        {{ m.result }}
                    </span>
                    <i class="bi bi-chevron-right text-slate-500"></i>
                </RouterLink>
            </template>
        </template>

        <!-- ============ ESTADÍSTICAS AGREGADAS ============ -->
        <!-- `progress.loading` cubre el caso (raro con la fase de docs ya
             rápida) de abrir esta pestaña antes de que lleguen los docs de la
             temporada seleccionada: sin él, `matchRows` seguiría a 0 y no
             habría ni skeleton que mostrar. -->
        <template v-else-if="matchRows.length > 0 || progress.loading">
            <template v-if="progress.loading || statsProgress.loading">
                <!-- Sub-pestañas reales (ya se pueden pulsar mientras carga: cada
                     una tiene su propio skeleton, a la altura del gráfico real). -->
                <div v-edge-fade class="tabstrip w-full flex items-center gap-1.5 pb-1">
                    <button
                        v-for="tab in STATS_TABS"
                        :key="tab.key"
                        class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                        :class="statsTab === tab.key
                            ? 'bg-white text-slate-900 border-white font-semibold'
                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                        @click="statsTab = tab.key"
                    >
                        {{ $t(tab.labelKey) }}
                    </button>
                </div>

                <template v-if="statsTab === 'general'">
                    <SkeletonCard :lines="3" />
                    <SkeletonCard :lines="5" />
                    <SkeletonChart :height="280" />
                </template>
                <template v-else-if="statsTab === 'rotations'">
                    <SkeletonCard height="h-48" />
                    <SkeletonCard :lines="3" />
                    <SkeletonChart :height="240" />
                    <SkeletonChart :height="240" />
                </template>
                <template v-else-if="statsTab === 'absolute'">
                    <SkeletonChart :height="220" />
                    <SkeletonChart :height="220" />
                </template>
                <template v-else-if="statsTab === 'historic'">
                    <SkeletonChart :height="200" />
                    <SkeletonChart :height="200" />
                    <SkeletonChart :height="200" />
                </template>
                <template v-else-if="statsTab === 'directions'">
                    <SkeletonCard height="h-72" />
                </template>
                <template v-else-if="statsTab === 'byPlayer'">
                    <SkeletonCard :lines="1" />
                    <SkeletonCard height="h-14" />
                    <SkeletonChart :height="280" />
                    <SkeletonCard :lines="3" />
                    <SkeletonCard :lines="3" />
                </template>
                <template v-else-if="statsTab === 'tables'">
                    <SkeletonCard :lines="6" />
                </template>

                <!-- Progreso de carga: de la fase de stats si ya arrancó, si
                     no de la fase de docs (ver `statsAreaProgress`). -->
                <p class="text-xs text-slate-500 text-center">
                    {{ $t('team.loadingProgress', { done: statsAreaProgress.done, total: statsAreaProgress.total }) }}
                </p>
            </template>

            <template v-else>
                <EmptyState
                    v-if="loadedMatches.length === 0"
                    :title="$t('team.statsEmptyTitle')"
                    :message="$t('team.statsEmptyMessage')"
                />

                <template v-else>
                    <!-- Sub-pestañas de "Estadísticas" (mismo orden que la app) -->
                    <div v-edge-fade class="tabstrip w-full flex items-center gap-1.5 pb-1">
                        <button
                            v-for="tab in STATS_TABS"
                            :key="tab.key"
                            class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                            :class="statsTab === tab.key
                                ? 'bg-white text-slate-900 border-white font-semibold'
                                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                            @click="statsTab = tab.key"
                        >
                            {{ $t(tab.labelKey) }}
                        </button>
                    </div>

                <!-- Igual que en /stats/:id: el envoltorio solo existe para
                     animar el cambio de pestaña (`:key` + `.tab-swap`), y repite
                     el `flex flex-col gap-4 items-center` de la <section>. -->
                <div :key="statsTab" class="tab-swap w-full flex flex-col items-center gap-4">

                    <!-- ============ 1. GENERAL ============ -->
                <template v-if="statsTab === 'general'">
                    <!-- Resumen -->
                    <article class="card w-full p-4">
                        <p class="text-sm font-semibold mb-3">{{ $t('team.summary') }}</p>
                        <div class="grid grid-cols-3 gap-2">
                            <div class="text-center rounded-xl bg-white/[0.04] border border-white/10 py-3">
                                <p class="text-lg font-display font-bold text-brand-300">{{ matchesRecord.won }}-{{ matchesRecord.lost }}</p>
                                <p class="text-[11px] text-slate-400 mt-1">{{ $t('team.matchesRecord') }}</p>
                            </div>
                            <div class="text-center rounded-xl bg-white/[0.04] border border-white/10 py-3">
                                <p class="text-lg font-display font-bold text-brand-300">{{ setsRecord.won }}-{{ setsRecord.lost }}</p>
                                <p class="text-[11px] text-slate-400 mt-1">{{ $t('team.setsRecord') }}</p>
                            </div>
                            <div class="text-center rounded-xl bg-white/[0.04] border border-white/10 py-3">
                                <p class="text-lg font-display font-bold" :class="currentStreak.count ? (currentStreak.won ? 'text-brand-300' : 'text-red-400') : 'text-slate-300'">
                                    {{ currentStreak.count || "—" }}
                                </p>
                                <p class="text-[11px] text-slate-400 mt-1">{{ currentStreak.won ? $t('team.streakWon') : $t('team.streakLost') }}</p>
                            </div>
                        </div>
                        <div v-if="recentForm.length" class="mt-3 flex items-center gap-1.5">
                            <span
                                v-for="(w, i) in recentForm"
                                :key="i"
                                class="h-2.5 w-2.5 rounded-full"
                                :class="w ? 'bg-brand-400' : 'bg-red-400'"
                            ></span>
                            <span class="text-[11px] text-slate-500 ml-1">{{ $t('team.recentForm') }}</span>
                        </div>
                    </article>

                    <!-- KPIs de equipo -->
                    <article class="card w-full p-4">
                        <p class="text-sm font-semibold mb-3">{{ $t('team.kpis') }}</p>
                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center">
                                <p class="text-lg font-display font-bold text-brand-300">{{ pct(kpiSideOut.won, kpiSideOut.total) }}</p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('stats.sideOut') }}<br />{{ kpiSideOut.won }}/{{ kpiSideOut.total }}</p>
                            </div>
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center">
                                <p class="text-lg font-display font-bold text-brand-300">{{ pct(kpiBreak.won, kpiBreak.total) }}</p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('stats.break') }}<br />{{ kpiBreak.won }}/{{ kpiBreak.total }}</p>
                            </div>
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center" :title="$t('stats.modSideOutHint')">
                                <p class="text-lg font-display font-bold text-brand-300">{{ pct(kpiModSideOut.won, kpiModSideOut.total) }}</p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('stats.modSideOut') }}<br />{{ kpiModSideOut.won }}/{{ kpiModSideOut.total }}</p>
                            </div>
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center" :title="$t('stats.sideOutDiffHint')">
                                <p class="text-lg font-display font-bold" :class="kpiSideOutDiff === null ? 'text-slate-500' : kpiSideOutDiff >= 0 ? 'text-volt-400' : 'text-red-400'">{{ kpiSideOutDiff === null ? '—' : signedPp(kpiSideOutDiff) }}</p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('stats.sideOutDiff') }}</p>
                            </div>
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center">
                                <p class="text-lg font-display font-bold text-slate-200">{{ kpiReceptionMark }}</p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('stats.posPctMerged') }}<br />{{ kpiReception.total }}</p>
                            </div>
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center">
                                <p class="text-lg font-display font-bold" :class="kpiAttack.attempts ? efficiencyClass(kpiAttackEff) : 'text-slate-500'">{{ kpiAttack.attempts ? efficiencyLabel(kpiAttackEff) : '—' }}</p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('team.attackEff') }}<br />{{ kpiAttack.kills }}/{{ kpiAttack.attempts }}</p>
                            </div>
                            <div class="rounded-lg bg-white/[0.04] border border-white/10 py-3 text-center">
                                <p class="text-lg font-display font-bold" :class="kpiUnforced.share >= 0.3 ? 'text-red-400' : kpiUnforced.share >= 0.2 ? 'text-yellow-400' : 'text-volt-400'">
                                    {{ pct(kpiUnforced.count, kpiUnforced.total) }}
                                </p>
                                <p class="text-[11px] text-slate-400 leading-4 mt-1">{{ $t('team.unforced') }}<br />{{ kpiUnforced.count }}/{{ kpiUnforced.total }}</p>
                            </div>
                        </div>
                    </article>

                    <!-- Radar de equipo (vive en General, como en la app) -->
                    <article class="card w-full p-4">
                        <p class="text-sm font-semibold mb-3">{{ $t('team.radarTitle') }}</p>
                        <VueApexCharts type="radar" height="280" :options="radarTeamChart.chartOptions" :series="radarTeamChart.series" />
                    </article>
                </template>

                <!-- ============ 2. ROTACIONES ============ -->
                <template v-else-if="statsTab === 'rotations'">
                    <Rotations360Section
                        :stats="gameStats"
                        :derived="derivedCredits"
                        :reception-grade-buckets="receptionGradeBuckets"
                        :live-updating="hasLiveMatch"
                    />
                </template>

                <!-- ============ 3. DATOS ABSOLUTOS (6 pies serve/receive/block/dig/set/attack) ============ -->
                <template v-else-if="statsTab === 'absolute'">
                    <article v-if="areaDonuts.length" class="card w-full p-4">
                        <p class="text-sm font-semibold mb-3">{{ $t('team.byArea') }}</p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div v-for="d in areaDonuts" :key="d.area">
                                <p class="text-xs text-slate-400 mb-1 text-center">{{ d.label }} · {{ d.total }}</p>
                                <VueApexCharts type="donut" height="220" :options="d.chartOptions" :series="d.series" />
                            </div>
                        </div>
                    </article>

                    <!-- Áreas extra (7-9), solo si el partido tiene datos en ellas -->
                    <article v-if="extraAreaDonuts.length" class="card w-full p-4">
                        <p class="text-sm font-semibold mb-3">{{ $t('team.byAreaExtra') }}</p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div v-for="d in extraAreaDonuts" :key="d.area">
                                <p class="text-xs text-slate-400 mb-1 text-center">{{ d.label }} · {{ d.total }}</p>
                                <VueApexCharts type="donut" height="220" :options="d.chartOptions" :series="d.series" />
                            </div>
                        </div>
                    </article>
                </template>

                <!-- ============ 4. HISTÓRICO ============ -->
                <template v-else-if="statsTab === 'historic'">
                    <article v-if="matchLabels.length > 1" class="card w-full p-4">
                        <p class="text-sm font-semibold mb-1">{{ $t('team.serveHistory') }}</p>
                        <VueApexCharts type="line" height="200" :options="serveChart.chartOptions" :series="serveChart.series" />
                    </article>
                    <article v-if="matchLabels.length > 1" class="card w-full p-4">
                        <p class="text-sm font-semibold mb-1">{{ $t('team.receptionHistory') }}</p>
                        <VueApexCharts type="line" height="200" :options="receptionChart.chartOptions" :series="receptionChart.series" />
                    </article>
                    <article v-if="matchLabels.length > 1" class="card w-full p-4">
                        <p class="text-sm font-semibold mb-1">{{ $t('team.attackHistory') }}</p>
                        <VueApexCharts type="line" height="200" :options="attackChart.chartOptions" :series="attackChart.series" />
                    </article>
                </template>

                <!-- ============ 5. DIRECCIONES ============ -->
                <template v-else-if="statsTab === 'directions'">
                    <DirectionsSection :stats="gameStats" :derived="derivedCredits" />
                </template>

                <!-- ============ 6. POR JUGADORA ============ -->
                <template v-else-if="statsTab === 'byPlayer'">
                    <PlayerDetailSection
                        v-model:player-id="selectedPlayerId"
                        :stats="gameStats"
                        :all-stats="allStats"
                        :derived="derivedCredits"
                        :match-groups="gameStatsByMatch"
                        :live-updating="hasLiveMatch"
                    />
                </template>

                <!-- ============ 7. TABLAS POR DESTREZA ============ -->
                <template v-else-if="statsTab === 'tables'">
                    <SkillTablesSection :stats="gameStats" :all-stats="allStats" :derived="derivedCredits" />
                </template>
                </div>
                </template>
            </template>
        </template>
    </section>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
// Registro local (no global en main.ts): solo esta página paga por ApexCharts.
import VueApexCharts from "vue3-apexcharts";
import type { ApexOptions } from "apexcharts";
import { CHART_ANIMATIONS_ENTRY, CHART_ANIMATIONS_OFF } from "../utils/chartMotion";
import { vEdgeFade } from "../utils/edgeFade";
import EmptyState from "../components/EmptyState.vue";
import TeamCrest from "../components/TeamCrest.vue";
import ShareButton from "../components/ShareButton.vue";
import SkeletonCard from "../components/SkeletonCard.vue";
import SkeletonChart from "../components/SkeletonChart.vue";
import SkeletonRow from "../components/SkeletonRow.vue";
import Rotations360Section from "../components/stats/Rotations360Section.vue";
import SkillTablesSection from "../components/stats/SkillTablesSection.vue";
import DirectionsSection from "../components/stats/DirectionsSection.vue";
import PlayerDetailSection from "../components/stats/PlayerDetailSection.vue";
import { useTeamStats } from "../composables/useTeamStats";
import {
    areaTotals,
    attackByReceptionGradeForMatch,
    attackEfficiency,
    attackTotals,
    breakStats,
    currentSetsWon,
    deriveCredits,
    downhitTotals,
    efficiencyClass,
    efficiencyLabel,
    GRADE_COLORS,
    isGameStat,
    isMatchNotStarted,
    isPointEnder,
    mergeCredits,
    mergeGradeBuckets,
    NO_CREDITS,
    pct,
    radarAxes,
    receptionPosLabel,
    modifiedSideOut,
    sideOutDifferential,
    signedPp,
    receptionTotals,
    serveLine,
    sideOutStats,
    unforcedShare,
    type StatDoc,
} from "../utils/volleyStats";

const teamId = useRoute().params.id as string;
const { t, locale } = useI18n();

const {
    team,
    filteredMatches,
    progress,
    statsProgress,
    ensureStatsLoaded,
    hasSeasons,
    seasonsMap,
    seasonIds,
    selectedSeason,
    hasUnseasonedMatches,
} = useTeamStats(teamId);

const view = ref<"matches" | "stats">("matches");
// La subcolección `stats` de cada partido no se pide hasta que el usuario
// abre la pestaña "Estadísticas" — si nunca la abre, no se descarga ni una
// stat (ver useTeamStats.ts, fase 2). `watch` en vez de en el propio botón:
// cubre también un futuro cambio de `view` que no venga de un click directo.
watch(
    view,
    (v) => {
        if (v === "stats") ensureStatsLoaded();
    },
    { immediate: true }
);

// Progreso a mostrar en el skeleton de "Estadísticas": mientras la fase de
// stats esté en curso se usa la suya; si aún no ha arrancado (p.ej. los docs
// de la temporada seleccionada siguen llegando) se cae al progreso de docs,
// para no dejar el contador a 0/0.
const statsAreaProgress = computed(() => (statsProgress.loading ? statsProgress : progress));

// Sub-pestañas de "Estadísticas", mismo orden/agrupación que la app
// iOS/Android. `v-if` en la plantilla (no `v-show`): solo la pestaña activa
// monta sus gráficas ApexCharts y lee sus computeds — cambiar de pestaña no
// debe recomputar/renderizar las demás.
const STATS_TABS = [
    { key: "general", labelKey: "team.statsTabGeneral" },
    { key: "rotations", labelKey: "team.statsTabRotations" },
    { key: "absolute", labelKey: "team.statsTabAbsolute" },
    { key: "historic", labelKey: "team.statsTabHistoric" },
    { key: "directions", labelKey: "team.statsTabDirections" },
    { key: "byPlayer", labelKey: "team.statsTabByPlayer" },
    { key: "tables", labelKey: "team.statsTabTables" },
] as const;
type StatsTabKey = (typeof STATS_TABS)[number]["key"];
const statsTab = ref<StatsTabKey>("general");

const notFound = computed(() => team.value === null);
// `useDocument` deja el ref en `undefined` mientras resuelve el primer
// snapshot; `null` significa que el doc no existe (ver `notFound` arriba).
const teamLoading = computed(() => team.value === undefined);
const teamName = computed(() => team.value?.name ?? t("team.teamFallback"));
const teamColor = computed(() => {
    const hex = String(team.value?.color ?? "").replace("#", "");
    return hex.length === 6 || hex.length === 8 ? `#${hex}` : "#6E93FF";
});
const initials = computed(() =>
    teamName.value.split(/\s+/).map((w: string) => w[0]).join("").slice(0, 3).toUpperCase()
);
// Escudo del equipo: campo aditivo de `teams/{id}` (`""` cuando no hay). Si
// falta —o si la imagen falla al cargar— la cabecera vuelve a la insignia de
// iniciales de siempre, que es el contenido del slot de `TeamCrest`.
const teamLogo = computed(() => String(team.value?.logo_url ?? ""));

// ------------------------------------------------------------------ lista
const df = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium" }));
// Con hora: solo para partidos "programados" (ver `notStarted` abajo), donde
// la hora sí importa (todavía no hay marcador que la sustituya).
const dfWithTime = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium", timeStyle: "short" }));
const matchRows = computed(() =>
    filteredMatches.value.map((m) => {
        let result = "";
        let won = false;
        let live = false;
        // `live=true` sin ningún punto capturado y con fecha futura: la app
        // permite activar el directo con días de antelación (ver
        // `isMatchNotStarted`) — no se muestra como "en directo" hasta que
        // haya juego real.
        const notStarted = !!m.match && isMatchNotStarted(m.match, null);
        if (m.match) {
            const { us, them } = currentSetsWon(m.match);
            live = !notStarted && !m.finished && (us > 0 || them > 0 || m.match.live === true);
            if (m.finished || us > 0 || them > 0) {
                result = `${us}-${them}`;
                won = us > them;
            }
        }
        return {
            code: m.code,
            opponent: m.opponent,
            dateLabel: (notStarted ? dfWithTime : df).value.format(new Date(m.date * 1000)),
            live,
            notStarted,
            result,
            won,
        };
    })
);

// Animación de las gráficas de esta página: el agregado incluye los stats del
// partido en directo, que `useTeamStats` mantiene con `onSnapshot` — mientras
// haya uno, cada punto reescribe `gameStats` y repinta TODAS las gráficas, así
// que se pintan sin animación. Sin partido en directo el agregado es estático
// y conservan su entrada corta. Ver `utils/chartMotion.ts`.
const hasLiveMatch = computed(() => matchRows.value.some((m) => m.live));
const chartAnimations = computed(() => (hasLiveMatch.value ? CHART_ANIMATIONS_OFF : CHART_ANIMATIONS_ENTRY));

// ------------------------------------------------------------------ agregación
// Solo los partidos cuyo doc se ha podido leer (finalizados o en directo);
// los códigos rotos/purgados quedan fuera de las estadísticas.
const loadedMatches = computed(() => filteredMatches.value.filter((m) => m.found));
const finishedMatches = computed(() => loadedMatches.value.filter((m) => m.finished && m.match));
const allStats = computed(() => loadedMatches.value.flatMap((m) => m.stats));
const gameStats = computed(() => allStats.value.filter(isGameStat));
const pointEnders = computed(() => gameStats.value.filter(isPointEnder));

// --- resumen ---
const matchesRecord = computed(() => {
    let won = 0;
    let lost = 0;
    for (const m of finishedMatches.value) {
        const { us, them } = currentSetsWon(m.match);
        if (us > them) won++;
        else if (them > us) lost++;
    }
    return { won, lost };
});
const setsRecord = computed(() => {
    let won = 0;
    let lost = 0;
    for (const m of finishedMatches.value) {
        const { us, them } = currentSetsWon(m.match);
        won += us;
        lost += them;
    }
    return { won, lost };
});
const chronologicalFinished = computed(() => [...finishedMatches.value].sort((a, b) => a.date - b.date));
const recentForm = computed(() =>
    chronologicalFinished.value.slice(-8).map((m) => {
        const { us, them } = currentSetsWon(m.match);
        return us > them;
    })
);
const currentStreak = computed(() => {
    const list = chronologicalFinished.value;
    let count = 0;
    let won: boolean | null = null;
    for (let i = list.length - 1; i >= 0; i--) {
        const { us, them } = currentSetsWon(list[i].match);
        if (us === them) break;
        const w = us > them;
        if (won === null) {
            won = w;
            count = 1;
        } else if (w === won) {
            count++;
        } else {
            break;
        }
    }
    return { count, won: won ?? true };
});

// --- A: motor de kills/aces derivados (captura en cancha) -----------------
// Por partido (los ids de stat y las secuencias de `to` no son comparables
// entre partidos), sobre la secuencia sin acciones admin. `mergeCredits`
// combina los `Set` de identidades de objeto en uno solo, válido para todo
// el ámbito filtrado (varios partidos).
const creditsByCode = computed(() => {
    const map = new Map<string, ReturnType<typeof deriveCredits>>();
    for (const m of loadedMatches.value) {
        map.set(m.code, deriveCredits((m.stats as StatDoc[]).filter(isGameStat)));
    }
    return map;
});
// Objeto de créditos fusionado completo (kills/aces/creditedBy): expuesto tal
// cual a <PlayerDetailSection> (tab "Por jugadora"), que necesita las tres
// piezas para atribuir puntos derivados a la jugadora seleccionada.
const derivedCredits = computed(() => mergeCredits([...creditsByCode.value.values()]));
// Secuencia ORDENADA de stats de juego por partido (una entrada por partido,
// sin fusionar) — la necesita <PlayerDetailSection> para el bloque "ataque
// según la nota de recepción" (el puntero de última recepción no puede
// recorrer varios partidos concatenados, ver `attackByReceptionGradeForMatch`).
const gameStatsByMatch = computed(() => loadedMatches.value.map((m) => (m.stats as StatDoc[]).filter(isGameStat)));

// --- KPIs ---
const kpiSideOut = computed(() => sideOutStats(pointEnders.value));
const kpiBreak = computed(() => breakStats(pointEnders.value));
const kpiReception = computed(() => receptionTotals(gameStats.value));
// modSO% (D7) y diferencial de side-out (METRICS §2.1). FBSO no se calcula
// aquí: necesita la secuencia ordenada de UN partido (los stats concatenados
// de varios partidos no se pueden recorrer como un solo rally).
const kpiModSideOut = computed(() => modifiedSideOut(pointEnders.value));
const kpiSideOutDiff = computed(() => sideOutDifferential(kpiSideOut.value, kpiBreak.value));
// Etiqueta canónica Pos% (#%) (`receptionPosLabel`).
const kpiReceptionMark = computed(() => receptionPosLabel(kpiReception.value));
// Eficiencia de ataque `(puntos − errores)/ataques` (METRICS.md D2): puntos con
// `isKill` (incluye los derivados, ver A), errores 16/17 (bloqueados dentro).
const kpiAttack = computed(() => attackTotals(gameStats.value, derivedCredits.value));
const kpiAttackEff = computed(() => attackEfficiency(kpiAttack.value));
const kpiUnforced = computed(() => unforcedShare(pointEnders.value));

// --- por área ---
const areaRows = computed(() => areaTotals(gameStats.value, derivedCredits.value));

// "Datos absolutos" en la app son 6 pies (serve/receive/block/dig/set/attack)
// con total/ganados/errores, no una tabla — reutiliza `areaRows` (misma
// fórmula, sin tocarla) y solo cambia cómo se presenta. Áreas extra 7/9
// (ajuste/downhit) se muestran como pies adicionales solo si el equipo tiene
// datos ahí (la tabla original de faltas/ajuste no era parte del formato de
// la app). El área 8 (free ball) ya no tiene pie propio (spec
// acciones-free-downball): `areaTotals` pliega sus históricos en el área 2
// (defensa, dentro de AREA_DONUT_DEFS) antes de llegar aquí.
const AREA_DONUT_COLORS = ["#CBFB45", "#F87171", "rgba(148,163,184,0.35)"];
const AREA_DONUT_DEFS = [
    { area: 4, labelKey: "stats.areas.serve" },
    { area: 0, labelKey: "stats.areas.reception" },
    { area: 1, labelKey: "stats.areas.block" },
    { area: 2, labelKey: "stats.areas.defense" },
    { area: 3, labelKey: "stats.areas.setting" },
    { area: 5, labelKey: "stats.areas.attack" },
] as const;
const EXTRA_AREA_DONUT_DEFS = [{ area: 9, labelKey: "stats.areas.downhit" }] as const;

function areaDonut(def: { area: number; labelKey: string }) {
    // El área 9 (free / down ball) sale de `downhitTotals`; el resto, de `areaTotals`.
    const row =
        def.area === 9
            ? (() => {
                  const dh = downhitTotals(gameStats.value);
                  return { area: 9, total: dh.total, won: dh.won, errors: dh.errors };
              })()
            : areaRows.value.find((r) => r.area === def.area);
    const total = row?.total ?? 0;
    const won = row?.won ?? 0;
    const errors = row?.errors ?? 0;
    const other = Math.max(total - won - errors, 0);
    return {
        area: def.area,
        label: t(def.labelKey),
        total,
        series: [won, errors, other],
        chartOptions: <ApexOptions>{
            chart: { type: "donut", background: "transparent", animations: chartAnimations.value },
            labels: [t("team.colWon"), t("team.colErrors"), t("team.colOther")],
            colors: AREA_DONUT_COLORS,
            legend: { labels: { colors: "#cbd5e1" }, position: "bottom", fontSize: "11px" },
            dataLabels: { enabled: total > 0, formatter: (val: number) => Math.round(val) + "%" },
            tooltip: { theme: "dark" },
        },
    };
}
const areaDonuts = computed(() => AREA_DONUT_DEFS.map(areaDonut).filter((d) => d.total > 0));
const extraAreaDonuts = computed(() => EXTRA_AREA_DONUT_DEFS.map(areaDonut).filter((d) => d.total > 0));

// --- B/C: radar de equipo y por jugadora -----------------------------------
const RADAR_AXIS_ORDER = ["attack", "serve", "block", "dig", "receive"] as const;
const radarAxisLabels = computed(() =>
    RADAR_AXIS_ORDER.map((k) => t(`team.radar${k.charAt(0).toUpperCase()}${k.slice(1)}`))
);
const radarChartOptions = (color: string): ApexOptions => ({
    chart: { type: "radar", toolbar: { show: false }, background: "transparent", animations: chartAnimations.value },
    xaxis: { categories: radarAxisLabels.value, labels: { style: { colors: Array(5).fill("#94a3b8"), fontSize: "11px" } } },
    yaxis: { show: false, min: 0, max: 100 },
    plotOptions: { radar: { polygons: { strokeColors: "rgba(255,255,255,0.08)", connectorColors: "rgba(255,255,255,0.08)" } } },
    colors: [color],
    markers: { size: 3, colors: [color], strokeColors: color },
    stroke: { width: 2, colors: [color] },
    fill: { opacity: 0.25 },
    tooltip: { theme: "dark" },
});

const radarTeam = computed(() => radarAxes(gameStats.value, derivedCredits.value));
const radarTeamChart = computed(() => ({
    series: [{ name: t("team.radarTitle"), data: RADAR_AXIS_ORDER.map((k) => radarTeam.value[k]) }],
    chartOptions: radarChartOptions("#6E93FF"),
}));

// Selector global de jugadora del tab "Por jugadora" (PlayerDetailSection):
// vive aquí, no dentro del componente, para sobrevivir al cambio de
// sub-pestaña de "Estadísticas" (se montan con `v-if`, ver `statsTab`).
const selectedPlayerId = ref<string>("");

// --- D/E/F: rotaciones 360, ataque por fase/nota/técnica y colocadora →
// atacante viven en <Rotations360Section> (src/components/stats/). Solo se
// calcula aquí lo que es específico del ámbito "equipo" (fusión entre
// partidos de las notas de recepción, ver comentario de la función): el
// resto de datos que necesita el componente (rotationCount, derivedCredits)
// ya están disponibles como `gameStats`/`derivedCredits` más arriba.
const receptionGradeBuckets = computed(() => {
    const perMatch = loadedMatches.value.map((m) =>
        attackByReceptionGradeForMatch((m.stats as StatDoc[]).filter(isGameStat), creditsByCode.value.get(m.code) ?? NO_CREDITS)
    );
    return mergeGradeBuckets(perMatch);
});

// --- G/H: tablas por destreza y direcciones de equipo viven en
// <SkillTablesSection>/<DirectionsSection> (src/components/stats/) — ambas
// solo necesitan `gameStats`/`allStats`, ya calculados arriba.

// --- histórico por partido ---
const chronologicalLoaded = computed(() => [...loadedMatches.value].sort((a, b) => a.date - b.date));
const matchLabels = computed(() => chronologicalLoaded.value.map((m) => m.opponent || "?"));

const serveHistory = computed(() => {
    const aces: number[] = [];
    const errors: number[] = [];
    // D1: saques por `server` (con la falta de pie), aces con derivados.
    for (const m of chronologicalLoaded.value) {
        const line = serveLine((m.stats as StatDoc[]).filter(isGameStat), creditsByCode.value.get(m.code) ?? NO_CREDITS);
        aces.push(line.aces);
        errors.push(line.errors);
    }
    return { aces, errors };
});
const receptionHistory = computed(() => {
    const perfect: number[] = [];
    const good: number[] = [];
    const bad: number[] = [];
    const overpass: number[] = [];
    const ok: number[] = [];
    const errors: number[] = [];
    for (const m of chronologicalLoaded.value) {
        const r = receptionTotals(m.stats);
        perfect.push(r.perfect);
        good.push(r.good);
        bad.push(r.bad);
        overpass.push(r.overpass);
        ok.push(r.ok);
        errors.push(r.errors);
    }
    return { perfect, good, bad, overpass, ok, errors };
});
const attackHistory = computed(() => {
    const kills: number[] = [];
    const errors: number[] = [];
    for (const m of chronologicalLoaded.value) {
        const t = attackTotals(m.stats, creditsByCode.value.get(m.code) ?? NO_CREDITS);
        kills.push(t.kills);
        errors.push(t.errors);
    }
    return { kills, errors };
});

const lineChartBase = (): ApexOptions => ({
    chart: { type: "line", toolbar: { show: false }, zoom: { enabled: false }, animations: chartAnimations.value },
    grid: { borderColor: "rgba(255,255,255,0.06)", padding: { left: 8, right: 8 } },
    stroke: { curve: "smooth", width: 2 },
    dataLabels: { enabled: false },
    xaxis: {
        categories: matchLabels.value,
        labels: { style: { colors: "#94a3b8", fontSize: "10px" } },
        axisBorder: { show: false },
        axisTicks: { show: false },
    },
    yaxis: { labels: { style: { colors: "#94a3b8" } } },
    legend: { labels: { colors: "#cbd5e1" } },
    tooltip: { theme: "dark" },
});

const serveChart = computed(() => ({
    series: [
        { name: t("team.serveAces"), data: serveHistory.value.aces },
        { name: t("team.serveErrors"), data: serveHistory.value.errors },
    ],
    chartOptions: <ApexOptions>{ ...lineChartBase(), colors: ["#CBFB45", "#F87171"] },
}));

// La serie "!" solo aparece si algún partido tiene recepciones "!".
const receptionChart = computed(() => {
    const hasOk = receptionHistory.value.ok.some((n) => n > 0);
    return {
    series: [
        { name: t("stats.recGrade3"), data: receptionHistory.value.perfect },
        { name: t("stats.recGrade2"), data: receptionHistory.value.good },
        ...(hasOk ? [{ name: t("stats.recGradeOk"), data: receptionHistory.value.ok }] : []),
        { name: t("stats.recGrade1"), data: receptionHistory.value.bad },
        { name: t("stats.recGradeOverpass"), data: receptionHistory.value.overpass },
        { name: t("stats.recGrade0"), data: receptionHistory.value.errors },
    ],
    chartOptions: <ApexOptions>{ ...lineChartBase(), colors: [GRADE_COLORS[3], GRADE_COLORS[2], ...(hasOk ? [GRADE_COLORS[1.5]] : []), GRADE_COLORS[1], GRADE_COLORS[-1], GRADE_COLORS[0]] },
    };
});

const attackChart = computed(() => ({
    series: [
        { name: t("team.attackKills"), data: attackHistory.value.kills },
        { name: t("team.attackErrors"), data: attackHistory.value.errors },
    ],
    chartOptions: <ApexOptions>{ ...lineChartBase(), colors: ["#6E93FF", "#F87171"] },
}));
</script>
