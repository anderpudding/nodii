import * as Haptics from 'expo-haptics';

/**
 * HIG Playing haptics: 시스템 패턴을 정해진 뜻으로만, 원인이 되는 순간에 한 번씩 쓴다.
 * 진동을 쓸 수 없는 기기·시뮬레이터에서도 동작은 계속돼야 하므로 오류는 무시한다.
 * iOS 설정의 "시스템 햅틱"을 끄면 시스템이 알아서 재생하지 않는다.
 */
function play(run: () => Promise<void>) {
  try {
    void run().catch(() => {});
  } catch {
    /* 네이티브 모듈이 없는 환경(테스트, 웹) */
  }
}

export const haptics = {
  /** 값이 바뀔 때: 날짜·탭·세그먼트 선택, 순서 바꾸기 중 칸 넘어감. */
  selection: () => play(() => Haptics.selectionAsync()),
  /** 할 일 완료처럼 부드러운 확정. */
  soft: () => play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  /** 길게 눌러 들어 올림, 밀기가 실행 선을 넘음. */
  light: () => play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** 끌던 행이 자리에 놓임. */
  rigid: () => play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
  /** 작업 결과 알림(실패). */
  error: () => play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** 되돌릴 수 없는 일을 앞둔 경고(확인 창을 띄울 때). */
  warning: () => play(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
