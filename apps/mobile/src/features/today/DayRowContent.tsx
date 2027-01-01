import { useContext } from 'react';
import { VisibilityContext } from '../social/VisibilityContext';
import { SproutCheck } from '../../components/SproutCheck';
import { useOnline } from '../../../lib/connectivity';
import { Pressable, StyleSheet, View, type AccessibilityActionInfo } from 'react-native';
import { Text } from '../../components/Text';
import { type Goal } from '@nodii/core';
import { t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';

/** ROUT-05: 할 일과 루틴의 체크·제목은 같은 렌더러로 그려 모양이 갈라지지 않게 한다. */
export function DayRowContent({
  title,
  isDone,
  goal,
  locked,
  menuTestID,
  accessibilityActions,
  onToggle,
  onMenu,
  onAction,
}: {
  title: string;
  isDone: boolean;
  goal: Goal;
  locked: boolean;
  menuTestID: string;
  accessibilityActions: AccessibilityActionInfo[];
  onToggle(): void;
  onMenu(): void;
  onAction(name: string): void;
}) {
  const { colors } = useTheme();
  const online = useOnline();
  const social = useContext(VisibilityContext);
  const legacyOffline = !online && !social;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={t(isDone ? 'todo.uncomplete' : 'todo.complete', {
          title: title,
        })}
        accessibilityState={{
          checked: isDone,
          disabled: locked || legacyOffline,
          busy: locked,
        }}
        accessibilityHint={legacyOffline ? t('sync.writeDisabled') : undefined}
        disabled={locked || legacyOffline}
        onPress={() => {
          // 진동은 체크 모양이 바뀌는 순간과 같은 프레임에 울린다(완료는 부드럽게, 취소는 가볍게).
          if (isDone) haptics.selection();
          else haptics.soft();
          onToggle();
        }}
        style={({ pressed }) => [
          styles.touch,
          {
            opacity: pressed || legacyOffline ? m.pressedOpacity : 1,
            transform: [{ scale: pressed ? 0.88 : 1 }],
            borderColor: colors.bg,
          },
        ]}
      >
        <SproutCheck color={goal.color} done={isDone} />
      </Pressable>
      <Pressable
        testID={menuTestID}
        accessibilityRole="button"
        accessibilityLabel={t('mobile.menu.open', { title: title })}
        accessibilityState={{ disabled: locked, busy: locked }}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={(event) => onAction(event.nativeEvent.actionName)}
        disabled={locked}
        onPress={onMenu}
        style={({ pressed }) => [
          styles.titleTouch,
          {
            opacity: pressed ? m.pressedOpacity : 1,
            borderColor: colors.bg,
          },
        ]}
      >
        <Text
          style={[
            styles.title,
            {
              color: isDone ? colors.ink2 : colors.ink,
            },
          ]}
        >
          {title}
        </Text>
        {legacyOffline && (
          <Text
            style={{ color: colors.muted, fontFamily: m.fontMedium, fontSize: m.type.supporting }}
          >
            {t('sync.writeDisabled')}
          </Text>
        )}
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  row: { minHeight: m.height.field, flexDirection: 'row', alignItems: 'center' },
  touch: {
    width: m.height.touch,
    minHeight: m.height.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: m.selectionRing,
    borderRadius: m.radius.mark,
  },
  titleTouch: {
    flex: 1,
    minHeight: m.height.touch,
    justifyContent: 'center',
    borderWidth: m.selectionRing,
    borderRadius: m.radius.mark,
  },
  title: {
    paddingVertical: m.space.sm,
    fontFamily: m.fontFamily,
    fontSize: m.type.body,
    lineHeight: m.type.body * m.lineHeight.body,
  },
});
