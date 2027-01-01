import type { Ref } from 'react';
import { Text as NativeText, useWindowDimensions, type TextProps } from 'react-native';

/** Dynamic Type: 글자만 다시 측정하고 화면의 입력 상태와 저장 요청은 유지한다 (NFR-12). */
export function Text(props: TextProps & { ref?: Ref<NativeText> }) {
  const { fontScale } = useWindowDimensions();
  return <NativeText key={props.allowFontScaling === false ? 1 : fontScale} {...props} />;
}
