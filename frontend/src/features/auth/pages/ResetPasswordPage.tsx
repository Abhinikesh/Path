import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, FieldWrapper } from '@/components/ui';
import { LandingShowcasePanel } from '@/features/landing/components/LandingShowcasePanel';
import { AuthNotice } from '../components/AuthNotice';
import { PasswordInput } from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../utils/validation';

/**
 * Password recovery view reached from the Supabase password reset email link.
 * Reuses the exact M2 split-screen visual design language.
 */
export function ResetPasswordPage() {
  const { authService, isAuthenticated, isConfigured, isLoading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'info' | 'error' | 'success';
    message: string;
  } | null>(null);

  const passwordError = touched || submitted ? validateNewPassword(password) : undefined;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitted(true);
    setFeedback(null);

    if (validateNewPassword(password)) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.updatePassword(password);
      if (result.ok) {
        setFeedback({ tone: 'success', message: result.message });
        setPassword('');
        setTimeout(() => navigate('/app', { replace: true }), 800);
      } else {
        setFeedback({
          tone: result.code === 'not_configured' ? 'info' : 'error',
          message: result.message,
        });
      }
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Unable to update your password right now. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh w-full grid-cols-1 overflow-x-clip bg-canvas lg:grid-cols-[minmax(0,1.22fr)_minmax(420px,0.78fr)]">
      <LandingShowcasePanel />
      <section
        aria-label="Reset password"
        className="flex flex-col justify-center bg-canvas px-5 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12"
      >
        <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
          <div>
            <h2 className="type-h1 text-fg">Set a new password</h2>
            <p className="mt-1.5 type-secondary">
              Choose a strong password to secure your account.
            </p>
          </div>

          {!isConfigured && !feedback ? (
            <AuthNotice
              tone="info"
              message="Authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable password recovery."
            />
          ) : null}

          {isConfigured && !isLoading && !isAuthenticated && !feedback ? (
            <AuthNotice
              tone="info"
              message="Open this page using the password reset link sent to your email."
            />
          ) : null}

          {feedback ? <AuthNotice tone={feedback.tone} message={feedback.message} /> : null}

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <FieldWrapper
              id="recovery-password"
              label="New password"
              required
              hint={`Use at least ${MIN_PASSWORD_LENGTH} characters.`}
              error={passwordError}
            >
              <PasswordInput
                id="recovery-password"
                name="new-password"
                autoComplete="new-password"
                enterKeyHint="done"
                placeholder="Enter a new password"
                minLength={MIN_PASSWORD_LENGTH}
                required
                disabled={submitting || (isConfigured && !isAuthenticated)}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched(true)}
                aria-invalid={Boolean(passwordError)}
                aria-describedby={
                  passwordError ? 'recovery-password-error' : 'recovery-password-hint'
                }
              />
            </FieldWrapper>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={submitting || (isConfigured && !isAuthenticated)}
            >
              Update password
            </Button>
          </form>

          <p className="text-center type-secondary">
            <Link
              to="/sign-in"
              className="font-medium text-fg-brand hover:text-fg-brand-strong hover:underline underline-offset-4"
            >
              Back to sign in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
