import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import type { Profile } from '@nodii/core';
import { SettingsSheet } from './SettingsSheet';
import { MonthCalendar } from '../calendar/MonthCalendar';
import { createTestClient, baseUrl, sessionResponse, testUser } from '../../test/auth-fixtures';
import { dataHandlers } from '../../test/data-fixtures';
import { server } from '../../test/server';
import { useUIStore } from '../../stores/ui';
import { setTheme } from '../../lib/theme';

const profile: Profile = { id: testUser.id, displayName: null, timezone: 'UTC', weekStart: 0 };
const clients: ReturnType<typeof createTestClient>[] = [];
afterEach(async () => {
  for (const client of clients.splice(0)) await client.auth.dispose();
  vi.restoreAllMocks();
  await setTheme('system');
});
function setup(calendar = false) {
  const client = createTestClient();
  clients.push(client);
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  cache.setQueryData(['profile', testUser.id, 'UTC'], profile);
  useUIStore.setState({ today: '2026-09-17', selectedDate: '2026-09-17' });
  const openArchivedGoals = vi.fn();
  function Content() {
    const { data } = useQuery({
      queryKey: ['profile', testUser.id, 'UTC'],
      queryFn: () => profile,
      staleTime: Infinity,
    });
    return (
      <>
        <SettingsSheet
          client={client}
          session={{ ...sessionResponse, token_type: 'bearer' }}
          profile={data}
          onClose={() => {}}
          onOpenArchivedGoals={openArchivedGoals}
        />
        {calendar && <MonthCalendar client={client} profile={data!} />}
      </>
    );
  }
  render(
    <QueryClientProvider client={cache}>
      <Content />
    </QueryClientProvider>,
  );
  return { client, cache, user: userEvent.setup(), openArchivedGoals };
}
it('이메일 재입력과 이해 체크를 모두 확인해야 계정 삭제를 허용한다', async () => {
  const remove = vi.fn(() => new HttpResponse(null, { status: 204 }));
  server.use(
    ...(['goals', 'todos', 'routines'] as const).map((table) =>
      http.head(
        `${baseUrl}/rest/v1/${table}`,
        () => new HttpResponse(null, { headers: { 'content-range': '0-1/2' } }),
      ),
    ),
    http.post(`${baseUrl}/storage/v1/object/list/avatars`, () => HttpResponse.json([])),
    http.post(`${baseUrl}/rest/v1/rpc/delete_my_account`, remove),
  );
  const { user, client, cache } = setup();
  vi.spyOn(client.auth, 'signOut').mockRejectedValue(
    new Error('server signOut failed after deletion'),
  );
  const signedOut = vi.fn();
  window.addEventListener('nodii:signed-out', signedOut, { once: true });
  cache.setQueryData(['todos', '2026-09'], [{ id: 'private' }]);
  await user.click(screen.getByRole('button', { name: '계정 삭제' }));
  await screen.findByText(/목표 2개/);
  const button = screen.getByRole('button', { name: '계정 삭제' }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  await user.type(screen.getByLabelText('이메일 주소를 다시 입력해 주세요'), testUser.email);
  expect(button.disabled).toBe(true);
  await user.click(screen.getByRole('checkbox'));
  expect(button.disabled).toBe(false);
  await user.click(button);
  await waitFor(() => expect(signedOut).toHaveBeenCalledOnce());
  expect(remove).toHaveBeenCalledOnce();
  expect(cache.getQueryData(['todos', '2026-09'])).toBeUndefined();
});
it('테마를 즉시 반영하고 이 기기에 저장하며 미설정 정보 링크는 비활성화한다', async () => {
  const { user } = setup();
  await user.click(screen.getByRole('radio', { name: '다크' }));
  expect(document.documentElement.classList.contains('dark')).toBe(true);
  expect(localStorage.getItem('nodii-theme')).toBe('dark');
  expect(
    (screen.getByRole('button', { name: /개인정보처리방침/ }) as HTMLButtonElement).disabled,
  ).toBe(true);
});
it('주 시작 요일 변경은 캘린더 첫 칸과 월 조회 범위를 함께 바꾼다', async () => {
  const range = vi.fn();
  server.use(
    http.get(`${baseUrl}/rest/v1/todos`, ({ request }) => {
      range(new URL(request.url).searchParams.getAll('date'));
      return HttpResponse.json([]);
    }),
    http.patch(`${baseUrl}/rest/v1/profiles`, () =>
      HttpResponse.json({ id: testUser.id, display_name: null, timezone: 'UTC', week_start: 1 }),
    ),
    ...dataHandlers,
  );
  const { user } = setup(true);
  const firstColumn = () =>
    document
      .querySelector('[data-date="2026-09-01"]')
      ?.parentElement?.getAttribute('aria-colindex');
  expect(firstColumn()).toBe('3');
  await waitFor(() => expect(range).toHaveBeenCalledWith(['gte.2026-08-30', 'lte.2026-10-10']));
  await user.click(screen.getByRole('radio', { name: '월요일' }));
  await waitFor(() => expect(firstColumn()).toBe('2'));
  await waitFor(() => expect(range).toHaveBeenCalledWith(['gte.2026-08-31', 'lte.2026-10-11']));
});
it('주 시작 저장 실패는 설정을 롤백하고 오류를 알린다', async () => {
  server.use(
    http.patch(`${baseUrl}/rest/v1/profiles`, () =>
      HttpResponse.json({ message: 'failure' }, { status: 500 }),
    ),
  );
  const { user, cache } = setup();
  await user.click(screen.getByRole('radio', { name: '월요일' }));
  await waitFor(() =>
    expect(cache.getQueryData<Profile>(['profile', testUser.id, 'UTC'])?.weekStart).toBe(0),
  );
});

it('보관한 목표 행에서 보관함으로 이동한다', async () => {
  const { user, openArchivedGoals } = setup();
  await user.click(screen.getByRole('button', { name: /보관한 목표/ }));
  expect(openArchivedGoals).toHaveBeenCalledOnce();
});
it('오류 보고를 기기에서 끄고 켤 수 있다', async () => {
  const { user } = setup();
  const toggle = screen.getByRole('switch', { name: '오류 보고 보내기' });
  expect(toggle.getAttribute('aria-checked')).toBe('true');
  await user.click(toggle);
  await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'));
  expect(localStorage.getItem('nodii-error-reports')).toBe('off');
  await user.click(toggle);
  await waitFor(() => expect(localStorage.getItem('nodii-error-reports')).toBe('on'));
});
