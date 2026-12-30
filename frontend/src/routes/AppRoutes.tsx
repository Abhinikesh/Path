import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/components/RouteGuards';
import { AuthCallbackPage } from '@/features/auth/pages/AuthCallbackPage';
import { AuthPage } from '@/features/auth/pages/AuthPage';
import { LegalNoticePage } from '@/features/auth/pages/LegalNoticePage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { NewRoadmapPage } from '@/features/generator/pages/NewRoadmapPage';
import { MyRoadmapsPage } from '@/features/roadmaps/pages/MyRoadmapsPage';
import { PublicRoadmapPage } from '@/features/share/pages/PublicRoadmapPage';
import { AppShell } from '@/features/workspace/components/AppShell';
import { RoadmapWorkspacePage } from '@/features/workspace/pages/RoadmapWorkspacePage';

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicOnlyRoute>
            <AuthPage view="sign-in" />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/sign-in"
        element={
          <PublicOnlyRoute>
            <AuthPage view="sign-in" />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/sign-up"
        element={
          <PublicOnlyRoute>
            <AuthPage view="sign-up" />
          </PublicOnlyRoute>
        }
      />
      <Route path="/forgot-password" element={<AuthPage view="forgot-password" />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppShell>
              <MyRoadmapsPage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/new"
        element={
          <ProtectedRoute>
            <AppShell>
              <NewRoadmapPage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/roadmaps/:roadmapId"
        element={
          <ProtectedRoute>
            <AppShell>
              <RoadmapWorkspacePage />
            </AppShell>
          </ProtectedRoute>
        }
      />
      <Route path="/shared/:token" element={<PublicRoadmapPage />} />
      <Route path="/terms" element={<LegalNoticePage document="terms" />} />
      <Route path="/privacy" element={<LegalNoticePage document="privacy" />} />
      <Route path="*" element={<Navigate to="/sign-in" replace />} />
    </Routes>
  );
}
