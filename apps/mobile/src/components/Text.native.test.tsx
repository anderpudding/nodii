import { useEffect, useState } from 'react';
import { Dimensions, TextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from './Text';

it('remeasures text at larger and smaller sizes without remounting the editor (NFR-12)', () => {
  const mounted = jest.fn();
  function Editor() {
    const [draft, setDraft] = useState('');
    useEffect(() => mounted(), []);
    return (
      <>
        <Text accessibilityRole="header">Title</Text>
        <TextInput accessibilityLabel="Draft" value={draft} onChangeText={setDraft} />
      </>
    );
  }
  const original = Dimensions.get('window');
  const screenSize = Dimensions.get('screen');
  render(<Editor />);
  const input = screen.getByLabelText('Draft');
  fireEvent.changeText(input, 'Unsaved');
  let text = screen.getByRole('header');
  try {
    for (const fontScale of [2.5, 1]) {
      act(() => Dimensions.set({ window: { ...original, fontScale }, screen: screenSize }));
      const next = screen.getByRole('header');
      expect(next).not.toBe(text);
      expect(screen.getByLabelText('Draft')).toBe(input);
      expect(input.props.value).toBe('Unsaved');
      expect(mounted).toHaveBeenCalledTimes(1);
      text = next;
    }
  } finally {
    act(() => Dimensions.set({ window: original, screen: screenSize }));
  }
});
