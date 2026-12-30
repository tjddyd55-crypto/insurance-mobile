import type { ReactElement } from 'react';
import { render } from '@testing-library/react-native';

import { DesignSystemProvider } from '../../../design-system';
import { AccountVaultCompanyHeading } from '../AccountVaultCompanyHeading';

function wrap(ui: ReactElement) {
  return render(<DesignSystemProvider>{ui}</DesignSystemProvider>);
}

describe('AccountVaultCompanyHeading', () => {
  test('renders company name alone without a logo URL', () => {
    const view = wrap(<AccountVaultCompanyHeading name="교보생명" logoUrl={null} />);
    expect(view.getByText('교보생명')).toBeTruthy();
    expect(view.queryByLabelText('교보생명 로고')).toBeNull();
  });

  test('renders logo accessibility label when a logo URL is provided', () => {
    const view = wrap(
      <AccountVaultCompanyHeading
        name="교보생명"
        logoUrl="https://api.example/assets/insurers/kyobo_life.png"
      />,
    );
    expect(view.getByText('교보생명')).toBeTruthy();
    expect(view.getByLabelText('교보생명 로고')).toBeTruthy();
  });
});