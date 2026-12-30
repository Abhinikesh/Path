import { Loader2 } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function SessionLoadingScreen() {
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-canvas text-fg-secondary"
      aria-busy="true"
      aria-label="Restoring session"
    >
      <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
      <p className="type-secondary">Restoring your session…</p>
    </main>
  );
}

/**
 * Protects authenticated routes. Redirects unauthenticated users to /sign-in
 * while preserving the requested path for post-login navigation.
 */
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <SessionLoadingScreen />;
  }
  if (!isAuthenticated) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

/**
 * Wraps public auth screens (/, /sign-in, /sign-up) so authenticated users
 * go directly to the protected workspace route without redirect loops.
 */
export function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <SessionLoadingScreen />;
  }
  if (isAuthenticated) {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
}
