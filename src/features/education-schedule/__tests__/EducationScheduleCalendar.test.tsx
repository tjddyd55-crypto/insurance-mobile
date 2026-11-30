import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DesignSystemProvider } from '../../../design-system';
import { EducationScheduleCalendar } from '../EducationScheduleCalendar';
import { buildEducationCalendar } from '../educationScheduleModel';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

test('month-grid is Monday–Friday and wraps title and instructor onto at most two lines', () => {
  const weeks = buildEducationCalendar({
    month: '2026-12',
    schedules: [{
      id: 'one',
      date: '2026-12-03',
      title: '이노센터',
      instructor: '김대린실장',
      publicScope: 'BRANCH',
      scopeId: 1,
      canEdit: false,
      canDelete: false,
    }],
    holidays: [{ date: '2026-12-25', name: '성탄절' }],
  });
  const ui = render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemProvider>
        <EducationScheduleCalendar weeks={weeks} selectedDate="2026-12-03" onSelect={() => undefined} />
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );

  const title = ui.getByText('이노센터');
  const instructor = ui.getByText('김대린실장');
  expect(title.props.numberOfLines).toBe(2);
  expect(title.props.ellipsizeMode).toBe('tail');
  expect(title.props.adjustsFontSizeToFit).toBe(true);
  expect(instructor.props.numberOfLines).toBe(2);
  expect(instructor.props.ellipsizeMode).toBe('tail');
  expect(instructor.props.adjustsFontSizeToFit).toBe(true);
  expect(ui.getByText('성탄절').props.numberOfLines).toBe(1);
  expect(title.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ fontSize: 12, fontWeight: '700' })]));
  expect(instructor.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ fontSize: 12, fontWeight: '600', color: '#1F2937' })]));
  const titleSize = title.props.style.find((s: { fontSize?: number }) => s?.fontSize)?.fontSize ?? 0;
  const instructorSize = instructor.props.style.find((s: { fontSize?: number }) => s?.fontSize)?.fontSize ?? 0;
  expect(instructorSize).toBeLessThanOrEqual(titleSize);
  expect(ui.getByText('월')).toBeTruthy();
  expect(ui.getByText('금')).toBeTruthy();
  expect(ui.queryByText('토')).toBeNull();
  expect(ui.queryByText('일')).toBeNull();
});
