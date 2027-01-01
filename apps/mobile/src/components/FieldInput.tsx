import { useState, type Ref } from 'react';
import { TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { metrics as m, useTheme } from '../../lib/theme';

/** DESIGN §7: 입력 중 표시는 두 앱이 같은 2px 밑줄이다. 글자 여백에 맞춰 칸 안쪽에 긋는다. */
export function FieldUnderline({
  invalid = false,
  inset = m.space.lg,
  width,
}: {
  invalid?: boolean;
  inset?: number;
  width?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID="field-underline"
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: m.underlineInset,
        height: m.selectionRing,
        backgroundColor: invalid ? colors.danger : colors.ink,
        ...(width ? { width, alignSelf: 'center' } : { left: inset, right: inset }),
      }}
    />
  );
}

/** 할 일 줄을 뺀 입력칸. 평소에는 채움만 보이고, 입력 중이거나 오류일 때 밑줄을 긋는다. */
export function FieldInput({
  ref,
  invalid = false,
  inset,
  containerStyle,
  onFocus,
  onBlur,
  style,
  ...props
}: TextInputProps & {
  ref?: Ref<TextInput>;
  invalid?: boolean;
  inset?: number;
  containerStyle?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={containerStyle}>
      <TextInput
        ref={ref}
        selectionColor={colors.ink}
        {...props}
        // iOS는 행간이 있으면 한 줄 글자를 아래로 밀어 밑줄에 붙인다.
        style={[style, !props.multiline && { lineHeight: undefined }]}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
      />
      {(focused || invalid) && <FieldUnderline invalid={invalid} inset={inset} />}
    </View>
  );
}
