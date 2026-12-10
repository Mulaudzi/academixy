import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen, navigationFor } from '@/config/navigationAccess';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

export function RouteAccessBoundary({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const { pathname } = useLocation();
  if (pathname === "/communications/onboarding") return <Navigate to="/help-center" replace />;
  if (!/^\/(dashboard|communications)(\/|$)/i.test(pathname)) return <>{children}</>;
  if (isLoading) return <div role="status" className="p-8">Checking your session…</div>;
  if (!user && api.getSchoolTestToken()) return <main className="mx-auto max-w-xl space-y-3 p-8">
    <h1 className="text-2xl font-semibold">Test role session unavailable</h1>
    <p role="alert">Refresh to retry the test role, or return to the account you signed in with.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => window.location.reload()}>Refresh</Button>
      <Button onClick={() => { api.exitSchoolTestRole(); window.location.replace('/dashboard'); }}>Return to my account</Button>
    </div>
  </main>;
  if (!user) return <Navigate to="/login" replace />;
  if (!navigationFor(user)) return <main className="mx-auto max-w-xl space-y-3 p-8">
    <h1 className="text-2xl font-semibold">Workspace access could not be loaded</h1>
    <p role="alert">Refresh to check your school permissions again.</p>
    <Button onClick={() => window.location.reload()}>Refresh</Button>
  </main>;
  if (!canOpen(user, pathname)) return <Navigate to="/dashboard" replace state={{ workspaceAccessDenied: true }} />;
  return <>{children}</>;
}
