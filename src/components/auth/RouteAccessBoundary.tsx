import { useEffect, useState } from 'react';
import { trackWorkspace } from '@/lib/rememberWorkspace';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen, navigationFor } from '@/config/navigationAccess';
import { Button } from '@/components/ui/button';
import api from '@/lib/api';

function PlatformSwitch({id,school}:{id:number;school?:string|null}) {
  const [state,setState]=useState<'ready'|'pending'|'failed'>('ready');
  async function openPlatform(){
    setState('pending');
    try {
      await api.closeOwnerSchool();
      trackWorkspace(id,null);
      window.location.replace('/dashboard');
    } catch { setState('failed'); }
  }
  return <main className="mx-auto mt-16 max-w-xl space-y-4 rounded-2xl border bg-card p-6">
    <h1 className="text-2xl font-bold">Open platform management</h1>
    <p>Leave {school || 'this school'} and switch to the Academixy owner workspace?</p>
    {state==='failed'&&<p role="alert">Could not switch workspaces. Please try again.</p>}
    <div className="flex flex-wrap gap-3">
      <Button disabled={state==='pending'} onClick={openPlatform}>Return to platform</Button>
      <Button asChild variant="outline"><Link to="/dashboard">Stay in school</Link></Button>
    </div>
  </main>;
}

function PlatformSignIn() {
  useEffect(() => {
    try { sessionStorage.setItem('academixy:platform-entry', String(Date.now())); }
    catch { /* A blocked preference must never prevent sign-in. */ }
    window.location.replace('/login');
  }, []);
  return <main role="status" className="p-8">Opening sign-in…</main>;
}

export function RouteAccessBoundary({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (['/communications/onboarding','/dashboard/learning-center','/dashboard/help-center'].includes(pathname)) {
    return <Navigate to={'/help-center' + search + hash} replace />;
  }
  if (!/^\/(dashboard|communications|guymhan)(\/|$)/i.test(pathname)) return <>{children}</>;
  if (isLoading) return <div role="status" className="p-8">Checking your session…</div>;
  if (!user && api.getSchoolTestToken()) return <main className="mx-auto max-w-xl space-y-3 p-8">
    <h1 className="text-2xl font-semibold">Test role session unavailable</h1>
    <p role="alert">Refresh to retry the test role, or return to the account you signed in with.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => window.location.reload()}>Refresh</Button>
      <Button onClick={() => { api.exitSchoolTestRole(); window.location.replace('/dashboard'); }}>Return to my account</Button>
    </div>
  </main>;
  if (!user && api.getOwnerSchoolToken()) return <main className="mx-auto max-w-xl space-y-4 p-8">
    <h1 className="text-2xl font-semibold">School administration session unavailable</h1>
    <p>Return to the platform to open the school again.</p>
    <Button onClick={() => { api.clearOwnerSchool(); window.location.replace('/dashboard'); }}>Return to platform</Button>
  </main>;
  const platformPath = /^\/guymhan\/?$/i.test(pathname);
  if (!user) return platformPath ? <PlatformSignIn/> : <Navigate to="/login" replace />;
  if (!navigationFor(user)) return <main className="mx-auto max-w-xl space-y-3 p-8">
    <h1 className="text-2xl font-semibold">Workspace access could not be loaded</h1>
    <p role="alert">Refresh to check your school permissions again.</p>
    <Button onClick={() => window.location.reload()}>Refresh</Button>
  </main>;
  const platform = user.role === 'owner' && user.platform_owner_workspace === true &&
    !user.school_test_role_active && !user.owner_school_workspace_active && canOpen(user, '/dashboard');
  if (platformPath) {
    if (user.owner_school_workspace_active && !user.school_test_role_active) {
      return <PlatformSwitch id={user.id} school={user.school_name}/>;
    }
    if (!platform) return <Navigate to="/dashboard" replace />;
    return search || hash ? <Navigate to="/guymhan" replace /> : <>{children}</>;
  }
  if (platform && /^\/dashboard\/?$/i.test(pathname) && !search && !hash) return <Navigate to="/guymhan" replace />;
  const aliases: Record<string,string> = {
    '/dashboard/my-modules':'/dashboard/classes',
    '/dashboard/calendar':'/dashboard/events',
  };
  const destination = aliases[pathname];
  if (destination && canOpen(user, destination)) return <Navigate to={destination + search + hash} replace />;
  if (!canOpen(user, pathname)) return <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
    <img aria-hidden="true" alt="" className="h-32 w-32" src={import.meta.env.BASE_URL + 'academixy-art/no-access.svg'} />
    <h1 className="text-2xl font-semibold">You don’t have access to this page</h1>
    <p className="text-muted-foreground">You can open the pages available to your role from Home.</p>
    <Button className="min-h-11" asChild><Link to="/dashboard">Home</Link></Button>
  </main>;
  return <>{children}</>;
}
