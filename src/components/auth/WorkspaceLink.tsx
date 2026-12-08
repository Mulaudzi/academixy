import { Link, type LinkProps } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { canOpen } from '@/config/navigationAccess';

export function WorkspaceLink({ to, ...props }: Omit<LinkProps, 'to'> & { to: string }) {
  const { user, isLoading } = useAuth();
  return !isLoading && canOpen(user, to) ? <Link to={to} {...props} /> : null;
}
