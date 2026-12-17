<script setup lang="ts">
/**
 * Botones de descarga de la app. Existe para que los enlaces de tienda vivan
 * en UN sitio: estaban escritos a mano en Home y en TeamCode, así que publicar
 * en una tienda nueva obligaba a buscarlos por el proyecto.
 *
 * La ficha de Google Play sale de `src/data/family.json` (la app ya está
 * publicada): fuente única con /familia, el footer y el prerender, sin
 * depender de variables de entorno por despliegue.
 */
import family from "../data/family.json";

withDefaults(
    defineProps<{
        /** `primary` para el CTA principal, `ghost` para el secundario. */
        variant?: "primary" | "ghost";
        size?: "base" | "sm";
    }>(),
    { variant: "primary", size: "base" },
);

const APP_STORE_URL = "https://apps.apple.com/us/app/voley-stats/id6737778450";
const PLAY_URL = family.apps.find((a) => a.id === "stats")!.play;
</script>

<template>
    <a
        :href="APP_STORE_URL"
        target="_blank"
        rel="noopener"
        :class="[variant === 'primary' ? 'btn-primary' : 'btn-ghost', size === 'sm' ? 'text-sm' : 'text-base']"
    >
        <i class="bi bi-apple text-lg"></i>
        {{ $t("common.appStore") }}
    </a>
    <a
        :href="PLAY_URL"
        target="_blank"
        rel="noopener"
        :class="[variant === 'primary' ? 'btn-primary' : 'btn-ghost', size === 'sm' ? 'text-sm' : 'text-base']"
    >
        <i class="bi bi-google-play text-lg"></i>
        {{ $t("common.googlePlay") }}
    </a>
</template>
