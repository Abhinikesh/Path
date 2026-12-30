import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, FieldWrapper, Input } from '@/components/ui';
import type { AuthService } from '../services/authService';
import {
  MIN_PASSWORD_LENGTH,
  validateEmail,
  validateFullName,
  validateNewPassword,
} from '../utils/validation';
import { AuthNotice } from './AuthNotice';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PasswordInput } from './PasswordInput';

export interface SignUpFormProps {
  authService: AuthService;
}

export function SignUpForm({ authService }: SignUpFormProps) {
  const navigate = useNavigate();
  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [touched, setTouched] = React.useState<{
    fullName?: boolean;
    email?: boolean;
    password?: boolean;
  }>({});
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'info' | 'error' | 'success';
    message: string;
  } | null>(null);

  const nameError = touched.fullName || submitted ? validateFullName(fullName) : undefined;
  const emailError = touched.email || submitted ? validateEmail(email) : undefined;
  const passwordError = touched.password || submitted ? validateNewPassword(password) : undefined;

  const isBusy = submitting || googleLoading;

  async function handleGoogleSignUp() {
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

    if (validateFullName(fullName) || validateEmail(email) || validateNewPassword(password)) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.signUpWithEmail({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });
      if (result.ok && result.session && !result.requiresEmailVerification) {
        navigate('/app', { replace: true });
        return;
      }
      setFeedback({
        tone: result.ok ? 'success' : result.code === 'not_configured' ? 'info' : 'error',
        message: result.message,
      });
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Unable to create your account right now. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-auth-swap flex flex-col gap-5">
      <div>
        <h2 className="type-h1 text-fg">Create your account</h2>
        <p className="mt-1.5 type-secondary">Start turning goals and notes into clear roadmaps.</p>
      </div>

      {!authService.isConfigured && !feedback ? (
        <AuthNotice
          tone="info"
          message="Supabase Auth is not configured in this environment. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable account creation."
        />
      ) : null}

      {feedback ? <AuthNotice tone={feedback.tone} message={feedback.message} /> : null}

      <GoogleSignInButton loading={googleLoading} disabled={isBusy} onClick={handleGoogleSignUp} />

      <div className="relative flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border-default" />
        <span className="type-meta uppercase tracking-[0.06em]">or</span>
        <span className="h-px flex-1 bg-border-default" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <FieldWrapper id="signup-name" label="Full name" required error={nameError}>
          <Input
            id="signup-name"
            name="full-name"
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            placeholder="Alex Rivera"
            required
            disabled={isBusy}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, fullName: true }))}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'signup-name-error' : undefined}
          />
        </FieldWrapper>

        <FieldWrapper id="signup-email" label="Email" required error={emailError}>
          <Input
            id="signup-email"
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
            aria-describedby={emailError ? 'signup-email-error' : undefined}
          />
        </FieldWrapper>

        <FieldWrapper
          id="signup-password"
          label="Password"
          required
          hint={`Use at least ${MIN_PASSWORD_LENGTH} characters.`}
          error={passwordError}
        >
          <PasswordInput
            id="signup-password"
            name="new-password"
            autoComplete="new-password"
            enterKeyHint="done"
            placeholder="Create a password"
            minLength={MIN_PASSWORD_LENGTH}
            required
            disabled={isBusy}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            aria-invalid={Boolean(passwordError)}
            aria-describedby={passwordError ? 'signup-password-error' : 'signup-password-hint'}
          />
        </FieldWrapper>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={isBusy}
          className="mt-1"
        >
          Create account
        </Button>
      </form>

      <p className="text-center type-secondary">
        Already have an account?{' '}
        <Link
          to="/sign-in"
          className="font-medium text-fg-brand hover:text-fg-brand-strong hover:underline underline-offset-4"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
