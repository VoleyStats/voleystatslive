<template>
    <span class="relative inline-flex">
        <button
            type="button"
            class="btn-ghost pressable !px-3.5 !py-2 text-xs"
            :aria-label="$t('share.aria')"
            @click="share"
        >
            <i class="bi" :class="copied ? 'bi-check-lg text-volt-400' : 'bi-share'" aria-hidden="true"></i>
            {{ copied ? $t('share.copied') : $t('share.button') }}
        </button>
        <!-- Aviso accesible del "Enlace copiado" (lectores de pantalla). -->
        <span class="sr-only" role="status" aria-live="polite">{{ copied ? $t('share.copied') : '' }}</span>
    </span>
</template>

<script setup lang="ts">
// Compartir una página: Web Share API si existe; si no, copia el enlace.
// La URL es la canónica pública (`VITE_SITE_ORIGIN`, igual que useSeo.ts), no
// `location.href`, para que el enlace compartido sea el mismo en cualquier host.
import { onBeforeUnmount, ref } from "vue";
import { SITE_ORIGIN } from "../composables/useSeo";

const props = defineProps<{
    /** Ruta pública canónica, p. ej. `/stats/abc`. */
    path: string;
    title: string;
    text: string;
}>();

const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;

const flash = () => {
    copied.value = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { copied.value = false; }, 2200);
};

const copy = async (url: string) => {
    try {
        await navigator.clipboard.writeText(url);
    } catch {
        // Contexto sin Clipboard API: vía de emergencia con un textarea.
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } finally { ta.remove(); }
    }
    flash();
};

const share = async () => {
    const url = `${SITE_ORIGIN.replace(/\/$/, "")}${props.path}`;
    if (typeof navigator.share === "function") {
        try {
            await navigator.share({ title: props.title, text: props.text, url });
        } catch (e) {
            // Cancelar el diálogo no es un error; cualquier otro fallo → copiar.
            if ((e as DOMException)?.name !== "AbortError") await copy(url);
        }
        return;
    }
    await copy(url);
};

onBeforeUnmount(() => { if (timer) clearTimeout(timer); });
</script>
