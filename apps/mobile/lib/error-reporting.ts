import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { startSentry, stopSentry } from './sentry';

const key = 'nodii.errorReports';
export const useErrorReporting = create<{ enabled: boolean }>(() => ({ enabled: true }));
let revision = 0;

function apply(enabled: boolean) {
  useErrorReporting.setState({ enabled });
  if (enabled) startSentry();
  else stopSentry();
}

/** 저장된 선택을 읽은 뒤에만 시작한다. 읽지 못하면 이번 실행에서는 보내지 않는다. */
export async function restoreErrorReporting() {
  const currentRevision = revision;
  const enabled = await AsyncStorage.getItem(key).then(
    (value) => value !== 'off',
    () => false,
  );
  if (currentRevision === revision) apply(enabled);
}

/** 저장 실패 시 화면과 전송 상태를 함께 되돌리고 호출 화면에서 알린다. */
export async function saveErrorReporting(enabled: boolean) {
  const previous = useErrorReporting.getState().enabled;
  const currentRevision = ++revision;
  apply(enabled);
  try {
    await AsyncStorage.setItem(key, enabled ? 'on' : 'off');
  } catch (error) {
    if (currentRevision === revision) apply(previous);
    throw error;
  }
}
