<template>
    <Transition name="cmp">
        <div
            v-if="visible"
            ref="root"
            role="dialog"
            aria-modal="false"
            :aria-labelledby="titleId"
            tabindex="-1"
            class="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-4 outline-none"
            @keydown.esc.stop="onEscape"
        >
            <div class="card mx-auto w-full max-w-3xl p-4 sm:p-5 shadow-2xl bg-ink-900/95 backdrop-blur-xl">
                <h2 :id="titleId" class="text-sm font-semibold text-white">
                    {{ showSettings ? $t('consent.panelTitle') : $t('consent.bannerTitle') }}
                </h2>

                <!-- Resumen -->
                <template v-if="!showSettings">
                    <p class="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-300">
                        {{ $t('consent.bannerText') }}
                        <RouterLink :to="localeTo('/privacy') + '#cookies'" class="underline hover:text-white">{{ $t('consent.more') }}</RouterLink>
                    </p>
                    <!-- Aceptar y rechazar: mismo botón, misma jerarquía visual. -->
                    <div class="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                        <button type="button" class="btn-ghost text-sm px-4 py-2 pressable" @click="openPanel">{{ $t('consent.configure') }}</button>
                        <button type="button" class="btn-ghost text-sm px-4 py-2 pressable !border-white/30 !text-white" @click="rejectAll">{{ $t('consent.rejectAll') }}</button>
                        <button type="button" class="btn-ghost text-sm px-4 py-2 pressable !border-white/30 !text-white" @click="acceptAll">{{ $t('consent.acceptAll') }}</button>
                    </div>
                </template>

                <!-- Configuración por categorías -->
                <template v-else>
                    <p class="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-300">{{ $t('consent.panelIntro') }}</p>
                    <ul class="mt-3 space-y-2.5">
                        <li class="flex items-start justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                            <div>
                                <p class="text-sm font-semibold text-white">{{ $t('consent.cat.necessary.name') }}</p>
                                <p class="mt-0.5 text-xs text-slate-400">{{ $t('consent.cat.necessary.desc') }}</p>
                            </div>
                            <span class="shrink-0 text-xs font-semibold text-volt-400">{{ $t('consent.alwaysOn') }}</span>
                        </li>
                        <li
                            v-for="cat in categories"
                            :key="cat.id"
                            class="flex items-start justify-between gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-3"
                        >
                            <label :for="`cmp-${cat.id}`" class="cursor-pointer">
                                <span class="block text-sm font-semibold text-white">{{ $t(`consent.cat.${cat.id}.name`) }}</span>
                                <span class="mt-0.5 block text-xs text-slate-400">{{ $t(`consent.cat.${cat.id}.desc`) }}</span>
                            </label>
                            <input
                                :id="`cmp-${cat.id}`"
                                v-model="draft[cat.id]"
                                type="checkbox"
                                role="switch"
                                class="cmp-switch shrink-0"
                            />
                        </li>
                    </ul>
                    <div class="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
                        <button v-if="!decided" type="button" class="btn-ghost text-sm px-4 py-2 pressable" @click="showSettings = false">{{ $t('consent.back') }}</button>
                        <button v-else type="button" class="btn-ghost text-sm px-4 py-2 pressable" @click="closeSettings">{{ $t('consent.close') }}</button>
                        <button type="button" class="btn-primary text-sm !px-5 !py-2 pressable" @click="saveDraft">{{ $t('consent.save') }}</button>
                    </div>
                </template>
            </div>
        </div>
    </Transition>
</template>

<script setup lang="ts">
// Banner de cookies no bloqueante (guía AEPD 2023): "Aceptar todo" y "Rechazar
// todo" con la misma prominencia; Escape NO acepta. Se reabre desde el footer
// y desde /privacy con `openSettings()`.
import { computed, nextTick, reactive, ref, watch } from "vue";
import { useLocalePath } from "../composables/useLocalePath";
import { useConsent } from "../composables/useConsent";
import { CONSENT_CATEGORIES } from "../data/consent";

const { localeTo } = useLocalePath();
const { state, decided, settingsOpen, save, acceptAll, rejectAll, closeSettings } = useConsent();

const titleId = "cmp-title";
const root = ref<HTMLElement | null>(null);
const showSettings = ref(false);
const draft = reactive({ media: false, analytics: false });
const categories = CONSENT_CATEGORIES.filter((c) => c.enabled);
let returnFocus: HTMLElement | null = null;

const visible = computed(() => !decided.value || settingsOpen.value);

const openPanel = () => {
    draft.media = !!state.value?.media;
    draft.analytics = !!state.value?.analytics;
    showSettings.value = true;
};
const saveDraft = () => save({ media: draft.media, analytics: draft.analytics });

// Escape cierra el panel (o lo reabierto) sin tocar la decisión.
const onEscape = () => {
    if (showSettings.value && !decided.value) showSettings.value = false;
    else if (decided.value) closeSettings();
};

// Reabrir desde el footer / privacidad: directo al panel y con el foco dentro.
watch(settingsOpen, async (open) => {
    if (open) {
        returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        openPanel();
        await nextTick();
        root.value?.focus();
    } else {
        showSettings.value = false;
        returnFocus?.focus?.();
        returnFocus = null;
    }
});
watch(showSettings, async () => {
    await nextTick();
    if (settingsOpen.value || showSettings.value) root.value?.focus();
});
</script>

<style scoped>
.cmp-enter-active { transition: opacity 200ms var(--ease-out), transform 200ms var(--ease-out); }
.cmp-leave-active { transition: opacity 120ms var(--ease-out); }
.cmp-enter-from { opacity: 0; transform: translateY(12px); }
.cmp-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
    .cmp-enter-active, .cmp-leave-active { transition: opacity 120ms linear; }
    .cmp-enter-from { transform: none; }
}
.cmp-switch {
    appearance: none;
    position: relative;
    width: 2.5rem;
    height: 1.5rem;
    border-radius: 9999px;
    background: rgb(255 255 255 / 0.15);
    cursor: pointer;
    transition: background-color 160ms ease;
}
.cmp-switch::after {
    content: "";
    position: absolute;
    top: 0.1875rem;
    left: 0.1875rem;
    width: 1.125rem;
    height: 1.125rem;
    border-radius: 9999px;
    background: #fff;
    transition: transform 160ms var(--ease-out);
}
.cmp-switch:checked { background: #7ac943; }
.cmp-switch:checked::after { transform: translateX(1rem); }
.cmp-switch:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) {
    .cmp-switch, .cmp-switch::after { transition: none; }
}
</style>
