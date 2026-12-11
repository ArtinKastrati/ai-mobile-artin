/**
 * Error monitoring with Sentry — website version.
 *
 * The Sentry browser package is big (it also contains session replay and
 * performance tracing we don't use), so it is loaded in the background after
 * the app has started instead of making the first load slower. Errors that
 * happen before it has loaded are queued and sent once it's ready.
 *
 * Privacy: no IP addresses, emails or names — only the account id.
 */

// Public key that only lets the app *send* reports; safe to ship in the app.
const DSN =
  process.env.EXPO_PUBLIC_SENTRY_DSN ??
  'https://d927915615923a0747f62cccd781091f@o4509526640885760.ingest.de.sentry.io/4509526661529680';

type SentryModule = typeof import('@sentry/browser');
let sentry: SentryModule | null = null;
const queue: ((s: SentryModule) => void)[] = [];
let userId: string | null = null;

function whenReady(fn: (s: SentryModule) => void) {
  if (sentry) fn(sentry);
  else queue.push(fn);
}

export function initMonitoring() {
  if (__DEV__ || typeof window === 'undefined') return;

  // errors before Sentry has loaded
  const early = (e: ErrorEvent) => whenReady((s) => s.captureException(e.error ?? e.message));
  const earlyRejection = (e: PromiseRejectionEvent) => whenReady((s) => s.captureException(e.reason));
  window.addEventListener('error', early);
  window.addEventListener('unhandledrejection', earlyRejection);

  const load = () =>
    import('@sentry/browser')
      .then((S) => {
        S.init({
          dsn: DSN,
          sendDefaultPii: false,
          environment: 'production',
          // only error reporting: no performance tracing or session replay
          defaultIntegrations: false,
          integrations: [
            S.inboundFiltersIntegration(),
            S.functionToStringIntegration(),
            S.globalHandlersIntegration(),
            S.linkedErrorsIntegration(),
            S.dedupeIntegration(),
            S.httpContextIntegration(),
          ],
        });
        S.setUser(userId ? { id: userId } : null);
        window.removeEventListener('error', early);
        window.removeEventListener('unhandledrejection', earlyRejection);
        sentry = S;
        queue.splice(0).forEach((fn) => fn(S));
      })
      .catch(() => {
        /* offline or blocked: the app keeps working without reports */
      });

  // after the page has settled, so it never competes with the first load
  if (document.readyState === 'complete') setTimeout(load, 1500);
  else window.addEventListener('load', () => setTimeout(load, 1500), { once: true });
}

export function setMonitoringUser(id: string | null) {
  userId = id;
  whenReady((s) => s.setUser(id ? { id } : null));
}

export function reportError(error: unknown, context?: Record<string, unknown>) {
  if (__DEV__) return;
  whenReady((s) => s.captureException(error, context ? { extra: context } : undefined));
}
