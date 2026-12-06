import { SheetHeader } from './SheetHeader';
import { useMemo, type ReactNode } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../lib/theme';
import { Button } from './Button';
import { ToastPortal } from './Toast';
import { useSheetMotion } from './sheet-motion';

/**
 * MOB-04: 새 날짜·하루 시트의 safe area, 닫기와 손잡이 제스처를 한 곳에서 유지한다.
 * 제목이 없고 아래 취소 버튼을 쓰는 메뉴 시트는 머리줄 없이 항목만 보인다.
 * `exitSlide`를 끄면 닫기 요청을 바로 넘긴다(닫기 전에 확인 창을 띄우는 편집 시트).
 */
export function BottomSheet({
  title,
  testID,
  children,
  onClose,
  bottomCancel = false,
  header,
  keyboard = false,
  exitSlide = true,
}: {
  title?: string;
  testID: string;
  children: ReactNode;
  onClose(): void;
  bottomCancel?: boolean;
  header?: ReactNode;
  keyboard?: boolean;
  exitSlide?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { leave, reduced, scrimStyle, sheetStyle } = useSheetMotion();
  const dismiss = useMemo(
    () => (exitSlide ? () => leave(onClose) : onClose),
    [exitSlide, leave, onClose],
  );
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          gesture.dy > m.space.md && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > m.height.touch) dismiss();
        },
      }),
    [dismiss],
  );
  return (
    <Modal transparent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={dismiss}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrimStyle]}
      />
      <KeyboardAvoidingView
        behavior={keyboard ? (Platform.OS === 'ios' ? 'padding' : 'height') : undefined}
        style={[styles.overlay, { paddingTop: insets.top }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.dismiss')}
          onPress={dismiss}
          style={styles.backdrop}
        />
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(insets.bottom, m.space.lg),
            },
            sheetStyle,
          ]}
        >
          <View {...pan.panHandlers} style={styles.handleTouch}>
            <View style={[styles.handle, { backgroundColor: colors.ink, opacity: 0.2 }]} />
          </View>
          {header ??
            (title !== undefined || !bottomCancel ? (
              <SheetHeader
                title={title ?? ''}
                headerStyle={styles.header}
                titleStyle={[styles.title, { color: colors.ink }]}
                trailing={
                  !bottomCancel && (
                    <Button label={t('mobile.add.cancel')} secondary quiet onPress={dismiss} />
                  )
                }
              />
            ) : null)}
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={styles.content}
          >
            {children}
            {bottomCancel && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('mobile.add.cancel')}
                onPress={dismiss}
                style={({ pressed }) => [
                  styles.cancel,
                  {
                    borderColor: colors.chip,
                    backgroundColor: colors.chip,
                    opacity: pressed ? m.pressedOpacity : 1,
                  },
                ]}
              >
                <Text style={[styles.cancelText, { color: colors.ink2 }]}>
                  {t('mobile.add.cancel')}
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
      <ToastPortal />
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, minHeight: m.height.touch },
  sheet: {
    borderTopLeftRadius: m.radius.sheet,
    borderTopRightRadius: m.radius.sheet,
    paddingHorizontal: m.space.lg,
    flexShrink: 1,
    boxShadow: '0 -16px 48px rgba(17,19,24,0.16)',
  },
  handleTouch: { minHeight: m.height.touch, alignItems: 'center', justifyContent: 'center' },
  handle: { width: m.handle.width, height: m.handle.height, borderRadius: m.radius.pill },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.sm,
    paddingBottom: m.space.sm,
  },
  title: { flex: 1, fontFamily: m.fontExtraBold, fontSize: m.type.heading },
  cancel: {
    minHeight: m.height.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
    borderRadius: m.radius.pill,
    marginTop: m.space.lg,
  },
  cancelText: { fontFamily: m.fontExtraBold, fontSize: m.type.button },
  content: { gap: m.space.sm, paddingBottom: m.space.lg },
});
