import { FriendDoneSettings } from './NotificationSettings';
import { TodayPeople } from './TodayPeople';
import { orderTodayPeople } from '@nodii/core';
import { useTodayPeople } from '@nodii/api';
import { AvatarRow } from './AvatarRow';
import { TodaySocialContext } from './TodaySocialContext';
import { VisibilityContext } from './VisibilityContext';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  Share,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  fetchProfile,
  notificationDestination,
  useMySocialProfile,
  usePendingInvite,
  useShareInvite,
  useFollowCounts,
  useRefreshRelationships,
  type FollowList,
  type NodiiClient,
} from '@nodii/api';
import { inviteUrl, type SocialProfile, type SocialTab } from '@nodii/core';
import { t, type MessageKey } from '@nodii/i18n';
import { metrics as m, useReducedMotion, useTheme } from '../../../lib/theme';
import { Button } from '../../components/Button';
import { SettingsIcon } from '../../components/SettingsIcon';
import { useToast } from '../../components/Toast';
import { Settings } from '../settings/Settings';
import { ProfileTool, SocialIcon, profileStyles as s, tabInset, TodayVisible } from './Primitives';
import { ProfileHeader } from './ProfileHeader';
import { TabBar } from './TabBar';
import { PushEntryContext, PushPage } from '../../components/PushPage';
import { ProfileSetup, ProfileFieldEditor, type ProfileField } from './ProfileForms';
import { ProfileEdit } from './ProfileEdit';
import { DefaultVisibilityScreen } from './ProfilePrivacy';
import { onSocialForeground } from './invite-receiver';
import { usePushResponse } from './usePush';
import { Notifications } from './Notifications';
import { useUIStore } from '../../stores/ui';
import { OtherProfile } from './OtherProfile';
import { BlockedProfiles, FollowListPage, ProfileSearch } from './PeoplePages';

type Page =
  | { kind: 'edit' | 'settings' | 'visibility' | 'search' | 'blocked' | 'friendDone' }
  | { kind: 'list'; list: FollowList }
  | { kind: 'field'; field: ProfileField; from: 'edit' | 'settings' };
type SettingsProps = {
  email: string;
  onLogout(): void;
  loggingOut: boolean;
  onAccountDeleted(): Promise<void>;
};

function MyProfile({
  client,
  profile,
  onEdit,
  onSettings,
  onFind,
  onList,
  counts,
  send,
  sharing,
  bottom,
}: {
  client: NodiiClient;
  profile: SocialProfile;
  onEdit(): void;
  onSettings(): void;
  onFind(): void;
  onList(kind: FollowList): void;
  counts?: Record<FollowList, number>;
  send(): void;
  sharing: boolean;
  bottom: number;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [scroll] = useState(() => new Animated.Value(0));
  const [compact, setCompact] = useState(false);
  const collapse = scroll.interpolate({
    inputRange: reduced ? [59, 60] : [0, 120],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const expanded = collapse.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <View style={s.fill}>
      <View style={[s.row, { justifyContent: 'flex-end', paddingHorizontal: m.space.lg }]}>
        <ProfileTool label={t('social.find')} onPress={onFind}>
          <SocialIcon name="find" color={colors.ink} />
        </ProfileTool>
        <ProfileTool label={t('settings.title')} onPress={onSettings}>
          <SettingsIcon color={colors.ink} />
        </ProfileTool>
      </View>
      <Animated.ScrollView
        scrollEventThrottle={16}
        contentContainerStyle={[s.page, { paddingBottom: bottom + m.space.lg, gap: m.space.lg }]}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
          useNativeDriver: true,
          listener: (event) => {
            const offset = (event.nativeEvent as { contentOffset: { y: number } }).contentOffset.y;
            setCompact(offset >= 60);
          },
        })}
      >
        <View accessibilityElementsHidden={compact}>
          <ProfileHeader client={client} profile={profile} opacity={expanded} />
        </View>
        <View style={[s.row, { marginVertical: m.space.sm, justifyContent: 'center' }]}>
          {(['following', 'followers'] as const).map((key, index) => (
            <Pressable
              key={key}
              accessibilityLabel={t('social.lists.count', {
                label: t(`social.${key}`),
                count: counts?.[key] ?? '–',
              })}
              accessibilityRole="button"
              onPress={() => onList(key)}
              style={({ pressed }) => ({
                flex: 1,
                alignItems: 'center',
                borderLeftColor: colors.line,
                borderLeftWidth: index ? m.border : 0,
                opacity: pressed ? m.pressedOpacity : 1,
              })}
            >
              <Text style={[s.heading, { color: colors.ink, fontVariant: ['tabular-nums'] }]}>
                {counts?.[key] ?? '–'}
              </Text>
              <Text style={[s.support, { color: colors.muted }]}>{t(`social.${key}`)}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.row}>
          <View style={s.fill}>
            <Button pill secondary label={t('social.edit')} onPress={onEdit} />
          </View>
          <View style={s.fill}>
            <Button pill secondary label={t('social.share')} disabled={sharing} onPress={send} />
          </View>
        </View>
        {counts?.following === 0 && (
          <View
            style={{
              backgroundColor: colors.chip,
              borderRadius: 20,
              alignItems: 'center',
              gap: m.space.sm,
              padding: m.space.lg,
            }}
          >
            <Text style={[s.heading, { color: colors.ink, textAlign: 'center' }]}>
              {t('social.invite.title')}
            </Text>
            <Text style={[s.support, { color: colors.muted, textAlign: 'center' }]}>
              {t('social.invite.description')}
            </Text>
            <Button pill label={t('social.invite.send')} disabled={sharing} onPress={send} />
          </View>
        )}
      </Animated.ScrollView>
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden={!compact}
        style={{
          position: 'absolute',
          top: 44,
          left: 0,
          right: 0,
          backgroundColor: colors.bg,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          opacity: collapse,
        }}
      >
        <ProfileHeader client={client} profile={profile} compact />
      </Animated.View>
    </View>
  );
}

/** D20·SOC-08: 오늘 목록은 탭을 바꿔도 다시 마운트하지 않는다. */
export function SocialShell({
  client,
  userId,
  enabled,
  token,
  consume,
  children,
  ...settings
}: SettingsProps & {
  client: NodiiClient;
  userId: string;
  enabled: boolean;
  token: string | null;
  consume(token: string): void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const toast = useToast();
  const [picked, setPicked] = useState<string | null>(null);
  const [manageToday, setManageToday] = useState(false);
  const todayPeople = useTodayPeople(client, userId, enabled);
  const { shown } = orderTodayPeople(todayPeople.data ?? []);
  const friendId = enabled && shown.some((person) => person.followeeId === picked) ? picked : null;
  if (picked && todayPeople.isSuccess && friendId !== picked) setPicked(null);
  const [tab, setTab] = useState<SocialTab>('today');
  const [page, setPage] = useState<Page | null>(null);
  const [other, setOther] = useState<{
    userId: string;
    from?: MessageKey;
    date?: string | null;
  } | null>(null);
  const [search, setSearch] = useState('');
  const mine = useMySocialProfile(client, userId, enabled);
  const counts = useFollowCounts(client, userId, enabled && tab === 'profile' && !!mine.data);
  useRefreshRelationships(userId, enabled, onSocialForeground);
  const share = useShareInvite(client, userId, async (token) => {
    await Share.share({ message: t('social.invite.message', { url: inviteUrl(token) }) });
  });
  const send = () =>
    share.mutate(undefined, { onError: () => toast(() => t('social.invite.shareFailed')) });
  const openSearch = () => {
    setSearch('');
    setPage({ kind: 'search' });
  };
  const account = useQuery({
    queryKey: ['profile', userId],
    queryFn: ({ signal }) => fetchProfile(client, userId, signal),
    enabled: enabled && (!!page || !!other || tab === 'notifications'),
    staleTime: 30_000,
  });
  const select = useCallback((next: SocialTab) => {
    setTab(next);
    setManageToday(false);
    setPage(null);
    setOther(null);
  }, []);
  const openPush = useCallback(
    (id: string) => {
      void notificationDestination(client, userId, id)
        .catch(() => null)
        .then((target) => {
          if (target?.tab === 'today') {
            setPicked(null);
            useUIStore.getState().selectDate(target.date);
            select('today');
          } else {
            select('notifications');
            if (target)
              setOther({ userId: target.actorId, from: 'tabs.notifications', date: target.date });
          }
        });
    },
    [client, select, userId],
  );
  usePushResponse(enabled, openPush);
  const receive = useCallback(
    (used: string, target: string | null) => {
      consume(used);
      if (!target) {
        toast(() => t('social.invite.openFailed'));
        return;
      }
      if (target === userId) select('profile');
      else {
        setPage(null);
        setOther({ userId: target });
      }
    },
    [consume, select, toast, userId],
  );
  usePendingInvite(client, token, enabled && !!mine.data && !mine.isFetching, receive);
  const active = enabled
    ? token && (mine.data === null || mine.isError)
      ? 'profile'
      : tab
    : 'today';
  const inset = bottom + tabInset;
  const showOther = enabled && !!other;
  const showPage = enabled && active === 'profile' && !!mine.data && page;
  const back = () => {
    if (other) setOther(null);
    else
      setPage(
        page?.kind === 'field'
          ? { kind: page.from }
          : page?.kind === 'visibility' || page?.kind === 'blocked' || page?.kind === 'friendDone'
            ? { kind: 'settings' }
            : null,
      );
  };
  const modal =
    showOther ||
    ((showPage || (enabled && active === 'profile' && page?.kind === 'search')) &&
      page?.kind !== 'settings');
  // 겹쳐 그리는 화면의 깊이. 더 깊어지면 앞으로 밀려 들어오고, 얕아지면(뒤로) 다시 들어오지 않는다.
  const overlayKey =
    showOther && other
      ? `other:${other.userId}`
      : enabled && active === 'today' && manageToday
        ? 'people'
        : (page?.kind ?? 'none');
  const overlayDepth = showOther
    ? 3
    : page?.kind === 'field' ||
        page?.kind === 'visibility' ||
        page?.kind === 'blocked' ||
        page?.kind === 'friendDone'
      ? 2
      : page || manageToday
        ? 1
        : 0;
  const [overlay, setOverlay] = useState({ key: overlayKey, depth: overlayDepth, forward: true });
  if (overlay.key !== overlayKey)
    setOverlay({ key: overlayKey, depth: overlayDepth, forward: overlayDepth >= overlay.depth });
  const peoplePage = (goBack: () => void) =>
    enabled && active === 'today' && manageToday ? (
      <TodayPeople
        client={client}
        me={userId}
        own={mine.data ?? undefined}
        onBack={goBack}
        onFind={() => {
          select('profile');
          openSearch();
        }}
      />
    ) : undefined;
  const hasPeoplePage = enabled && active === 'today' && manageToday;
  return (
    <VisibilityContext.Provider value={enabled}>
      {/* RN은 글자 크기가 바뀌어도 이미 그린 글자의 자리를 다시 재지 않는다. 탭과 열린 화면은 두고 새로 그린다. */}
      <View key={fontScale} style={s.fill}>
        <View
          style={active === 'today' ? s.fill : { display: 'none' }}
          accessibilityElementsHidden={active !== 'today' || showOther || hasPeoplePage}
          importantForAccessibility={
            active !== 'today' || showOther || hasPeoplePage ? 'no-hide-descendants' : 'auto'
          }
        >
          <TodayVisible.Provider value={active === 'today' && !showOther && !hasPeoplePage}>
            <TodaySocialContext.Provider
              value={{
                friendId,
                avatars: enabled ? (
                  <AvatarRow
                    client={client}
                    me={mine.data ?? undefined}
                    people={shown}
                    selected={friendId}
                    onSelect={(id) => {
                      setPicked(id);
                      setManageToday(false);
                    }}
                    onManage={() => setManageToday(!manageToday)}
                  />
                ) : undefined,
              }}
            >
              {children}
            </TodaySocialContext.Provider>
          </TodayVisible.Provider>
        </View>
        {enabled && active !== 'today' && !modal && (
          <View style={[s.fill, { paddingTop: top }]}>
            {active === 'notifications' ? (
              <Notifications
                client={client}
                me={userId}
                timezone={
                  account.data?.timezone ??
                  Intl.DateTimeFormat().resolvedOptions().timeZone ??
                  'UTC'
                }
                weekStart={account.data?.weekStart ?? 0}
                following={!!todayPeople.data?.length}
                bottom={inset}
                onPerson={(id) => setOther({ userId: id, from: 'tabs.notifications' })}
                onToday={(date) => {
                  setPicked(null);
                  useUIStore.getState().selectDate(date);
                  select('today');
                }}
                onSettings={() => {
                  select('profile');
                  setPage({ kind: 'friendDone' });
                }}
              />
            ) : mine.data ? (
              <MyProfile
                client={client}
                profile={mine.data}
                bottom={inset}
                onEdit={() => setPage({ kind: 'edit' })}
                onSettings={() => setPage({ kind: 'settings' })}
                onFind={openSearch}
                onList={(list) => setPage({ kind: 'list', list })}
                counts={counts.data}
                send={send}
                sharing={share.isPending}
              />
            ) : mine.data === null ? (
              <ProfileSetup client={client} userId={userId} bottom={inset} />
            ) : (
              <View style={s.center}>
                {mine.isError ? (
                  <>
                    <Text accessibilityRole="alert" style={[s.support, { color: colors.danger }]}>
                      {t('social.profile.loadFailed')}
                    </Text>
                    <Button
                      secondary
                      label={t('common.tryAgain')}
                      onPress={() => void mine.refetch()}
                    />
                  </>
                ) : (
                  <ActivityIndicator color={colors.ink} />
                )}
              </View>
            )}
          </View>
        )}
        {enabled && !showOther && !showPage && !hasPeoplePage && (
          <TabBar active={active} bottom={bottom} onSelect={select} />
        )}
        {showPage && page?.kind === 'settings' && mine.data && account.data && (
          <PushEntryContext.Provider value={overlay.forward}>
            <Settings
              {...settings}
              client={client}
              profile={account.data}
              onClose={() => setPage(null)}
              social={{
                profile: mine.data,
                onHandle: () => setPage({ kind: 'field', field: 'handle', from: 'settings' }),
                onVisibility: () => setPage({ kind: 'visibility' }),
                onBlocked: () => setPage({ kind: 'blocked' }),
                onFriendDone: () => setPage({ kind: 'friendDone' }),
              }}
            />
          </PushEntryContext.Provider>
        )}
        {showPage && page?.kind === 'settings' && !account.data && (
          <View style={[s.center, { position: 'absolute', inset: 0, backgroundColor: colors.bg }]}>
            {account.isError ? (
              <Button
                secondary
                label={t('common.tryAgain')}
                onPress={() => void account.refetch()}
              />
            ) : (
              <ActivityIndicator color={colors.ink} />
            )}
            <Button quiet label={t('mobile.add.cancel')} onPress={back} />
          </View>
        )}
        {hasPeoplePage && !showOther && (
          <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0 }}>
            <PushEntryContext.Provider value={overlay.forward}>
              <PushPage key="people" inline onClose={() => setManageToday(false)}>
                {(goBack) => (
                  <View style={{ flex: 1, paddingTop: top, paddingBottom: bottom }}>
                    {peoplePage(goBack)}
                  </View>
                )}
              </PushPage>
            </PushEntryContext.Provider>
          </View>
        )}
        {!!modal && (
          // 투명한 틀 안에서 화면만 움직여, 가장자리를 끄는 동안 아래 탭 화면이 보인다.
          <View accessibilityViewIsModal style={{ position: 'absolute', inset: 0 }}>
            <PushEntryContext.Provider value={overlay.forward}>
              <PushPage key={overlayKey} inline onClose={back}>
                {(goBack) => (
                  <View style={{ flex: 1, paddingTop: top, paddingBottom: bottom }}>
                    {showOther && other ? (
                      <OtherProfile
                        key={other.userId + (other.date ?? '')}
                        initialDate={other.date}
                        client={client}
                        me={userId}
                        userId={other.userId}
                        from={t(other.from ?? `tabs.${tab}`)}
                        onBack={goBack}
                        onBlocked={back}
                        calendarProfile={account.data}
                      />
                    ) : mine.data && page?.kind === 'edit' ? (
                      <ProfileEdit
                        client={client}
                        profile={mine.data}
                        onBack={goBack}
                        onField={(field) => setPage({ kind: 'field', field, from: 'edit' })}
                      />
                    ) : mine.data && page?.kind === 'field' ? (
                      <ProfileFieldEditor
                        key={page.field}
                        client={client}
                        profile={mine.data}
                        field={page.field}
                        back={`‹ ${t(page.from === 'edit' ? 'social.edit' : 'settings.title')}`}
                        onBack={goBack}
                      />
                    ) : page?.kind === 'search' ? (
                      <ProfileSearch
                        client={client}
                        me={userId}
                        text={search}
                        setText={setSearch}
                        onBack={goBack}
                        onPerson={(target) => setOther({ userId: target, from: 'social.find' })}
                      />
                    ) : page?.kind === 'list' ? (
                      <FollowListPage
                        client={client}
                        me={userId}
                        kind={page.list}
                        counts={counts.data}
                        select={(list) => setPage({ kind: 'list', list })}
                        onFind={openSearch}
                        onInvite={send}
                        onBack={goBack}
                        onPerson={(target) =>
                          setOther({ userId: target, from: `social.${page.list}` })
                        }
                      />
                    ) : page?.kind === 'friendDone' ? (
                      <FriendDoneSettings client={client} me={userId} onBack={goBack} />
                    ) : page?.kind === 'blocked' ? (
                      <BlockedProfiles client={client} me={userId} onBack={goBack} />
                    ) : page?.kind === 'visibility' ? (
                      <DefaultVisibilityScreen
                        client={client}
                        userId={userId}
                        visibility={account.data?.defaultVisibility ?? 'private'}
                        onBack={goBack}
                      />
                    ) : null}
                  </View>
                )}
              </PushPage>
            </PushEntryContext.Provider>
          </View>
        )}
      </View>
    </VisibilityContext.Provider>
  );
}
