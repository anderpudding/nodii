/// <reference types="jest" />
import { act, cleanup, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet, Text } from 'react-native';
import type { NodiiClient } from '@nodii/api';
import type { SocialProfile } from '@nodii/core';
import { metrics } from '../../lib/theme';
import { DayCell } from '../features/today/DayCell';
import { weekRange } from '../features/today/model';
import { WeekStrip } from '../features/today/WeekStrip';
import { AvatarRow } from '../features/social/AvatarRow';
import { ProfileNav } from '../features/social/Primitives';
import { SettingsLinkRow } from '../features/settings/SettingsLinkRow';
import { SheetHeader } from './SheetHeader';

const original = Dimensions.get('window');
const screenSize = Dimensions.get('screen');
const scale = (fontScale: number) =>
  act(() => Dimensions.set({ window: { ...original, fontScale }, screen: screenSize }));
beforeEach(() => scale(1));
afterEach(() => {
  cleanup();
  scale(original.fontScale);
});

it('큰 글자에서는 시트의 취소 버튼이 제목에 눌리지 않게 제 폭을 지킨다 (SOC-27)', () => {
  render(
    <SheetHeader
      centered
      title="색상 선택"
      leading={<Text>취소</Text>}
      headerStyle={{ flexDirection: 'row' }}
      titleStyle={{ textAlign: 'center' }}
    />,
  );
  const leading = () => StyleSheet.flatten(screen.getByTestId('sheet-header-leading').props.style);
  expect(leading()).toMatchObject({ flex: 1 });
  scale(2.6);
  expect(leading().flex).toBeUndefined();
  expect(leading()).toMatchObject({ flexShrink: 0 });
});

it('주간 날짜는 두 자리가 나뉘지 않게 한 줄로 맞춘다 (CAL-02)', async () => {
  render(
    <WeekStrip
      dates={weekRange('2026-12-30', 0).dates}
      today="2026-12-30"
      selectedDate="2026-12-30"
      summary={new Map()}
      onSelect={() => {}}
    />,
  );
  await act(async () => {});
  for (const date of ['27', '28', '29', '30', '31'])
    expect(screen.getByText(date).props).toMatchObject({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
    });
});

it('월간 칸은 큰 글자에서 날짜가 다음 줄 도장과 겹치지 않게 높아진다 (CAL-01)', () => {
  render(
    <DayCell
      monthly
      date="2027-01-01"
      today="2027-01-02"
      selected={false}
      summary={undefined}
      onPress={() => {}}
    />,
  );
  const height = () => StyleSheet.flatten(screen.getByRole('button').props.style).height;
  expect(height()).toBe(metrics.height.calendarCell);
  scale(2.6);
  expect(height()).toBe('auto');
});

it('큰 글자에서는 프로필 화면의 제목을 버튼 아래 줄에 둔다 (SOC-28)', () => {
  render(<ProfileNav back="‹ 프로필 편집" onBack={() => {}} title="닉네임" onDone={() => {}} />);
  const actions = () => screen.queryByTestId('profile-nav-actions');
  expect(actions()).toBeNull();
  scale(2.6);
  const row = within(actions()!);
  expect(row.getByRole('button', { name: '‹ 프로필 편집' })).toBeVisible();
  expect(row.getByRole('button', { name: '완료' })).toBeVisible();
  expect(row.queryByRole('header')).toBeNull();
  expect(screen.getByRole('header', { name: '닉네임' })).toBeVisible();
});

it('설정 줄 이름은 큰 글자에서 잘리지 않는다 (SET-02)', () => {
  render(<SettingsLinkRow label="새 목표의 기본 공개 범위" value="나만" onPress={() => {}} />);
  const lines = () => screen.getByText('새 목표의 기본 공개 범위').props.numberOfLines;
  expect(lines()).toBe(1);
  scale(2.6);
  expect(lines()).toBeUndefined();
});

it('아바타 줄의 목록 이름은 한 줄로 맞춘다 (SOC-30)', () => {
  render(
    <AvatarRow
      client={{} as NodiiClient}
      me={{ avatarPath: null } as SocialProfile}
      people={[]}
      selected={null}
      onSelect={() => {}}
      onManage={() => {}}
    />,
  );
  expect(screen.getByText('목록').props).toMatchObject({
    numberOfLines: 1,
    adjustsFontSizeToFit: true,
  });
});
