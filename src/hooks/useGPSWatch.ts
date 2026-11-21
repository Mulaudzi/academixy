import { useEffect, useState } from 'react';

export function useGPSWatch(enabled: boolean, scope: string, onPosition: (position: GeolocationPosition) => void) {
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
    if (!enabled) return;
    if (!navigator.geolocation) { setError('Geolocation is unavailable'); return; }
    let active = true;
    const id = navigator.geolocation.watchPosition(
      position => { if (active) onPosition(position); },
      reason => { if (active) setError(reason.message); },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );
    return () => { active = false; navigator.geolocation.clearWatch(id); };
  }, [enabled, scope, onPosition]);
  return error;
}
