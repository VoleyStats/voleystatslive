// Origen de datos de la página de stats de UN partido (`/stats/:id`): el doc
// `live_matches/{id}` (`match`) y su subcolección `stats` (`baseStats`). Es la
// única costura entre `GeneralStats.vue` y Firestore.
//
// Modo demo (`/stats/demo?demo=live` o `/stats/DEMO`): las mismas dos refs pero alimentadas por
// un mock en memoria (`src/demo/liveDemo.ts`) — cero lecturas ni listeners.
import { onUnmounted, reactive, watch, type Ref } from "vue";
import { useRoute } from "vue-router";
import { useDocument } from "vuefire";
import { collection, doc, getDocs, getDocsFromCache, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";
import { isMatchCacheable, sortChronological } from "../utils/volleyStats";
import { useDemoSource } from "../demo/liveDemo";

export interface LiveMatchData {
    match: Ref<any>;
    baseStats: { data: any[]; loaded: boolean };
}

export function useLiveMatchData(id: string): LiveMatchData {
    const route = useRoute();
    // `/stats/DEMO` es la URL del QR que enseña la app en modo grabación
    // (`-grabacion.directoSimulado`): quien lo escanee desde un vídeo ve la demo.
    // Ningún código real es "DEMO" (son IDs de Firestore de 20 caracteres).
    if ((id === "demo" && route.query.demo === "live") || id === "DEMO") return useDemoSource();

    const match = useDocument(doc(db, "live_matches", id));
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
            const statsQuery = query(collection(db, "live_matches", id, "stats"), orderBy("order"));
            const isLiveActive = m?.live === true && !isMatchCacheable(m);
            if (isLiveActive) {
                statsUnsub = onSnapshot(statsQuery, (q) => {
                    baseStats.data = sortChronological(q.docs.map((d) => d.data()));
                    baseStats.loaded = true;
                });
                return;
            }
            (async () => {
                try {
                    const cacheSnap = await getDocsFromCache(statsQuery);
                    if (!cacheSnap.empty) {
                        baseStats.data = sortChronological(cacheSnap.docs.map((d) => d.data()));
                        baseStats.loaded = true;
                        return;
                    }
                } catch {
                    // Sin caché local (IndexedDB) para esta consulta todavía: cae a servidor.
                }
                const serverSnap = await getDocs(statsQuery);
                baseStats.data = sortChronological(serverSnap.docs.map((d) => d.data()));
                baseStats.loaded = true;
            })();
        },
        { immediate: true }
    );

    onUnmounted(() => statsUnsub?.());

    return { match, baseStats };
}
