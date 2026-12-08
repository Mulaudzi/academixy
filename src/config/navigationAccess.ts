import type { User } from '@/contexts/auth-state';

export interface NavigationAccess {
  version: 1;
  school_id: number;
  role: User['role'];
  test_role: boolean;
  pages: string[];
  actions: string[];
}

export function navigationFor(user: User | null | undefined): NavigationAccess | null {
  const navigation = user?.navigation;
  if (!navigation || navigation.version !== 1 || navigation.school_id !== Number(user?.school_id)
      || navigation.role !== user?.role || navigation.test_role !== (user.school_test_role_active === true)
      || !Array.isArray(navigation.pages) || !Array.isArray(navigation.actions)) return null;
  return navigation;
}

export function canOpen(user: User | null | undefined, path: string): boolean {
  const requested = path.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  if (requested === '/help-center') return true;
  const navigation = navigationFor(user);
  return navigation?.pages.some(page => {
    if (requested === page) return true;
    if (typeof page !== 'string' || !page.endsWith('/:id')) return false;
    const base = page.slice(0, -3);
    return requested.startsWith(base) && /^(?:[1-9][0-9]{0,9}|[a-zA-Z0-9]{13})$/.test(requested.slice(base.length));
  }) ?? false;
}

export function canAct(user: User | null | undefined, action: string): boolean {
  return navigationFor(user)?.actions.includes(action) ?? false;
}
