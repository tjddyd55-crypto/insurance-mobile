import React from 'react';
import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

const mockClaimsScreen = jest.fn((_props: { mode?: string; initialCustomerId?: number }) => (
  <Text>CLAIMS_SCREEN</Text>
));

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ customerId: '42' }),
}));

jest.mock('../../claims/ClaimsScreen', () => ({
  ClaimsScreen: (props: { mode?: string; initialCustomerId?: number }) => mockClaimsScreen(props),
}));

import CustomerClaimHistoryRoute from '../../../../app/(app)/customers/[customerId]/claim-history';

describe('customers/[customerId]/claim-history route', () => {
  it('고객 청구 케이스 내역을 history 모드로 연다', () => {
    render(<CustomerClaimHistoryRoute />);
    expect(mockClaimsScreen).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'history',
        initialCustomerId: 42,
      }),
    );
  });
});