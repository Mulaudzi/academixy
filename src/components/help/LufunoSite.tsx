import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { LufunoChat } from './LufunoChat';

export function LufunoSite() {
  const { user, isLoading } = useAuth();
  const { pathname } = useLocation();
  const scope = user ? [user.id, user.school_id, user.role, user.school_test_role_active].join(':') : 'visitor';
  // Only share a known page category, never a record ID, query string, or page content.
  const page = pathname.match(/^\/(?:dashboard|communications)\/[a-z-]+/i)?.[0]
    ?? (/^\/[a-z-]*$/i.test(pathname) ? pathname : '/');
  if (pathname === '/' || isLoading || user?.role === 'student' || user?.role === 'driver') return null;
  return <LufunoChat key={scope} scope={scope} page={page} signedIn={Boolean(user)} />;
}

