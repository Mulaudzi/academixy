import type { User } from '@/contexts/auth-state';

// Store a preference only. School access always comes from the current server profile.
const key = (id: number) => 'academixy:last-workspace:v1:' + id;

export function workspaceChoice(id: number) {
  try { return localStorage.getItem(key(id)); }
  catch { return null; }
}

export function chooseWorkspace(id: number, school: number | null, enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(key(id), school ? String(school) : 'platform');
    else localStorage.removeItem(key(id));
    return true;
  } catch { return false; }
}

export function trackWorkspace(id: number, school: number | null) {
  if (workspaceChoice(id) !== null) chooseWorkspace(id, school, true);
}

// Consume once, even when login is for a different role or the saved school was revoked.
export function afterCentralLogin(user: User): number | null {
  try {
    const marker = 'academixy:workspace-login';
    if (sessionStorage.getItem(marker) !== '1') return null;
    sessionStorage.removeItem(marker);
    // A direct visit to Guymhan overrides the saved school for this sign-in only.
    const requested = Number(sessionStorage.getItem('academixy:platform-entry'));
    sessionStorage.removeItem('academixy:platform-entry');
    const age = Date.now() - requested;
    if (requested > 0 && age >= 0 && age < 10 * 60_000) return null;
  } catch { return null; }
  if (location.pathname !== '/dashboard' || location.search || location.hash ||
      user.role !== 'owner' || !user.platform_owner_workspace ||
      user.school_test_role_active || user.owner_school_workspace_active) return null;
  const selection = workspaceChoice(user.id);
  if (selection === null) {
    const eligible = user.open_admin_schools?.filter(s => s.can_open_as_admin === true) ?? [];
    const only = eligible.length === 1 ? Number(eligible[0].id) : 0;
    return Number.isSafeInteger(only) && only > 0 ? only : null;
  }
  if (selection === 'platform') return null;
  const id = Number(selection);
  if (Number.isSafeInteger(id) && id > 0 && String(id) === selection &&
      user.open_admin_schools?.some(s => Number(s.id) === id && s.can_open_as_admin)) return id;
  trackWorkspace(user.id, null);
  return null;
}
