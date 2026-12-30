import * as React from 'react';
import { LandingShowcasePanel } from '@/features/landing/components/LandingShowcasePanel';
import { AuthPanel, type AuthView } from '../components/AuthPanel';
import { AuthContext } from '../context/AuthContext';
import { defaultAuthService, type AuthService } from '../services/authService';

export interface AuthPageProps {
  view: AuthView;
  authService?: AuthService;
}

/**
 * Primary split-screen Landing & Authentication page.
 * Desktop: ~60% left showcase panel / ~40% right auth panel.
 * Tablet & mobile: stacks vertically without horizontal overflow.
 */
export function AuthPage({ view, authService }: AuthPageProps) {
  const ctx = React.useContext(AuthContext);
  const resolvedService = authService ?? ctx?.authService ?? defaultAuthService;

  return (
    <main className="grid min-h-dvh w-full grid-cols-1 overflow-x-clip bg-canvas lg:grid-cols-[minmax(0,1.22fr)_minmax(420px,0.78fr)]">
      <LandingShowcasePanel />
      <AuthPanel
        view={view}
        authService={resolvedService}
        sessionExpired={ctx?.sessionExpired ?? false}
      />
    </main>
  );
}
