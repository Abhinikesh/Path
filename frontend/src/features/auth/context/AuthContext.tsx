import * as React from 'react';
import { fetchMyProfile } from '@/lib/api/client';
import {
  defaultAuthService,
  type AuthService,
  type AuthSession,
  type AuthUser,
} from '../services/authService';

export interface AuthContextValue {
  authService: AuthService;
  session: AuthSession | null;
  user: AuthUser | null;
  isConfigured: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  isPasswordRecovery: boolean;
  sessionExpired: boolean;
  clearSessionExpired: () => void;
  signOut: () => Promise<void>;
}

export const AuthContext = React.createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  authService?: AuthService;
  /** Optional hook to disable automatic backend profile sync in isolated unit tests. */
  syncProfileOnAuth?: boolean;
  children: React.ReactNode;
}

function isSessionExpired(session: AuthSession | null): boolean {
  if (!session?.expiresAt) {
    return false;
  }
  return session.expiresAt * 1000 <= Date.now();
}

export function AuthProvider({
  authService = defaultAuthService,
  syncProfileOnAuth = true,
  children,
}: AuthProviderProps) {
  const [session, setSession] = React.useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(authService.isConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = React.useState(false);
  const [sessionExpired, setSessionExpired] = React.useState(false);
  const syncedUserRef = React.useRef<string | null>(null);

  const syncProfile = React.useCallback(
    (nextSession: AuthSession | null) => {
      if (!syncProfileOnAuth || !nextSession) {
        return;
      }
      if (syncedUserRef.current === nextSession.user.id) {
        return;
      }
      syncedUserRef.current = nextSession.user.id;
      // Best-effort profile initialization on backend; never fakes auth or blocks UI if API is down.
      void fetchMyProfile(nextSession.accessToken).catch(() => {
        syncedUserRef.current = null;
      });
    },
    [syncProfileOnAuth],
  );

  React.useEffect(() => {
    let active = true;

    if (!authService.isConfigured) {
      return;
    }

    const restoreSession = async () => {
      try {
        const restored = await authService.getSession();
        if (!active) {
          return;
        }
        if (restored && isSessionExpired(restored)) {
          setSession(null);
          setSessionExpired(true);
          void authService.signOut();
        } else {
          setSession(restored);
          syncProfile(restored);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void restoreSession();

    const unsubscribe = authService.onAuthStateChange((event, nextSession) => {
      if (!active) {
        return;
      }
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      if (event === 'SIGNED_OUT') {
        syncedUserRef.current = null;
        setIsPasswordRecovery(false);
        setSession(null);
        return;
      }
      if (nextSession && isSessionExpired(nextSession)) {
        syncedUserRef.current = null;
        setSession(null);
        setSessionExpired(true);
        return;
      }
      setSessionExpired(false);
      setSession(nextSession);
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        syncProfile(nextSession);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [authService, syncProfile]);

  const signOut = React.useCallback(async () => {
    syncedUserRef.current = null;
    setIsPasswordRecovery(false);
    setSessionExpired(false);
    await authService.signOut();
    setSession(null);
  }, [authService]);

  const clearSessionExpired = React.useCallback(() => {
    setSessionExpired(false);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      authService,
      session,
      user: session?.user ?? null,
      isConfigured: authService.isConfigured,
      isLoading: authService.isConfigured && isLoading,
      isAuthenticated: Boolean(session?.user),
      isPasswordRecovery,
      sessionExpired,
      clearSessionExpired,
      signOut,
    }),
    [
      authService,
      session,
      isLoading,
      isPasswordRecovery,
      sessionExpired,
      clearSessionExpired,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an <AuthProvider>.');
  }
  return ctx;
}
