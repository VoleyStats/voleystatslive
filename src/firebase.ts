import { initializeApp } from "firebase/app";
import {
    getFirestore,
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
} from "firebase/firestore";
import { FIREBASE_CONFIG } from "./firebaseConfig";

// Este módulo solo lo importan las páginas lazy que leen Firestore, de modo
// que Firebase queda fuera del chunk inicial. Los composables de vuefire
// (useDocument, etc.) encuentran la app por defecto vía getApp(), así que no
// hace falta instalar el plugin VueFire en main.ts.
// El overlay de OBS/PRISM NO usa este módulo: tiene su propia instancia con
// caché en memoria (`overlayFirestore.ts`).
export const firebaseApp = initializeApp(FIREBASE_CONFIG)

// Caché local persistente (IndexedDB) con soporte multi-pestaña: toda lectura
// (getDoc/getDocs/onSnapshot, incluida la página de partido en directo) sirve
// primero desde disco y solo sincroniza los deltas contra Firestore, así que
// una recarga -incluso de una temporada entera- es casi instantánea y el
// realtime de los partidos en directo no se ve afectado (Firestore sigue
// escuchando el backend, solo cambia de dónde lee al arrancar). Si el
// navegador no soporta IndexedDB (Safari privado, cuota agotada, contexto sin
// almacenamiento...) `initializeFirestore` lanza síncronamente -aquí se
// captura y se cae a `getFirestore` (caché en memoria, comportamiento previo)
// en vez de romper el arranque de la app.
function initDb() {
    try {
        return initializeFirestore(firebaseApp, {
            localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
        });
    } catch {
        return getFirestore(firebaseApp);
    }
}

export const db = initDb()
