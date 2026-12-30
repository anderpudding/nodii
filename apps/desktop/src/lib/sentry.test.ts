import * as Sentry from '@sentry/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const envelopes: string[] = [];
beforeEach(() => {
  vi.resetModules();
  envelopes.length = 0;
  vi.stubEnv('DEV', false);
  vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o1.ingest.us.sentry.io/1');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = init.body as string | Uint8Array;
      envelopes.push(typeof body === 'string' ? body : new TextDecoder().decode(body));
      return new Response('{}');
    }),
  );
});
afterEach(async () => {
  await Sentry.close(100);
  Sentry.getCurrentScope().setClient(undefined);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('개발 빌드에서는 초기화하지 않는다', async () => {
  vi.stubEnv('DEV', true);
  const { startSentry } = await import('./sentry');
  startSentry();
  expect(Sentry.getClient()).toBeUndefined();
});

it('오류만 보내고 클릭 기록·주소·계정 ID는 담지 않으며, 끄면 보내지 않고 다시 켜면 보낸다', async () => {
  const { startSentry, stopSentry } = await import('./sentry');
  startSentry();
  const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
  Sentry.addBreadcrumb({ category: 'ui.click', message: 'private todo' });
  Sentry.captureException(new Error(`failed for ${id}`));
  await Sentry.flush(1000);
  expect(envelopes).toHaveLength(1);
  expect(envelopes[0]).toContain('failed for [Filtered]');
  expect(envelopes[0]).not.toMatch(/private todo|3f2504e0|"request"|"breadcrumbs"|"user"/);

  stopSentry();
  Sentry.captureException(new Error('while off'));
  await Sentry.flush(1000);
  expect(envelopes).toHaveLength(1);

  startSentry();
  Sentry.captureException(new Error('back on'));
  await Sentry.flush(1000);
  expect(envelopes).toHaveLength(2);
  expect(envelopes[1]).toContain('back on');
});
