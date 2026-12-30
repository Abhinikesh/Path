import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BrandMark } from '@/components/brand/BrandMark';
import { Button } from '@/components/ui';
import { AuthNotice } from '../components/AuthNotice';
import { useAuth } from '../context/AuthContext';

/**
 * Handles Google OAuth PKCE callback & email verification redirects.
 * Prevents redirect loops and handles user cancellation / auth failures cleanly.
 */
export function AuthCallbackPage() {
  const { authService, isAuthenticated, isLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [exchangeError, setExchangeError] = React.useState<string | null>(null);
  const handledRef = React.useRef(false);

  const oauthError = searchParams.get('error');
  const oauthErrorDescription = searchParams.get('error_description');
  const oauthErrorMessage = oauthError
    ? oauthError === 'access_denied'
      ? 'Google sign-in was cancelled. You can try again whenever you are ready.'
      : oauthErrorDescription || 'Authentication could not be completed. Please try again.'
    : null;
  const errorMessage = oauthErrorMessage ?? exchangeError;

  React.useEffect(() => {
    if (handledRef.current || isLoading || oauthError) {
      return;
    }

    const code = searchParams.get('code');
    if (isAuthenticated) {
      handledRef.current = true;
      navigate('/app', { replace: true });
      return;
    }

    if (!code) {
      handledRef.current = true;
      navigate('/sign-in', { replace: true });
      return;
    }

    handledRef.current = true;
    const finish = async () => {
      const result = await authService.exchangeCodeForSession(code);
      if (result.ok) {
        navigate('/app', { replace: true });
      } else {
        setExchangeError(result.message);
      }
    };
    void finish();
  }, [authService, isAuthenticated, isLoading, navigate, oauthError, searchParams]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-6 py-12">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <BrandMark size="md" />
        {errorMessage ? (
          <>
            <AuthNotice tone="error" message={errorMessage} className="w-full text-start" />
            <Button asChild variant="primary" fullWidth>
              <Link to="/sign-in">Return to sign in</Link>
            </Button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2" aria-busy="true">
            <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
            <p className="type-secondary">Completing sign-in…</p>
          </div>
        )}
      </div>
    </main>
  );
}
