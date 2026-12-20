/**
 * Apple 모션 규칙(WWDC 2018 Designing Fluid Interfaces)을 RN에 옮긴 공용 값.
 * 스프링은 감쇠비(damping ratio)와 응답 시간(response, 초) 두 값으로 고르고,
 * RN Animated·Reanimated가 쓰는 물리 값(stiffness/damping, mass 1)으로 바꾼다.
 */
export interface AppleSpring {
  /** 1 = 튀지 않음. 1보다 작으면 넘쳤다 돌아온다. */
  dampingRatio: number;
  /** 목표에 닿는 빠르기(초). 고정 길이가 아니다. */
  response: number;
}

export const springs = {
  /** 기본 UI 이동: 넘치지 않고 차분히 멈춘다. */
  default: { dampingRatio: 1, response: 0.35 },
  /** 누름 피드백: 손을 떼면 빠르게 제자리로. */
  press: { dampingRatio: 1, response: 0.2 },
  /** 손가락 속도가 실린 뒤(밀기·던지기)에만 살짝 튄다. */
  momentum: { dampingRatio: 0.8, response: 0.35 },
  /** 시트·서랍 (Apple 표 값). */
  sheet: { dampingRatio: 0.8, response: 0.3 },
  /** 체크 완료처럼 기쁨을 주는 작은 팝. */
  pop: { dampingRatio: 0.55, response: 0.32 },
} satisfies Record<string, AppleSpring>;

/** 감쇠비·응답 시간을 질량 1 스프링의 stiffness/damping으로 바꾼다. */
export function springPhysics({ dampingRatio, response }: AppleSpring) {
  'worklet';
  const omega = (2 * Math.PI) / response;
  return { mass: 1, stiffness: omega * omega, damping: 2 * dampingRatio * omega };
}

/**
 * 손을 뗀 속도로 멈출 위치를 내다본다(Apple 샘플 코드의 지수 감속식).
 * velocity는 px/s, decelerationRate 0.998은 일반 스크롤 느낌이다.
 */
export function project(velocity: number, decelerationRate = 0.998) {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** 경계를 넘어 끌수록 덜 따라오게 해서 딱 멈추지 않고 부드럽게 저항한다. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  'worklet';
  if (dimension <= 0) return 0;
  const sign = overshoot < 0 ? -1 : 1;
  const amount = Math.abs(overshoot);
  return (sign * (amount * dimension * constant)) / (dimension + constant * amount);
}

/** 방향이 확정되기 전 작은 떨림을 무시하는 거리(pt). */
export const gestureHysteresis = 10;
