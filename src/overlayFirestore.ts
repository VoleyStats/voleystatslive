import { getApps, initializeApp } from "firebase/app"
import { getFirestore, initializeFirestore, memoryLocalCache, type Firestore } from "firebase/firestore"
import { FIREBASE_CONFIG } from "./firebaseConfig"

// Instancia de Firestore PROPIA del marcador `/overlay/:code`, con caché solo
// en memoria (2026-12, "overlay ligero").
//
// Por qué no reutiliza `db` de `firebase.ts`: aquella usa
// `persistentLocalCache` + `persistentMultipleTabManager` (IndexedDB), que es
// lo correcto para el visor de stats pero no para un overlay que vive dentro
// del widget web de PRISM en un MÓVIL que a la vez codifica y sube vídeo.
// Allí cada estadística recibida se escribía también a disco y el gestor
// multipestaña negociaba "leases" en IndexedDB; si el WebView se recargaba,
// arrancaba otra vez esa maquinaria. Con caché en memoria no hay disco ni
// leases: el overlay solo mantiene lo que pinta, y el marcador se sostiene en
// pantalla por sí mismo (`Overlay.vue` conserva el último partido bueno).
//
// App con nombre propio ("overlay") para no chocar con la app por defecto,
// que ya fija su propia caché: Firestore solo admite un `initializeFirestore`
// por app. Tampoco se usa vuefire aquí: su import arrastraba el chunk de
// `firebase/auth`, que el overlay no necesita.
const APP_NAME = "overlay"

let instance: Firestore | null = null

export function overlayDb(): Firestore {
    if (instance) return instance
    const app = getApps().find((a) => a.name === APP_NAME) ?? initializeApp(FIREBASE_CONFIG, APP_NAME)
    try {
        instance = initializeFirestore(app, { localCache: memoryLocalCache() })
    } catch {
        // Ya inicializada (HMR en dev): reutiliza la existente.
        instance = getFirestore(app)
    }
    return instance
}
