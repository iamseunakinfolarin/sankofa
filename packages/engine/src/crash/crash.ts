import * as Sentry from '@sentry/react-native';

// Crash reports, for readers aged 13 and over only. A report says what broke and on what
// kind of phone. It carries no reader id, no email, no address and no screen contents.

let started = false;

/** Starts crash reporting. Never call this in kid-safe mode. */
export function startCrashReports(dsn: string): void {
  if (started) return;
  started = true;
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    // Crashes only: no performance traces, no session replay, no screenshots, no view tree.
    tracesSampleRate: 0,
    profilesSampleRate: 0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAutoSessionTracking: false,
    maxBreadcrumbs: 0,
    beforeSend(event) {
      delete event.user;
      delete event.request;
      delete event.server_name;
      event.breadcrumbs = [];
      return event;
    },
  });
}

/** Sends one error, if reporting was started. Does nothing otherwise. */
export function reportCrash(error: unknown): void {
  if (started) Sentry.captureException(error);
}
