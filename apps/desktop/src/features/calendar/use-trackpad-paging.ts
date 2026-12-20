import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

/** 넘기기로 정하는 최소 거리(px). 격자 폭의 25%와 비교해 더 작은 쪽을 쓴다. */
const commitDistance = 80;
/** 이 시간 동안 휠 이벤트가 없으면 손가락을 뗀 것으로 본다(관성 스크롤 포함). */
const quiet = 120;
const outDuration = 160;

const settle = 'transform var(--spring-duration) var(--ease-spring)';

/** 격자의 위치만 직접 바꾼다(다시 그리지 않음). */
function place(grid: HTMLElement | null, x: number, transition = 'none') {
  if (!grid) return;
  grid.style.transition = transition;
  grid.style.transform = x ? `translateX(${x}px)` : '';
}

/** 새 칸을 들어올 쪽 바깥에 두었다가 스프링으로 제자리에 놓는다. */
function enterFrom(grid: HTMLElement, direction: -1 | 1) {
  place(grid, direction * grid.clientWidth);
  void grid.getBoundingClientRect();
  place(grid, 0, settle);
}

const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * CAL-01 + Apple 모션 규칙: 트랙패드 두 손가락 가로 밀기로 달(주)을 넘긴다(맥 캘린더와 같은 방식).
 * 미는 동안 격자가 손가락을 1:1로 따라오고, 손을 떼면 충분히 밀었으면 그 방향으로 나가며
 * 새 달은 반대쪽에서 스프링으로 들어온다(들어온 길과 나간 길이 이어짐). 덜 밀었으면 스프링으로 돌아온다.
 * 넘긴 뒤 이어지는 관성 이벤트는 무시해 한 번 밀 때 한 칸만 넘긴다.
 * 매 이벤트마다 다시 그리지 않고 격자의 transform만 직접 바꾼다.
 */
export function useTrackpadPaging(
  container: RefObject<HTMLElement | null>,
  target: RefObject<HTMLElement | null>,
  pageKey: string,
  onPage: (direction: -1 | 1) => void,
) {
  const latest = useRef(onPage);
  useEffect(() => {
    latest.current = onPage;
  });
  const state = useRef({ x: 0, timer: 0, locked: false, incoming: 0 as -1 | 0 | 1 });
  useEffect(() => {
    const area = container.current;
    if (!area) return;
    const st = state.current;
    const move = (x: number, transition = 'none') => place(target.current, x, transition);
    const release = () => {
      const width = target.current?.clientWidth || 300;
      const x = st.x;
      st.x = 0;
      if (Math.abs(x) < Math.min(commitDistance, width * 0.25)) {
        move(0, settle);
        return;
      }
      // 내용이 왼쪽으로 밀렸으면 다음 칸.
      const direction = x < 0 ? 1 : -1;
      st.locked = true;
      if (reducedMotion()) {
        move(0);
        latest.current(direction);
        return;
      }
      move(-direction * width, `transform ${outDuration}ms ease-in`);
      window.setTimeout(() => {
        st.incoming = direction;
        latest.current(direction);
        // 칸이 바뀌지 않았으면(넘길 수 없는 경우) 화면 밖에 남지 않게 되돌린다.
        window.setTimeout(() => {
          if (st.incoming) {
            st.incoming = 0;
            move(0, settle);
          }
        }, 100);
      }, outDuration);
    };
    const wheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      window.clearTimeout(st.timer);
      st.timer = window.setTimeout(() => {
        if (st.locked) st.locked = false;
        else release();
      }, quiet);
      if (st.locked) return;
      st.x -= event.deltaX;
      move(reducedMotion() ? 0 : st.x);
    };
    area.addEventListener('wheel', wheel, { passive: false });
    return () => {
      area.removeEventListener('wheel', wheel);
      window.clearTimeout(st.timer);
    };
  }, [container, target]);
  // 새 칸이 그려지기 직전에 들어올 쪽 바깥에 두고 스프링으로 제자리에 놓는다.
  useLayoutEffect(() => {
    const grid = target.current;
    const st = state.current;
    if (!grid || !st.incoming) return;
    const direction = st.incoming;
    st.incoming = 0;
    enterFrom(grid, direction);
  }, [pageKey, target]);
}
