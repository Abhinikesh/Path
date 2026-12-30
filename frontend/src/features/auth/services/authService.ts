import type { AuthChangeEvent, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase';

export interface SignInCredentials {
  email: string;
  password: string;
}

export interface SignUpCredentials {
  fullName: string;
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface AuthSession {
  accessToken: string;
  expiresAt: number | null;
  user: AuthUser;
}

export type AuthFailureCode =
  | 'not_configured'
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'oauth_error'
  | 'rate_limited'
  | 'network_error'
  | 'unknown';

export type AuthResult =
  | {
      ok: true;
      message: string;
      session?: AuthSession | null;
      requiresEmailVerification?: boolean;
      redirecting?: boolean;
    }
  | {
      ok: false;
      code: AuthFailureCode;
      message: string;
    };

export interface AuthService {
  readonly isConfigured: boolean;
  signInWithGoogle(redirectTo?: string): Promise<AuthResult>;
  signInWithEmail(credentials: SignInCredentials): Promise<AuthResult>;
  signUpWithEmail(credentials: SignUpCredentials): Promise<AuthResult>;
  signOut(): Promise<AuthResult>;
  requestPasswordReset(email: string): Promise<AuthResult>;
  updatePassword(newPassword: string): Promise<AuthResult>;
  getSession(): Promise<AuthSession | null>;
  getCurrentUser(): Promise<AuthUser | null>;
  exchangeCodeForSession(code: string): Promise<AuthResult>;
  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: AuthSession | null) => void,
  ): () => void;
}

const NOT_CONFIGURED_MESSAGE =
  'Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect Supabase Auth.';

function originUrl(path: string): string {
  if (typeof window === 'undefined') {
    return path;
  }
  return `${window.location.origin}${path}`;
}

function mapSupabaseUser(user: User): AuthUser {
  const meta = user.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta?.name === 'string' && meta.name.trim()) ||
    null;
  const rawAvatar =
    (typeof meta?.avatar_url === 'string' && meta.avatar_url.trim()) ||
    (typeof meta?.picture === 'string' && meta.picture.trim()) ||
    null;

  return {
    id: user.id,
    email: user.email ?? null,
    displayName: rawName,
    avatarUrl: rawAvatar,
  };
}

function mapSupabaseSession(session: Session | null): AuthSession | null {
  if (!session || !session.user) {
    return null;
  }
  return {
    accessToken: session.access_token,
    expiresAt: session.expires_at ?? null,
    user: mapSupabaseUser(session.user),
  };
}

function mapAuthError(
  rawMessage: string,
  status?: number,
): { code: AuthFailureCode; message: string } {
  const lower = rawMessage.toLowerCase();
  if (status === 429 || lower.includes('rate limit')) {
    return {
      code: 'rate_limited',
      message: 'Too many authentication attempts. Please wait a moment and try again.',
    };
  }
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return {
      code: 'invalid_credentials',
      message: 'Incorrect email or password. Please check your credentials and try again.',
    };
  }
  if (lower.includes('email not confirmed')) {
    return {
      code: 'email_not_confirmed',
      message: 'Please verify your email address before signing in.',
    };
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return {
      code: 'unknown',
      message: 'An account with this email already exists. Try signing in instead.',
    };
  }
  if (lower.includes('fetch') || lower.includes('network')) {
    return {
      code: 'network_error',
      message: 'Unable to reach the authentication service. Check your connection and retry.',
    };
  }
  return {
    code: 'unknown',
    message: rawMessage || 'Authentication failed. Please try again.',
  };
}

function createUnconfiguredAuthService(): AuthService {
  const notConfigured = async (): Promise<AuthResult> => ({
    ok: false,
    code: 'not_configured',
    message: NOT_CONFIGURED_MESSAGE,
  });

  return {
    isConfigured: false,
    signInWithGoogle: notConfigured,
    signInWithEmail: notConfigured,
    signUpWithEmail: notConfigured,
    signOut: async () => ({ ok: true, message: 'Signed out.' }),
    requestPasswordReset: notConfigured,
    updatePassword: notConfigured,
    getSession: async () => null,
    getCurrentUser: async () => null,
    exchangeCodeForSession: notConfigured,
    onAuthStateChange: () => () => {},
  };
}

export function createSupabaseAuthService(client: SupabaseClient): AuthService {
  return {
    isConfigured: true,

    async signInWithGoogle(redirectTo?: string): Promise<AuthResult> {
      const target = redirectTo ?? originUrl('/auth/callback');
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: target,
        },
      });
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: 'oauth_error', message: mapped.message };
      }
      return {
        ok: true,
        redirecting: true,
        message: 'Redirecting to Google sign-in…',
      };
    },

    async signInWithEmail({ email, password }: SignInCredentials): Promise<AuthResult> {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: mapped.code, message: mapped.message };
      }
      return {
        ok: true,
        message: 'Signed in successfully.',
        session: mapSupabaseSession(data.session),
      };
    },

    async signUpWithEmail({ fullName, email, password }: SignUpCredentials): Promise<AuthResult> {
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: originUrl('/auth/callback'),
          data: {
            full_name: fullName.trim(),
          },
        },
      });
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: mapped.code, message: mapped.message };
      }

      const mappedSession = mapSupabaseSession(data.session);
      if (!mappedSession) {
        return {
          ok: true,
          requiresEmailVerification: true,
          session: null,
          message: 'Account created. Check your email to verify your address before signing in.',
        };
      }
      return {
        ok: true,
        requiresEmailVerification: false,
        session: mappedSession,
        message: 'Account created successfully.',
      };
    },

    async signOut(): Promise<AuthResult> {
      const { error } = await client.auth.signOut();
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: mapped.code, message: mapped.message };
      }
      return { ok: true, message: 'Signed out.' };
    },

    async requestPasswordReset(email: string): Promise<AuthResult> {
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: originUrl('/reset-password'),
      });
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: mapped.code, message: mapped.message };
      }
      return {
        ok: true,
        message:
          'If an account exists for that email, we have sent a password reset link. Check your inbox.',
      };
    },

    async updatePassword(newPassword: string): Promise<AuthResult> {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: mapped.code, message: mapped.message };
      }
      return {
        ok: true,
        message: 'Your password has been updated.',
      };
    },

    async getSession(): Promise<AuthSession | null> {
      const { data, error } = await client.auth.getSession();
      if (error) {
        return null;
      }
      return mapSupabaseSession(data.session);
    },

    async getCurrentUser(): Promise<AuthUser | null> {
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) {
        return null;
      }
      return mapSupabaseUser(data.user);
    },

    async exchangeCodeForSession(code: string): Promise<AuthResult> {
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (error) {
        const mapped = mapAuthError(error.message, error.status);
        return { ok: false, code: 'oauth_error', message: mapped.message };
      }
      return {
        ok: true,
        message: 'Signed in successfully.',
        session: mapSupabaseSession(data.session),
      };
    },

    onAuthStateChange(
      callback: (event: AuthChangeEvent, session: AuthSession | null) => void,
    ): () => void {
      const { data } = client.auth.onAuthStateChange((event, session) => {
        callback(event, mapSupabaseSession(session));
      });
      return () => {
        data.subscription.unsubscribe();
      };
    },
  };
}

export function createAuthService(
  client: SupabaseClient | null = getSupabaseClient(),
): AuthService {
  if (!client) {
    return createUnconfiguredAuthService();
  }
  return createSupabaseAuthService(client);
}

export const defaultAuthService = createAuthService();
