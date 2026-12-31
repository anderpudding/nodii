import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { GoalManagerSheet } from './GoalManagerSheet';
import { baseUrl, createTestClient } from '../../test/auth-fixtures';
import { goalRow } from '../../test/data-fixtures';
import { server } from '../../test/server';

it('편집 창에서 Esc를 누르면 목록이 보이고 다시 Esc를 누르면 닫힌다 (GOAL-02)', async () => {
  server.use(
    http.get(`${baseUrl}/rest/v1/goals`, () => HttpResponse.json([goalRow])),
    http.get(`${baseUrl}/rest/v1/todos`, () => HttpResponse.json([])),
    http.get(`${baseUrl}/rest/v1/routines`, () => HttpResponse.json([])),
  );
  const client = createTestClient();
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onClose = vi.fn();
  const view = render(
    <QueryClientProvider client={cache}>
      <GoalManagerSheet client={client} userId={goalRow.user_id} onClose={onClose} />
    </QueryClientProvider>,
  );
  try {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: '편집' }));
    expect(screen.getByRole('dialog', { name: '목표 편집' })).toBeTruthy();
    await user.keyboard('{Escape}');
    const list = await screen.findByRole('dialog', { name: '목표 관리' });
    // 닫힘 표시가 남으면 목록은 투명한데 배경이 앱 전체의 클릭을 막는다.
    await waitFor(() => expect(list.closest('[data-closing]')).toBeNull());
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  } finally {
    view.unmount();
    cache.clear();
    await client.auth.dispose();
  }
});
