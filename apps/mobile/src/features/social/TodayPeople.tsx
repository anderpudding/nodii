import { useRef, useState, type ReactNode } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../../components/Text';
import {
  avatarUrl,
  relationshipErrorKey,
  useTodayPeople,
  useUpdateTodayPerson,
  type NodiiClient,
  type TodayPerson,
} from '@nodii/api';
import { moveTodayPerson, orderTodayPeople, type SocialProfile } from '@nodii/core';
import { t } from '@nodii/i18n';
import { metrics as m, useReducedMotion, useTheme } from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';
import { springPhysics, springs } from '../../../lib/motion';
import { Button } from '../../components/Button';
import { FieldInput } from '../../components/FieldInput';
import { ToastPortal, useToast } from '../../components/Toast';
import { droppedRowIndex } from '../../components/gestures/swipe';
import { Avatar, ProfileNav, profileStyles as s } from './Primitives';
import { ProfileSwitch } from './ProfilePrivacy';

/** 끄는 동안 행 전체가 손가락을 따라 움직이게 하는 공유 값(위치·들림). */
function useLift() {
  return { y: useSharedValue(0), lifted: useSharedValue(0) };
}

/**
 * SOC-36 + Apple 모션: 손잡이를 잡는 순간 행이 살짝 떠오르고(진동),
 * 끄는 동안 손가락을 1:1로 따라오며, 놓으면 자리에 내려앉는다(진동).
 * 매 이동마다 다시 그리지 않고 UI 스레드에서 움직여 끊기지 않는다.
 */
function LiftRow({
  lift,
  children,
  onLayout,
}: {
  lift: ReturnType<typeof useLift>;
  children: ReactNode;
  onLayout(height: number): void;
}) {
  const { colors, isDark } = useTheme();
  const style = useAnimatedStyle(() => ({
    zIndex: lift.lifted.get() > 0.01 ? 1 : 0,
    transform: [{ translateY: lift.y.get() }, { scale: 1 + 0.02 * lift.lifted.get() }],
    boxShadow: `0 ${8 * lift.lifted.get()}px ${24 * lift.lifted.get()}px rgba(0,0,0,${(isDark ? 0.5 : 0.16) * lift.lifted.get()})`,
  }));
  return (
    <Animated.View
      style={[
        s.row,
        { minHeight: 64, backgroundColor: colors.bg, borderRadius: m.radius.field },
        style,
      ]}
      onLayout={(event) => onLayout(event.nativeEvent.layout.height)}
    >
      {children}
    </Animated.View>
  );
}

function Handle({
  name,
  pending,
  lift,
  onDrag,
  onMove,
  onActive,
}: {
  name: string;
  pending: boolean;
  lift: { y: SharedValue<number>; lifted: SharedValue<number> };
  onDrag(distance: number): void;
  onMove(direction: -1 | 1): void;
  onActive(value: boolean): void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const spring = springPhysics(springs.default);
  function pick() {
    haptics.light();
    onActive(true);
  }
  function drop(distance: number) {
    haptics.rigid();
    onActive(false);
    onDrag(distance);
  }
  const pan = Gesture.Pan()
    .enabled(!pending)
    .minDistance(0)
    .shouldCancelWhenOutside(false)
    .onStart(() => {
      lift.lifted.set(reduced ? 1 : withSpring(1, spring));
      scheduleOnRN(pick);
    })
    .onUpdate((event) => {
      lift.y.set(event.translationY);
    })
    .onEnd((event) => {
      scheduleOnRN(drop, event.translationY);
    })
    .onFinalize((_event, success) => {
      // 새 순서가 그려질 때까지 기다리지 않고 제자리로 내려앉는다. 순서가 바뀌면 새 자리에서 그려진다.
      lift.y.set(reduced ? 0 : withSpring(0, spring));
      lift.lifted.set(reduced ? 0 : withSpring(0, spring));
      if (!success) scheduleOnRN(onActive, false);
    });

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityState={{ disabled: pending }}
        accessibilityLabel={t('common.sort.label', { name })}
        accessibilityActions={[
          { name: 'increment', label: t('social.today.moveUp') },
          { name: 'decrement', label: t('social.today.moveDown') },
        ]}
        onAccessibilityAction={(event) => {
          if (!pending) onMove(event.nativeEvent.actionName === 'increment' ? -1 : 1);
        }}
        style={{
          width: m.height.touch,
          height: m.height.touch,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: m.radius.pill,
        }}
      >
        <Text style={{ fontSize: 20, color: colors.ink2 }}>≡</Text>
      </View>
    </GestureDetector>
  );
}

/** 행마다 자기 끌기 값을 가져야 하므로 훅을 쓰는 컴포넌트로 그린다. */
function PersonRow({
  person,
  client,
  pending,
  onToggle,
  onHeight,
  onActive,
  onMove,
  onDrag,
}: {
  person: TodayPerson;
  client: NodiiClient;
  pending: boolean;
  onToggle(): void;
  onHeight(height: number): void;
  onActive(value: boolean): void;
  onMove(delta: -1 | 1): void;
  onDrag(distance: number): void;
}) {
  const { colors } = useTheme();
  const { profile } = person;
  const lift = useLift();
  return (
    <LiftRow lift={lift} onLayout={onHeight}>
      <Avatar
        label={profile.nickname}
        size={40}
        photoUrl={profile.avatarPath ? avatarUrl(client, profile.avatarPath, 160) : undefined}
      />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={[s.label, { color: colors.ink, fontSize: m.type.body }]}>
          {profile.nickname}
        </Text>
        <Text numberOfLines={1} style={[s.support, { color: colors.muted }]}>
          {t('social.handle.display', { handle: profile.handle })}
        </Text>
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={t('social.today.showPerson', { name: profile.nickname })}
        accessibilityState={{ checked: person.showOnToday, disabled: pending }}
        disabled={pending}
        onPress={onToggle}
        style={({ pressed }) => ({
          minHeight: m.height.touch,
          minWidth: m.height.touch,
          justifyContent: 'center',
          alignItems: 'center',
          opacity: pressed ? m.pressedOpacity : 1,
        })}
      >
        <ProfileSwitch checked={person.showOnToday} />
      </Pressable>
      {person.showOnToday && (
        <Handle
          name={profile.nickname}
          pending={pending}
          lift={lift}
          onActive={onActive}
          onMove={onMove}
          onDrag={onDrag}
        />
      )}
    </LiftRow>
  );
}

/** SOC-36: 드래그와 VoiceOver가 같은 표시 순서를 바꾼다. */
export function TodayPeople({
  client,
  me,
  own,
  onBack,
  onFind,
}: {
  client: NodiiClient;
  me: string;
  own?: SocialProfile;
  onBack(): void;
  onFind(): void;
}) {
  const { colors } = useTheme();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [dragging, setDragging] = useState(false);
  const heights = useRef<Record<string, number>>({});
  const query = useTodayPeople(client, me);
  const write = useUpdateTodayPerson(client, me, (error) =>
    toast(() => t(relationshipErrorKey(error))),
  );
  const { shown, hidden } = orderTodayPeople(query.data ?? []);
  const term = search.trim().replace(/^@/, '').toLowerCase();
  const matches = ({ profile }: TodayPerson) =>
    profile.nickname.toLowerCase().includes(term) || profile.handle.includes(term);
  const visible = shown.filter(matches);
  const hiddenResults = hidden.filter(matches);
  const move = (id: string, index: number) => {
    if (write.isPending) return;
    const key = moveTodayPerson(
      shown,
      shown.findIndex((p) => p.followeeId === id),
      index,
    );
    if (key) write.mutate({ followeeId: id, patch: { todaySortKey: key } });
  };
  const row = (person: TodayPerson, index: number) => (
    <PersonRow
      key={person.followeeId}
      person={person}
      client={client}
      pending={write.isPending}
      onToggle={() => write.toggle(person)}
      onHeight={(height) => {
        heights.current[person.followeeId] = height;
      }}
      onActive={setDragging}
      onMove={(delta) =>
        move(person.followeeId, shown.findIndex((p) => p.followeeId === person.followeeId) + delta)
      }
      onDrag={(distance) => {
        const next = droppedRowIndex(
          visible.map((p) => heights.current[p.followeeId] ?? 64),
          index,
          distance,
        );
        if (next === index) return;
        move(
          person.followeeId,
          shown.findIndex((p) => p.followeeId === visible[next]?.followeeId),
        );
      }}
    />
  );
  return (
    <>
      <ProfileNav back={`‹ ${t('tabs.today')}`} title={t('social.today.manage')} onBack={onBack} />
      <ScrollView
        scrollEnabled={!dragging}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.page, { gap: m.space.sm }]}
      >
        <FieldInput
          accessibilityLabel={t('social.today.search')}
          placeholder={t('social.today.search')}
          placeholderTextColor={colors.muted}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          inset={m.space.md}
          style={[
            s.body,
            {
              minHeight: m.height.touch,
              backgroundColor: colors.chip,
              borderRadius: m.radius.field,
              color: colors.ink,
              paddingHorizontal: m.space.md,
            },
          ]}
        />
        <View style={[s.row, { minHeight: 64 }]}>
          <Avatar
            label={t('social.today.me')}
            size={40}
            photoUrl={own?.avatarPath ? avatarUrl(client, own.avatarPath, 160) : undefined}
          />
          <View>
            <Text style={[s.label, { color: colors.ink, fontSize: m.type.body }]}>
              {t('social.today.me')}
            </Text>
            <Text style={[s.support, { color: colors.muted }]}>
              {t('social.today.alwaysFirst')}
            </Text>
          </View>
        </View>
        {query.isError ? (
          <>
            <Text accessibilityRole="alert" style={{ color: colors.ink }}>
              {t('social.today.peopleFailed')}
            </Text>
            <Button secondary label={t('common.tryAgain')} onPress={() => void query.refetch()} />
          </>
        ) : query.isPending ? (
          <ActivityIndicator color={colors.ink} />
        ) : !query.data?.length ? (
          <>
            <Text style={{ color: colors.muted }}>{t('social.lists.followingEmpty')}</Text>
            <Button label={t('social.find')} onPress={onFind} />
          </>
        ) : (
          <>
            {visible.map(row)}
            {!!hiddenResults.length && (
              <Text
                accessibilityRole="header"
                style={[s.support, { color: colors.muted, paddingTop: m.space.lg }]}
              >
                {t('social.today.hidden', { count: hidden.length })}
              </Text>
            )}
            {hiddenResults.map(row)}
            {!visible.length && !hiddenResults.length && (
              <Text style={{ color: colors.muted }}>{t('social.today.noMatches')}</Text>
            )}
          </>
        )}
      </ScrollView>
      <ToastPortal />
    </>
  );
}
