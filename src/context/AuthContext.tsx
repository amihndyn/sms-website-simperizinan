import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  createUserWithEmailAndPassword,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, testConnection, getFriendlyErrorMessage } from '../lib/firebase';
import type { RoleGrant, UserProfile, UserRole } from '../lib/types';

const BOOTSTRAPPED_ADMIN_EMAIL = 'amihndyn@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  role: UserRole | null;
  authReady: boolean;
  isVerified: boolean;
  accessError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  registerFirstAdmin: (displayName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshSession: () => Promise<void>;
  changePassword: (newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);

  const hydrateUserProfile = useCallback(async (user: User | null) => {
    setAccessError(null);
    if (!user) {
      setProfile(null);
      setRole(null);
      return;
    }

    try {
      // Ensure JWT email_verified claim is fresh for Firestore Rules checks
      if (user.emailVerified) {
        const tokenRes = await user.getIdTokenResult();
        if (!tokenRes.claims.email_verified) {
          await user.getIdToken(true);
        }
      }

      const [userSnap, roleSnap] = await Promise.all([
        getDoc(doc(db, 'users', user.uid)),
        getDoc(doc(db, 'roles', user.uid)),
      ]);

      const isBootstrapAdmin =
        user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified;

      let resolvedRole: UserRole | null = null;
      let isActive = true;

      if (roleSnap.exists()) {
        const rg = roleSnap.data() as RoleGrant;
        resolvedRole = rg.role;
        isActive = rg.isActive;
      } else if (isBootstrapAdmin) {
        resolvedRole = 'super_admin';
        isActive = true;
      }

      if (!isActive) {
        setAccessError('Akun Anda telah dinonaktifkan oleh administrator. Silakan hubungi pengelola pesantren.');
        await firebaseSignOut(auth);
        setProfile(null);
        setRole(null);
        return;
      }

      if (userSnap.exists()) {
        const p = userSnap.data() as UserProfile;
        setProfile({ ...p, role: resolvedRole || p.role });
        setRole(resolvedRole || p.role);
      } else if (isBootstrapAdmin) {
        // Initialize Super Admin profile document automatically once verified
        const nextProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName || 'Super Admin SIPESAN',
          email: user.email || BOOTSTRAPPED_ADMIN_EMAIL,
          role: 'super_admin',
          isActive: true,
          mustChangePassword: false,
        };
        await setDoc(doc(db, 'users', user.uid), {
          ...nextProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'roles', user.uid), {
          uid: user.uid,
          role: 'super_admin',
          isActive: true,
          updatedAt: serverTimestamp(),
        });
        setProfile(nextProfile);
        setRole('super_admin');
      } else if (!user.emailVerified) {
        // Wait for verification before reading restricted collections
        setProfile({
          uid: user.uid,
          displayName: user.displayName || user.email?.split('@')[0] || 'Pengguna',
          email: user.email || '',
          role: 'santri',
          isActive: true,
        });
        setRole(null);
      } else {
        setAccessError('Profil akun Anda belum ditetapkan oleh Super Admin. Hubungi administrator untuk penetapan role.');
        setProfile(null);
        setRole(null);
      }
    } catch (err) {
      setAccessError(getFriendlyErrorMessage(err));
      setProfile(null);
      setRole(null);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      await hydrateUserProfile(user);
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateUserProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    setAccessError(null);
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerFirstAdmin = useCallback(async (displayName: string, email: string, password: string) => {
    setAccessError(null);
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    await sendEmailVerification(cred.user);
    void displayName;
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setRole(null);
    setAccessError(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    await hydrateUserProfile(auth.currentUser);
  }, [hydrateUserProfile]);

  const changePassword = useCallback(async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Tidak ada sesi aktif.');
    await updatePassword(auth.currentUser, newPassword);
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      mustChangePassword: false,
      updatedAt: serverTimestamp(),
    });
    setProfile((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        role,
        authReady,
        isVerified: Boolean(firebaseUser?.emailVerified),
        accessError,
        signIn,
        registerFirstAdmin,
        signOut,
        resetPassword,
        resendVerification,
        refreshSession,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
