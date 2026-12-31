import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Sheet } from './sheet';

const backdrop = () => document.querySelector<HTMLElement>('.sheet-backdrop');

it('닫기 요청이 거절되면 시트가 다시 보이고 다음 Esc를 받는다', async () => {
  const onClose = vi.fn();
  render(
    <Sheet labelledBy="title" onClose={onClose}>
      <h2 id="title">저장 중</h2>
    </Sheet>,
  );
  const user = userEvent.setup();
  await user.keyboard('{Escape}');
  expect(backdrop()?.dataset.closing).toBe('true');
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  await waitFor(() => expect(backdrop()?.dataset.closing).toBeUndefined());
  await user.keyboard('{Escape}');
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
});

it('바깥 클릭으로 닫으면 시트와 배경이 함께 사라진다', async () => {
  function Host() {
    const [open, setOpen] = useState(true);
    return open ? (
      <Sheet labelledBy="title" onClose={() => setOpen(false)}>
        <h2 id="title">설정</h2>
      </Sheet>
    ) : null;
  }
  render(<Host />);
  fireEvent.click(backdrop()!);
  expect(screen.getByRole('dialog')).toBeTruthy();
  await waitFor(() => expect(backdrop()).toBeNull());
});
