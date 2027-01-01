import { fireEvent } from '@testing-library/react-native';

type Node = Parameters<typeof fireEvent>[0];

/** 손가락을 떼지 않은 상태를 만들어 누름 피드백을 확인한다. */
export function pressIn(node: Node) {
  fireEvent(node, 'responderGrant', {
    persist() {},
    dispatchConfig: { registrationName: 'onResponderGrant' },
    currentTarget: { measure() {} },
    nativeEvent: { pageX: 0, pageY: 0, touches: [], changedTouches: [] },
  });
}
