import * as Sentry from '@sentry/react';
import { redactTelemetry } from '@nodii/api';

const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();

// 스위치를 끈 뒤 이미 처리 중이던 오류까지 막는다.
let allowed = false;

// 세션 집계, 클릭·요청 기록, 페이지 주소는 오류를 고치는 데 필요하지 않아 수집하지 않는다.
const unusedIntegrations = new Set(['BrowserSession', 'Breadcrumbs', 'HttpContext']);

/** 오류만 보낸다. 성능 추적·Replay·로그 옵션은 넣지 않는다(docs/17-sentry-setup.md). */
export const sentryOptions = {
  environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
  release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
  integrations: (defaults) => defaults.filter(({ name }) => !unusedIntegrations.has(name)),
  sendClientReports: false,
  maxBreadcrumbs: 0,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
  },
  beforeSend: (event) => (allowed ? redactTelemetry(event) : null),
} satisfies Sentry.BrowserOptions;

/** 출시 빌드에서만 켠다. 다시 켤 때는 기존 클라이언트를 이어 쓴다. */
export function startSentry() {
  if (!dsn || import.meta.env.DEV) return;
  allowed = true;
  const client = Sentry.getClient();
  if (client) client.getOptions().enabled = true;
  else Sentry.init({ ...sentryOptions, dsn });
}

/** 끄는 즉시 아무것도 보내지 않는다. */
export function stopSentry() {
  allowed = false;
  const client = Sentry.getClient();
  if (client) client.getOptions().enabled = false;
}
