import { fireEvent, render } from '@testing-library/react-native';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DesignSystemProvider, useAppTheme } from '../../../design-system';
import {
  CompanyCard,
  GeneralInsuranceCard,
  LifeInsuranceDirectoryRow,
  createInsuranceContactCardStyles,
} from '../InsuranceContactsScreen';
import { normalizeCompanyDirectoryEntry } from '../insuranceContactsModel';
import type { CompanyDirectoryEntry } from '../types';
import { openPhoneUrl } from '../../customers/CustomerActionIcon';

jest.mock('../../customers/CustomerActionIcon', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CustomerActionIcon: ({
      kind,
      accessibilityLabel,
      onPress,
    }: {
      kind: string;
      accessibilityLabel: string;
      onPress?: () => void;
    }) => (
      <Pressable
        testID={`customer-action-${kind}`}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
      />
    ),
    openPhoneUrl: jest.fn(),
  };
});
jest.mock('../../../components/CopyIconButton', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CopyIconButton: ({ accessibilityLabel, onPress }: { accessibilityLabel: string; onPress: () => void }) => (
      <Pressable accessibilityLabel={accessibilityLabel} onPress={onPress} />
    ),
  };
});

const mockedOpenPhoneUrl = openPhoneUrl as jest.MockedFunction<typeof openPhoneUrl>;

const lifeEntry = normalizeCompanyDirectoryEntry({
  id: 1,
  name: '현대해상',
  category: 'NON_LIFE',
  customer_center: '1588-5656',
  system_phone: '1588-0000',
  incall_number: '1577-1234',
  visit_info: '매주 수요일',
  contacts: [
    { id: 2, name: '홍길동', position: '설계매니저', phone: '01012345678' },
    { id: 3, name: '김보조', position: '', phone: '0212345678' },
  ],
}) as CompanyDirectoryEntry;

const generalEntry = normalizeCompanyDirectoryEntry({
  id: 4,
  name: '삼성화재 일반',
  category: 'GENERAL',
  general: {
    description: '담당자명: 담당자A',
    phone: '1588-9999',
    fax: '',
    email: '',
  },
  contacts: [{ id: 5, name: '이전담당', position: '팀장', phone: '01099998888' }],
}) as CompanyDirectoryEntry;

const LIFE_CARD_WIDTHS = [320, 360, 390, 430] as const;

function CardAtWidth({
  width,
  children,
}: {
  width: number;
  children: (styles: ReturnType<typeof createInsuranceContactCardStyles>) => ReactNode;
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createInsuranceContactCardStyles(theme), [theme]);
  const metrics = {
    frame: { x: 0, y: 0, width, height: 800 },
    insets: { top: 0, left: 0, right: 0, bottom: 0 },
  };
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <View style={{ width }}>{children(styles)}</View>
    </SafeAreaProvider>
  );
}

function renderLifeCard(width: number, onCopy: (phone: string) => void = jest.fn()) {
  return render(
    <DesignSystemProvider>
      <CardAtWidth width={width}>
        {(styles) => (
          <CompanyCard entry={lifeEntry} logo={null} onCopy={onCopy} styles={styles} />
        )}
      </CardAtWidth>
    </DesignSystemProvider>,
  );
}

function renderGeneralCard(width: number) {
  return render(
    <DesignSystemProvider>
      <CardAtWidth width={width}>
        {(styles) => (
          <GeneralInsuranceCard
            entry={generalEntry}
            logo={null}
            onCopy={jest.fn()}
            styles={styles}
          />
        )}
      </CardAtWidth>
    </DesignSystemProvider>,
  );
}

describe('생명·손해 CompanyCard 3열 레이아웃', () => {
  beforeEach(() => {
    mockedOpenPhoneUrl.mockClear();
  });

  it('CustomerActionIcon 전화 버튼을 렌더하지 않는다', () => {
    const ui = renderLifeCard(360);
    expect(ui.queryAllByTestId('customer-action-tel')).toHaveLength(0);
  });

  it('전화번호 탭 시 openPhoneUrl(tel href)을 호출한다', () => {
    const ui = renderLifeCard(360);
    fireEvent.press(ui.getByLabelText('1588-5656 전화'));
    expect(mockedOpenPhoneUrl).toHaveBeenCalledWith('tel:15885656');
    expect(mockedOpenPhoneUrl).toHaveBeenCalledTimes(1);
  });

  it('복사 탭 시 onCopy만 호출하고 전화는 걸지 않는다', () => {
    const onCopy = jest.fn();
    const ui = renderLifeCard(360, onCopy);
    fireEvent.press(ui.getByLabelText('010-1234-5678 복사'));
    expect(onCopy).toHaveBeenCalledWith('01012345678');
    expect(mockedOpenPhoneUrl).not.toHaveBeenCalled();
  });

  it('방문일 행에는 복사·전화 액션이 없다', () => {
    const ui = renderLifeCard(360);
    expect(ui.getByText('방문일')).toBeTruthy();
    expect(ui.getByText('매주 수요일')).toBeTruthy();
    expect(ui.queryByLabelText(/매주 수요일/)).toBeNull();
    expect(ui.queryAllByLabelText(/매주.*복사/)).toHaveLength(0);
  });

  it('labeled·contact·방문일 행이 동일한 3열 스타일을 쓴다', () => {
    let styles: ReturnType<typeof createInsuranceContactCardStyles>;
    render(
      <DesignSystemProvider>
        <CardAtWidth width={360}>
          {(s) => {
            styles = s;
            return (
              <>
                <LifeInsuranceDirectoryRow
                  variant="labeled"
                  label="고객센터"
                  phone="1588-5656"
                  onCopy={jest.fn()}
                  styles={s}
                />
                <LifeInsuranceDirectoryRow
                  variant="contact"
                  name="홍길동"
                  position="설계매니저"
                  phone="01012345678"
                  onCopy={jest.fn()}
                  styles={s}
                />
                <LifeInsuranceDirectoryRow
                  variant="labeledText"
                  label="방문일"
                  text="매주 수요일"
                  styles={s}
                />
              </>
            );
          }}
        </CardAtWidth>
      </DesignSystemProvider>,
    );
    expect(styles!.directoryLead.width).toBe(80);
    expect(styles!.directoryContentCol.flex).toBe(1);
    expect(styles!.directoryActionsSlot.width).toBeDefined();
  });

  it('전화번호 AppText에 numberOfLines 잘림을 두지 않는다', () => {
    const ui = renderLifeCard(360);
    const phoneNode = ui.getByText('1588-5656');
    expect(phoneNode.props.numberOfLines).toBeUndefined();
  });
});

describe.each(LIFE_CARD_WIDTHS)('생명·손해 CompanyCard 레이아웃 (폭 %ipx)', (width) => {
  it('담당자 이름은 위·직책은 아래에 표시하고 구분점 라벨은 쓰지 않는다', () => {
    const ui = renderLifeCard(width);
    expect(ui.getByText('홍길동')).toBeTruthy();
    expect(ui.getByText('설계매니저')).toBeTruthy();
    expect(ui.queryByText('설계매니저 · 홍길동')).toBeNull();
    expect(ui.queryByText('홍길동 · 설계매니저')).toBeNull();
  });

  it('전화·복사 접근성 라벨과 방문일을 오류 없이 렌더한다', () => {
    const ui = renderLifeCard(width);
    expect(ui.getByLabelText('1588-5656 전화')).toBeTruthy();
    expect(ui.getByLabelText('1588-5656 복사')).toBeTruthy();
    expect(ui.getByLabelText('010-1234-5678 전화')).toBeTruthy();
    expect(ui.getByLabelText('010-1234-5678 복사')).toBeTruthy();
    expect(ui.getByText('방문일')).toBeTruthy();
    expect(ui.getByText('매주 수요일')).toBeTruthy();
  });
});

describe.each([320, 360])('일반보험 GeneralInsuranceCard 구조 유지 (폭 %ipx)', (width) => {
  it('기존 담당자 라벨(직책 · 이름)과 전화번호 행을 유지한다', () => {
    const ui = renderGeneralCard(width);
    expect(ui.getByText('팀장 · 이전담당')).toBeTruthy();
    expect(ui.getByLabelText('1588-9999 복사')).toBeTruthy();
    expect(ui.queryByText('이전담당')).toBeNull();
  });

  it('일반보험 카드는 기존 전화 아이콘 버튼을 유지한다', () => {
    const ui = renderGeneralCard(width);
    expect(ui.getAllByTestId('customer-action-tel').length).toBeGreaterThan(0);
  });
});