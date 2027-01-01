import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { applyBranding, brandingMode, resolveLogoPalette } from '@/lib/branding';

export function WorkspaceBranding(): null {
  const { user, currentSchoolId } = useAuth();
  const { pathname, search } = useLocation();
  const platformRole = user?.role === 'owner' || user?.role === 'developer';
  const platformSettings = pathname === '/dashboard/settings' && new URLSearchParams(search).get('tab') === 'platform';
  const inWorkspace = /^\/(dashboard|communications)(\/|$)/i.test(pathname)
    || pathname === '/help-center';
  const branding = inWorkspace && !platformRole && !platformSettings && currentSchoolId === Number(user?.school_id)
    ? user?.branding
    : undefined;

  useLayoutEffect(() => {
    const request = new AbortController();
    const fromLogo = brandingMode(branding) === 'logo';
    applyBranding(fromLogo ? undefined : branding);
    if (fromLogo) {
      void resolveLogoPalette(branding?.logo, request.signal).then(palette => {
        if (!request.signal.aborted && palette) applyBranding({ ...branding, ...palette });
      }).catch(() => { /* Keep the default theme when a logo cannot be read. */ });
    }
    return () => { request.abort(); applyBranding(); };
  }, [branding, currentSchoolId]);

  return null;
}
