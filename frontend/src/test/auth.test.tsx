import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { brand } from '@/config/brand';
import { AuthPage } from '@/features/auth/pages/AuthPage';
import { LegalNoticePage } from '@/features/auth/pages/LegalNoticePage';
import {
  defaultAuthService,
  type AuthResult,
  type AuthService,
} from '@/features/auth/services/authService';

function makeMockAuthService(overrides: Partial<AuthService> = {}): AuthService {
  return {
    isConfigured: true,
    signInWithGoogle: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      redirecting: true,
      message: 'Redirecting to Google sign-in…',
    })),
    signInWithEmail: vi.fn(async (): Promise<AuthResult> => ({
      ok: false,
      code: 'invalid_credentials',
      message: 'Invalid email or password.',
    })),
    signUpWithEmail: vi.fn(async (): Promise<AuthResult> => ({
      ok: false,
      code: 'unknown',
      message: 'Error',
    })),
    signOut: vi.fn(async (): Promise<AuthResult> => ({ ok: true, message: 'Signed out.' })),
    requestPasswordReset: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      message: 'If an account exists for that email, we have sent a password reset link.',
    })),
    updatePassword: vi.fn(async (): Promise<AuthResult> => ({
      ok: true,
      message: 'Password updated.',
    })),
    getSession: vi.fn(async () => null),
    getCurrentUser: vi.fn(async () => null),
    exchangeCodeForSession: vi.fn(async (): Promise<AuthResult> => ({
      ok: false,
      code: 'oauth_error',
      message: 'OAuth exchange failed.',
    })),
    onAuthStateChange: vi.fn(() => () => {}),
    ...overrides,
  };
}

function renderAt(path: string, authService: AuthService = defaultAuthService) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<AuthPage view="sign-in" authService={authService} />} />
        <Route path="/sign-in" element={<AuthPage view="sign-in" authService={authService} />} />
        <Route path="/sign-up" element={<AuthPage view="sign-up" authService={authService} />} />
        <Route
          path="/forgot-password"
          element={<AuthPage view="forgot-password" authService={authService} />}
        />
        <Route path="/terms" element={<LegalNoticePage document="terms" />} />
        <Route path="/privacy" element={<LegalNoticePage document="privacy" />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Landing & Authentication Experience (M2)', () => {
  it('renders configurable brand, headline, benefits, and roadmap preview', () => {
    renderAt('/sign-in');

    expect(screen.getByText(brand.name)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /turn your goals into a clear path forward/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('AI-powered planning')).toBeInTheDocument();
    expect(screen.getByText('Clear next steps')).toBeInTheDocument();
    expect(screen.getByText('Progress that matters')).toBeInTheDocument();
    expect(screen.getByText('One workspace. Every kind of goal.')).toBeInTheDocument();
    expect(screen.getByLabelText('Preview of a structured roadmap workspace')).toBeInTheDocument();
  });

  it('navigates between sign-in, sign-up, and forgot-password views', () => {
    renderAt('/sign-in');
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Create account' }));
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Sign in' }));
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('validates sign-in required fields and email format', () => {
    renderAt('/sign-in');

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Email address is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'invalid-email' } });
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument();
  });

  it('validates sign-up full name and minimum password length', () => {
    renderAt('/sign-up');

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByText('Full name is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Maya Chen' } });
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'short' } });
    expect(screen.getByText('Password must be at least 8 characters.')).toBeInTheDocument();
  });

  it('toggles password visibility accessibly', () => {
    renderAt('/sign-in');
    const passwordInput = screen.getByLabelText(/^password/i);
    const toggle = screen.getByRole('button', { name: 'Show password' });

    expect(passwordInput).toHaveAttribute('type', 'password');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(passwordInput).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('shows honest unconfigured message and never fakes sign-in success', async () => {
    renderAt('/sign-in');

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'securepass123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText(/authentication is not configured yet/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('renders loading and error states when auth service fails', async () => {
    let rejectPromise!: (reason?: unknown) => void;
    const failingService = makeMockAuthService({
      signInWithGoogle: vi.fn(
        () =>
          new Promise<AuthResult>((_, reject) => {
            rejectPromise = reject;
          }),
      ),
    });

    renderAt('/sign-in', failingService);
    const googleBtn = screen.getByRole('button', { name: /continue with google/i });
    fireEvent.click(googleBtn);
    expect(googleBtn).toHaveAttribute('aria-busy', 'true');

    rejectPromise(new Error('network down'));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/unable to reach/i);
    });
  });

  it('renders legal notice links cleanly', () => {
    renderAt('/sign-in');
    fireEvent.click(screen.getByRole('link', { name: 'Terms of Service' }));
    expect(screen.getByRole('heading', { name: 'Terms of Service' })).toBeInTheDocument();
  });
});
