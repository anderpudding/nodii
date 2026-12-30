import { useSyncExternalStore } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import { load } from '@tauri-apps/plugin-store';
import { startSentry, stopSentry } from './sentry';

const key = 'nodii-error-reports';
let enabled = true;
let revision = 0;
const listeners = new Set<() => void>();

function readMirror(): boolean | undefined {
  try {
    const value = localStorage.getItem(key);
    return value === 'on' ? true : value === 'off' ? false : undefined;
  } catch {
    return undefined;
  }
}
function writeMirror(value: boolean) {
  localStorage.setItem(key, value ? 'on' : 'off');
}
function apply(value: boolean) {
  enabled = value;
  if (value) startSentry();
  else stopSentry();
  listeners.forEach((listener) => listener());
}

/** 기기 설정만 구독하고 서버 프로필에 복사하지 않는다. */
export function useErrorReporting() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => enabled,
  );
}

/** 첫 렌더 전에 부른다. 미러가 없으면 저장된 선택을 확인할 때까지 보내지 않는다. */
export async function startErrorReporting() {
  const mirror = readMirror();
  if (mirror !== undefined) {
    apply(mirror);
    return;
  }
  const currentRevision = revision;
  try {
    let value = true;
    if (isTauri()) {
      const store = await load('settings.json', { autoSave: false });
      value = (await store.get<boolean>('errorReports')) !== false;
    }
    if (currentRevision !== revision) return;
    apply(value);
    writeMirror(value);
  } catch {
    // 끈 적이 있는지 확인할 수 없으면 이번 실행에서는 보내지 않는다.
    if (currentRevision === revision) apply(false);
  }
}

/** 저장 실패 시 화면과 전송 상태를 함께 되돌린다. */
export async function setErrorReporting(value: boolean) {
  const previous = enabled;
  const currentRevision = ++revision;
  apply(value);
  try {
    if (isTauri()) {
      const store = await load('settings.json', { autoSave: false });
      await store.set('errorReports', value);
      await store.save();
    }
    writeMirror(value);
  } catch (error) {
    if (revision === currentRevision) apply(previous);
    throw error;
  }
}
