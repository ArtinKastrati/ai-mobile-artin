import { useEffect, useRef, useState } from 'react';
import { sendDriverLocation } from '@/lib/drivers';
import { shouldSendPosition, type LatLng } from '@/lib/geo';

export type ShareStatus = 'idle' | 'asking' | 'sharing' | 'denied' | 'error';

/**
 * Shares the driver's position for one delivery while the page is open,
 * using the browser's location. Pass null to stop.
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
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('error');
      return;
    }
    last.current = null;
    setStatus('asking');
    const id = navigator.geolocation.watchPosition(
      (loc) => {
        const pos = { lat: loc.coords.latitude, lng: loc.coords.longitude };
        setPosition(pos);
        setStatus('sharing');
        const now = Date.now();
        if (shouldSendPosition(last.current, pos, now)) {
          last.current = { at: now, pos };
          sendDriverLocation(orderId, pos.lat, pos.lng, loc.coords.heading ?? null);
        }
      },
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? 'denied' : 'error'),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [orderId]);

  return { status, position };
}
