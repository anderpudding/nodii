import { SheetHeader } from '../../components/SheetHeader';
import { useLocale } from '../../../lib/use-locale';
import { useOnline } from '../../../lib/connectivity';
import { useCallback, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Text } from '../../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import type { TodoRecord } from '@nodii/api';
import { goalInk, normalizeTitle, type Goal } from '@nodii/core';
import { t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../../lib/theme';
import { ToastPortal } from '../../components/Toast';
import { useSheetDrag, useSheetMotion } from '../../components/sheet-motion';
import { Button } from '../../components/Button';
import { ActionIcon } from '../../components/ActionIcon';
import { SproutCheck } from '../../components/SproutCheck';
import { actionLabel, todoActions, type TodoAction } from './actions';
import { GoalBadge } from './GoalBadge';
import { submissionTitle } from './model';

/** MOB-01/04: 밀기 동작을 모두 메뉴에 노출하고 이름은 별도 시트에서 고친다. */
export function TodoMenu({
  todo,
  goal,
  locked,
  onAction,
  onSave,
  onClose,
}: {
  todo: TodoRecord;
  goal: Goal;
  locked: boolean;
  onAction(action: Exclude<TodoAction, 'rename'>): void;
  onSave(title: string): Promise<void>;
  onClose(): void;
}) {
  useLocale();
  const { colors, shadows, isDark } = useTheme();
  const ink = goalInk(goal.color, colors.chip, isDark);
  const online = useOnline();
  const motion = useSheetMotion();
  const { leave, reduced, scrimStyle, sheetStyle, onSheetLayout } = motion;
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(todo.title);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<TextInput>(null);
  const busy = useRef(false);
  const discardTitle = t('mobile.add.discard.title');
  const discardDescription = t('mobile.add.discard.description');
  const discardContinue = t('mobile.add.discard.continue');
  const discardAction = t('mobile.add.discard.action');
  const close = useCallback(() => {
    if (saving) return;
    if (!editing || draft === todo.title) {
      leave(onClose);
      return;
    }
    Alert.alert(discardTitle, discardDescription, [
      { text: discardContinue, style: 'cancel' },
      { text: discardAction, style: 'destructive', onPress: onClose },
    ]);
  }, [
    leave,
    saving,
    editing,
    draft,
    todo.title,
    onClose,
    discardTitle,
    discardDescription,
    discardContinue,
    discardAction,
  ]);
  // 고친 이름이 남아 있으면 닫기 전에 확인 창을 띄우므로 시트는 제자리로 돌아간다.
  const clean = !editing || draft === todo.title;
  const pan = useSheetDrag(motion, clean ? onClose : close, clean);
  async function submit(event?: unknown) {
    if (!online || busy.current || locked) return;
    const title = submissionTitle(draft, event);
    if (!title) {
      // IME 확인 이벤트는 검증 오류도 띄우지 않는다.
      if (!normalizeTitle(draft)) setInvalid(true);
      return;
    }
    if (title === todo.title) {
      onClose();
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      await onSave(title);
      onClose();
    } catch {
      /* 기존 훅이 캐시 롤백과 토스트를 처리하며 입력은 유지한다. */
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <Modal transparent visible animationType={reduced ? 'none' : 'fade'} onRequestClose={close}>
      <GestureHandlerRootView style={styles.root}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, scrimStyle]}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.overlay}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile.menu.dismiss')}
            onPress={close}
            style={styles.backdrop}
          />
          <Animated.View
            testID="todo-menu-sheet"
            accessibilityViewIsModal
            onLayout={onSheetLayout}
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                boxShadow: shadows.sheet,
                paddingBottom: Math.max(insets.bottom, m.space.lg),
                maxHeight: '100%',
              },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View style={styles.handleTouch}>
                <View style={[styles.handle, { backgroundColor: colors.ink, opacity: 0.2 }]} />
              </View>
            </GestureDetector>
            {editing ? (
              <>
                <SheetHeader
                  title={t('todo.action.rename')}
                  headerStyle={styles.header}
                  titleStyle={[styles.heading, { color: colors.ink }]}
                  leading={
                    <Button
                      label={t('mobile.add.cancel')}
                      secondary
                      quiet
                      disabled={saving}
                      onPress={close}
                    />
                  }
                  trailing={
                    <Button
                      label={t('mobile.rename.save')}
                      quiet
                      busy={saving}
                      disabled={!online || saving || locked || !normalizeTitle(draft)}
                      onPress={() => void submit()}
                    />
                  }
                />
                <ScrollView
                  keyboardShouldPersistTaps="always"
                  contentContainerStyle={styles.editor}
                >
                  <View style={styles.inputRow}>
                    <View style={styles.checkSpace} accessibilityElementsHidden>
                      <SproutCheck color={goal.color} done={todo.isDone} />
                    </View>
                    <TextInput
                      ref={input}
                      autoFocus
                      value={draft}
                      onChangeText={(value) => {
                        setDraft(value);
                        setInvalid(false);
                      }}
                      editable={!saving}
                      accessibilityLabel={t('todo.title')}
                      returnKeyType="done"
                      submitBehavior="submit"
                      onSubmitEditing={(event) => void submit(event.nativeEvent)}
                      selectionColor={ink}
                      style={[
                        styles.input,
                        {
                          color: colors.ink,
                          borderBottomColor: invalid ? colors.danger : ink,
                        },
                      ]}
                    />
                  </View>
                  {invalid && (
                    <Text
                      accessibilityRole="alert"
                      style={[styles.supporting, { color: colors.danger }]}
                    >
                      {t('mobile.rename.invalid')}
                    </Text>
                  )}
                </ScrollView>
              </>
            ) : (
              <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.header}>
                  <GoalBadge goal={goal} />
                  <Text numberOfLines={1} style={[styles.menuTitle, { color: colors.ink }]}>
                    {todo.title}
                  </Text>
                </View>
                {!online && (
                  <Text style={[styles.supporting, { color: colors.muted }]}>
                    {t('sync.writeDisabled')}
                  </Text>
                )}
                {todoActions.map(({ id }) => (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={
                      id === 'move' ? t('todo.action.move.menu') : actionLabel(id, todo.isDone)
                    }
                    accessibilityState={{ disabled: !online || locked, busy: locked }}
                    accessibilityHint={!online ? t('sync.writeDisabled') : undefined}
                    disabled={!online || locked}
                    onPress={() => {
                      if (id === 'rename') setEditing(true);
                      else {
                        onClose();
                        onAction(id);
                      }
                    }}

                    style={({ pressed }) => [
                      styles.item,
                      {
                        borderBottomColor: colors.line,
                        borderColor: colors.surface,
                        opacity: pressed ? m.pressedOpacity : 1,
                      },
                    ]}
                  >
                    <ActionIcon action={id} color={id === 'delete' ? colors.danger : colors.ink} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.itemText,
                          { color: id === 'delete' ? colors.danger : colors.ink },
                        ]}
                      >
                        {id === 'move' ? t('todo.action.move.menu') : actionLabel(id, todo.isDone)}
                      </Text>
                      {id === 'move' && (
                        <Text style={[styles.supporting, { color: colors.muted }]}>
                          {t('todo.action.move.description')}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('mobile.add.cancel')}
                  onPress={close}
                  style={({ pressed }) => [
                    styles.cancel,
                    {
                      borderColor: colors.chip,
                      backgroundColor: colors.chip,
                      opacity: pressed ? m.pressedOpacity : 1,
                    },
                  ]}
                >
                  <Text style={[styles.cancelText, { color: colors.ink }]}>
                    {t('mobile.add.cancel')}
                  </Text>
                </Pressable>
              </ScrollView>
            )}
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
    gap: m.space.md,
    paddingBottom: m.space.lg,
  },
  heading: { flex: 1, fontFamily: m.fontExtraBold, fontSize: m.type.heading, textAlign: 'center' },
  menuTitle: { flex: 1, fontFamily: m.fontExtraBold, fontSize: m.type.body },
  content: { paddingBottom: m.space.lg },
  item: {
    minHeight: m.height.menu,
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.lg,
    borderWidth: 0,
    borderBottomWidth: m.border,
    paddingHorizontal: m.space.xs,
    paddingVertical: m.space.sm,
  },
  itemText: { fontFamily: m.fontFamily, fontSize: m.type.body },
  cancelText: { fontFamily: m.fontExtraBold, fontSize: m.type.button },
  cancel: {
    minHeight: m.height.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
    borderRadius: m.radius.pill,
    marginTop: m.space.lg,
  },
  editor: { gap: m.space.sm, paddingBottom: m.space.lg },
  inputRow: { flexDirection: 'row', alignItems: 'center' },
  checkSpace: { width: m.height.touch, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: m.height.field,
    padding: 0,
    borderBottomWidth: m.selectionRing,
    fontFamily: m.fontFamily,
    fontSize: m.type.body,
  },
  supporting: { fontFamily: m.fontMedium, fontSize: m.type.supporting },
});
