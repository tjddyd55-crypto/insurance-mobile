import React, { useRef } from 'react';
import { ScrollView, TextInput } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import { DesignSystemProvider } from '../../../design-system';
import { revealFocusedInput } from '../../../design-system/keyboardScroll';
import { useKeyboardRevealScroll } from '../../../design-system/useKeyboardRevealScroll';
import { mergeRevealOnInputFocus } from '../customerFormKeyboardScroll';

declare const __dirname: string;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('path');

jest.mock('../../../design-system/keyboardScroll', () => {
  const actual = jest.requireActual('../../../design-system/keyboardScroll');
  return {
    ...actual,
    revealFocusedInput: jest.fn(() => true),
  };
});

const mockedReveal = revealFocusedInput as jest.MockedFunction<typeof revealFocusedInput>;

function HealthNotesFixture() {
  const scrollRef = useRef<ScrollView>(null);
  const keyboard = useKeyboardRevealScroll(scrollRef);
  const reveal = keyboard.scheduleRevealFocusedInput;
  return (
    <ScrollView ref={scrollRef} onScroll={keyboard.onScroll} scrollEventThrottle={16}>
      <TextInput testID="treatment" accessibilityLabel="수술·치료 관련" onFocus={reveal} />
      <TextInput testID="medication" accessibilityLabel="약 복용 관련" onFocus={reveal} />
      <TextInput testID="insurance" accessibilityLabel="보험가입내역" onFocus={reveal} />
      <TextInput testID="account" accessibilityLabel="계좌정보" onFocus={reveal} />
    </ScrollView>
  );
}

describe('CustomerFormScreen keyboard scroll (t1100)', () => {
  const formSrc: string = fs.readFileSync(
    path.join(__dirname, '..', 'CustomerFormScreen.tsx'),
    'utf8',
  );

  beforeEach(() => {
    mockedReveal.mockClear();
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('does not call scrollToEnd; uses shared keyboard reveal hook', () => {
    expect(formSrc).not.toMatch(/scrollToEnd/);
    expect(formSrc).toMatch(/useKeyboardRevealScroll\(scrollRef\)/);
    expect(formSrc).toMatch(/revealOnInputFocus/);
    expect(formSrc).toMatch(/onFocus=\{revealOnInputFocus\}/);
  });

  it('mergeRevealOnInputFocus schedules reveal and preserves user onFocus', () => {
    const schedule = jest.fn();
    const user = jest.fn();
    const merged = mergeRevealOnInputFocus(schedule, user);
    merged({} as never);
    expect(user).toHaveBeenCalledTimes(1);
    expect(schedule).toHaveBeenCalledTimes(1);
  });
});

describe('health multiline fields reveal focused input (not scrollToEnd)', () => {
  const formSrc: string = fs.readFileSync(
    path.join(__dirname, '..', 'CustomerFormScreen.tsx'),
    'utf8',
  );

  beforeEach(() => {
    mockedReveal.mockClear();
    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it.each([
    ['treatment', '수술·치료 관련'],
    ['medication', '약 복용 관련'],
    ['insurance', '보험가입내역'],
    ['account', '계좌정보'],
  ])('focus %s calls revealFocusedInput via double rAF', (testID) => {
    const view = render(
      <DesignSystemProvider>
        <HealthNotesFixture />
      </DesignSystemProvider>,
    );

    act(() => {
      fireEvent(view.getByTestId(testID), 'focus');
    });

    expect(mockedReveal).toHaveBeenCalled();
    expect(formSrc).not.toMatch(/scrollToEnd/);
  });
});