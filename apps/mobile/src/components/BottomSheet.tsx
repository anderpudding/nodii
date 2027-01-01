import { SheetHeader } from './SheetHeader';
import { useMemo, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../lib/theme';
import { Button } from './Button';
import { ToastPortal } from './Toast';
import { useSheetDrag, useSheetMotion } from './sheet-motion';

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
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const motion = useSheetMotion();
  const { leave, reduced, scrimStyle, sheetStyle, onSheetLayout } = motion;
  const dismiss = useMemo(
    () => (exitSlide ? () => leave(onClose) : onClose),
    [exitSlide, leave, onClose],
  );
  // 손잡이뿐 아니라 머리줄 전체를 잡고 끌 수 있다. 버튼 누르기는 10pt 이상 움직이기 전까지 그대로 동작한다.
  const pan = useSheetDrag(motion, onClose, exitSlide);
  return (
    <Modal transparent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={dismiss}>
      <GestureHandlerRootView style={styles.root}>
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
            onLayout={onSheetLayout}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                boxShadow: shadows.sheet,
                paddingBottom: Math.max(insets.bottom, m.space.lg),
              },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View>
                <View style={styles.handleTouch}>
                  <View style={[styles.handle, { backgroundColor: colors.ink, opacity: 0.2 }]} />
                </View>
                {header ??
                  (title !== undefined || !bottomCancel ? (
                    <SheetHeader
                      title={title ?? ''}
                      headerStyle={styles.header}
                      titleStyle={[styles.title, { color: colors.ink }]}
                      // HIG Sheets: 취소는 머리줄 앞쪽(leading)에 둔다.
                      leading={
                        !bottomCancel && (
                          <Button
                            label={t('mobile.add.cancel')}
                            secondary
                            quiet
                            onPress={dismiss}
                          />
                        )
                      }
                    />
                  ) : null)}
              </View>
            </GestureDetector>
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
      </GestureHandlerRootView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, minHeight: m.height.touch },
  sheet: {
    borderTopLeftRadius: m.radius.sheet,
    borderTopRightRadius: m.radius.sheet,
    paddingHorizontal: m.space.lg,
    flexShrink: 1,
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
