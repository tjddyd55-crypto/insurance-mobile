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
  const flattenStyle = (style: unknown) => (Array.isArray(style) ? style.flat(5) : [style]).filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
  const titleStyle = flattenStyle(title.props.style).find((item) => item.fontWeight === '700');
  const instructorStyle = flattenStyle(instructor.props.style).find((item) => item.fontWeight === '500');
  expect(titleStyle).toMatchObject({ fontSize: 12, fontWeight: '700', color: '#111827' });
  expect(instructorStyle).toMatchObject({ fontSize: 11.5, fontWeight: '500', color: '#4B5563' });
  const titleSize = Number(titleStyle?.fontSize);
  const instructorSize = Number(instructorStyle?.fontSize);
  expect(instructorSize).toBeLessThan(titleSize);
  expect(titleSize - instructorSize).toBeGreaterThanOrEqual(0.5);
  expect(titleSize - instructorSize).toBeLessThanOrEqual(1);
  expect(ui.getByText('월')).toBeTruthy();
  expect(ui.getByText('금')).toBeTruthy();
  expect(ui.queryByText('토')).toBeNull();
  expect(ui.queryByText('일')).toBeNull();
});


test('highlight and important events show text labels without changing ordinary events', () => {
  const event = { date: '2026-12-03', instructor: '', publicScope: 'BRANCH' as const, scopeId: 1, canEdit: false, canDelete: false };
  const weeks = buildEducationCalendar({
    month: '2026-12', holidays: [],
    schedules: [
      { ...event, id: 'one', title: '핵심 교육', emphasis: 'important' },
      { ...event, id: 'two', title: '주요 교육', emphasis: 'highlight' },
      { ...event, id: 'three', title: '일반 일정' },
    ],
  });
  const ui = render(
    <SafeAreaProvider initialMetrics={metrics}>
      <DesignSystemProvider>
        <EducationScheduleCalendar weeks={weeks} selectedDate="2026-12-03" onSelect={() => undefined} />
      </DesignSystemProvider>
    </SafeAreaProvider>,
  );
  expect(ui.getByText('중요 ★')).toBeTruthy();
  expect(ui.getByText('강조')).toBeTruthy();
  expect(ui.getByText('일반 일정')).toBeTruthy();
});
