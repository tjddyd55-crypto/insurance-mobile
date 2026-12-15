import { fireEvent, render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DesignSystemProvider } from '../../../design-system';
import { WorkDashboardHomeEntry } from '../components/WorkDashboardHomeEntry';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

describe('WorkDashboardHomeEntry', () => {
  it('renders entry card and handles press', () => {
    const onPress = jest.fn();
    const ui = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <DesignSystemProvider>
          <WorkDashboardHomeEntry onPress={onPress} />
        </DesignSystemProvider>
      </SafeAreaProvider>,
    );
    expect(ui.getByText('업무 대시보드')).toBeTruthy();
    fireEvent.press(ui.getByRole('button', { name: '업무 대시보드 열기' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});