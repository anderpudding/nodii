import * as Sentry from '@sentry/react';
import { redactTelemetry } from '@nodii/api';

const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();

if (dsn && !import.meta.env.VITEST) {
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
    release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true }),
    ],
    tracesSampleRate: import.meta.env.DEV ? 1.0 : 0.1,
    // Supabase의 CORS·인증 흐름에 추적 헤더를 추가하지 않는다.
    tracePropagationTargets: [],
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
    },
    beforeBreadcrumb: (breadcrumb) =>
      breadcrumb.category === 'console' ? null : redactTelemetry(breadcrumb),
    beforeSend: redactTelemetry,
    beforeSendLog: redactTelemetry,
    beforeSendSpan: redactTelemetry,
  });
  Sentry.logger.info('Application monitoring initialized', { app: 'nodii-desktop' });
}
