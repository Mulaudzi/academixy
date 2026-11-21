import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { moduleAvailability, optionalModuleForPath } from '@/config/moduleAvailability';

export function RouteAccessBoundary({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const { pathname } = useLocation();
  if (!pathname.startsWith('/dashboard') && !pathname.startsWith('/communications')) return <>{children}</>;
  if (isLoading) return <div role="status" className="p-8">Checking your session…</div>;
  if (!user) return <Navigate to="/login" replace />;
  const optionalModule = optionalModuleForPath(pathname);
  if (optionalModule && !moduleAvailability[optionalModule]) {
    return <main className="mx-auto max-w-xl p-8" role="alert"><h1 className="text-2xl font-semibold">Module not available</h1><p className="mt-3">The {optionalModule} module is disabled until its release checks are complete.</p></main>;
  }
  if (pathname.startsWith('/dashboard/developer') && user.role !== 'developer') return <Navigate to="/dashboard" replace />;
  const admin = ['developer', 'owner', 'master', 'admin'].includes(user.role);
  const restricted = ['/dashboard/schools', '/dashboard/staff', '/dashboard/drivers', '/dashboard/admissions',  '/dashboard/alumni'];
  if (!admin && !((user.role==='staff'&&pathname.startsWith('/dashboard/staff'))||(user.role==='driver'&&pathname.startsWith('/dashboard/drivers'))) && restricted.some(path => pathname === path || pathname.startsWith(path + '/'))) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
