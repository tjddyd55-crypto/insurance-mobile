import { seoulYmd, shiftMonth } from '../../schedule/scheduleModel';
import type { EducationSchedule } from '../educationScheduleApi';
import { buildEducationCalendar, educationDayTone } from '../educationScheduleModel';

const schedule = (id: string, date: string): EducationSchedule => ({
  id, date, title: `교육 ${id}`, instructor: '강사',
  publicScope: 'BRANCH', scopeId: 1, canEdit: true, canDelete: true,
});

describe('education calendar', () => {
  test('uses Monday–Friday weeks and keeps weekday holidays with the supplied schedules', () => {
    const first = schedule('a', '2026-12-25');
    const second = schedule('b', '2026-12-25');
    const weeks = buildEducationCalendar({
      month: '2026-12',
      schedules: [first, second],
      holidays: [{ date: '2026-12-25', name: '성탄절' }],
    });
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 5)).toBe(true);
    expect(weeks[0][0]).toMatchObject({ ymd: '2026-11-30', inMonth: false, tone: 'weekday' });
    expect(weeks[0][1]).toMatchObject({ ymd: '2026-12-01', inMonth: true, tone: 'weekday' });
    expect(weeks[3][4]).toMatchObject({ ymd: '2026-12-25', holiday: '성탄절', tone: 'sunday', schedules: [first, second] });
    expect(weeks.flat().some((cell) => cell.ymd === '2026-11-29' || cell.ymd === '2026-12-05' || cell.ymd === '2026-12-26')).toBe(false);
  });

  test('omits Saturday and Sunday columns, including weekend holidays such as 광복절', () => {
    const weeks = buildEducationCalendar({
      month: '2026-08', schedules: [], holidays: [{ date: '2026-08-15', name: '광복절' }],
    });
    expect(weeks).toHaveLength(5);
    expect(weeks.every((week) => week.length === 5)).toBe(true);
    expect(weeks[0][0]).toMatchObject({ ymd: '2026-08-03', inMonth: true });
    expect(weeks.flat().some((cell) => cell.ymd === '2026-08-15')).toBe(false);
    expect(educationDayTone(6, '광복절')).toBe('sunday');
    expect(educationDayTone(6)).toBe('saturday');
  });

  test('uses Seoul today and moves across a year on the first day of the target month', () => {
    expect(seoulYmd(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-01');
    expect(shiftMonth('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftMonth('2027-01-31', -1)).toBe('2026-12-01');
  });
});
