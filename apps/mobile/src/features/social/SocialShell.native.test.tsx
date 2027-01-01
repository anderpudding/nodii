import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { ActionSheetIOS, Alert, Dimensions, Linking, StyleSheet, Text } from 'react-native';
import { termsUrl } from '../../../lib/links';
import type { NodiiClient } from '@nodii/api';
import {
  checkHandle,
  checkProfileText,
  createSocialProfile,
  updateSocialProfile,
  block,
  fetchBlockedProfiles,
  fetchNotifications,
  fetchNotificationPrefs,
  fetchNotificationMutes,
  updateNotificationPrefs,
  setNotificationMute,
  clearNotificationMute,
  fetchMyReactions,
  fetchFollowCounts,
  fetchTodayPeople,
  updateTodayPerson,
  listTodosInRange,
  listLogsInRange,
  fetchFollowers,
  fetchFollowing,
  fetchRelations,
  follow,
  listGoals,
  listRoutines,
  removeFollower,
  reportProfile,
  searchProfiles,
  unblock,
  unfollow,
  fetchMySocialProfile,
  fetchProfile,
  fetchSocialProfile,
  resolveInvite,
} from '@nodii/api';
import type { SocialProfile } from '@nodii/core';
import { SocialShell } from './SocialShell';
import { Today } from '../Today';
import { useUIStore } from '../../stores/ui';
import { ToastProvider } from '../../components/Toast';
import { lightColors, metrics } from '../../../lib/theme';
import { pressIn } from '../../../lib/press-in.test-util';

jest.mock('../../../../../packages/api/src/repositories/social-profiles', () => ({
  checkHandle: jest.fn(),
  checkProfileText: jest.fn(),
  createSocialProfile: jest.fn(),
  fetchMySocialProfile: jest.fn(),
  fetchSocialProfile: jest.fn(),
  updateSocialProfile: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/repositories/relationships', () => ({
  ...jest.requireActual('../../../../../packages/api/src/repositories/relationships'),
  block: jest.fn(),
  fetchBlockedProfiles: jest.fn(),
  fetchFollowCounts: jest.fn(),
  fetchFollowers: jest.fn(),
  fetchFollowing: jest.fn(),
  fetchRelations: jest.fn(),
  follow: jest.fn(),
  removeFollower: jest.fn(),
  reportProfile: jest.fn(),
  searchProfiles: jest.fn(),
  unblock: jest.fn(),
  unfollow: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/repositories/today-people', () => ({
  fetchTodayPeople: jest.fn(),
  updateTodayPerson: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/repositories/todos', () => ({
  listTodosInRange: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/repositories/routine-logs', () => ({
  listLogsInRange: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/profile', () => ({ fetchProfile: jest.fn() }));
jest.mock('../../../../../packages/api/src/invites', () => ({ resolveInvite: jest.fn() }));
jest.mock('../../../../../packages/api/src/repositories/goals', () => ({ listGoals: jest.fn() }));
jest.mock('../../../../../packages/api/src/repositories/routines', () => ({
  listRoutines: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/repositories/notifications', () => ({
  fetchNotifications: jest.fn(),
  fetchNotificationPrefs: jest.fn(),
  fetchNotificationMutes: jest.fn(),
  updateNotificationPrefs: jest.fn(),
  setNotificationMute: jest.fn(),
  clearNotificationMute: jest.fn(),
  fetchMyReactions: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/notification-realtime', () => ({
  subscribeNotifications: jest.fn(() => () => {}),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));

const mine: SocialProfile = {
  userId: 'me',
  nickname: 'Reader',
  handle: 'reader',
  searchable: true,
  bio: '',
  avatarPath: null,
  autoHiddenAt: null,
  handleChangedAt: null,
  updatedAt: '',
};
const client = {} as NodiiClient;
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(fetchTodayPeople).mockResolvedValue([]);
  jest.mocked(fetchNotifications).mockResolvedValue([]);
  jest
    .mocked(fetchNotificationPrefs)
    .mockResolvedValue({ friendDone: false, newFollower: true, reaction: true });
  jest.mocked(fetchMyReactions).mockResolvedValue({});
  jest.mocked(fetchNotificationMutes).mockResolvedValue([]);
  jest.mocked(listTodosInRange).mockResolvedValue([]);
  jest.mocked(listLogsInRange).mockResolvedValue([]);
  jest.mocked(fetchFollowCounts).mockResolvedValue({ following: 0, followers: 0 });
  jest.mocked(fetchBlockedProfiles).mockResolvedValue([]);
  jest.mocked(fetchRelations).mockResolvedValue(new Map());
  jest.mocked(fetchFollowing).mockResolvedValue({ people: [], truncated: false });
  jest.mocked(fetchFollowers).mockResolvedValue({ people: [], truncated: false });
  jest.mocked(listGoals).mockResolvedValue([]);
  jest.mocked(listRoutines).mockResolvedValue([]);
  onlineManager.setOnline(true);
  jest.mocked(fetchMySocialProfile).mockResolvedValue(mine);
  jest.mocked(checkProfileText).mockResolvedValue('ok');
  jest.mocked(fetchProfile).mockResolvedValue({
    id: 'me',
    defaultVisibility: 'private',
    displayName: null,
    timezone: 'UTC',
    weekStart: 0,
  });
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});

function mount(
  enabled = true,
  token: string | null = null,
  withToday = false,
  content: ReactNode = <Text>Today contents</Text>,
) {
  const query = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } },
  });
  const consume = jest.fn();
  const ui = (token: string | null) => (
    <QueryClientProvider client={query}>
      <ToastProvider>
        <SocialShell
          client={client}
          userId="me"
          enabled={enabled}
          token={token}
          consume={consume}
          email="me@example.test"
          onLogout={() => {}}
          loggingOut={false}
          onAccountDeleted={async () => {}}
        >
          {withToday ? (
            <Today
              social={enabled}
              client={client}
              userId="me"
              onLogout={() => {}}
              loggingOut={false}
            />
          ) : (
            content
          )}
        </SocialShell>
      </ToastProvider>
    </QueryClientProvider>
  );
  const view = render(ui(token));
  return { consume, setToken: (value: string) => view.rerender(ui(value)) };
}

it('keeps the original Today when social is off', () => {
  mount(false);
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.getByText('Today contents')).toBeVisible();
});

it('switches tabs and waits for valid inputs and ID availability', async () => {
  jest.mocked(fetchMySocialProfile).mockResolvedValue(null);
  jest
    .mocked(checkHandle)
    .mockImplementation(async (_client, handle) =>
      handle === 'reader' ? 'taken' : handle === 'admin' ? 'reserved' : 'ok',
    );
  jest.mocked(createSocialProfile).mockResolvedValue(mine);
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '알림' }));
  expect(await screen.findByText('아직 알림이 없어요')).toBeVisible();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  const id = await screen.findByLabelText('ID');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  fireEvent.press(screen.getByRole('link', { name: '이용약관' }));
  expect(open).toHaveBeenCalledWith(termsUrl);
  // 아직 쓰지 않은 칸의 안내는 오류 색이 아니다 (components.md).
  const hintColor = () =>
    StyleSheet.flatten(screen.getByText('ID는 3~20자로 써 주세요').props.style).color;
  expect(hintColor()).toBe(lightColors.muted);
  fireEvent.changeText(id, 'ab');
  expect(hintColor()).toBe(lightColors.danger);
  fireEvent.changeText(id, '');
  expect(hintColor()).toBe(lightColors.muted);
  expect(screen.queryByTestId('field-underline')).toBeNull();
  fireEvent(id, 'focus');
  expect(
    StyleSheet.flatten(screen.getByTestId('field-underline').props.style).backgroundColor,
  ).toBe(lightColors.ink);
  act(() => onlineManager.setOnline(false));
  fireEvent.changeText(id, 'open');
  expect(await screen.findByText('연결되면 확인할게요')).toBeVisible();
  act(() => onlineManager.setOnline(true));
  expect(await screen.findByText('사용할 수 있어요')).toBeVisible();
  expect(screen.getByRole('button', { name: '시작하기' })).toBeDisabled();
  fireEvent.changeText(id, 'reader');
  expect(screen.getByText('확인하고 있어요')).toBeVisible();
  expect(await screen.findByText('이미 쓰고 있어요')).toBeVisible();
  expect(
    StyleSheet.flatten(screen.getByTestId('field-underline').props.style).backgroundColor,
  ).toBe(lightColors.danger);
  fireEvent.changeText(id, 'admin');
  expect(await screen.findByText('지금은 쓸 수 없는 이름이에요')).toBeVisible();
  fireEvent.changeText(id, 'New_Reader');
  fireEvent.changeText(screen.getByLabelText('닉네임'), ' 새 이름 ');
  await waitFor(() => expect(screen.getByRole('button', { name: '시작하기' })).toBeEnabled());
  fireEvent.press(screen.getByRole('button', { name: '시작하기' }));
  await waitFor(() =>
    expect(createSocialProfile).toHaveBeenCalledWith(client, 'me', {
      handle: 'new_reader',
      nickname: '새 이름',
    }),
  );
});

it('hides the tab bar in settings and shows the locked ID editor', async () => {
  jest
    .mocked(fetchMySocialProfile)
    .mockResolvedValue({ ...mine, handleChangedAt: new Date().toISOString() });
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  fireEvent.press(await screen.findByRole('button', { name: '설정' }));
  expect(await screen.findByRole('switch', { name: 'ID로 검색 허용' })).toBeVisible();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.queryByText('30일에 한 번 바꿀 수 있어요')).toBeNull();
  expect(screen.getByRole('header', { name: '개인정보' })).toBeVisible();
  expect(screen.queryByRole('header', { name: '개인정보처리방침' })).toBeNull();
  const visibility = screen.getByRole('button', { name: '새 목표의 기본 공개 범위' });
  const completion = screen.getByRole('button', { name: '친구 완료 알림' });
  expect(StyleSheet.flatten(visibility.props.style)).toEqual(
    StyleSheet.flatten(completion.props.style),
  );
  expect(visibility.props.accessibilityValue).toEqual({ text: '나만' });
  fireEvent.press(visibility);
  expect(await screen.findAllByRole('radio')).toHaveLength(3);
  fireEvent.press(screen.getByRole('button', { name: '‹ 설정' }));
  fireEvent.press(await screen.findByRole('button', { name: 'ID' }));
  expect(await screen.findByText('30일 뒤에 바꿀 수 있어요')).toBeVisible();
  expect(screen.getByLabelText('ID')).toBeDisabled();
  const back = screen.getByRole('button', { name: '‹ 설정' });
  pressIn(back);
  expect(StyleSheet.flatten(back.props.style).opacity).toBe(metrics.pressedOpacity);
});

it('opens an invite when the user has a profile, with self and invalid link handling', async () => {
  jest
    .mocked(resolveInvite)
    .mockResolvedValueOnce('other')
    .mockResolvedValueOnce('me')
    .mockResolvedValueOnce(null);
  jest
    .mocked(fetchSocialProfile)
    .mockResolvedValue({ ...mine, userId: 'other', nickname: 'Friend' });
  const { consume, setToken } = mount(true, 'friend');
  expect(await screen.findByText('Friend')).toBeVisible();
  expect(consume).toHaveBeenCalledWith('friend');
  setToken('my-link');
  expect(await screen.findByText('Reader')).toBeVisible();
  setToken('wrong');
  expect(await screen.findByText('링크를 열 수 없어요')).toBeTruthy();
});

const friend = { ...mine, userId: 'other', nickname: 'Friend', handle: 'friend' };

function relationshipScenario(incoming = false) {
  let iFollow = false;
  let followsMe = incoming;
  let blocked = false;
  jest.mocked(fetchSocialProfile).mockImplementation(async () => (blocked ? null : friend));
  jest.mocked(resolveInvite).mockResolvedValue(friend.userId);
  jest
    .mocked(fetchFollowCounts)
    .mockImplementation(async () => ({ following: Number(iFollow), followers: Number(followsMe) }));
  jest
    .mocked(fetchRelations)
    .mockImplementation(async () => new Map([[friend.userId, { iFollow, followsMe }]]));
  jest
    .mocked(searchProfiles)
    .mockImplementation(async (_client, raw) =>
      !blocked && raw.toLowerCase().includes('friend') ? [mine, friend] : [],
    );
  jest
    .mocked(fetchFollowers)
    .mockImplementation(async () => ({ people: followsMe ? [friend] : [], truncated: false }));
  jest.mocked(follow).mockImplementation(async () => {
    iFollow = true;
  });
  jest.mocked(unfollow).mockImplementation(async () => {
    iFollow = false;
  });
  jest.mocked(removeFollower).mockImplementation(async () => {
    followsMe = false;
  });
  jest.mocked(block).mockImplementation(async () => {
    blocked = true;
    iFollow = followsMe = false;
  });
  jest.mocked(unblock).mockImplementation(async () => {
    blocked = false;
  });
  jest
    .mocked(fetchBlockedProfiles)
    .mockImplementation(async () => (blocked ? [{ ...friend, blockedAt: 'now' }] : []));
  jest.mocked(reportProfile).mockResolvedValue({ blocked: true, blockFailed: false });
}

const lastAlert = (spy: jest.SpiedFunction<typeof Alert.alert>) => spy.mock.calls.at(-1);
const openSearch = async () => {
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  fireEvent.press(await screen.findByRole('button', { name: '친구 찾기' }));
  return screen.getByLabelText('이름이나 ID로 찾기');
};

it('debounces search and rolls back a failed follow before confirming an unfollow', async () => {
  relationshipScenario();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let reject!: (error: object) => void;
  jest.mocked(follow).mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, fail) => {
        reject = fail;
      }),
  );
  mount();
  const input = await openSearch();
  fireEvent.changeText(input, 'x');
  await act(() => new Promise((resolve) => setTimeout(resolve, 320)));
  expect(searchProfiles).not.toHaveBeenCalled();
  fireEvent.changeText(input, 'xx');
  expect(searchProfiles).not.toHaveBeenCalled();
  expect(await screen.findByText('찾는 사람이 없어요')).toBeVisible();
  fireEvent.changeText(input, 'friend');
  fireEvent.press(await screen.findByRole('button', { name: '팔로우' }));
  expect(await screen.findByRole('button', { name: '팔로잉' })).toBeDisabled();
  await waitFor(() => expect(follow).toHaveBeenCalled());
  act(() => reject({ code: 'P0001', message: 'rate_limited' }));
  expect(await screen.findByText('잠시 후 다시 팔로우할 수 있어요')).toBeTruthy();
  fireEvent.press(await screen.findByRole('button', { name: '팔로우' }));
  await waitFor(() => expect(screen.getByRole('button', { name: '팔로잉' })).toBeEnabled());
  fireEvent.press(screen.getByRole('button', { name: '팔로잉' }));
  expect(lastAlert(alert)?.[0]).toBe('Friend님을 언팔로우할까요?');
  act(() => lastAlert(alert)?.[2]?.[1]?.onPress?.());
  expect(await screen.findByRole('button', { name: '팔로우' })).toBeVisible();
});

it('says it is searching until the results arrive (SOC-08)', async () => {
  let resolve!: (people: SocialProfile[]) => void;
  jest.mocked(searchProfiles).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  mount();
  const input = await openSearch();
  expect(screen.queryByText('찾고 있어요')).toBeNull();
  fireEvent.changeText(input, 'friend');
  expect(await screen.findByText('찾고 있어요')).toBeVisible();
  await act(async () => resolve([]));
  expect(await screen.findByText('찾는 사람이 없어요')).toBeVisible();
  expect(screen.queryByText('찾고 있어요')).toBeNull();
});

it('keeps the mounted screen, open page and search text when text size changes', async () => {
  const original = Dimensions.get('window');
  const screenSize = Dimensions.get('screen');
  const drawn = jest.fn();
  function Content() {
    useEffect(() => drawn(), []);
    return <Text>Today contents</Text>;
  }
  mount(true, null, false, <Content />);
  fireEvent.changeText(await openSearch(), 'x');
  expect(drawn).toHaveBeenCalledTimes(1);
  try {
    act(() => Dimensions.set({ window: { ...original, fontScale: 2.5 }, screen: screenSize }));
    expect(drawn).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('이름이나 ID로 찾기').props.value).toBe('x');
  } finally {
    act(() => Dimensions.set({ window: original, screen: screenSize }));
  }
});

it('names the following and followers switch for VoiceOver (SOC-12)', async () => {
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  fireEvent.press(await screen.findByRole('button', { name: /^팔로잉/ }));
  expect(await screen.findByLabelText('팔로우 목록')).toBeTruthy();
});

it('removes a follower from the list after confirmation', async () => {
  relationshipScenario(true);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  fireEvent.press(await screen.findByRole('button', { name: '팔로워 1' }));
  expect(await screen.findByRole('button', { name: '맞팔로우' })).toBeVisible();
  fireEvent(screen.getByRole('button', { name: 'Friend' }), 'accessibilityAction', {
    nativeEvent: { actionName: 'remove' },
  });
  expect(lastAlert(alert)?.[0]).toBe('Friend님을 팔로워에서 내보낼까요?');
  act(() => lastAlert(alert)?.[2]?.[1]?.onPress?.());
  expect(await screen.findByText('아직 팔로워가 없어요')).toBeVisible();
});

it('blocks a profile from search and opens the blocked list in settings', async () => {
  relationshipScenario();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation((_opts, pick) => pick(2));
  mount();
  fireEvent.changeText(await openSearch(), 'friend');
  fireEvent.press(await screen.findByRole('button', { name: 'Friend' }));
  fireEvent.press(await screen.findByRole('button', { name: '프로필 메뉴' }));
  expect(lastAlert(alert)?.[0]).toBe('Friend님을 차단할까요?');
  act(() => lastAlert(alert)?.[2]?.[1]?.onPress?.());
  expect(await screen.findByText('찾는 사람이 없어요')).toBeVisible();
  fireEvent.press(screen.getByRole('button', { name: '취소' }));
  // 뒤로 가기는 화면을 오른쪽으로 내보낸 뒤 닫는다.
  fireEvent.press(await screen.findByRole('button', { name: '설정' }));
  fireEvent.press(await screen.findByRole('button', { name: '차단한 사람' }));
  fireEvent.press(await screen.findByRole('button', { name: '차단 해제' }));
  expect(lastAlert(alert)?.[0]).toBe('Friend님의 차단을 풀까요?');
  act(() => lastAlert(alert)?.[2]?.[1]?.onPress?.());
  expect(await screen.findByText('차단한 사람이 없어요')).toBeVisible();
});

it('requires a reason and nonblank other details and can report and block', async () => {
  relationshipScenario();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation((_opts, pick) => pick(1));
  mount(true, 'friend');
  fireEvent.press(await screen.findByRole('button', { name: '프로필 메뉴' }));
  const submit = screen.getByRole('button', { name: '신고하기' });
  expect(submit).toBeDisabled();
  fireEvent.press(screen.getByRole('radio', { name: '기타' }));
  expect(submit).toBeDisabled();
  fireEvent.changeText(screen.getByLabelText('신고 이유를 적어 주세요'), 'Details');
  expect(submit).toBeEnabled();
  expect(screen.getByRole('switch', { name: '이 사람 차단하기' })).not.toBeChecked();
  fireEvent.press(screen.getByRole('switch', { name: '이 사람 차단하기' }));
  fireEvent.press(screen.getByRole('button', { name: '신고하기' }));
  await waitFor(() => expect(reportProfile).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByTestId('report-profile')).toBeNull());
  expect(reportProfile).toHaveBeenCalledWith(client, 'me', {
    targetUserId: 'other',
    reason: 'other',
    detail: 'Details',
    alsoBlock: true,
  });
});

it('shows the moderation notice on the owner’s edit screen', async () => {
  jest
    .mocked(fetchMySocialProfile)
    .mockResolvedValue({ ...mine, autoHiddenAt: 'now', bio: 'Own bio' });
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  expect(await screen.findByText('Own bio')).toBeVisible();
  fireEvent.press(screen.getByRole('button', { name: '프로필 편집' }));
  expect(
    await screen.findByText('신고가 접수되어 사진과 소개가 다른 사람에게 잠시 숨겨졌어요'),
  ).toBeVisible();
  // 닉네임·소개 줄도 설정과 같은 화살표 아이콘을 쓴다.
  expect(screen.queryByText('›')).toBeNull();
});

it('selects friends with the current date and saves Today switches and VoiceOver reorder', async () => {
  const second = { ...friend, userId: 'second', nickname: 'Second' };
  let people = [friend, second].map((profile, i) => ({
    profile,
    followeeId: profile.userId,
    createdAt: '',
    showOnToday: true,
    todaySortKey: `a${i}`,
  }));
  jest.mocked(fetchTodayPeople).mockImplementation(async () => people);
  jest.mocked(updateTodayPerson).mockImplementation(async (_client, _me, id, patch) => {
    people = people.map((person) => (person.followeeId === id ? { ...person, ...patch } : person));
    return people.find((person) => person.followeeId === id)!;
  });
  const selectedDate = '2026-09-30';
  jest.mocked(listGoals).mockImplementation(async (_client, owner) =>
    owner === 'other'
      ? [
          {
            id: 'shared',
            name: 'Shared',
            color: '#4F7CFF',
            sortKey: 'a0',
            visibility: 'followers',
            archivedAt: null,
            updatedAt: '',
            deletedAt: null,
          },
        ]
      : [],
  );
  jest.mocked(listTodosInRange).mockImplementation(async (_client, owner) =>
    owner === 'other'
      ? [
          {
            id: 't',
            goalId: 'shared',
            title: 'Read-only task',
            date: selectedDate,
            sortKey: 'a0',
            isDone: false,
            deletedAt: null,
            doneAt: null,
            updatedAt: '',
          },
        ]
      : [],
  );
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation((_config, choose) => choose(1));
  mount(true, null, true);
  const avatar = await screen.findByRole('button', { name: 'Friend의 하루 보기' });
  act(() => useUIStore.getState().selectDate(selectedDate));
  const myDateRow = StyleSheet.flatten(screen.getByTestId('today-top').props.style);
  expect(screen.getByRole('header', { name: 'Nodii' })).toBeVisible();
  fireEvent.press(avatar);
  expect(await screen.findByLabelText('Read-only task, 미완료')).toBeVisible();
  expect(screen.getByRole('header', { name: 'Nodii' })).toBeVisible();
  expect(StyleSheet.flatten(screen.getByTestId('today-top').props.style)).toEqual(myDateRow);
  expect(StyleSheet.flatten(screen.getByTestId('today-avatar-row').props.style)).toMatchObject({
    flexGrow: 0,
  });
  expect(useUIStore.getState().selectedDate).toBe(selectedDate);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getByTestId('goal-mark-dot')).toBeVisible();
  fireEvent(screen.getByLabelText('Read-only task, 미완료'), 'longPress');
  expect(await screen.findByTestId('report-todo')).toBeVisible();
  fireEvent.press(within(screen.getByTestId('report-todo')).getByRole('button', { name: '취소' }));
  fireEvent.press(screen.getByRole('button', { name: /누르면 오늘로 이동/ }));
  expect(useUIStore.getState().selectedDate).toBe(useUIStore.getState().today);
  fireEvent.press(screen.getByRole('button', { name: '목록' }));
  expect(screen.queryByRole('tab')).toBeNull();
  const handle = screen.getByLabelText(/Second.*순서/);
  fireEvent(handle, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  await waitFor(() =>
    expect(updateTodayPerson).toHaveBeenCalledWith(client, 'me', 'second', {
      todaySortKey: expect.any(String),
    }),
  );
  const toggle = screen.getByRole('switch', { name: 'Friend 님을 오늘에 표시' });
  await waitFor(() => expect(toggle).toBeEnabled());
  fireEvent.press(toggle);
  expect(await screen.findByText('숨긴 사람 · 1')).toBeVisible();
  fireEvent.press(screen.getByRole('button', { name: '‹ 오늘' }));
  // 뒤로 가기는 화면을 오른쪽으로 내보낸 뒤 닫는다.
  expect(await screen.findByRole('button', { name: '내 하루, 보는 중' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Friend의 하루/ })).toBeNull();
});

it('keeps the person page date separate and collapses its header on scroll', async () => {
  const profile = { ...friend, bio: 'A public bio' };
  jest.mocked(resolveInvite).mockResolvedValue(profile.userId);
  jest.mocked(fetchSocialProfile).mockResolvedValue(profile);
  mount(true, 'person-day-token');
  let header = await screen.findByTestId('person-day-header');
  expect(StyleSheet.flatten(header.props.style).height).toBe(236);
  const dateInToday = useUIStore.getState().selectedDate;
  const personDay = screen.getByTestId('friend-day-scroll');
  fireEvent.scroll(personDay, { nativeEvent: { contentOffset: { y: 120 } } });
  header = screen.getByTestId('person-day-header');
  expect(StyleSheet.flatten(header.props.style).height).toBe(64);
  expect(screen.queryByText(profile.bio)).toBeNull();
  fireEvent(screen.getByLabelText('주간 캘린더'), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  expect(useUIStore.getState().selectedDate).toBe(dateInToday);
});

it('filters alerts, expands just the current day, jumps to Today, and remembers dismissal', async () => {
  const date = '2026-09-30';
  const updatedAt = new Date().toISOString();
  const actor = { ...mine, userId: 'friend', nickname: '민수' };
  const base = {
    actorId: actor.userId,
    actor,
    title: null,
    color: null,
    todoId: null,
    routineId: null,
    date,
    count: 1,
  };
  jest.mocked(fetchNotifications).mockResolvedValue([
    { ...base, id: 'group', kind: 'friend_done', count: 2, updatedAt },
    { ...base, id: 'follow', kind: 'follow', date: null, updatedAt },
    { ...base, id: 'like', kind: 'reaction', title: '내 독서', updatedAt: '2020-01-01T00:00:00Z' },
  ]);
  jest
    .mocked(fetchRelations)
    .mockResolvedValue(new Map([['friend', { followsMe: true, iFollow: false }]]));
  jest.mocked(fetchTodayPeople).mockResolvedValue([
    {
      followeeId: 'friend',
      profile: actor,
      showOnToday: true,
      todaySortKey: 'a0',
      createdAt: updatedAt,
    },
  ]);
  jest.mocked(listGoals).mockResolvedValue([
    {
      id: 'g',
      name: '독서',
      color: '#4F7CFF',
      sortKey: 'a0',
      archivedAt: null,
      deletedAt: null,
      updatedAt,
    },
  ]);
  jest.mocked(listTodosInRange).mockResolvedValue([
    {
      id: 'done',
      goalId: 'g',
      title: '친구 독서',
      date,
      sortKey: 'a0',
      isDone: true,
      doneAt: updatedAt,
      deletedAt: null,
      updatedAt,
    },
    {
      id: 'pending',
      goalId: 'g',
      title: '미완료',
      date,
      sortKey: 'a1',
      isDone: false,
      doneAt: null,
      deletedAt: null,
      updatedAt,
    },
  ]);
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '알림' }));
  expect(await screen.findByRole('button', { name: '맞팔로우' })).toBeVisible();
  expect(screen.getByRole('header', { name: '이전' })).toBeVisible();
  expect(screen.getByLabelText('알림 종류')).toBeVisible();
  const filter = screen.getByRole('tab', { name: '친구 완료' });
  expect(StyleSheet.flatten(filter.props.style).minHeight).toBe(metrics.height.touch);
  fireEvent.press(filter);
  // 문장·시간이 한 버튼이라 줄 높이만큼 누를 수 있다.
  const sentence = screen.getByRole('button', { name: '민수님이 할 일 2개를 끝냈어요' });
  expect(StyleSheet.flatten(sentence.props.style).minHeight).toBeGreaterThanOrEqual(
    metrics.height.touch,
  );
  pressIn(sentence);
  expect(StyleSheet.flatten(sentence.props.style).opacity).toBe(metrics.pressedOpacity);
  expect(screen.queryByRole('button', { name: '맞팔로우' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: '끝낸 항목 펼치기' }));
  expect(await screen.findByRole('togglebutton', { name: '친구 독서 좋아요' })).toBeVisible();
  expect(screen.queryByText('미완료')).toBeNull();
  expect(listTodosInRange).toHaveBeenCalledWith(client, 'friend', date, date, expect.anything());
  fireEvent.press(await screen.findByRole('button', { name: '안내 닫기' }));
  expect(AsyncStorage.setItem).toHaveBeenCalledWith(
    'nodii:friend-completion-prompt-dismissed',
    '1',
  );
  fireEvent.press(screen.getByRole('tab', { name: '좋아요' }));
  fireEvent.press(
    screen.getAllByRole('button', { name: '민수님이 ‘내 독서’에 좋아요를 남겼어요' }).at(-1)!,
  );
  expect(screen.getByRole('tab', { name: '오늘', selected: true })).toBeVisible();
  expect(useUIStore.getState().selectedDate).toBe(date);
});

it('opens friend completion settings and preserves individual overrides across global changes', async () => {
  const friend = { ...mine, userId: 'friend', nickname: '민수', handle: 'friend' };
  const prefs = { friendDone: false, newFollower: true, reaction: true };
  let muted: boolean | undefined;
  jest.mocked(fetchTodayPeople).mockResolvedValue([
    {
      followeeId: friend.userId,
      profile: friend,
      showOnToday: false,
      todaySortKey: 'a0',
      createdAt: '',
    },
  ]);
  jest.mocked(fetchNotificationPrefs).mockImplementation(async () => ({ ...prefs }));
  jest
    .mocked(updateNotificationPrefs)
    .mockImplementation(async (_client, _me, patch) => ({ ...Object.assign(prefs, patch) }));
  jest
    .mocked(fetchNotificationMutes)
    .mockImplementation(async () =>
      muted === undefined ? [] : [{ actorId: friend.userId, friendDone: muted }],
    );
  jest.mocked(setNotificationMute).mockImplementation(async (_client, _me, _actor, value) => {
    muted = value;
  });
  jest.mocked(clearNotificationMute).mockImplementation(async () => {
    muted = undefined;
  });
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  fireEvent.press(await screen.findByRole('button', { name: '설정' }));
  const likes = await screen.findByRole('switch', { name: '받은 좋아요' });
  await waitFor(() => expect(likes).toBeEnabled());
  fireEvent.press(likes);
  await waitFor(() => expect(prefs.reaction).toBe(false));
  fireEvent.press(screen.getByRole('button', { name: '친구 완료 알림' }));
  await screen.findByRole('switch', { name: '민수' });
  const individual = () => screen.getByRole('switch', { name: '민수' });
  expect(individual()).not.toBeChecked();
  fireEvent.press(individual());
  expect(await screen.findByText('따로 설정함')).toBeVisible();
  const all = () => screen.getByRole('switch', { name: '모든 친구' });
  await waitFor(() => expect(all()).toBeEnabled());
  fireEvent.press(all());
  await waitFor(() => expect(prefs.friendDone).toBe(true));
  expect(screen.getByText('따로 설정함')).toBeVisible();
  await waitFor(() => expect(all()).toBeEnabled());
  fireEvent.press(all());
  await waitFor(() => {
    expect(all()).not.toBeChecked();
    expect(individual()).toBeEnabled();
  });
  fireEvent.press(individual());
  await waitFor(() => expect(clearNotificationMute).toHaveBeenCalledWith(client, 'me', 'friend'));
  expect(screen.queryByText('따로 설정함')).toBeNull();
});

it.each([false, true])(
  'keeps calendar state when text size changes, social=%s (CAL-01)',
  async (social) => {
    const original = Dimensions.get('window');
    const screenSize = Dimensions.get('screen');
    mount(social, null, true);
    await waitFor(() => expect(fetchProfile).toHaveBeenCalled());
    const chosen = '2026-09-30';
    act(() => {
      useUIStore.getState().selectDate(chosen);
      useUIStore.getState().setMonthExpanded(true);
      useUIStore.getState().showMonth('2026-08');
      useUIStore.getState().rememberAddedGoal('last-goal');
    });
    expect(useUIStore.getState().selectedDate).toBe(chosen);
    try {
      for (const fontScale of [2.5, 1]) {
        act(() => Dimensions.set({ window: { ...original, fontScale }, screen: screenSize }));
        expect(useUIStore.getState()).toMatchObject({
          selectedDate: chosen,
          monthExpanded: true,
          calendarMonth: '2026-08',
          lastAddedGoalId: 'last-goal',
        });
      }
    } finally {
      act(() => Dimensions.set({ window: original, screen: screenSize }));
    }
  },
);

it.each([false, true])(
  'reports a pending profile failure after resizing=%s (NFR-12)',
  async (resize) => {
    const original = Dimensions.get('window');
    const screenSize = Dimensions.get('screen');
    let rejectRequest!: (reason: unknown) => void;
    jest.mocked(updateSocialProfile).mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectRequest = reject;
        }),
    );
    mount();
    fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
    fireEvent.press(await screen.findByRole('button', { name: '프로필 편집' }));
    fireEvent.press(screen.getByRole('button', { name: '닉네임' }));
    const input = screen.getByLabelText('닉네임');
    fireEvent.changeText(input, 'New name');
    fireEvent.press(screen.getByRole('button', { name: '완료' }));
    await waitFor(() => expect(updateSocialProfile).toHaveBeenCalled());
    try {
      if (resize)
        act(() => Dimensions.set({ window: { ...original, fontScale: 2.5 }, screen: screenSize }));
      expect(screen.getByLabelText('닉네임')).toBe(input);
      expect(screen.getByRole('button', { name: '완료' })).toBeBusy();
      await act(async () => rejectRequest(new Error('network')));
      expect(await screen.findByText('저장하지 못했어요 · 다시 시도')).toBeTruthy();
      expect(input.props.value).toBe('New name');
      // 토스트는 바로 뜨지만 저장 중 상태는 Query 알림(setTimeout)으로 한 박자 늦게 풀린다.
      await waitFor(() => expect(screen.getByRole('button', { name: '완료' })).toBeEnabled());
    } finally {
      await act(async () => rejectRequest(new Error('cleanup')));
      act(() => Dimensions.set({ window: original, screen: screenSize }));
    }
  },
);

it('returns to profile editing after a pending save succeeds across text size changes (SOC-01)', async () => {
  const original = Dimensions.get('window');
  const screenSize = Dimensions.get('screen');
  let finish!: (profile: SocialProfile) => void;
  jest.mocked(updateSocialProfile).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  mount();
  fireEvent.press(screen.getByRole('tab', { name: '프로필' }));
  fireEvent.press(await screen.findByRole('button', { name: '프로필 편집' }));
  fireEvent.press(screen.getByRole('button', { name: '닉네임' }));
  fireEvent.changeText(screen.getByLabelText('닉네임'), 'New name');
  fireEvent.press(screen.getByRole('button', { name: '완료' }));
  await waitFor(() => expect(updateSocialProfile).toHaveBeenCalled());
  try {
    act(() => Dimensions.set({ window: { ...original, fontScale: 2.5 }, screen: screenSize }));
    await act(async () => finish({ ...mine, nickname: 'New name' }));
    expect(await screen.findByRole('header', { name: '프로필 편집' })).toBeVisible();
    expect(screen.getByText('New name')).toBeVisible();
    expect(screen.queryByRole('button', { name: '완료' })).toBeNull();
  } finally {
    act(() => Dimensions.set({ window: original, screen: screenSize }));
  }
});
