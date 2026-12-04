/**
 * Firebase Konfiguratsiyasi (Live Online Database & Auth uchun)
 *
 * Hozirda ilova to'liq avtonom rejimda (LocalStorage + BroadcastChannel real-time sync)
 * darhol ishlaydi — hech qanday API kalit kiritmasdan barcha funksiyalar ochiq.
 *
 * Jonli bulutli Firebase Firestore va Authentication ulash uchun:
 * 1. Firebase Console (https://console.firebase.google.com) da yangi loyiha yarating.
 * 2. Firestore Database va Authentication (Google Sign-In / Email) ni yoqing.
 * 3. Quyidagi kalitlarni o'z loyihangiz ma'lumotlari bilan almashtiring
 *    (yoki .env faylida VITE_FIREBASE_* o'zgaruvchilarini sozlang).
 */

export interface FirebaseAppConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const FIREBASE_CONFIG: FirebaseAppConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
}
