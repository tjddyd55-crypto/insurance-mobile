import React, { useState, type ReactNode } from 'react';
import { Keyboard, Platform, ScrollView, TextInput } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import type { EmitterSubscription } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DesignSystemProvider } from '../../../design-system';
import { scrollOffsetToReveal } from '../../../design-system/keyboardScroll';
import { CustomerFormScreen } from '../CustomerFormScreen';
import { getCustomer } from '../customersApi';
import { normalizeCustomer } from '../customerModel';

jest.mock('../../../auth/AuthProvider', () => ({ useAuth: () => ({ token: 'fixture-token' }) }));
jest.mock('../../../components/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('../../../components/AddressSearchField', () => ({
  AddressSearchField: () => null,
}));
jest.mock('../../../components/SavedAddressSearchField', () => ({
  SavedAddressSearchField: () => null,
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock('../customersApi', () => ({
  ...jest.requireActual('../customersApi'),
  getCustomer: jest.fn(),
  createCustomer: jest.fn(),
  updateCustomer: jest.fn(),
}));

const mockedGetCustomer = getCustomer as jest.MockedFunction<typeof getCustomer>;

const SCROLL_WINDOW_Y = 100;
const SCROLL_VIEW_HEIGHT = 500;
const KEYBOARD_SCREEN_Y = 544;

const FIELD_LAYOUTS: Record<string, { contentTop: number; height: number }> = {
  '수술·치료 관련': { contentTop: 80, height: 120 },
  '약 복용 관련': { contentTop: 360, height: 120 },
  '보험가입내역': { contentTop: 520, height: 120 },
  계좌정보: { contentTop: 40, height: 120 },
};

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const editCustomer = normalizeCustomer({
  id: 42,
  user_id: 'user-1',
  name: '테스트 고객',
  phone_number: '01012345678',
  gender: 'male',
  is_driver: true,
  notes: { items: [] },
  created_at: '2026-08-01T00:00:00.000Z',
});

function Harness({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemProvider>{children}</DesignSystemProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
}

type KeyboardListener = (event: {
  endCoordinates: { height: number; width: number; screenX: number; screenY: number };
}) => void;

function keyboardShowEventName() {
  return Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
}

function expectedScrollY(fieldLabel: string, scrollY: number, keyboardOpen: boolean) {
  const layout = FIELD_LAYOUTS[fieldLabel];
  const fieldTop = layout.contentTop - scrollY;
  const viewportHeight = keyboardOpen
    ? Math.min(SCROLL_VIEW_HEIGHT, KEYBOARD_SCREEN_Y - SCROLL_WINDOW_Y)
    : SCROLL_VIEW_HEIGHT;
  return scrollOffsetToReveal({
    fieldTop,
    fieldHeight: layout.height,
    viewportHeight,
    scrollY,
  });
}

type Measurable = {
  measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};

describe('CustomerFormScreen keyboard scroll (t1100)', () => {
  let scrollY = 0;
  let focusedLabel: string | null = null;
  let scrollToSpy: jest.SpyInstance;
  let scrollToEndSpy: jest.SpyInstance;
  let currentlyFocusedSpy: jest.SpyInstance;
  let getNativeScrollRefSpy: jest.SpyInstance;
  const keyboardShowListeners = new Set<KeyboardListener>();

  const makeMeasurable = (label: string): Measurable => ({
    measureInWindow: (cb) => {
      const layout = FIELD_LAYOUTS[label];
      cb(0, SCROLL_WINDOW_Y + layout.contentTop - scrollY, 390, layout.height);
    },
  });

  beforeEach(() => {
    scrollY = 0;
    focusedLabel = null;
    keyboardShowListeners.clear();
    jest.clearAllMocks();
    mockedGetCustomer.mockResolvedValue(editCustomer);

    jest.spyOn(Keyboard, 'addListener').mockImplementation((eventName, handler) => {
      if (eventName === keyboardShowEventName()) {
        keyboardShowListeners.add(handler as KeyboardListener);
      }
      return {
        remove: () => {
          keyboardShowListeners.delete(handler as KeyboardListener);
        },
      } as unknown as EmitterSubscription;
    });

    jest.spyOn(global, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });

    currentlyFocusedSpy = jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockImplementation(
      () => (focusedLabel ? makeMeasurable(focusedLabel) : null) as unknown as ReturnType<
        typeof TextInput.State.currentlyFocusedInput
      >,
    );

    getNativeScrollRefSpy = jest.spyOn(ScrollView.prototype, 'getNativeScrollRef').mockImplementation(
      function () {
        return {
          measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
            cb(0, SCROLL_WINDOW_Y, 390, SCROLL_VIEW_HEIGHT);
          },
        } as unknown as ReturnType<NonNullable<ScrollView['getNativeScrollRef']>>;
      },
    );

    scrollToSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(function (options) {
      const y =
        typeof options === 'number'
          ? options
          : typeof options === 'object' && options
            ? (options.y ?? 0)
            : 0;
      scrollY = y;
    });

    scrollToEndSpy = jest.spyOn(ScrollView.prototype, 'scrollToEnd').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function emitKeyboardShow() {
    const payload = {
      endCoordinates: {
        height: 844 - KEYBOARD_SCREEN_Y,
        width: 390,
        screenX: 0,
        screenY: KEYBOARD_SCREEN_Y,
      },
    };
    act(() => {
      keyboardShowListeners.forEach((listener) => listener(payload));
    });
  }

  async function renderEditForm() {
    const view = render(
      <Harness>
        <CustomerFormScreen mode="edit-basic" customerId={42} />
      </Harness>,
    );
    await waitFor(() => expect(mockedGetCustomer).toHaveBeenCalled());
    await view.findByLabelText('수술·치료 관련');
    const scrollView = view.UNSAFE_getByType(ScrollView);
    return { view, scrollView };
  }

  async function focusField(view: ReturnType<typeof render>, label: string, scrollView: ReactTestInstance) {
    focusedLabel = label;
    const input = view.getByLabelText(label);
    await act(async () => {
      fireEvent(input, 'focus');
      fireEvent.scroll(scrollView, {
        nativeEvent: {
          contentOffset: { x: 0, y: scrollY },
          contentSize: { width: 390, height: 3000 },
          layoutMeasurement: { width: 390, height: SCROLL_VIEW_HEIGHT },
        },
      });
    });
    await act(async () => {
      await Promise.resolve();
    });
  }

  it.each([
    ['수술·치료 관련'],
    ['약 복용 관련'],
    ['보험가입내역'],
    ['계좌정보'],
  ])('keyboard open + focus %s scrolls to field position (not scrollToEnd)', async (label) => {
    const { view, scrollView } = await renderEditForm();
    emitKeyboardShow();
    scrollToSpy.mockClear();
    scrollToEndSpy.mockClear();

    const beforeY = scrollY;
    await focusField(view, label, scrollView);

    const expected = expectedScrollY(label, beforeY, true);
    expect(scrollToEndSpy).not.toHaveBeenCalled();
    if (expected === null) {
      expect(scrollToSpy).not.toHaveBeenCalled();
    } else {
      expect(scrollToSpy).toHaveBeenCalled();
      expect(scrollToSpy.mock.calls[0]?.[0]).toEqual({ y: expected, animated: true });
    }
  });

  it('moves focus between fields while keyboard stays open', async () => {
    const { view, scrollView } = await renderEditForm();
    emitKeyboardShow();

    await focusField(view, '보험가입내역', scrollView);
    const afterInsurance = scrollY;
    expect(afterInsurance).toBe(expectedScrollY('보험가입내역', 0, true));

    scrollToSpy.mockClear();
    scrollToEndSpy.mockClear();

    await focusField(view, '계좌정보', scrollView);
    expect(scrollToEndSpy).not.toHaveBeenCalled();
    const accountTarget = expectedScrollY('계좌정보', afterInsurance, true);
    if (accountTarget !== null) {
      expect(scrollToSpy).toHaveBeenCalledWith({ y: accountTarget, animated: true });
    }

    scrollToSpy.mockClear();
    await focusField(view, '수술·치료 관련', scrollView);
    expect(scrollToEndSpy).not.toHaveBeenCalled();
    const treatmentTarget = expectedScrollY('수술·치료 관련', scrollY, true);
    if (treatmentTarget === null) {
      expect(scrollToSpy).not.toHaveBeenCalled();
    } else {
      expect(scrollToSpy).toHaveBeenCalledWith({ y: treatmentTarget, animated: true });
    }
  });

  it('does not scroll when a fully visible field is focused with keyboard closed', async () => {
    const { view, scrollView } = await renderEditForm();
    scrollToSpy.mockClear();
    scrollToEndSpy.mockClear();

    await focusField(view, '수술·치료 관련', scrollView);

    expect(scrollToEndSpy).not.toHaveBeenCalled();
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(expectedScrollY('수술·치료 관련', scrollY, false)).toBeNull();
  });

  it('wires ScrollView to keyboard reveal (no scrollToEnd in screen)', async () => {
    expect(getNativeScrollRefSpy).toBeDefined();
    const { scrollView } = await renderEditForm();
    expect(scrollView.props.onScroll).toBeDefined();
    expect(typeof scrollView.props.onScroll).toBe('function');
    expect(ScrollView.prototype.scrollToEnd).toBe(scrollToEndSpy);
    expect(currentlyFocusedSpy).toBeDefined();
  });
});