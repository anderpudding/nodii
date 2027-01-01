import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { useThemePreference } from '../../lib/theme-preference';
import { BottomSheet } from './BottomSheet';
import { ToastProvider, useToast } from './Toast';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
function Content() {
  const toast = useToast();
  return (
    <BottomSheet title="Sheet" onClose={() => {}} testID="sheet">
      <Text onPress={() => toast(() => 'Saved')}>Show</Text>
    </BottomSheet>
  );
}
const shadow = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id).props.style).boxShadow as string;
afterEach(() => act(() => useThemePreference.setState({ preference: 'system' })));

it('시트와 토스트 그림자가 다크에서는 검은색으로 바뀐다 (tokens.md)', () => {
  render(
    <ToastProvider>
      <Content />
    </ToastProvider>,
  );
  fireEvent.press(screen.getByText('Show'));
  expect(shadow('sheet')).toContain('rgba(17,19,24');
  expect(shadow('toast')).toContain('rgba(17,19,24');
  act(() => useThemePreference.setState({ preference: 'dark' }));
  expect(shadow('sheet')).toBe('0 -16px 48px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.07)');
  expect(shadow('toast')).toBe('0 8px 24px rgba(0,0,0,0.55)');
});
