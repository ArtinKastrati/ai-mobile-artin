import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { sendDriverLocation } from '@/lib/drivers';
import { shouldSendPosition, type LatLng } from '@/lib/geo';

export type ShareStatus = 'idle' | 'asking' | 'sharing' | 'denied' | 'error';

/**
 * Shares the driver's position for one delivery while the screen is open
 * ("while using the app" permission only; nothing runs in the background).
 * Pass null to stop.
 */
export function useShareLocation(orderId: string | null) {
  const [status, setStatus] = useState<ShareStatus>('idle');
  const [position, setPosition] = useState<LatLng | null>(null);
  const last = useRef<{ at: number; pos: LatLng } | null>(null);

  useEffect(() => {
    if (!orderId) {
      setStatus('idle');
      return;
    }
    let sub: Location.LocationSubscription | null = null;
    let stopped = false;
    last.current = null;

    (async () => {
      setStatus('asking');
      const { status: perm } = await Location.requestForegroundPermissionsAsync();
      if (stopped) return;
      if (perm !== 'granted') {
        setStatus('denied');
        return;
      }
      try {
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 4000, distanceInterval: 10 },
          (loc) => {
            const pos = { lat: loc.coords.latitude, lng: loc.coords.longitude };
            setPosition(pos);
            setStatus('sharing');
            const now = Date.now();
            if (shouldSendPosition(last.current, pos, now)) {
              last.current = { at: now, pos };
              sendDriverLocation(orderId, pos.lat, pos.lng, loc.coords.heading ?? null);
            }
          }
        );
        if (stopped) sub.remove();
      } catch {
        if (!stopped) setStatus('error');
      }
    })();

    return () => {
      stopped = true;
      sub?.remove();
    };
  }, [orderId]);

  return { status, position };
}
