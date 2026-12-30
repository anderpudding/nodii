import { beforeEach, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  init: vi.fn(),
  setUser: vi.fn(),
  close: vi.fn(async () => {}),
  getClient: vi.fn(() => ({})),
}));
vi.mock('@sentry/react-native', () => sdk);
vi.mock('expo', () => ({ isRunningInExpoGo: () => false }));

const settle = () => new Promise((resolve) => setTimeout(resolve));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('EXPO_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.us.sentry.io/1');
  vi.stubGlobal('__DEV__', false);
});

it('개발 빌드에서는 시작하지 않는다', async () => {
  vi.stubGlobal('__DEV__', true);
  const { startSentry } = await import('./sentry');
  startSentry();
  await settle();
  expect(sdk.init).not.toHaveBeenCalled();
});

it('추적·Replay·로그 없이 시작하고 설치 ID 대신 고정 값을 쓴다', async () => {
  const { startSentry } = await import('./sentry');
  startSentry();
  await settle();
  const options = sdk.init.mock.calls[0]![0];
  expect(Object.keys(options).filter((name) => /SampleRate|integrations/i.test(name))).toEqual([]);
  expect(options).toMatchObject({
    enableLogs: false,
    enableAutoSessionTracking: false,
    enableNetworkBreadcrumbs: false,
    maxBreadcrumbs: 0,
    sendDefaultPii: false,
  });
  expect(sdk.setUser).toHaveBeenCalledWith({ id: 'anonymous' });
});

it('시작에 실패해도 이후 끄기는 실행한다', async () => {
  const { startSentry, stopSentry } = await import('./sentry');
  sdk.init.mockImplementationOnce(() => {
    throw new Error('init failed');
  });
  startSentry();
  await settle();
  stopSentry();
  await settle();
  expect(sdk.close).toHaveBeenCalledOnce();
});

it('끄면 JS 오류를 버리고 네이티브 SDK를 닫으며, 빠르게 바꿔도 마지막 선택을 따른다', async () => {
  const { sentryOptions, startSentry, stopSentry } = await import('./sentry');
  const event = { type: undefined, message: 'failed' };
  startSentry();
  expect(sentryOptions.beforeSend(event)).toEqual(event);
  await settle();
  stopSentry();
  expect(sentryOptions.beforeSend(event)).toBeNull();
  await settle();
  expect(sdk.close).toHaveBeenCalledOnce();

  sdk.init.mockClear();
  startSentry();
  stopSentry();
  await settle();
  expect(sdk.init).not.toHaveBeenCalled();
});
