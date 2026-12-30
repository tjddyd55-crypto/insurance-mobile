import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DesignSystemProvider } from '../../../design-system';
import { formatCoverageAmountLabel } from '../coverageAnalysis';
import { CoverageSimulationScreen } from '../CoverageSimulationScreen';
import { getConsultation, saveConsultation } from '../consultationRepository';
import type { CoverageScenario } from '../types';

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }),
  useNavigation: () => ({ setOptions: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));

jest.mock('../../../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, token: 'token' }),
}));

jest.mock('../consultationRepository', () => {
  const actual = jest.requireActual('../consultationRepository');
  return {
    ...actual,
    getConsultation: jest.fn(),
    saveConsultation: jest.fn(),
  };
});

const EDIT_A_MAN = 5500;
const EDIT_A_AMOUNT = EDIT_A_MAN * 10_000;
const EDIT_B_MAN = 5600;
const EDIT_B_AMOUNT = EDIT_B_MAN * 10_000;
const editBLabel = formatCoverageAmountLabel(EDIT_B_AMOUNT);

function scenarioFixture(): CoverageScenario {
  return {
    id: 'sim-1',
    title: '암 치료',
    diseaseType: 'cancer',
    description: '',
    customerId: null,
    customerNameSnapshot: null,
    consultationDate: '2026-10-01',
    recordType: 'simulation',
    items: [
      {
        id: 'item-a',
        type: 'coverage',
        category: 'diagnosis',
        label: '진단금',
        currentAmount: 10_000_000,
        proposedAmount: 54_000_000,
        order: 0,
      },
      {
        id: 'item-b',
        type: 'coverage',
        category: 'treatment',
        label: '수술비',
        currentAmount: 20_000_000,
        proposedAmount: 30_000_000,
        order: 1,
      },
    ],
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  };
}

function Harness({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
      }),
  );
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <DesignSystemProvider>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </DesignSystemProvider>
    </SafeAreaProvider>
  );
}

function renderScreen() {
  return render(
    <Harness>
      <CoverageSimulationScreen scenarioId="sim-1" />
    </Harness>,
  );
}

function lastSaved(): CoverageScenario {
  const calls = (saveConsultation as jest.Mock).mock.calls;
  return calls[calls.length - 1][2] as CoverageScenario;
}

async function flushAsyncWork() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
  });
}

function itemAmount(scenario: CoverageScenario, itemId: string) {
  const item = scenario.items.find((row) => row.id === itemId);
  return item?.type === 'coverage' ? item.proposedAmount : undefined;
}

describe('coverage persist revision', () => {
  let stored: CoverageScenario;

  beforeEach(() => {
    jest.clearAllMocks();
    stored = scenarioFixture();
    (getConsultation as jest.Mock).mockImplementation(async () => stored);
  });

  it('stale save A does not clobber scenarioRef while save B is pending; edit C keeps B', async () => {
    let releaseSaveA!: (saved: CoverageScenario) => void;
    const saveAGate = new Promise<CoverageScenario>((resolve) => {
      releaseSaveA = resolve;
    });
    let releaseSaveB!: (saved: CoverageScenario) => void;
    const saveBGate = new Promise<CoverageScenario>((resolve) => {
      releaseSaveB = resolve;
    });
    let saveCall = 0;

    (saveConsultation as jest.Mock).mockImplementation(async (_storage, _userId, next: CoverageScenario) => {
      saveCall += 1;
      if (saveCall === 1) {
        return saveAGate;
      }
      if (saveCall === 2) {
        return saveBGate;
      }
      stored = { ...next, updatedAt: new Date().toISOString() };
      return stored;
    });

    const screen = renderScreen();
    await screen.findByText('진단금');

    fireEvent.press(screen.getAllByLabelText('금액 수정')[1]);
    let amountInput = screen.getByLabelText('금액 입력');
    fireEvent.changeText(amountInput, String(EDIT_A_MAN));
    fireEvent(amountInput, 'submitEditing');
    await waitFor(() => expect(saveConsultation).toHaveBeenCalledTimes(1));
    const saveAPayload = (saveConsultation as jest.Mock).mock.calls[0][2] as CoverageScenario;
    expect(itemAmount(saveAPayload, 'item-a')).toBe(EDIT_A_AMOUNT);

    fireEvent.press(screen.getAllByLabelText('금액 수정')[3]);
    amountInput = screen.getByLabelText('금액 입력');
    fireEvent.changeText(amountInput, String(EDIT_B_MAN));
    fireEvent(amountInput, 'submitEditing');
    await waitFor(() => expect(screen.getByText(editBLabel)).toBeTruthy());
    expect(saveConsultation).toHaveBeenCalledTimes(1);

    const staleSaveAResponse = {
      ...saveAPayload,
      updatedAt: '2099-01-01T00:00:00.000Z',
    };
    stored = staleSaveAResponse;
    releaseSaveA(staleSaveAResponse);

    await waitFor(() => expect(saveConsultation).toHaveBeenCalledTimes(2));
    const saveBPayload = (saveConsultation as jest.Mock).mock.calls[1][2] as CoverageScenario;
    expect(itemAmount(saveBPayload, 'item-b')).toBe(EDIT_B_AMOUNT);

    await flushAsyncWork();
    await flushAsyncWork();

    expect(screen.getByText(editBLabel)).toBeTruthy();
    expect(saveConsultation).toHaveBeenCalledTimes(2);

    fireEvent.press(screen.getAllByLabelText('항목명 수정')[0]);
    const titleInput = screen.getByLabelText('항목명 입력');
    fireEvent.changeText(titleInput, '진단금수정');
    fireEvent(titleInput, 'submitEditing');

    await flushAsyncWork();
    expect(saveConsultation).toHaveBeenCalledTimes(2);
    expect(screen.getByText('진단금수정')).toBeTruthy();
    expect(screen.getByText(editBLabel)).toBeTruthy();

    releaseSaveB({
      ...saveBPayload,
      updatedAt: '2099-02-01T00:00:00.000Z',
    });

    await waitFor(() => expect(saveConsultation).toHaveBeenCalledTimes(3));
    await flushAsyncWork();

    const saveCPayload = (saveConsultation as jest.Mock).mock.calls[2][2] as CoverageScenario;
    expect(saveCPayload.items.find((item) => item.id === 'item-a')?.label).toBe('진단금수정');
    expect(itemAmount(saveCPayload, 'item-a')).toBe(EDIT_A_AMOUNT);
    expect(itemAmount(saveCPayload, 'item-b')).toBe(EDIT_B_AMOUNT);

    await waitFor(() => {
      const final = lastSaved();
      expect(final.items.find((item) => item.id === 'item-a')?.label).toBe('진단금수정');
      expect(itemAmount(final, 'item-a')).toBe(EDIT_A_AMOUNT);
      expect(itemAmount(final, 'item-b')).toBe(EDIT_B_AMOUNT);
    });
    expect(screen.getByText('진단금수정')).toBeTruthy();
    expect(screen.getByText(editBLabel)).toBeTruthy();
  });

  it('applies the latest save response when it is the current revision', async () => {
    (saveConsultation as jest.Mock).mockImplementation(async (_storage, _userId, next: CoverageScenario) => {
      const saved = {
        ...next,
        title: '서버제목',
        updatedAt: '2099-06-01T00:00:00.000Z',
      };
      stored = saved;
      return saved;
    });

    const screen = renderScreen();
    await screen.findByText('진단금');
    fireEvent.press(screen.getAllByLabelText('항목명 수정')[0]);
    const titleInput = screen.getByLabelText('항목명 입력');
    fireEvent.changeText(titleInput, '로컬제목');
    fireEvent(titleInput, 'submitEditing');

    await waitFor(() => {
      const saved = lastSaved();
      expect(saved.items.find((item) => item.id === 'item-a')?.label).toBe('로컬제목');
    });
    await waitFor(() => expect(screen.getByText('서버제목')).toBeTruthy());
    expect(screen.getByText('로컬제목')).toBeTruthy();
  });
});