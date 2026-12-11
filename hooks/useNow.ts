import { useEffect, useState } from 'react';

// One shared minute timer for every screen that shows open/closed status.
const listeners = new Set<(d: Date) => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(fn: (d: Date) => void) {
  listeners.add(fn);
  if (!timer) timer = setInterval(() => listeners.forEach((l) => l(new Date())), 60_000);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** The current time, updated once a minute. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => subscribe(setNow), []);
  return now;
}
