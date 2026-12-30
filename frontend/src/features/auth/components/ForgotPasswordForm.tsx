import * as React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, FieldWrapper, Input } from '@/components/ui';
import type { AuthService } from '../services/authService';
import { validateEmail } from '../utils/validation';
import { AuthNotice } from './AuthNotice';

export interface ForgotPasswordFormProps {
  authService: AuthService;
}

export function ForgotPasswordForm({ authService }: ForgotPasswordFormProps) {
  const [email, setEmail] = React.useState('');
  const [touched, setTouched] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'info' | 'error' | 'success';
    message: string;
  } | null>(null);

  const emailError = touched || submitted ? validateEmail(email) : undefined;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitted(true);
    setFeedback(null);

    if (validateEmail(email)) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.requestPasswordReset(email.trim());
      setFeedback({
        tone: result.ok ? 'success' : result.code === 'not_configured' ? 'info' : 'error',
        message: result.message,
      });
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Unable to send a reset link right now. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-auth-swap flex flex-col gap-5">
      <div>
        <Link
          to="/sign-in"
          className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-secondary hover:text-fg transition-colors"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to sign in</span>
        </Link>
        <h2 className="type-h1 text-fg">Reset your password</h2>
        <p className="mt-1.5 type-secondary">
          Enter the email associated with your account and we will send reset instructions.
        </p>
      </div>

      {!authService.isConfigured && !feedback ? (
        <AuthNotice
          tone="info"
          message="Supabase Auth is not configured in this environment. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable password reset."
        />
      ) : null}

      {feedback ? <AuthNotice tone={feedback.tone} message={feedback.message} /> : null}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <FieldWrapper id="reset-email" label="Email" required error={emailError}>
          <Input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            enterKeyHint="done"
            placeholder="you@example.com"
            required
            disabled={submitting}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={Boolean(emailError)}
            aria-describedby={emailError ? 'reset-email-error' : undefined}
          />
        </FieldWrapper>

        <Button type="submit" variant="primary" size="lg" fullWidth loading={submitting}>
          Send reset link
        </Button>
      </form>
    </div>
  );
}
