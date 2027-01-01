/// <reference types="jest" />
import { act, cleanup, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { metrics as m } from '../../../lib/theme';
import { pressIn } from '../../../lib/press-in.test-util';
import { SocialDateHeader } from './DateHeader';

afterEach(cleanup);
async function mount() {
  render(
    <SocialDateHeader
      monthLabel="2026년 12월"
      onToday={() => {}}
      expanded={false}
      onExpanded={() => {}}
    />,
  );
  await act(async () => {});
}

it('keeps W and M inside the fixed selection circle at accessibility text sizes', async () => {
  await mount();
  for (const letter of ['W', 'M']) {
    const scale = screen.getByText(letter).props.maxFontSizeMultiplier;
    expect(scale).toBeGreaterThanOrEqual(1);
    expect(scale * m.type.button).toBeLessThan(m.height.segmentMark);
  }
});

it('shows press feedback on the month title', async () => {
  await mount();
  const title = screen.getByRole('button', { name: '2026년 12월, 누르면 오늘로 이동' });
  pressIn(title);
  expect(StyleSheet.flatten(title.props.style).opacity).toBe(m.pressedOpacity);
});
