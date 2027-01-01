import type * as Api from '@nodii/api';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { sendOtp, signInReviewAccount, verifyOtp, type NodiiClient } from '@nodii/api';
import { t, setLocale } from '@nodii/i18n';
vi.mock('@nodii/api', async (original) => ({
  ...(await original<typeof Api>()),
  sendOtp: vi.fn(),
  verifyOtp: vi.fn(),
  signInReviewAccount: vi.fn(),
}));
import { Login } from './Login';
const client = {} as NodiiClient;
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(sendOtp).mockResolvedValue();
  vi.mocked(verifyOtp).mockResolvedValue();
  vi.mocked(signInReviewAccount).mockResolvedValue();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('이메일 발송·6자리 자동 제출·오류 후 다시 입력을 처리한다', async () => {
  vi.mocked(verifyOtp).mockRejectedValueOnce({ code: 'invalid_code' });
  render(<Login client={client} reviewAccountEmail="" />);
  expect(screen.getByRole('heading', { name: t('auth.title') })).toBeTruthy();
  expect(screen.getByText(t('auth.email.help'))).toBeTruthy();
  fireEvent.change(screen.getByLabelText(t('auth.email')), {
    target: { value: ' A@EXAMPLE.COM ' },
  });
  fireEvent.click(screen.getByRole('button', { name: t('auth.send') }));
  await screen.findByLabelText(t('auth.code.label'));
  expect(screen.getByRole('heading', { name: '코드를 보냈어요' })).toBeTruthy();
  expect(screen.getByText('a@example.com')).toBeTruthy();
  expect(screen.queryByText(t('auth.email.help'))).toBeNull();
  expect(sendOtp).toHaveBeenCalledWith(client, 'a@example.com', 'ko');
  const input = screen.getByLabelText(t('auth.code.label'));
  expect(input.getAttribute('autocomplete')).toBe('one-time-code');
  fireEvent.change(input, { target: { value: '123456' } });
  await screen.findByText(t('auth.error.invalid_code'));
  expect(verifyOtp).toHaveBeenCalledTimes(1);
  expect((input as HTMLInputElement).value).toBe('');
  fireEvent.change(input, { target: { value: '654321' } });
  await waitFor(() =>
    expect(verifyOtp).toHaveBeenLastCalledWith(client, 'a@example.com', '654321'),
  );
});
it('재전송은 60초 이후만 허용하고 다른 이메일에서 돌아와도 제한한다', async () => {
  vi.useFakeTimers();
  render(<Login client={client} reviewAccountEmail="" />);
  fireEvent.change(screen.getByLabelText(t('auth.email')), { target: { value: 'a@example.com' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: t('auth.send') })));
  expect(screen.getByText('1:00 뒤에 다시 받을 수 있어요')).toBeTruthy();
  expect(screen.queryByRole('button', { name: t('auth.resend') })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: t('auth.changeEmail') }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: t('auth.send') })));
  expect(sendOtp).toHaveBeenCalledTimes(1);
  await act(async () => vi.advanceTimersByTime(60000));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: t('auth.resend') })));
  expect(sendOtp).toHaveBeenCalledTimes(2);
  expect(screen.getByText('1:00 뒤에 다시 받을 수 있어요')).toBeTruthy();
  expect(screen.queryByRole('button', { name: t('auth.resend') })).toBeNull();
});
it('설정된 심사 이메일만 비밀번호를 표시하고 OTP 요청 없이 로그인한다', async () => {
  render(<Login client={client} reviewAccountEmail="review@example.com" />);
  expect(screen.queryByLabelText(t('auth.password'))).toBeNull();
  fireEvent.change(screen.getByLabelText(t('auth.email')), {
    target: { value: ' REVIEW@EXAMPLE.COM ' },
  });
  expect(screen.queryByText(t('auth.email.help'))).toBeNull();
  fireEvent.change(screen.getByLabelText(t('auth.password')), {
    target: { value: 'review-secret' },
  });
  fireEvent.click(screen.getByRole('button', { name: t('auth.login') }));
  await waitFor(() =>
    expect(signInReviewAccount).toHaveBeenCalledWith(client, 'review@example.com', 'review-secret'),
  );
  expect(sendOtp).not.toHaveBeenCalled();
});
it('심사 설정이 없거나 이메일을 바꾸면 비밀번호를 노출하지 않는다', () => {
  const { rerender } = render(<Login client={client} reviewAccountEmail="" />);
  fireEvent.change(screen.getByLabelText(t('auth.email')), {
    target: { value: 'review@example.com' },
  });
  expect(screen.queryByLabelText(t('auth.password'))).toBeNull();
  rerender(<Login client={client} reviewAccountEmail="review@example.com" />);
  expect(screen.getByLabelText(t('auth.password'))).toBeTruthy();
  fireEvent.change(screen.getByLabelText(t('auth.email')), {
    target: { value: 'other@example.com' },
  });
  expect(screen.queryByLabelText(t('auth.password'))).toBeNull();
});

it('영어 가입 요청에 현재 로케일을 전달한다', async () => {
  setLocale('en');
  render(<Login client={client} reviewAccountEmail="" />);
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'english@example.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Get Code' }));
  await screen.findByLabelText('6-digit code');
  expect(sendOtp).toHaveBeenCalledWith(client, 'english@example.test', 'en');
  expect(screen.getByText('english@example.test').parentElement?.textContent).toBe(
    t('auth.code.description', { email: 'english@example.test' }),
  );
});

it('이메일은 입력 중에만, 인증 코드는 지금 채울 칸에만 밑줄을 긋는다', async () => {
  render(<Login client={client} reviewAccountEmail="" />);
  const email = screen.getByLabelText(t('auth.email'));
  expect(screen.queryByTestId('field-underline')).toBeNull();
  fireEvent.focus(email);
  expect(screen.getAllByTestId('field-underline')).toHaveLength(1);
  fireEvent.change(email, { target: { value: 'a@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: t('auth.send') }));
  const code = await screen.findByLabelText(t('auth.code.label'));
  fireEvent.focus(code);
  expect(screen.getAllByTestId('field-underline')).toHaveLength(1);
});
