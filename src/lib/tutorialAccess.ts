import { canAct, canOpen } from '@/config/navigationAccess';
import type { User } from '@/contexts/auth-state';
import type { Tutorial } from '@/lib/tutorials';

export function tutorialStepPositions(tutorial: Tutorial, user: User | null): number[] {
  if (!user) return [];
  return tutorial.steps.flatMap(({ path }, index) => {
    if (!canOpen(user, path)) return [];
    if (path.startsWith('/dashboard/settings?tab=')) {
      const tab = new URLSearchParams(path.split('?')[1]).get('tab');
      if (tab && tab !== 'account' && !canAct(user, 'settings:' + tab)) return [];
    }
    return [index];
  });
}
