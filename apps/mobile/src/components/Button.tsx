import { getLocale } from '@nodii/i18n';
import { ActivityIndicator, Animated, Pressable, StyleSheet } from 'react-native';
import { Text } from './Text';
import { metrics as m, useTheme } from '../../lib/theme';
import { usePressScale } from './press-scale';

/** MOB-04: 글자 버튼에도 44pt 터치 영역과 누름 피드백을 제공한다. */
export function Button({
  label,
  onPress,
  disabled = false,
  busy = false,
  secondary = false,
  quiet = false,
  pill = false,
  accessibilityLabel = label,
}: {
  label: string;
  onPress(): void;
  disabled?: boolean;
  busy?: boolean;
  secondary?: boolean;
  quiet?: boolean;
  pill?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const press = usePressScale();
  const fitting = getLocale() === 'en';
  return (
    <Animated.View style={[fitting && styles.fittingButton, press.scaleStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled, busy }}
        disabled={disabled}
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={({ pressed }) => [
          styles.button,
          fitting && styles.fittingButton,
          {
            borderRadius: pill ? m.radius.pill : m.radius.button,
            minHeight: secondary || quiet ? m.height.touch : m.height.button,
            backgroundColor: quiet
              ? 'transparent'
              : disabled
                ? colors.box
                : secondary
                  ? colors.chip
                  : colors.ink,
            paddingHorizontal: quiet ? m.space.xs : m.space.lg,
            borderColor: secondary ? colors.bg : colors.ink,
            // 크기 피드백이 주인공이고 흐림은 거든다(채운 버튼이 회색으로 바래 보이지 않게).
            opacity: pressed ? (quiet ? m.pressedOpacity : 0.85) : 1,
          },
        ]}
      >
        {busy ? (
          <ActivityIndicator
            color={disabled ? colors.muted : quiet || secondary ? colors.ink : colors.bg}
          />
        ) : (
          <Text
            numberOfLines={getLocale() === 'en' ? 1 : undefined}
            adjustsFontSizeToFit={getLocale() === 'en'}
            style={[
              styles.label,
              quiet && styles.quietLabel,
              quiet && secondary && styles.quietSecondary,
              {
                color: disabled
                  ? colors.muted
                  : quiet
                    ? secondary
                      ? colors.ink2
                      : colors.ink
                    : secondary
                      ? colors.ink
                      : colors.bg,
              },
            ]}
          >
            {label}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  button: {
    minWidth: m.height.touch,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: m.radius.button,
    borderWidth: 0,
    paddingHorizontal: m.space.lg,
    paddingVertical: m.space.sm,
  },
  fittingButton: { maxWidth: '100%', flexShrink: 1 },
  label: {
    fontFamily: m.fontExtraBold,
    fontSize: m.type.button,
    fontWeight: '800',
    letterSpacing: m.letterSpacing.button,
    textAlign: 'center',
  },
  quietLabel: { fontSize: m.type.body },
  quietSecondary: { fontFamily: m.fontFamily, fontWeight: '400' },
});
