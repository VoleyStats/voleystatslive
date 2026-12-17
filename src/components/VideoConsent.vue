<template>
    <div
        class="w-full aspect-video rounded-xl bg-white/[0.04] border border-white/10 flex flex-col items-center justify-center gap-3 p-4 text-center"
        role="group"
        :aria-label="$t('consent.video.title')"
    >
        <i class="bi bi-play-circle text-4xl text-slate-300" aria-hidden="true"></i>
        <p class="max-w-sm text-xs sm:text-sm leading-relaxed text-slate-300">
            {{ $t('consent.video.notice') }}
            <RouterLink :to="localeTo('/privacy') + '#cookies'" class="underline hover:text-white">{{ $t('consent.more') }}</RouterLink>
        </p>
        <button type="button" class="btn-primary !px-5 !py-2.5 text-sm pressable" @click="accept">
            {{ $t('consent.video.allow') }}
        </button>
    </div>
</template>

<script setup lang="ts">
// Placeholder previo a cualquier recurso de YouTube (sin `media` consentido).
import { useLocalePath } from "../composables/useLocalePath";
import { useConsent } from "../composables/useConsent";

const emit = defineEmits<{ (e: "accepted"): void }>();
const { localeTo } = useLocalePath();
const { allowMedia } = useConsent();

const accept = () => {
    allowMedia();
    emit("accepted");
};
</script>
