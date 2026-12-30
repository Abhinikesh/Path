import * as React from 'react';
import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BrandMark } from '@/components/brand/BrandMark';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui';
import { useAuth } from '../context/AuthContext';

/**
 * Minimal M3-scoped protected landing page confirming authenticated session state.
 * The full roadmap workspace and generator belong to later milestones (M4/M5).
 */
export function WorkspacePlaceholderPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleSignOut() {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    try {
      await signOut();
      navigate('/sign-in', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-dvh bg-subtle">
      <header className="flex h-[var(--layout-topbar-h)] items-center justify-between border-b border-border-default bg-surface px-5 sm:px-8">
        <BrandMark size="sm" />
        <div className="flex items-center gap-3">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
              className="size-7 rounded-full border border-border-default object-cover"
              referrerPolicy="no-referrer"
            />
          ) : null}
          <span className="hidden type-secondary sm:inline">
            {user?.displayName || user?.email || 'Signed in'}
          </span>
          <Button variant="secondary" size="sm" loading={signingOut} onClick={handleSignOut}>
            <LogOut className="size-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-14 sm:px-8">
        <Card>
          <CardHeader>
            <div className="mb-1 flex items-center gap-2">
              <Badge variant="success">Session active</Badge>
            </div>
            <CardTitle>Welcome{user?.displayName ? `, ${user.displayName}` : ''}</CardTitle>
            <CardDescription>
              You are signed in as {user?.email ?? user?.id}. The full roadmap generator and
              interactive workspace will be built in Milestones M4 and M5.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="type-caption">
              Your session is protected by Supabase Auth and PostgreSQL Row-Level Security.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
