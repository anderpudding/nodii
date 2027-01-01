/// <reference types="jest" />
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { lightColors } from '../../lib/theme';
import { FieldInput } from './FieldInput';

afterEach(cleanup);
const underline = () => StyleSheet.flatten(screen.getByTestId('field-underline').props.style);

it('draws an ink underline only while the field is being edited', () => {
  const onFocus = jest.fn();
  const onBlur = jest.fn();
  render(<FieldInput accessibilityLabel="이름" onFocus={onFocus} onBlur={onBlur} />);
  const input = screen.getByLabelText('이름');
  expect(screen.queryByTestId('field-underline')).toBeNull();
  expect(input.props.selectionColor).toBe(lightColors.ink);
  fireEvent(input, 'focus');
  expect(underline()).toMatchObject({ height: 2, backgroundColor: lightColors.ink });
  expect(onFocus).toHaveBeenCalledTimes(1);
  fireEvent(input, 'blur');
  expect(screen.queryByTestId('field-underline')).toBeNull();
  expect(onBlur).toHaveBeenCalledTimes(1);
});

it('keeps a danger underline while the value is invalid', () => {
  render(<FieldInput accessibilityLabel="이름" invalid />);
  expect(underline().backgroundColor).toBe(lightColors.danger);
});
