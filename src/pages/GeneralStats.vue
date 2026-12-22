<template>
    <!-- Partido no encontrado -->
    <EmptyState
        v-if="notFound"
        :title="$t('stats.notFoundTitle')"
        :message="$t('stats.notFoundMessage')"
    />

    <!-- Los skeletons están calcados a la forma real a propósito (ver el
         comentario de abajo), pero el relevo seguía siendo un corte seco. El
         contenido real entra con un fundido corto que aprovecha esa costura.
         La clase va en la <section> y no envolviendo el bloque `v-else` porque
         los dos estados son bloques HERMANOS multi-raíz: meterlos en un div
         rompería el `flex flex-col gap-4` de esta misma section. -->
    <section
        v-else
        class="min-h-screen px-4 pb-24 flex flex-col gap-4 items-center mx-auto"
        :class="[
            baseStats.loaded ? 'vsl-fade-in' : '',
            showVideo ? 'max-w-3xl lg:max-w-6xl' : 'max-w-3xl',
        ]"
    >
        <!-- ============ CARGANDO: SKELETON ============ -->
        <template v-if="!baseStats.loaded">
            <!-- Skeleton de marcador: evita el flash de "0-0" con nombres fallback. -->
            <article class="card w-full p-5 animate-pulse">
                <div class="flex items-center justify-between mb-3">
                    <div class="h-3.5 w-24 rounded bg-white/[0.06]"></div>
                    <div class="h-3 w-16 rounded bg-white/[0.06]"></div>
                </div>
                <div class="grid grid-cols-2 gap-2">
                    <div class="flex flex-col items-center gap-2 rounded-xl bg-white/[0.04] border border-white/10 py-4">
                        <div class="h-12 w-14 rounded bg-white/[0.06]"></div>
                        <div class="h-2.5 w-16 rounded bg-white/[0.06]"></div>
                    </div>
                    <div class="flex flex-col items-center gap-2 rounded-xl bg-white/[0.04] border border-white/10 py-4">
                        <div class="h-12 w-14 rounded bg-white/[0.06]"></div>
                        <div class="h-2.5 w-16 rounded bg-white/[0.06]"></div>
                    </div>
                </div>
                <div class="mt-4 flex items-center gap-2">
                    <div v-for="n in 4" :key="n" class="h-7 w-14 shrink-0 rounded-full bg-white/[0.06]"></div>
                </div>
            </article>

            <!-- Pestañas (ya se pueden pulsar mientras carga; cada una tiene su
                 propio skeleton, a la altura del contenido real). -->
            <div v-edge-fade class="tabstrip w-full flex items-center gap-1.5 pb-1">
                <button
                    v-for="tab in visibleTabs"
                    :key="tab.key"
                    class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                    :class="activeTab === tab.key
                        ? 'bg-white text-slate-900 border-white font-semibold'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                    @click="activeTab = tab.key"
                >
                    {{ $t(tab.labelKey) }}
                </button>
            </div>

            <template v-if="activeTab === 'general'">
                <SkeletonCard :lines="2" />
                <SkeletonCard :lines="4" />
                <SkeletonCard :lines="3" />
                <SkeletonChart :height="220" />
            </template>
            <template v-else-if="activeTab === 'rotations'">
                <SkeletonCard height="h-48" />
                <SkeletonCard :lines="3" />
                <SkeletonChart :height="240" />
                <SkeletonChart :height="240" />
            </template>
            <template v-else-if="activeTab === 'players'">
                <SkeletonCard :lines="1" />
                <SkeletonCard height="h-14" />
                <SkeletonChart :height="280" />
                <SkeletonCard :lines="3" />
                <SkeletonCard :lines="3" />
            </template>
            <template v-else-if="activeTab === 'tables'">
                <SkeletonCard :lines="6" />
            </template>
            <template v-else-if="activeTab === 'directions'">
                <SkeletonCard height="h-72" />
            </template>
            <template v-else-if="activeTab === 'pointByPoint'">
                <SkeletonCard :lines="5" />
                <SkeletonChart :height="220" />
            </template>
        </template>

        <!-- ============ PROGRAMADO: AÚN NO HA EMPEZADO ============ -->
        <!-- `live=true` compartido con antelación pero sin puntos capturados
             todavía y con fecha futura (ver `isMatchNotStarted`): se enseñan
             los equipos y la fecha/hora, sin marcador ni indicador "en vivo"
             engañosos. En cuanto llegue el primer stat real (mismo listener
             onSnapshot ya activo) este bloque se oculta solo. -->
        <template v-else-if="notStarted">
            <article class="card w-full p-5">
                <div class="flex items-center justify-between mb-3">
                    <span class="inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
                        <i class="bi bi-calendar-event"></i>
                        {{ $t('stats.notStarted') }}
                    </span>
                    <ShareButton :path="`/stats/${id}`" :title="shareTitle" :text="shareText" />
                </div>

                <div class="grid grid-cols-2 gap-2">
                    <div class="flex flex-col items-center justify-center gap-1.5 text-center rounded-xl bg-brand-500/10 border border-brand-500/20 py-6 px-2">
                        <div class="flex items-center justify-center gap-2 w-full min-w-0">
                            <TeamCrest :url="usLogo" :size="22" :alt="usName" />
                            <p class="text-sm font-display font-semibold text-brand-300 truncate">{{ usName }}</p>
                        </div>
                        <RouterLink
                            v-if="teamId"
                            :to="{ name: 'team', params: { id: teamId } }"
                            class="mt-1 inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300 hover:text-white hover:border-brand-500/40 pressable"
                        >
                            <i class="bi bi-people-fill text-brand-300"></i>
                            {{ $t('stats.viewTeam') }}
                        </RouterLink>
                    </div>
                    <div class="flex flex-col items-center justify-center gap-1.5 text-center rounded-xl bg-white/[0.04] border border-white/10 py-6 px-2">
                        <div class="flex items-center justify-center gap-2 w-full min-w-0">
                            <TeamCrest :url="themLogo" :size="22" :alt="themName" />
                            <p class="text-sm font-display font-semibold text-slate-300 truncate">{{ themName }}</p>
                        </div>
                    </div>
                </div>

                <p v-if="scheduledDateLabel" class="mt-4 text-center text-sm text-slate-300">
                    <i class="bi bi-clock mr-1.5 text-slate-500"></i>{{ scheduledDateLabel }}
                </p>
            </article>
        </template>

        <template v-else>
            <!-- Vídeo + contenido. El VideoPanel vive FUERA de las pestañas (y de
                 `.tab-swap`) para ser una única instancia que sobrevive al cambio
                 de pestaña. En lg: reproductor sticky a la izquierda; en móvil,
                 apilado arriba. Sin vídeo, el grid es de una columna. -->
            <div class="w-full grid gap-4" :class="showVideo ? 'lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start' : ''">
                <VideoPanel
                    v-if="showVideo && video"
                    ref="videoPanel"
                    class="lg:sticky lg:top-4"
                    :video="video"
                    :match-live="!matchOver"
                    :queue="clipQueue"
                    @playing="playingId = $event"
                />
                <div class="min-w-0 w-full flex flex-col gap-4 items-center">
            <!-- ============ MARCADOR ============ -->
            <article class="card w-full p-5">
                <div class="flex items-center justify-between mb-3">
                    <span v-if="matchOver" class="inline-flex items-center gap-2 text-xs font-semibold text-slate-300">
                        <i class="bi bi-flag-fill"></i>
                        {{ $t('stats.final') }}
                    </span>
                    <span v-else class="inline-flex items-center gap-2 text-xs font-semibold text-volt-400">
                        <span class="h-2 w-2 rounded-full bg-volt-400 animate-pulse"></span>
                        {{ $t('stats.liveSet', { n: currentSet }) }}
                    </span>
                    <span class="flex items-center gap-3">
                        <span class="text-xs text-slate-500">{{ $t('stats.inSets', { us: setsWon[0], them: setsWon[1] }) }}</span>
                        <ShareButton :path="`/stats/${id}`" :title="shareTitle" :text="shareText" />
                    </span>
                </div>

                <div class="grid grid-cols-2 gap-2">
                    <div class="text-center rounded-xl bg-brand-500/10 border border-brand-500/20 py-4">
                        <p class="text-5xl md:text-6xl font-display font-bold text-brand-300">{{ score[0] }}</p>
                        <div class="mt-2 px-2 flex items-center justify-center gap-1.5 min-w-0">
                            <TeamCrest :url="usLogo" :size="18" :alt="usName" />
                            <p class="text-xs text-slate-400 truncate">{{ usName }}</p>
                        </div>
                        <RouterLink
                            v-if="teamId"
                            :to="{ name: 'team', params: { id: teamId } }"
                            class="mt-1.5 inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300 hover:text-white hover:border-brand-500/40 pressable"
                        >
                            <i class="bi bi-people-fill text-brand-300"></i>
                            {{ $t('stats.viewTeam') }}
                        </RouterLink>
                    </div>
                    <div class="text-center rounded-xl bg-white/[0.04] border border-white/10 py-4">
                        <p class="text-5xl md:text-6xl font-display font-bold text-slate-300">{{ score[1] }}</p>
                        <div class="mt-2 px-2 flex items-center justify-center gap-1.5 min-w-0">
                            <TeamCrest :url="themLogo" :size="18" :alt="themName" />
                            <p class="text-xs text-slate-400 truncate">{{ themName }}</p>
                        </div>
                    </div>
                </div>

                <!-- Selector de sets (con "Partido" completo en el informe) -->
                <div v-edge-fade class="tabstrip mt-4 flex items-center gap-2">
                    <button
                        v-if="matchOver"
                        class="shrink-0 rounded-full px-3.5 py-2 text-sm border pressable"
                        :class="set === 0
                            ? 'bg-white text-slate-900 border-white font-semibold'
                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                        @click="pickSet(0)"
                    >
                        {{ $t('stats.fullMatch') }}
                    </button>
                    <button
                        v-for="n in nSets"
                        :key="n"
                        class="shrink-0 rounded-full px-3.5 py-2 text-sm border pressable"
                        :class="set === n
                            ? 'bg-white text-slate-900 border-white font-semibold'
                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                        @click="pickSet(n)"
                    >
                        {{ $t('stats.setN', { n }) }}
                        <span v-if="setResult(n)" class="ml-1 text-xs opacity-70">{{ setResult(n) }}</span>
                    </button>
                    <button
                        v-if="!matchOver && manualSet !== null && manualSet !== currentSet"
                        class="shrink-0 rounded-full px-3 py-1.5 text-xs border border-volt-500/40 text-volt-400 pressable"
                        @click="manualSet = null"
                    >
                        <i class="bi bi-broadcast"></i> {{ $t('stats.backToLive') }}
                    </button>
                </div>
            </article>

            <EmptyState
                v-if="setStats.length === 0"
                :title="$t('stats.emptySetTitle')"
                :message="$t('stats.emptySetMessage')"
            />

            <template v-else>
            <!-- ============ PESTAÑAS (espejo de la app) ============ -->
            <div v-edge-fade class="tabstrip w-full flex items-center gap-1.5 pb-1">
                <button
                    v-for="tab in visibleTabs"
                    :key="tab.key"
                    class="shrink-0 rounded-full px-3.5 py-2 text-xs border pressable"
                    :class="activeTab === tab.key
                        ? 'bg-white text-slate-900 border-white font-semibold'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/30'"
                    @click="activeTab = tab.key"
                >
                    {{ $t(tab.labelKey) }}
                </button>
            </div>

            <!-- El envoltorio existe SOLO para animar el cambio de pestaña: con
                 `:key` se vuelve a montar al cambiar y `.tab-swap` lo hace
                 entrar con el mismo fundido que un cambio de página. Repite el
                 `flex flex-col gap-4 items-center` de la <section> de arriba
                 porque se mete en medio de esa columna. -->
            <div :key="activeTab" class="tab-swap w-full flex flex-col items-center gap-4">

            <!-- ============ 1. GENERAL ============ -->
            <template v-if="activeTab === 'general'">
                <!-- KPIs: side-out / break / modSO / diferencial / FBSO -->
                <section class="w-full grid grid-cols-2 gap-2">
                    <article class="card p-3 text-center">
                        <p class="text-2xl font-display font-bold text-brand-300">{{ pct(sideOut.won, sideOut.total) }}</p>
                        <p class="text-xs text-slate-400 leading-4 mt-1">{{ $t('stats.sideOut') }}<br />{{ sideOut.won }}/{{ sideOut.total }}</p>
                    </article>
                    <article class="card p-3 text-center">
                        <p class="text-2xl font-display font-bold text-brand-300">{{ pct(breakPts.won, breakPts.total) }}</p>
                        <p class="text-xs text-slate-400 leading-4 mt-1">{{ $t('stats.break') }}<br />{{ breakPts.won }}/{{ breakPts.total }}</p>
                    </article>
                    <article class="card p-3 text-center" :title="$t('stats.modSideOutHint')">
                        <p class="text-2xl font-display font-bold text-brand-300">{{ pct(modSideOut.won, modSideOut.total) }}</p>
                        <p class="text-xs text-slate-400 leading-4 mt-1">{{ $t('stats.modSideOut') }}<br />{{ modSideOut.won }}/{{ modSideOut.total }}</p>
                        <p class="text-[10px] text-slate-500 leading-3 mt-1">{{ $t('stats.modSideOutHint') }}</p>
                    </article>
                    <article class="card p-3 text-center" :title="$t('stats.sideOutDiffHint')">
                        <p class="text-2xl font-display font-bold" :class="sideOutDiff === null ? 'text-slate-500' : sideOutDiff >= 0 ? 'text-volt-400' : 'text-red-400'">
                            {{ sideOutDiff === null ? '—' : signedPp(sideOutDiff) }}
                        </p>
                        <p class="text-xs text-slate-400 leading-4 mt-1">{{ $t('stats.sideOutDiff') }}</p>
                        <p class="text-[10px] text-slate-500 leading-3 mt-1">{{ $t('stats.sideOutDiffHint') }}</p>
                    </article>
                    <article v-if="fbso.total >= FBSO_MIN" class="card p-3 text-center col-span-2" :title="$t('stats.fbsoHint')">
                        <p class="text-2xl font-display font-bold text-brand-300">{{ pct(fbso.won, fbso.total) }}</p>
                        <p class="text-xs text-slate-400 leading-4 mt-1">{{ $t('stats.fbso') }}<br />{{ fbso.won }}/{{ fbso.total }}</p>
                        <p class="text-[10px] text-slate-500 leading-3 mt-1">{{ $t('stats.fbsoHint') }}</p>
                    </article>
                </section>

                <!-- Racha: solo en vivo -->
                <article v-if="!matchOver" class="card w-full p-3 flex items-center justify-center gap-3">
                    <p class="text-2xl font-display font-bold" :class="streak.ours ? 'text-volt-400' : 'text-red-400'">
                        {{ streak.count }}
                    </p>
                    <p class="text-sm text-slate-400">
                        {{ $t('stats.streak', { team: streak.ours ? usName : themName }) }}
                    </p>
                </article>

                <!-- Claves del partido -->
                <article v-if="insights.length" class="card w-full p-4">
                    <p class="text-sm font-semibold mb-3">{{ $t('stats.keys') }}</p>
                    <ul class="space-y-2">
                        <li v-for="(ins, i) in insights" :key="i" class="flex items-start gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm">
                            <i :class="['bi', ins.icon, 'mt-0.5', ins.color]"></i>
                            <span class="text-slate-300">{{ ins.text }}</span>
                        </li>
                    </ul>
                </article>

                <!-- Origen de los puntos -->
                <article class="card w-full p-4">
                    <p class="text-sm font-semibold mb-3">{{ $t('stats.pointsOrigin') }}</p>
                    <div class="grid grid-cols-[1fr_auto_auto] gap-y-1.5 text-sm">
                        <span></span>
                        <span class="w-16 text-center text-xs text-slate-400">{{ usName }}</span>
                        <span class="w-16 text-center text-xs text-slate-400">{{ themName }}</span>
                        <template v-for="row in sourceRows" :key="row.label">
                            <span class="text-slate-300 py-1">{{ row.label }}</span>
                            <span class="w-16 text-center py-1 font-semibold" :class="row.us >= row.them ? 'text-brand-300' : ''">{{ row.us }}</span>
                            <span class="w-16 text-center py-1" :class="row.them > row.us ? 'text-red-300 font-semibold' : ''">{{ row.them }}</span>
                        </template>
                    </div>
                </article>

                <!-- Puntos por jugadora -->
                <article v-if="topScorers.length" class="card w-full p-4">
                    <p class="text-sm font-semibold mb-3">{{ $t('stats.pointsByPlayer') }}</p>
                    <ul class="space-y-1.5">
                        <li v-for="p in topScorers" :key="p.name" class="flex items-center gap-3 text-sm">
                            <span class="w-6 text-right font-display font-bold text-brand-300">{{ p.points }}</span>
                            <div class="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
                                <div class="h-full rounded-full bg-brand-500/70" :style="{ width: p.barWidth }"></div>
                            </div>
                            <span class="w-28 truncate text-slate-300">{{ p.name }}</span>
                        </li>
                    </ul>
                </article>

                <!-- Comparativa entre sets -->
                <article v-if="setsComparison.length > 1" class="card w-full p-4">
                    <p class="text-sm font-semibold mb-3">{{ $t('stats.setBySet') }}</p>
                    <div class="grid grid-cols-[auto_1fr_1fr_1fr_1fr] gap-y-1.5 text-sm items-center">
                        <span></span>
                        <span class="text-center text-xs text-slate-400">{{ $t('stats.colResult') }}</span>
                        <span class="text-center text-xs text-slate-400">{{ $t('stats.colSideOut') }}</span>
                        <span class="text-center text-xs text-slate-400">{{ $t('stats.colBreak') }}</span>
                        <span class="text-center text-xs text-slate-400">{{ $t('stats.colUnforced') }}</span>
                        <template v-for="row in setsComparison" :key="row.n">
                            <span class="pr-3 font-semibold text-slate-300">S{{ row.n }}</span>
                            <span class="text-center font-display font-bold" :class="row.won ? 'text-volt-400' : 'text-red-400'">{{ row.result }}</span>
                            <span class="text-center">{{ row.sideOut }}</span>
                            <span class="text-center">{{ row.breakPts }}</span>
                            <span class="text-center" :class="row.unforcedColor">{{ row.unforced }}</span>
                        </template>
                    </div>
                </article>

                <!-- Errores por área -->
                <article class="card w-full p-4">
                    <p class="text-sm font-semibold">{{ $t('stats.errorsByArea') }}</p>
                    <VueApexCharts type="bar" height="220" :options="errors.chartOptions" :series="errors.series" />
                </article>
            </template>

            <!-- ============ 2. ROTACIONES ============ -->
            <template v-else-if="activeTab === 'rotations'">
                <Rotations360Section
                    :stats="gameStats"
                    :derived="derived"
                    :reception-grade-buckets="receptionGradeBuckets"
                />
            </template>

            <!-- ============ 3. POR JUGADORA ============ -->
            <template v-else-if="activeTab === 'players'">
                <PlayerDetailSection
                    v-model:player-id="selectedPlayerId"
                    :stats="gameStats"
                    :all-stats="setStats"
                    :derived="derived"
                    :n-sets="nSets"
                    :set="set"
                />
            </template>

            <!-- ============ 4. TABLAS ============ -->
            <template v-else-if="activeTab === 'tables'">
                <SkillTablesSection :stats="gameStats" :all-stats="setStats" :derived="derived" />
            </template>

            <!-- ============ 5. DIRECCIONES ============ -->
            <template v-else-if="activeTab === 'directions'">
                <DirectionsSection :stats="gameStats" :derived="derived" />
            </template>

            <!-- ============ 6. PUNTO A PUNTO ============ -->
            <template v-else-if="activeTab === 'pointByPoint'">
                <article class="card w-full p-4">
                    <p class="text-sm font-semibold mb-3">{{ $t('stats.pointByPoint') }}</p>
                    <!-- El timeline va invertido (lo nuevo arriba, ver `timeline`)
                         dentro de un contenedor con scroll: cada punto empujaba
                         hacia abajo la fila que se estaba leyendo, sin avisar. La
                         fila nueva entra deslizándose desde arriba del contenedor
                         (translateY(-100%) de SU PROPIA altura, no un valor en px)
                         y las de debajo se apartan con la transición de `move`.
                         El `:key="set"` del grupo es a propósito: al cambiar de set
                         se recrea entero y las filas se montan sin animar, en vez
                         de barajarse las 150 de golpe. -->
                    <TransitionGroup
                        :key="set"
                        tag="ul"
                        name="tl"
                        class="space-y-1.5 max-h-96 overflow-y-auto pr-1"
                        :class="showVideo ? 'lg:max-h-[28rem]' : ''"
                    >
                        <li
                            v-for="p in timeline"
                            :key="p.key"
                            class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm"
                            :class="[p.ours ? 'bg-brand-500/10' : 'bg-white/[0.03]', playingId === p.key ? 'ring-1 ring-volt-400/60' : '']"
                        >
                            <span class="shrink-0 font-display font-semibold tabular-nums w-14">{{ p.score }}</span>
                            <span class="h-2 w-2 shrink-0 rounded-full" :class="p.ours ? 'bg-brand-400' : 'bg-red-400'"></span>
                            <span class="text-slate-300 truncate">{{ p.label }}</span>
                            <button
                                v-if="p.hasClip"
                                type="button"
                                class="ml-auto shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.06] text-volt-400 hover:bg-white/10"
                                :aria-label="$t('video.playPoint')"
                                @click="videoPanel?.playPoint(p.key)"
                            >
                                <i class="bi bi-play-fill"></i>
                            </button>
                        </li>
                    </TransitionGroup>
                </article>

                <article class="card w-full p-4">
                    <p class="text-sm font-semibold mb-1">{{ $t('stats.momentum') }}</p>
                    <p class="text-xs text-slate-500 mb-2">{{ $t('stats.momentumSubtitle') }}</p>
                    <VueApexCharts type="bar" height="220" :options="momentum.chartOptions" :series="momentum.series" />
                </article>
            </template>
            </div>
        </template>
                </div>
            </div>
        </template>
    </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { useDocument } from "vuefire";
import { vEdgeFade } from "../utils/edgeFade";
// Registro local (no global en main.ts): solo esta página paga por ApexCharts.
import VueApexCharts from "vue3-apexcharts";
import type { ApexOptions } from "apexcharts";
import { CHART_ANIMATIONS_OFF } from "../utils/chartMotion";

const { t, te, locale } = useI18n();
import EmptyState from "../components/EmptyState.vue";
import VideoPanel from "../components/VideoPanel.vue";
import ShareButton from "../components/ShareButton.vue";
import type { MatchVideo } from "../interfaces/firestore";
import TeamCrest from "../components/TeamCrest.vue";
import SkeletonCard from "../components/SkeletonCard.vue";
import SkeletonChart from "../components/SkeletonChart.vue";
import Rotations360Section from "../components/stats/Rotations360Section.vue";
import PlayerDetailSection from "../components/stats/PlayerDetailSection.vue";
import SkillTablesSection from "../components/stats/SkillTablesSection.vue";
import DirectionsSection from "../components/stats/DirectionsSection.vue";
import { collection, doc, getDocs, getDocsFromCache, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";
import {
    ADMIN_IDS,
    aid,
    attackByReceptionGradeForMatch,
    attackDistribution,
    breakStats,
    currentSetsWon,
    deriveCredits,
    isMatchCacheable,
    toCanonicalRotations,
    isMatchFinished,
    isMatchNotStarted,
    isRival,
    longRallies,
    ownErrors,
    pct,
    pointsOrigin,
    sortChronological,
    rivalBlockouts,
    rivalCorridors,
    serveLine,
    serveEVS,
    sideOutStats,
    modifiedSideOut,
    sideOutDifferential,
    firstBallSideOut,
    FBSO_MIN,
    signedPp,
    unforcedShare,
} from "../utils/volleyStats";

const props = defineProps({
    id: String,
});

const route = useRoute();

// Pestañas de la página, espejo de la app: General / Rotaciones / Por
// jugadora / Tablas / Direcciones / Punto a punto. El selector de set
// (arriba) es global a todas.
const TABS = [
    { key: "general", labelKey: "stats.tabGeneral" },
    { key: "rotations", labelKey: "stats.tabRotations" },
    { key: "players", labelKey: "stats.tabPlayers" },
    { key: "tables", labelKey: "stats.tabTables" },
    { key: "directions", labelKey: "stats.tabDirections" },
    { key: "pointByPoint", labelKey: "stats.pointByPoint" },
] as const;
type TabKey = (typeof TABS)[number]["key"];
const isValidTab = (k: unknown): k is TabKey => typeof k === "string" && TABS.some((t) => t.key === k);

// Mientras el partido está en directo solo tienen sentido General y Punto a
// punto (rachas/momentum en vivo); el resto de pestañas (informe post-set)
// se ocultan hasta que el partido termina.
const LIVE_VISIBLE_KEYS: TabKey[] = ["general", "pointByPoint"];
const visibleTabs = computed(() => (matchOver.value ? TABS : TABS.filter((tab) => LIVE_VISIBLE_KEYS.includes(tab.key))));

// Tab preseleccionado por query (enlaces antiguos a /stats/:id/players o
// /stats/:id/areas, ver router.ts) — se respeta si es válido, si no cae al
// default resuelto más abajo (junto a `matchOver`, del que depende).
const requestedTab = route.query.tab;
const activeTab = ref<TabKey>(isValidTab(requestedTab) ? requestedTab : "general");
let defaultTabResolved = isValidTab(requestedTab);

// Colores compartidos del informe: cuota de errores no forzados.
const unforcedColor = (share: number): string =>
    share >= 0.3 ? "text-red-400" : share >= 0.2 ? "text-yellow-400" : "text-volt-400";
// Nombres de acciones y áreas en i18n (stats.actions.a<id> / stats.areas.*),
// resueltos en el idioma activo. Los ids de acción siguen siendo Strings.
const actionLabel = (s: any): string => {
    const key = `stats.actions.a${aid(s)}`;
    return te(key) ? t(key) : s?.action?.name ?? "";
};
// Cajones de `ownErrors().bySkill` -> clave `stats.areas.*` (receive/set/dig
// usan los nombres de área de la UI); "other" cae a `stats.otherArea`.
const ERROR_SKILL_LABEL_KEYS: Record<string, string> = {
    attack: "attack",
    serve: "serve",
    receive: "reception",
    set: "setting",
    dig: "defense",
    block: "block",
    fault: "fault",
};
const errorSkillLabel = (skill: string): string =>
    ERROR_SKILL_LABEL_KEYS[skill] ? t(`stats.areas.${ERROR_SKILL_LABEL_KEYS[skill]}`) : t("stats.otherArea");

// ------------------------------------------------------------------ datos
const match = useDocument(doc(db, "live_matches", props?.id ?? "x"));
const baseStats = reactive({ data: [] as any[], loaded: false });

// El doc del partido (`useDocument`) es async, así que el modo de carga de
// `stats` se decide UNA sola vez, en cuanto se resuelve (`match.value` deja
// de ser `undefined`; puede quedar en `null` si no existe):
//  - Partido realmente en directo (`live === true` y todavía NO cacheable,
//    ver `isMatchCacheable` — más tolerante que `isMatchFinished`):
//    `onSnapshot` permanente, igual que antes. Si el partido termina con la
//    página abierta, esta sesión NO migra a one-shot — sigue con el mismo
//    listener (solo una visita nueva, tras recargar, entraría en modo
//    one-shot). Evita desmontar/remontar la suscripción a mitad de sesión.
//  - Cualquier otro caso (cacheable/terminado, doc no encontrado, estados
//    antiguos sin `live`): one-shot cache-first — intenta `getDocsFromCache`
//    (IndexedDB local, sin red); si lanza o viene vacía, cae a `getDocs` de
//    servidor. Sin listener permanente: esta página no vuelve a tocar
//    Firestore para ese partido tras la carga inicial.
let statsUnsub: (() => void) | null = null;
const stopStatsModeWatch = watch(
    () => match.value,
    (m) => {
        if (m === undefined) return; // useDocument sigue resolviendo.
        stopStatsModeWatch();
        const statsQuery = query(collection(db, "live_matches", props?.id ?? "x", "stats"), orderBy("order"));
        const isLiveActive = m?.live === true && !isMatchCacheable(m);
        if (isLiveActive) {
            statsUnsub = onSnapshot(statsQuery, (q) => {
                baseStats.data = sortChronological(toCanonicalRotations(q.docs.map((d) => d.data()), match.value));
                baseStats.loaded = true;
            });
            return;
        }
        (async () => {
            try {
                const cacheSnap = await getDocsFromCache(statsQuery);
                if (!cacheSnap.empty) {
                    baseStats.data = sortChronological(toCanonicalRotations(cacheSnap.docs.map((d) => d.data()), match.value));
                    baseStats.loaded = true;
                    return;
                }
            } catch {
                // Sin caché local (IndexedDB) para esta consulta todavía: cae a servidor.
            }
            const serverSnap = await getDocs(statsQuery);
            baseStats.data = sortChronological(toCanonicalRotations(serverSnap.docs.map((d) => d.data()), match.value));
            baseStats.loaded = true;
        })();
    },
    { immediate: true }
);

onUnmounted(() => statsUnsub?.());

const notFound = computed(() => match.value === null && baseStats.loaded && baseStats.data.length === 0);

// Reloj de baja frecuencia para `notStarted` (abajo): sin esto, un partido
// "no empezado" cuya fecha programada ya pasó se quedaría así hasta que
// llegase el primer stat por `onSnapshot` (podría tardar si el equipo
// capturador se retrasa) en vez de caer solo al pasar la hora prevista.
const nowTick = ref(Date.now());
const nowTickInterval = setInterval(() => { nowTick.value = Date.now(); }, 30_000);
onUnmounted(() => clearInterval(nowTickInterval));

// Partido compartido con antelación (`live=true`, código ya generado) pero
// sin ningún punto capturado todavía y con fecha futura: se muestra la
// tarjeta "aún no ha empezado" en vez del marcador/pestañas en vivo — ver
// `isMatchNotStarted` en volleyStats.ts. Se recalcula solo cuando llega el
// primer stat real (onSnapshot) o al cruzar `nowTick` la fecha del partido.
const notStarted = computed(
    () => baseStats.loaded && isMatchNotStarted(match.value, baseStats.data.length, nowTick.value)
);
const scheduledDateLabel = computed(() => {
    const sec = Number(match.value?.date ?? 0);
    if (!sec) return "";
    return new Intl.DateTimeFormat(locale.value, { dateStyle: "long", timeStyle: "short" }).format(new Date(sec * 1000));
});

const nSets = computed(() => match.value?.n_sets ?? 5);
const usName = computed(() => match.value?.team?.name || t("stats.usFallback"));
// Enlace a la página pública del equipo: la app serializa el equipo completo
// (Team.toJSON incluye `id`), pero se protege por si docs antiguos no lo traen.
const teamId = computed(() => {
    const id = String(match.value?.team?.id ?? "").trim();
    return id && id !== "0" ? id : "";
});
const themName = computed(() => match.value?.opponent || t("stats.themFallback"));
// Escudos (aditivos, `""` cuando no hay): el propio viaja dentro de `team`, el
// del rival lo resuelve la app desde su ficha y lo denormaliza en la raíz del
// doc de partido. Sin escudo, `TeamCrest` no pinta nada (slot vacío) y la
// cabecera queda como estaba.
const usLogo = computed(() => String(match.value?.team?.logo_url ?? ""));
const themLogo = computed(() => String(match.value?.opponent_logo_url ?? ""));
const currentSet = computed(() => match.value?.current_set ?? 1);
// Texto de "Compartir" (mismo que las apps, ver i18n `share`).
const shareTitle = computed(() => `${usName.value} vs ${themName.value}`);
const shareText = computed(() => t("share.matchText", { team: usName.value, rival: themName.value }));

// Set seleccionado: sigue el set en curso durante el directo; en el informe
// arranca en la vista de partido completo (0). Elección manual con las píldoras.
const manualSet = ref<number | null>(null);
const set = computed(() => manualSet.value ?? (matchOver.value ? 0 : currentSet.value));
const pickSet = (n: number) => { manualSet.value = n; };

const setStats = computed(() =>
    set.value === 0 ? baseStats.data : baseStats.data.filter((s) => s.set?.number == set.value)
);
const gameStats = computed(() => setStats.value.filter((s) => !ADMIN_IDS.includes(aid(s))));
const pointEnders = computed(() => gameStats.value.filter((s) => s.to !== 0));
const lastPoint = computed(() => pointEnders.value.at(-1));

// Motor de kills/aces derivados (captura en cancha) sobre el ámbito
// seleccionado (set o partido completo) — se recalcula si cambia `set`.
const derived = computed(() => deriveCredits(gameStats.value));

// Selector global de jugadora del tab "Por jugadora" (PlayerDetailSection):
// vive aquí, no dentro del componente, para sobrevivir al cambio de pestaña
// (las pestañas se montan con `v-if`, ver `activeTab`).
const selectedPlayerId = ref<string>("");

// Ataque según la nota de la recepción previa, para el tab "Rotaciones"
// (recorre el ámbito en orden, reiniciando entre sets y al cerrarse cada
// punto — helper compartido, un solo scope aquí así que no hace falta merge).
const receptionGradeBuckets = computed(() => attackByReceptionGradeForMatch(gameStats.value, derived.value));

// ------------------------------------------------------------------ marcador
const score = computed(() => [lastPoint.value?.score_us ?? 0, lastPoint.value?.score_them ?? 0]);

const scoreboard = computed(() => (match.value?.sets_scoreboard ?? []) as any[]);
const setResult = (n: number): string => {
    const s = scoreboard.value.find((x) => x.number === n);
    return s && (s.score_us > 0 || s.score_them > 0) && n !== currentSet.value
        ? `${s.score_us}-${s.score_them}`
        : "";
};
const setsWon = computed(() => {
    const { us, them } = currentSetsWon(match.value);
    return [us, them];
});

// El mismo enlace vive durante y después del partido: mientras el directo está
// activo se muestra el seguimiento (punto a punto, racha, momentum) y cuando
// deja de estarlo (la app publica live=false al cerrarse el set decisivo o al
// apagar el toggle) la página se convierte en el informe. Fallback para docs
// de versiones antiguas de la app que nunca actualizan `live`: último set
// cerrado con mayoría de sets alcanzada.
const matchOver = computed(() => isMatchFinished(match.value));

// Tab activo por defecto/gating de directo: General si el partido ya estaba
// terminado al abrir la página, Punto a punto si sigue en directo — se
// resuelve en cuanto se conoce el estado real del partido (a la vez que se
// revela el contenido, con `baseStats.loaded`). Además, mientras el partido
// sigue en directo, si el tab activo (preseleccionado por query o resuelto
// aquí) queda oculto por el gating de `visibleTabs`, cae a Punto a punto. Al
// terminar el partido (reactivo, con la página abierta) reaparecen todas las
// pestañas sin forzar un salto del tab activo.
watch(
    () => [baseStats.loaded, matchOver.value] as const,
    ([loaded, isOver]) => {
        if (!loaded) return;
        if (!defaultTabResolved) {
            defaultTabResolved = true;
            if (!isValidTab(requestedTab)) activeTab.value = isOver ? "general" : "pointByPoint";
        }
        if (!isOver && !LIVE_VISIBLE_KEYS.includes(activeTab.value)) activeTab.value = "pointByPoint";
    },
    { immediate: true }
);

// ------------------------------------------------------------------ racha y fases
const streak = computed(() => {
    const pts = pointEnders.value;
    const last = pts.at(-1);
    if (!last) return { count: 0, ours: true };
    let count = 0;
    for (let i = pts.length - 1; i >= 0; i--) {
        if (pts[i].to === last.to) count++;
        else break;
    }
    return { count, ours: last.to === 1 };
});

// Side-out / break por `server` (motor único, METRICS.md §2.1).
const sideOut = computed(() => sideOutStats(pointEnders.value));
const breakPts = computed(() => breakStats(pointEnders.value));
// modSO% (sin errores de saque rival), diferencial (pp) y FBSO (METRICS §2.1).
const modSideOut = computed(() => modifiedSideOut(pointEnders.value));
const sideOutDiff = computed(() => sideOutDifferential(sideOut.value, breakPts.value));
const fbso = computed(() => firstBallSideOut(gameStats.value, derived.value));

// ------------------------------------------------------------------ punto a punto
const timeline = computed(() =>
    [...pointEnders.value].reverse().map((s) => {
        const label = actionLabel(s);
        const who = isRival(s) ? themName.value : s.player?.name ?? "";
        return {
            // `Stat.toJSON()` publica `id`, así que la key es estable aunque la
            // lista crezca por arriba. `order` (único y monótono por stat) cubre
            // un doc antiguo sin `id`; el ÍNDICE no vale: al entrar un punto
            // nuevo arriba se desplazan todos y Vue reciclaría cada fila en la
            // de al lado (animarían todas, y el contenido saltaría).
            key: s.id ?? `o${s.order}`,
            score: `${s.score_us}-${s.score_them}`,
            ours: s.to === 1,
            label: who ? `${label} · ${who}` : label,
            hasClip: !!s.id && clipIds.value.has(s.id),
        };
    })
);

// ------------------------------------------------------------------ vídeo
// Campo aditivo `video` del doc del partido (VIDEO.md §4). Ausente o mal
// formado = sin UI. Las claves de `video.points` son ids de stat terminal, que
// son los mismos `s.id` de los puntos del timeline.
const video = computed<MatchVideo | null>(() => {
    const v = match.value?.video;
    if (!v || !Array.isArray(v.sources) || !v.sources.length || typeof v.points !== "object" || !v.points) return null;
    const sources = v.sources.filter((x: any) => x?.provider === "youtube" && typeof x.id === "string" && x.id);
    // Si alguna fuente se filtrara, los índices `s` dejarían de cuadrar: se descarta todo.
    if (sources.length !== v.sources.length) return null;
    return v as MatchVideo;
});
const clipIds = computed(() => {
    const ids = new Set<string>();
    const v = video.value;
    if (!v) return ids;
    for (const [id, c] of Object.entries(v.points)) {
        if (c && v.sources[c.s] && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start) ids.add(id);
    }
    return ids;
});
// Orden cronológico de los clips visibles (set elegido) para "encadenar".
const clipQueue = computed(() =>
    pointEnders.value.map((s) => s.id as string | undefined).filter((id): id is string => !!id && clipIds.value.has(id))
);
const videoPanel = ref<InstanceType<typeof VideoPanel> | null>(null);
// Una sola instancia del reproductor. En directo se muestra arriba en cualquier
// pestaña visible; en partido terminado, solo junto al Punto a punto (VOD). Si
// el partido termina con la página abierta (`pinned`) no se desmonta a mitad.
const videoPinned = ref(false);
watch(
    () => baseStats.loaded && !!video.value && !matchOver.value,
    (liveWithVideo) => { if (liveWithVideo) videoPinned.value = true; },
    { immediate: true }
);
const showVideo = computed(
    () => !!video.value && baseStats.loaded && !notStarted.value &&
        (!matchOver.value || activeTab.value === "pointByPoint" || videoPinned.value)
);
const playingId = ref<string | null>(null);

// ------------------------------------------------------------------ origen de puntos
// Fórmula compartida con Overlay.vue — ver `pointsOrigin` en volleyStats.ts.
const sourceRows = computed(() => {
    const o = pointsOrigin(pointEnders.value, derived.value);
    return [
        { label: t("stats.originAttack"), us: o.attack.us, them: o.attack.them },
        { label: t("stats.originBlock"), us: o.block.us, them: o.block.them },
        { label: t("stats.originAce"), us: o.ace.us, them: o.ace.them },
        { label: t("stats.originErrors"), us: o.errors.us, them: o.errors.them },
    ];
});

// ------------------------------------------------------------------ jugadoras
const topScorers = computed(() => {
    const credits = derived.value;
    const byPlayer = new Map<string, number>();
    for (const s of pointEnders.value) {
        if (s.to !== 1) continue;
        if (!isRival(s)) {
            const name = s.player?.name ?? "";
            if (name) byPlayer.set(name, (byPlayer.get(name) ?? 0) + 1);
            continue;
        }
        // Punto derivado: se atribuye a quien generó el crédito real (la
        // sacadora del ace o la atacante del kill), nunca al sentinel rival.
        const credit = credits.creditedBy.get(s);
        if (!credit) continue;
        const name = (credits.aces.has(credit) ? credit.server?.name : credit.player?.name) ?? "";
        if (name) byPlayer.set(name, (byPlayer.get(name) ?? 0) + 1);
    }
    const sorted = [...byPlayer.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = sorted[0]?.[1] ?? 1;
    return sorted.map(([name, points]) => ({
        name,
        points,
        barWidth: Math.round((points / max) * 100) + "%",
    }));
});

// ------------------------------------------------------------------ informe: set a set y claves
const setsComparison = computed(() => {
    const rows = [];
    for (let n = 1; n <= nSets.value; n++) {
        const pts = baseStats.data.filter(
            (s) => s.set?.number == n && !ADMIN_IDS.includes(aid(s)) && s.to !== 0
        );
        if (!pts.length) continue;
        const sb = scoreboard.value.find((x) => x.number === n);
        const so = sideOutStats(pts);
        const br = breakStats(pts);
        const unf = unforcedShare(pts);
        rows.push({
            n,
            result: sb ? `${sb.score_us}-${sb.score_them}` : "",
            won: (sb?.score_us ?? 0) > (sb?.score_them ?? 0),
            sideOut: pct(so.won, so.total),
            breakPts: pct(br.won, br.total),
            unforced: unf.total ? `${unf.count} · ${Math.round(unf.share * 100)}%` : "—",
            unforcedColor: unf.total ? unforcedColor(unf.share) : "text-slate-500",
        });
    }
    return rows;
});

// Claves automáticas: las mismas reglas "duraderas" del motor de avisos de la
// app, evaluadas sobre el ámbito seleccionado (set o partido completo).
const insights = computed(() => {
    const out: { icon: string; color: string; text: string }[] = [];
    const game = gameStats.value;
    const points = pointEnders.value;
    if (!points.length) return out;

    // Errores no forzados en lugar del antiguo "regalados": con la captura en
    // cuadrícula, todo punto rival figura como acción propia y el bruto no servía.
    const unf = unforcedShare(points);
    if (unf.total >= 8 && unf.share >= 0.35) {
        out.push({ icon: "bi-gift-fill", color: "text-red-400", text: t("stats.insights.unforced", { n: unf.count, total: unf.total }) });
    }

    const k3 = longRallies(points);
    const k3lost = k3.total - k3.won;
    if (k3.total >= 8 && k3lost / k3.total >= 0.7) {
        out.push({ icon: "bi-stopwatch", color: "text-orange-400", text: t("stats.insights.longRallies", { lost: k3lost, total: k3.total }) });
    }

    // Saque (D1): por `server`, con la falta de pie (32) y sin K1.
    // D8 (METRICS §2.8): el error de saque solo es "malo" si el EVS lo culpa;
    // un saque arriesgado con EVS >= 0,10 compensa su tasa de error.
    const serve = serveLine(game, derived.value);
    const evs = serveEVS(points, derived.value);
    if (serve.total >= 8 && serve.errors >= 3 && serve.errors / serve.total >= 0.25 && evs && evs.evs < 0.1) {
        out.push({ icon: "bi-bullseye", color: "text-yellow-400", text: t("stats.insights.serveErrors", { errors: serve.errors, total: serve.total }) });
    }

    const dist = attackDistribution(game);
    const attackTotal = dist.reduce((a, x) => a + x.count, 0);
    if (attackTotal >= 12) {
        const top = dist[0];
        if (dist.length > 1 && top && top.count / attackTotal >= 0.5) {
            out.push({ icon: "bi-diagram-3-fill", color: "text-orange-400", text: t("stats.insights.attackConcentration", { player: top.name, pct: Math.round((top.count / attackTotal) * 100) }) });
        }
    }

    const blockouts = rivalBlockouts(game);
    if (blockouts >= 3) {
        out.push({ icon: "bi-hand-index-thumb-fill", color: "text-red-400", text: t("stats.insights.blockouts", { n: blockouts }) });
    }

    const corridors = rivalCorridors(game);
    const rivalDirTotal = corridors.reduce((a, c) => a + c.count, 0);
    if (rivalDirTotal >= 6) {
        const top = corridors[0];
        if (top && top.count >= 4 && top.count / rivalDirTotal >= 0.5) {
            out.push({ icon: "bi-eye-fill", color: "text-purple-400", text: t("stats.insights.corridor", { pct: Math.round((top.count / rivalDirTotal) * 100), corridor: top.key }) });
        }
    }

    return out;
});

// ------------------------------------------------------------------ charts
const momentum = computed(() => {
    const pts = pointEnders.value;
    return {
        series: [{ data: pts.map((s) => s.score_us - s.score_them) }],
        chartOptions: <ApexOptions>{
            // Una barra POR PUNTO (150-200 al final de un partido) y el
            // `onSnapshot` reescribiendo la serie en cada punto: sin animación.
            chart: { type: "bar", toolbar: { show: false }, sparkline: { enabled: false }, animations: CHART_ANIMATIONS_OFF },
            grid: { show: false, padding: { left: 0, right: 0 } },
            plotOptions: {
                bar: {
                    borderRadius: 2,
                    columnWidth: "80%",
                    colors: {
                        ranges: [
                            { from: 0, to: Infinity, color: "#6E93FF" },
                            { from: -Infinity, to: -0.5, color: "#F87171" },
                        ],
                    },
                },
            },
            dataLabels: { enabled: false },
            xaxis: {
                labels: { show: false },
                axisBorder: { show: false },
                axisTicks: { show: false },
                categories: pts.map((s) => `${s.score_us}-${s.score_them}`),
            },
            yaxis: { show: false },
            tooltip: {
                theme: "dark",
                x: { show: true },
                y: { title: { formatter: () => t("stats.momentumTooltip") } },
            },
        },
    };
});

// Errores propios (bloque "General"): `ownErrors().bySkill` del motor (D4) —
// todas las filas propias con `to == 2` (faltas, roja y bloqueados incluidos)
// repartidas por fundamento con los cajones "falta" y "otros"; la suma de las
// barras es el total de errores del acta.
const errors = computed(() => {
    const entries = ownErrors(gameStats.value).bySkill;
    return {
        series: [{ name: t("stats.errorsSeries"), data: entries.map((e) => e.count) }],
        chartOptions: <ApexOptions>{
            // Visible durante el directo (pestaña General): se recalcula con
            // cada punto, así que se pinta sin animación.
            chart: { type: "bar", toolbar: { show: false }, animations: CHART_ANIMATIONS_OFF },
            fill: { colors: ["#6E93FF"] },
            grid: { show: false, padding: { left: 0, right: 0 } },
            plotOptions: { bar: { borderRadius: 6, columnWidth: 30, borderRadiusApplication: "end" } },
            dataLabels: { enabled: false },
            xaxis: {
                categories: entries.map((e) => errorSkillLabel(e.skill)),
                labels: { style: { colors: "#94a3b8" } },
                axisBorder: { show: false },
                axisTicks: { show: false },
            },
            yaxis: { show: false },
            tooltip: { theme: "dark" },
        },
    };
});
</script>
