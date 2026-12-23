import { initializeApp, getApps, getApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signOut, sendEmailVerification } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

// Singleton Firebase Client App Initialization
const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// CRITICAL: Explicitly pass firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyErrorMessage(error: unknown): string {
  if (!error) return 'Terjadi kesalahan yang tidak diketahui.';
  const raw = error instanceof Error ? error.message : String(error);

  // Try parsing FirestoreErrorInfo JSON
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed.error) {
      if (parsed.error.includes('permission-denied') || parsed.error.includes('Missing or insufficient permissions')) {
        return parsed.path
          ? `Akses ditolak pada "${parsed.path}": periksa kewenangan, verifikasi email, atau kelengkapan data.`
          : 'Akses ditolak: Anda tidak memiliki kewenangan atau email belum terverifikasi.';
      }
      if (parsed.error.includes('Quota exceeded')) {
        return 'Kuota harian database sementara terlampaui. Silakan coba kembali besok setelah reset.';
      }
      return parsed.error;
    }
  } catch {
    // plain message
  }

  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Email atau password tidak sesuai.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Alamat email ini sudah terdaftar pada sistem.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password terlalu lemah. Gunakan minimal 6–8 karakter kombinasi huruf dan angka.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Autentikasi Email/Password belum diaktifkan di Firebase Console.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Akses ditolak oleh aturan keamanan database.';
  }
  if (raw.includes('Quota exceeded')) {
    return 'Kuota harian database sementara terlampaui.';
  }
  return raw;
}

/**
 * Startup connectivity check against Firestore.
 */
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Koneksi Firestore offline. Periksa konfigurasi Firebase.');
      return false;
    }
    // Permission denied on default-deny test/connection confirms live server reachability
    return true;
  }
}

/**
 * Creates a Firebase Auth user with Email & Password using an isolated secondary app instance
 * so the currently signed-in Super Admin is NEVER logged out.
 */
export async function createSecondaryAuthUser(email: string, password: string): Promise<{ uid: string; email: string }> {
  const secondaryName = `sipesan-creator-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email.trim(), password);
    try {
      await sendEmailVerification(credential.user);
    } catch {
      // Ignore verification email rate-limit during bulk provisioning
    }
    const uid = credential.user.uid;
    await signOut(secondaryAuth);
    return { uid, email: credential.user.email || email.trim() };
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}
