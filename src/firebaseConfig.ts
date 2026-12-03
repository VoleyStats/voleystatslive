// Config del proyecto Firebase compartido con las apps (claves `VITE_*`, ver
// `.env.example`). Módulo SIN efectos: importarlo no inicializa nada, así que
// lo pueden usar tanto la app por defecto (`firebase.ts`) como instancias con
// nombre propio (`overlayFirestore.ts`) sin arrastrarse la una a la otra.
export const FIREBASE_CONFIG = {
    apiKey: import.meta.env.VITE_API_KEY,
    authDomain: import.meta.env.VITE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_APP_ID,
    measurementId: import.meta.env.VITE_MEASUREMENT_ID,
}
