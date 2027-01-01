import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/contexts/auth-state';
import api from '@/lib/api';
import { roleConfigs } from './role-configs';

export function SchoolTestRoleSwitcher() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const roles = user?.school_test_roles ?? [];
  const isPreview = user?.school_test_role_active === true;
  const actualRole = isPreview ? user?.school_test_source_role : user?.role;
  const hasOwnerAccess = actualRole === 'owner';
  if (roles.length === 0) return null;

  async function select(role: UserRole | '') {
    if (busy) return;
    if (role === '') {
      if (!isPreview) return;
      api.exitSchoolTestRole();
      const currentPage = window.location.pathname + window.location.search + window.location.hash;
      window.location.replace(hasOwnerAccess ? "/dashboard" : currentPage);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.startSchoolTestRole(role, user?.owner_school_workspace_active ? Number(user.school_id) : undefined);
      window.location.assign('/dashboard');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not switch test roles.');
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-2">
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={busy}>Test role</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {roles.map(role => <DropdownMenuItem key={role} onSelect={() => void select(role)}>
          {role === 'owner' && !user?.school_test_workspace_enabled
            ? 'Owner preview (read only)'
            : roleConfigs[role].label}
        </DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
    {isPreview && <Button variant="outline" size="sm" onClick={() => void select('')} disabled={busy}>
      {hasOwnerAccess ? 'Return to Owner access' : 'Exit test role'}
    </Button>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </div>;
}
