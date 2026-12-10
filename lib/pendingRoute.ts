/**
 * Remembers where a signed-out visitor was going (e.g. a group order link),
 * so sign-in can take them back there instead of the home screen.
 */
let pending: string | null = null;

export function setPendingRoute(path: string | null) {
  pending = path;
}

export function takePendingRoute(): string | null {
  const p = pending;
  pending = null;
  return p;
}
