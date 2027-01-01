import { useEffect, useState } from 'react';
import api, { fetchPrivateFile } from '@/lib/api';

export function useProfileAvatar(userId: number | undefined, avatar: string | undefined, scope: string) {
  const [loaded, setLoaded] = useState<{ key: string; url: string }>();
  const key = JSON.stringify([userId, avatar, scope]);
  useEffect(() => {
    if (!userId || !avatar) return;
    let objectUrl = '';
    const controller = new AbortController();
    try {
      const url = new URL(avatar, window.location.origin);
      const expected = new RegExp('^/api/users/' + userId + '/avatar/[0-9]+$');
      if (url.origin !== window.location.origin || !expected.test(url.pathname)) return;
      const originalToken = api.getToken();
      void fetchPrivateFile(url.pathname.slice(4), 'image/png', controller.signal).then(blob => {
        if (controller.signal.aborted || originalToken !== api.getToken()) return;
        objectUrl = URL.createObjectURL(blob);
        setLoaded({ key, url: objectUrl });
      }).catch(() => { /* The header's role icon covers a missing or unavailable photo. */ });
    } catch {
      return;
    }
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [userId, avatar, scope, key]);
  return loaded?.key === key ? loaded.url : undefined;
}

