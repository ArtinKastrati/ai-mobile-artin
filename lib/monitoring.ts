import * as Sentry from '@sentry/react-native';

/**
 * Error monitoring with Sentry. Crashes and errors from real users (not the
 * dev server) are sent to the FoodRush project on sentry.io.
 *
 * Privacy: no IP addresses, emails or names — only the account id, so
 * reports from one person can be grouped.
 */

// Public key that only lets the app *send* reports; safe to ship in the app.
const DSN =
  process.env.EXPO_PUBLIC_SENTRY_DSN ??
  'https://d927915615923a0747f62cccd781091f@o4509526640885760.ingest.de.sentry.io/4509526661529680';

export function initMonitoring() {
  Sentry.init({
    dsn: DSN,
    enabled: !__DEV__,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    environment: __DEV__ ? 'development' : 'production',
  });
}

export function setMonitoringUser(userId: string | null) {
  Sentry.setUser(userId ? { id: userId } : null);
}

export function reportError(error: unknown, context?: Record<string, unknown>) {
  Sentry.captureException(error, context ? { extra: context } : undefined);
}
