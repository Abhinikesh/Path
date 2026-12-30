import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/features/auth/context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/components/RouteGuards';
import { AuthCallbackPage } from '@/features/auth/pages/AuthCallbackPage';
import { AuthPage } from '@/features/auth/pages/AuthPage';
import { WorkspacePlaceholderPage } from '@/features/auth/pages/WorkspacePlaceholderPage';
import type { AuthResult, AuthService, AuthSession } from '@/features/auth/services/authService';

const activeSession: AuthSession = {
  accessToken: 'header.payload.signature',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'alex@example.com',
    displayName: 'Alex Rivera',
    avatarUrl: null,
  },
};

function createService(overrides: Partial<AuthService> = {}): AuthService {
  return {
    isConfigured: true,
    signInWithGoogle: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      redirecting: true,
      message: 'Redirecting to Google sign-in…',
    })),
    signInWithEmail: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      message: 'Signed in successfully.',
      session: activeSession,
    })),
    signUpWithEmail: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      requiresEmailVerification: true,
      session: null,
      message: 'Account created. Check your email to verify your address before signing in.',
    })),
    signOut: vi.fn(async (): Promise<AuthResult> => ({ ok: true, message: 'Signed out.' })),
    requestPasswordReset: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      message: 'If an account exists for that email, we have sent a password reset link.',
    })),
    updatePassword: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      message: 'Your password has been updated.',
    })),
    getSession: vi.fn(async () => null),
    getCurrentUser: vi.fn(async () => null),
    exchangeCodeForSession: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      message: 'Signed in successfully.',
      session: activeSession,
    })),
    onAuthStateChange: vi.fn(() => () => {}),
    ...overrides,
  };
}

function renderApp(initialPath: string, authService: AuthService) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider authService={authService} syncProfileOnAuth={false}>
        <Routes>
          <Route
            path="/"
            element={
              <PublicOnlyRoute>
                <AuthPage view="sign-in" />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/sign-in"
            element={
              <PublicOnlyRoute>
                <AuthPage view="sign-in" />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/sign-up"
            element={
              <PublicOnlyRoute>
                <AuthPage view="sign-up" />
              </PublicOnlyRoute>
            }
          />
          <Route path="/forgot-password" element={<AuthPage view="forgot-password" />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <WorkspacePlaceholderPage />
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('Supabase Auth integration & protected routes (M3)', () => {
  it('redirects unauthenticated users from /app to /sign-in', async () => {
    renderApp('/app', createService());
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    });
  });

  it('restores active session on refresh and redirects authenticated users from / to /app', async () => {
    const service = createService({
      getSession: vi.fn(async () => activeSession),
    });

    renderApp('/', service);
    await waitFor(() => {
      expect(screen.getByText('Welcome, Alex Rivera')).toBeInTheDocument();
    });
    expect(screen.getByText('Session active')).toBeInTheDocument();
  });

  it('handles expired session gracefully and returns user to sign-in', async () => {
    const expiredSession: AuthSession = {
      ...activeSession,
      expiresAt: Math.floor(Date.now() / 1000) - 60,
    };
    const signOut = vi.fn(async (): Promise<AuthResult> => ({ ok: true, message: 'Signed out.' }));
    const service = createService({
      getSession: vi.fn(async () => expiredSession),
      signOut,
    });

    renderApp('/app', service);
    await waitFor(() => {
      expect(screen.getByText(/your session has expired/i)).toBeInTheDocument();
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('initiates Google OAuth sign-in', async () => {
    const signInWithGoogle = vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      redirecting: true,
      message: 'Redirecting to Google sign-in…',
    }));
    renderApp('/sign-in', createService({ signInWithGoogle }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(signInWithGoogle).toHaveBeenCalledTimes(1);
    });
  });

  it('handles sign-up verification message and password reset request', async () => {
    const service = createService();
    renderApp('/sign-up', service);

    await waitFor(() => {
      expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Maya Chen' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'strongpass123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(screen.getByText(/check your email to verify/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    fireEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'maya@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => {
      expect(service.requestPasswordReset).toHaveBeenCalledWith('maya@example.com');
    });
  });

  it('handles OAuth cancellation cleanly without redirect loops', async () => {
    renderApp('/auth/callback?error=access_denied', createService());
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/google sign-in was cancelled/i);
    });
    expect(screen.getByRole('link', { name: 'Return to sign in' })).toBeInTheDocument();
  });

  it('signs out authenticated users and returns to /sign-in', async () => {
    const signOut = vi.fn(async (): Promise<AuthResult> => ({ ok: true, message: 'Signed out.' }));
    const service = createService({
      getSession: vi.fn(async () => activeSession),
      signOut,
    });

    renderApp('/app', service);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign out/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    });
  });
});
