import { beforeEach, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({ startSentry: vi.fn(), stopSentry: vi.fn() }));
const store = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), save: vi.fn() }));
vi.mock('./sentry', () => sentry);
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/plugin-store', () => ({ load: vi.fn(async () => store) }));

const key = 'nodii-error-reports';
beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  localStorage.clear();
});

it('저장된 선택이 없으면 켜고, 껐던 기기에서는 시작하지 않는다', async () => {
  const { startErrorReporting } = await import('./error-reporting');
  await startErrorReporting();
  expect(sentry.startSentry).toHaveBeenCalledOnce();

  localStorage.setItem(key, 'off');
  sentry.startSentry.mockClear();
  await startErrorReporting();
  expect(sentry.startSentry).not.toHaveBeenCalled();
  expect(sentry.stopSentry).toHaveBeenCalledOnce();
});

it('미러가 없을 때는 원본을 확인하고, 읽지 못하면 보내지 않는다', async () => {
  const { startErrorReporting } = await import('./error-reporting');
  store.get.mockResolvedValueOnce(false);
  await startErrorReporting();
  expect(localStorage.getItem(key)).toBe('off');
  localStorage.clear();
  store.get.mockRejectedValueOnce(new Error('store unavailable'));
  await startErrorReporting();
  expect(sentry.startSentry).not.toHaveBeenCalled();
});

it('끄면 바로 멈추고 저장하며, 저장에 실패하면 되돌린다', async () => {
  const { setErrorReporting } = await import('./error-reporting');
  await setErrorReporting(false);
  expect(sentry.stopSentry).toHaveBeenCalledOnce();
  expect(store.set).toHaveBeenCalledWith('errorReports', false);
  expect(localStorage.getItem(key)).toBe('off');

  store.save.mockRejectedValueOnce(new Error('disk full'));
  await expect(setErrorReporting(true)).rejects.toThrow('disk full');
  expect(sentry.stopSentry).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(key)).toBe('off');
});
