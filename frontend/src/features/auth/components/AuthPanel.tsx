import { Link } from 'react-router-dom';
import type { AuthService } from '../services/authService';
import { AuthNotice } from './AuthNotice';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { SignInForm } from './SignInForm';
import { SignUpForm } from './SignUpForm';

export type AuthView = 'sign-in' | 'sign-up' | 'forgot-password';

export interface AuthPanelProps {
  view: AuthView;
  authService: AuthService;
  sessionExpired?: boolean;
}

export function AuthPanel({ view, authService, sessionExpired = false }: AuthPanelProps) {
  return (
    <section
      aria-label="Authentication"
      className="flex flex-col justify-between bg-canvas px-5 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12"
    >
      <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center gap-4">
        {sessionExpired ? (
          <AuthNotice
            tone="info"
            message="Your session has expired. Please sign in again to continue."
          />
        ) : null}
        {view === 'sign-in' ? <SignInForm authService={authService} /> : null}
        {view === 'sign-up' ? <SignUpForm authService={authService} /> : null}
        {view === 'forgot-password' ? <ForgotPasswordForm authService={authService} /> : null}
      </div>

      <footer className="mx-auto mt-8 w-full max-w-[400px] border-t border-border-subtle pt-4 text-center">
        <p className="type-caption">
          By continuing, you agree to our{' '}
          <Link
            to="/terms"
            className="font-medium text-fg-secondary underline decoration-border-strong underline-offset-4 hover:text-fg"
          >
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link
            to="/privacy"
            className="font-medium text-fg-secondary underline decoration-border-strong underline-offset-4 hover:text-fg"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </footer>
    </section>
  );
}
