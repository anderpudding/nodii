import * as Sentry from '@sentry/react-native';
import { isRunningInExpoGo } from 'expo';
import { redactTelemetry } from '@nodii/api';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();

// 스위치를 끈 뒤 이미 처리 중이던 오류까지 막는다.
let allowed = false;
// 네이티브 SDK의 종료와 재시작이 겹치지 않게 순서대로 실행한다.
let queue: Promise<unknown> = Promise.resolve();
function enqueue(task: () => void | Promise<unknown>) {
  // 한 번 실패해도 다음 끄기·켜기는 반드시 실행한다.
  queue = queue.then(task).catch(() => {});
}

/** 오류와 크래시만 보낸다. 성능 추적·Replay·로그는 끈다(docs/17-sentry-setup.md). */
export const sentryOptions = {
  environment: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || 'production',
  release: process.env.EXPO_PUBLIC_SENTRY_RELEASE || undefined,
  sendDefaultPii: false,
  enableLogs: false,
  enableAutoSessionTracking: false,
  enableAutoPerformanceTracing: false,
  enableAppStartTracking: false,
  enableNativeFramesTracking: false,
  enableStallTracking: false,
  enableAppHangTracking: false,
  sendClientReports: false,
  // 버튼 이름과 요청 주소에 할 일 제목·계정 ID가 담길 수 있다. 네이티브 기록은 beforeSend를 거치지 않는다.
  maxBreadcrumbs: 0,
  enableNetworkBreadcrumbs: false,
  enableUserInteractionBreadcrumbs: false,
  beforeSend: (event) => (allowed ? redactTelemetry(event) : null),
} satisfies Sentry.ReactNativeOptions;

/** 출시 빌드에서만 켠다. Expo Go에는 네이티브 모듈이 없어 켜지 않는다. */
export function startSentry() {
  if (!dsn || __DEV__ || isRunningInExpoGo()) return;
  allowed = true;
  enqueue(() => {
    if (!allowed) return;
    Sentry.init({ ...sentryOptions, dsn });
    // 사용자가 비어 있으면 네이티브 SDK가 설치 ID를 붙이므로 모두에게 같은 값을 넣는다.
    Sentry.setUser({ id: 'anonymous' });
  });
}

/** 끄는 즉시 JS 오류를 막고, 네이티브 크래시 수집도 종료한다. */
export function stopSentry() {
  allowed = false;
  enqueue(async () => {
    if (allowed || !Sentry.getClient()) return;
    await Sentry.close();
  });
}
