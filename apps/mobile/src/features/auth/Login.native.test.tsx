import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { sendOtp, type NodiiClient } from '@nodii/api';
import { t } from '@nodii/i18n';
import { Login } from './Login';

jest.mock('../../../../../packages/api/src/auth', () => ({
  ...jest.requireActual('../../../../../packages/api/src/auth'),
  sendOtp: jest.fn(),
}));

async function submit(email: string) {
  fireEvent.changeText(screen.getByLabelText(t('auth.email')), email);
  await act(async () => fireEvent.press(screen.getByRole('button', { name: t('auth.send') })));
}

it('서버가 거절한 이메일 형식은 주소를 확인하라고 안내한다 (AUTH-07)', async () => {
  jest.mocked(sendOtp).mockRejectedValueOnce({ code: 'invalid_email' });
  render(<Login client={{} as NodiiClient} reviewAccountEmail="" />);
  await submit('a@-x.com');
  expect(screen.getByText(t('auth.email.invalid'))).toBeTruthy();
});

it('글자 크기를 바꿔도 코드 단계와 입력한 숫자를 유지한 채 다시 그린다', async () => {
  const original = Dimensions.get('window');
  const size = Dimensions.get('screen');
  jest.mocked(sendOtp).mockResolvedValue();
  render(<Login client={{} as NodiiClient} reviewAccountEmail="" />);
  await submit('a@example.com');
  const before = screen.getByLabelText(t('auth.code.label'));
  fireEvent.changeText(before, '123');
  try {
    act(() => Dimensions.set({ window: { ...original, fontScale: 2.5 }, screen: size }));
    const after = screen.getByLabelText(t('auth.code.label'));
    expect(after).not.toBe(before);
    expect(after.props.value).toBe('123');
  } finally {
    act(() => Dimensions.set({ window: original, screen: size }));
  }
});
