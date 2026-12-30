import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, it, vi } from 'vitest';
import { restoreErrorReporting, saveErrorReporting, useErrorReporting } from './error-reporting';

const sentry = vi.hoisted(() => ({ startSentry: vi.fn(), stopSentry: vi.fn() }));
vi.mock('./sentry', () => sentry);
const key = 'nodii.errorReports';
beforeEach(async () => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  await AsyncStorage.removeItem(key);
  useErrorReporting.setState({ enabled: true });
});

it('기본은 켜짐이고, 끈 선택은 다시 실행해도 유지된다', async () => {
  await restoreErrorReporting();
  expect(sentry.startSentry).toHaveBeenCalledOnce();
  await saveErrorReporting(false);
  expect(sentry.stopSentry).toHaveBeenCalledOnce();

  sentry.startSentry.mockClear();
  useErrorReporting.setState({ enabled: true });
  await restoreErrorReporting();
  expect(useErrorReporting.getState().enabled).toBe(false);
  expect(sentry.startSentry).not.toHaveBeenCalled();
});

it('저장된 선택을 읽지 못하면 보내지 않는다', async () => {
  vi.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('unavailable'));
  await restoreErrorReporting();
  expect(sentry.startSentry).not.toHaveBeenCalled();
  expect(useErrorReporting.getState().enabled).toBe(false);
});

it('저장에 실패하면 화면과 전송 상태를 되돌린다', async () => {
  vi.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));
  await expect(saveErrorReporting(false)).rejects.toThrow('disk full');
  expect(useErrorReporting.getState().enabled).toBe(true);
  expect(sentry.startSentry).toHaveBeenCalledOnce();
});
