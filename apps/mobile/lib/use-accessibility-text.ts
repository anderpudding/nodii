import { useWindowDimensions } from 'react-native';

/** iOS의 일반 글자 크기는 1.35배까지다. 그보다 큰 손쉬운 사용 크기에서만 머리줄 배치를 바꾼다. */
export function useAccessibilityText() {
  return useWindowDimensions().fontScale > 1.4;
}
