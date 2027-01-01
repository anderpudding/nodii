import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import {
  countAccountContents,
  deleteMyAccount,
  listGoals,
  listRoutines,
  updateWeekStart,
  type NodiiClient,
} from '@nodii/api';
import type { Profile, SocialProfile } from '@nodii/core';
import { StyleSheet } from 'react-native';
import { ToastProvider } from '../../components/Toast';
import { useThemePreference } from '../../../lib/theme-preference';
import { SearchableSwitch } from '../social/ProfilePrivacy';
import { Settings } from './Settings';
import { SettingsLinkRow } from './SettingsLinkRow';

jest.mock('../../../../../packages/api/src/settings', () => ({
  countAccountContents: jest.fn(),
  deleteMyAccount: jest.fn(),
  updateWeekStart: jest.fn(),
}));
jest.mock('../../../../../packages/api/src/repositories/goals', () => ({ listGoals: jest.fn() }));
jest.mock('../../../../../packages/api/src/repositories/routines', () => ({
  listRoutines: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
const client = {} as NodiiClient;
const initial: Profile = { id: 'alice', displayName: null, timezone: 'UTC', weekStart: 0 };
let cache: QueryClient;
const onDeleted = jest.fn(async () => {});
function Content() {
  const profile = useQuery({
    queryKey: ['profile', 'alice'],
    queryFn: async () => initial,
    initialData: initial,
    staleTime: Infinity,
  });
  return (
    <Settings
      client={client}
      profile={profile.data!}
      email="alice@example.com"
      onLogout={jest.fn()}
      loggingOut={false}
      onAccountDeleted={onDeleted}
      onClose={jest.fn()}
    />
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  onlineManager.setOnline(true);
  useThemePreference.setState({ preference: 'system' });
  cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  jest.mocked(listGoals).mockResolvedValue([]);
  jest.mocked(listRoutines).mockResolvedValue([]);
  jest.mocked(countAccountContents).mockResolvedValue({ goals: 3, todos: 42, routines: 4 });
  jest.mocked(deleteMyAccount).mockResolvedValue(undefined);
  jest.mocked(updateWeekStart).mockResolvedValue({ ...initial, weekStart: 1 });
});
afterEach(() => {
  cleanup();
  cache.clear();
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
});
async function mount() {
  render(
    <QueryClientProvider client={cache}>
      <ToastProvider>
        <Content />
      </ToastProvider>
    </QueryClientProvider>,
  );
  await screen.findByText('alice@example.com');
  await act(async () => {});
}
it('계정 삭제 개수와 이해 체크가 준비되면 기존 RPC와 로컬 정리를 호출한다', async () => {
  await mount();
  fireEvent.press(screen.getByRole('button', { name: '계정 삭제' }));
  const sheet = await screen.findByTestId('account-delete-sheet');
  await within(sheet).findByText('목표 3개, 할 일 42개, 루틴 4개가 삭제돼요.');
  const button = within(sheet).getByRole('button', { name: '계정 삭제' });
  expect(button.props.accessibilityState.disabled).toBe(true);
  fireEvent.press(
    within(sheet).getByRole('checkbox', { name: '모든 기록이 사라지는 것을 이해했어요' }),
  );
  fireEvent.press(within(sheet).getByRole('button', { name: '계정 삭제' }));
  await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));
  expect(deleteMyAccount).toHaveBeenCalledTimes(1);
});
it('주 시작 변경은 프로필을 갱신하고 두 월 캐시를 무효화하며 실패하면 롤백한다', async () => {
  const invalidate = jest.spyOn(cache, 'invalidateQueries');
  await mount();
  fireEvent.press(screen.getByRole('radio', { name: '월요일' }));
  await waitFor(() => expect(updateWeekStart).toHaveBeenCalledWith(client, 'alice', 1));
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['routineLogs'] }));
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['todos'] });
  expect(cache.getQueryData<Profile>(['profile', 'alice'])?.weekStart).toBe(1);
  jest.mocked(updateWeekStart).mockRejectedValueOnce(new Error('network'));
  fireEvent.press(screen.getByRole('radio', { name: '일요일' }));
  await screen.findByText('저장하지 못했어요 · 다시 시도');
  expect(cache.getQueryData<Profile>(['profile', 'alice'])?.weekStart).toBe(1);
});
it('기기 테마는 오프라인에서도 로컬 저장하고 저장 실패 때 기존 선택을 유지한다', async () => {
  await mount();
  act(() => onlineManager.setOnline(false));
  expect(screen.getByRole('radio', { name: '월요일' }).props.accessibilityState.disabled).toBe(
    true,
  );
  expect(screen.getByRole('button', { name: '계정 삭제' }).props.accessibilityState.disabled).toBe(
    true,
  );
  fireEvent.press(screen.getByRole('radio', { name: '다크' }));
  await waitFor(() => expect(useThemePreference.getState().preference).toBe('dark'));
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('nodii.theme', 'dark');
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk'));
  fireEvent.press(screen.getByRole('radio', { name: '라이트' }));
  await screen.findByText('테마 설정을 저장하거나 불러오지 못했어요. 다시 시도해 주세요.');
  expect(useThemePreference.getState().preference).toBe('dark');
});
it('계정 삭제 서버 실패는 로그인 상태를 정리하지 않고 오류를 알린다', async () => {
  jest.mocked(deleteMyAccount).mockRejectedValueOnce(new Error('network'));
  await mount();
  fireEvent.press(screen.getByRole('button', { name: '계정 삭제' }));
  const sheet = await screen.findByTestId('account-delete-sheet');
  await within(sheet).findByText('목표 3개, 할 일 42개, 루틴 4개가 삭제돼요.');
  fireEvent.press(
    within(sheet).getByRole('checkbox', { name: '모든 기록이 사라지는 것을 이해했어요' }),
  );
  fireEvent.press(within(sheet).getByRole('button', { name: '계정 삭제' }));
  await screen.findByText('계정을 삭제하지 못했어요. 다시 시도해 주세요.');
  expect(onDeleted).not.toHaveBeenCalled();
});

it('English를 고르면 설정 화면과 선택 상태를 유지하고 저장 실패는 이전 선택을 보존한다', async () => {
  await mount();
  const opened = screen.getByTestId('settings-screen');
  fireEvent.press(screen.getByRole('radio', { name: 'English' }));
  await screen.findByText('Language');
  expect(
    screen
      .UNSAFE_getAllByProps({ accessibilityRole: 'radiogroup' })
      .map((group) => group.props.accessibilityLabel),
  ).toContain('Language');
  expect(screen.getByTestId('settings-screen')).toBe(opened);
  expect(screen.getByRole('radio', { name: 'English' }).props.accessibilityState.selected).toBe(
    true,
  );
  expect(AsyncStorage.setItem).toHaveBeenCalledWith('nodii.language', 'en');
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk'));
  fireEvent.press(screen.getByRole('radio', { name: '한국어' }));
  await screen.findByText("Couldn't save your language");
  expect(screen.getByRole('radio', { name: 'English' }).props.accessibilityState.selected).toBe(
    true,
  );
});
it('오류 보고를 이 기기에서 끄고 저장한다', async () => {
  await mount();
  const toggle = screen.getByRole('switch', { name: '오류 보고 보내기' });
  expect(toggle.props.accessibilityState.checked).toBe(true);
  fireEvent.press(toggle);
  await waitFor(() =>
    expect(
      screen.getByRole('switch', { name: '오류 보고 보내기' }).props.accessibilityState,
    ).toEqual({ checked: false, disabled: false }),
  );
  expect(await AsyncStorage.getItem('nodii.errorReports')).toBe('off');
});

it('목표 관리와 루틴 관리 줄은 개수 뒤에 다른 줄과 같은 화살표 아이콘을 쓴다 (SET-04)', async () => {
  await mount();
  for (const name of ['목표 관리', '루틴 관리']) {
    const row = within(screen.getByRole('button', { name }));
    expect(row.getByText('0개')).toBeTruthy();
    expect(row.UNSAFE_getByProps({ name: 'chevronRight', size: 20 })).toBeTruthy();
  }
  expect(screen.queryByText(/›/)).toBeNull();
});

it('ID로 검색 허용 줄도 다른 설정 줄과 같은 아래 구분선을 쓴다 (SET-02)', () => {
  render(
    <QueryClientProvider client={cache}>
      <ToastProvider>
        <SearchableSwitch
          client={client}
          profile={{ userId: 'alice', searchable: true } as SocialProfile}
        />
        <SettingsLinkRow label="차단한 사람" value="0명" onPress={jest.fn()} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  const style = (role: 'switch' | 'button', name: string) =>
    StyleSheet.flatten(screen.getByRole(role, { name }).props.style);
  const other = style('button', '차단한 사람');
  const row = style('switch', 'ID로 검색 허용');
  expect(row.borderTopWidth).toBeUndefined();
  expect(row.borderBottomWidth).toBe(other.borderBottomWidth);
  expect(row.borderBottomColor).toBe(other.borderBottomColor);
});
