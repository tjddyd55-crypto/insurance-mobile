import { render } from '@testing-library/react-native';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DesignSystemProvider, useAppTheme } from '../../../design-system';
import {
  CompanyCard,
  GeneralInsuranceCard,
  createInsuranceContactCardStyles,
} from '../InsuranceContactsScreen';
import { normalizeCompanyDirectoryEntry } from '../insuranceContactsModel';
import type { CompanyDirectoryEntry } from '../types';

jest.mock('../../customers/CustomerActionIcon', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    CustomerActionIcon: ({ accessibilityLabel, onPress }: { accessibilityLabel: string; onPress?: () => void }) => (
      <Pressable accessibilityLabel={accessibilityLabel} onPress={onPress} />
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

function renderLifeCard(width: number) {
  return render(
    <DesignSystemProvider>
      <CardAtWidth width={width}>
        {(styles) => (
          <CompanyCard entry={lifeEntry} logo={null} onCopy={jest.fn()} styles={styles} />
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

describe.each([320, 360])('생명·손해 CompanyCard 레이아웃 (폭 %ipx)', (width) => {
  it('담당자 이름은 위·직책은 아래에 표시하고 구분점 라벨은 쓰지 않는다', () => {
    const ui = renderLifeCard(width);
    expect(ui.getByText('홍길동')).toBeTruthy();
    expect(ui.getByText('설계매니저')).toBeTruthy();
    expect(ui.queryByText('설계매니저 · 홍길동')).toBeNull();
    expect(ui.queryByText('홍길동 · 설계매니저')).toBeNull();
  });

  it('전화번호와 액션 라벨이 고객센터·담당자 행에 모두 있다', () => {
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
});