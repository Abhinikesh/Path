import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, FieldWrapper, Input } from '@/components/ui';
import type { AuthService } from '../services/authService';
import { validateEmail, validateSignInPassword } from '../utils/validation';
import { AuthNotice } from './AuthNotice';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PasswordInput } from './PasswordInput';

export interface SignInFormProps {
  authService: AuthService;
}

export function SignInForm({ authService }: SignInFormProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    typeof (location.state as { from?: unknown } | null)?.from === 'string' &&
    (location.state as { from: string }).from.startsWith('/')
      ? (location.state as { from: string }).from
      : '/app';

  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [touched, setTouched] = React.useState<{ email?: boolean; password?: boolean }>({});
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'info' | 'error' | 'success';
    message: string;
  } | null>(null);

  const emailError = touched.email || submitted ? validateEmail(email) : undefined;
  const passwordError =
    touched.password || submitted ? validateSignInPassword(password) : undefined;

  const isBusy = submitting || googleLoading;

  async function handleGoogleSignIn() {
    if (isBusy) {
      return;
    }
    setFeedback(null);
    setGoogleLoading(true);
    try {
      const result = await authService.signInWithGoogle();
      setFeedback({
        tone: result.ok ? 'info' : result.code === 'not_configured' ? 'info' : 'error',
        message: result.message,
      });
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Unable to reach the authentication service. Please try again.',
      });
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) {
      return;
    }
    setSubmitted(true);
    setFeedback(null);

    const nextEmailError = validateEmail(email);
    const nextPasswordError = validateSignInPassword(password);
    if (nextEmailError || nextPasswordError) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.signInWithEmail({ email: email.trim(), password });
      if (result.ok && result.session) {
        navigate(fromPath === '/sign-in' ? '/app' : fromPath, { replace: true });
        return;
      }
      setFeedback({
        tone: result.ok ? 'success' : result.code === 'not_configured' ? 'info' : 'error',
        message: result.message,
      });
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Unable to sign in right now. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-auth-swap flex flex-col gap-5">
      <div>
        <h2 className="type-h1 text-fg">Welcome back</h2>
        <p className="mt-1.5 type-secondary">
          Sign in to continue building and tracking your roadmaps.
        </p>
      </div>

      {!authService.isConfigured && !feedback ? (
        <AuthNotice
          tone="info"
          message="Supabase Auth is not configured in this environment. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable sign-in."
        />
      ) : null}

      {feedback ? <AuthNotice tone={feedback.tone} message={feedback.message} /> : null}

      <GoogleSignInButton loading={googleLoading} disabled={isBusy} onClick={handleGoogleSignIn} />

      <div className="relative flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border-default" />
        <span className="type-meta uppercase tracking-[0.06em]">or</span>
        <span className="h-px flex-1 bg-border-default" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <FieldWrapper id="signin-email" label="Email" required error={emailError}>
          <Input
            id="signin-email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            enterKeyHint="next"
            placeholder="you@example.com"
            required
            disabled={isBusy}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? 'signin-email-error' : undefined}
          />
        </FieldWrapper>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="signin-password" className="type-label text-fg">
              Password
              <span className="ms-1 text-error-text" aria-hidden="true">
                *
              </span>
            </label>
            <Link
              to="/forgot-password"
              className="text-[12px] font-medium text-fg-brand hover:text-fg-brand-strong hover:underline underline-offset-4"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="signin-password"
            name="password"
            autoComplete="current-password"
            enterKeyHint="done"
            placeholder="Enter your password"
            required
            disabled={isBusy}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? 'signin-password-error' : undefined}
          />
          {passwordError ? (
            <p id="signin-password-error" role="alert" className="type-caption text-error-text">
              {passwordError}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={isBusy}
          className="mt-1"
        >
          Sign in
        </Button>
      </form>

      <p className="text-center type-secondary">
        New here?{' '}
        <Link
          to="/sign-up"
          className="font-medium text-fg-brand hover:text-fg-brand-strong hover:underline underline-offset-4"
        >
          Create account
        </Link>
      </p>
    </div>
  );
}
