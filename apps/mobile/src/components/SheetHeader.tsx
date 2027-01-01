import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Text } from './Text';
import { getLocale } from '@nodii/i18n';
import { useAccessibilityText } from '../../lib/use-accessibility-text';
import { useLargeEnglishText } from '../../lib/use-large-english-text';
import { metrics as m } from '../../lib/theme';

/** SET-06: 확대 영어 제목과 동작이 폭을 다투지 않게 하고 한국어 원래 행은 보존한다. */
export function SheetHeader({
  title,
  leading,
  trailing,
  centered = false,
  headerStyle,
  titleStyle,
}: {
  title: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** 한쪽에만 버튼이 있어도 제목을 시트 한가운데에 둔다. */
  centered?: boolean;
  headerStyle: StyleProp<ViewStyle>;
  titleStyle: StyleProp<TextStyle>;
}) {
  const stacked = useLargeEnglishText();
  const accessibilityText = useAccessibilityText();
  const largeTitle = { ...StyleSheet.flatten(titleStyle) };
  delete largeTitle.flex;
  const heading = (
    <Text
      accessibilityRole="header"
      lineBreakStrategyIOS="hangul-word"
      numberOfLines={getLocale() === 'en' ? 2 : undefined}
      adjustsFontSizeToFit={getLocale() === 'en'}
      style={
        stacked
          ? largeTitle
          : centered
            ? [largeTitle, accessibilityText ? { flex: 1 } : { flexShrink: 1 }]
            : titleStyle
      }
    >
      {title}
    </Text>
  );
  // 글자가 아주 크면 같은 폭으로 나눈 칸에 버튼이 들어가지 않아, 가운데 맞춤보다 버튼의 제 폭을 지킨다.
  const side = accessibilityText ? { flexShrink: 0 } : { flex: 1 };
  if (!stacked && centered)
    return (
      // 실행 중에 글자 크기를 바꾸면 이전 칸 너비가 남아 제목이 치우치므로 머리줄을 새로 그린다.
      <View key={accessibilityText ? 'natural' : 'centered'} style={headerStyle}>
        <View testID="sheet-header-leading" style={[side, { alignItems: 'flex-start' }]}>
          {leading}
        </View>
        {heading}
        <View testID="sheet-header-trailing" style={[side, { alignItems: 'flex-end' }]}>
          {trailing}
        </View>
      </View>
    );
  if (!stacked)
    return (
      <View style={headerStyle}>
        {leading}
        {heading}
        {trailing}
      </View>
    );
  return (
    <View style={[headerStyle, { flexDirection: 'column', alignItems: 'stretch' }]}>
      {heading}
      {(leading || trailing) && (
        <View style={{ flexDirection: 'row', gap: m.space.sm }}>
          <View style={{ flex: 1 }}>{leading}</View>
          <View style={{ flex: 1 }}>{trailing}</View>
        </View>
      )}
    </View>
  );
}
