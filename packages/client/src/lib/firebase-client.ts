import { initializeApp, getApps, FirebaseApp, getApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  Auth,
  signInWithEmailAndPassword,
  signOut,
  GoogleAuthProvider,
  onIdTokenChanged,
  User,
  UserCredential,
} from 'firebase/auth';

function getFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  };
}

/** Hosts admitidos para el emulador de Auth: nunca un dominio público. */
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * URL del emulador de Auth a partir de `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST`
 * (`host:puerto`, como el SDK de Admin), o `null` si no se debe usar.
 *
 * Solo acepta hosts locales: si la variable llegara por error a una compilación de producción con
 * otro valor, el login sigue yendo a Firebase Auth real en vez de a una dirección arbitraria.
 */
export function urlEmuladorAuth(valor: string | undefined): string | null {
  const limpio = valor?.trim().replace(/^https?:\/\//, '') ?? '';
  if (!limpio) return null;
  const host = limpio.startsWith('[')
    ? limpio.slice(0, limpio.indexOf(']') + 1)
    : limpio.split(':')[0];
  return host && HOSTS_LOCALES.has(host) ? `http://${limpio}` : null;
}

let _firebaseApp: FirebaseApp | null = null;
let _firebaseAuth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (typeof window === 'undefined') {
    throw new Error('Firebase not available during SSR. Use in client components only.');
  }
  if (!_firebaseApp) {
    _firebaseApp = getApps().length === 0 ? initializeApp(getFirebaseConfig()) : getApp();
  }
  return _firebaseApp;
}

export function getFirebaseAuth(): Auth {
  if (typeof window === 'undefined') {
    throw new Error('Firebase Auth not available during SSR. Use in client components only.');
  }
  if (!_firebaseAuth) {
    _firebaseAuth = getAuth(getFirebaseApp());
    // En local, el login del panel va al emulador de Auth (docs/EMULATORS.md); el backend del
    // emulador de Functions solo acepta tokens de ese emulador. La variable se escribe literal para
    // que Next la inyecte al compilar.
    const emulador = urlEmuladorAuth(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST);
    if (emulador) connectAuthEmulator(_firebaseAuth, emulador, { disableWarnings: true });
  }
  return _firebaseAuth;
}

export { signInWithEmailAndPassword, signOut, GoogleAuthProvider, onIdTokenChanged };
export type { User, UserCredential };
