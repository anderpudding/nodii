import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { isRunningInExpoGo } from 'expo';
import { redactTelemetry } from '@nodii/api';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
const expoGo = isRunningInExpoGo();

// 폰트·환경 복원이 Expo Router 자동 탐색의 5초 제한을 넘겨도 등록할 수 있게 보관한다.
export const navigationIntegration = dsn
  ? Sentry.reactNavigationIntegration({ enableTimeToInitialDisplay: !expoGo })
  : undefined;

if (dsn && process.env.NODE_ENV !== 'test') {
  Sentry.init({
    dsn,
    environment:
      process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT || (__DEV__ ? 'development' : 'production'),
    release: process.env.EXPO_PUBLIC_SENTRY_RELEASE || undefined,
    sendDefaultPii: false,
    integrations: [
      ...(navigationIntegration ? [navigationIntegration] : []),
      Sentry.expoRouterIntegration({ enableTimeToInitialDisplay: !expoGo }),
      ...(!expoGo
        ? [
            Sentry.mobileReplayIntegration({
              maskAllText: true,
              maskAllImages: true,
              maskAllVectors: true,
            }),
          ]
        : []),
    ],
    enableNative: !expoGo,
    enableNativeFramesTracking: !expoGo,
    tracesSampleRate: __DEV__ ? 1.0 : 0.1,
    tracePropagationTargets: [],
    enableLogs: true,
    enableAutoConsoleLogs: false,
    logsOrigin: 'js',
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    beforeBreadcrumb: (breadcrumb) =>
      breadcrumb.category === 'console' ? null : redactTelemetry(breadcrumb),
    beforeSend: redactTelemetry,
    beforeSendTransaction: redactTelemetry,
    beforeSendLog: redactTelemetry,
    beforeSendSpan: redactTelemetry,
  });
  Sentry.logger.info('Application monitoring initialized', {
    app: 'nodii-mobile',
    version: Constants.expoConfig?.version || 'unknown',
  });
}
