import { monthGrid } from '../schedule/scheduleModel';
import type { EducationMonth, EducationSchedule } from './educationScheduleApi';

export function educationDayTone(weekday: number, holiday?: string): 'sunday' | 'saturday' | 'weekday' {
  if (holiday || weekday === 0) return 'sunday';
  if (weekday === 6) return 'saturday';
  return 'weekday';
}

export function buildEducationCalendar({ month, schedules, holidays }: Pick<EducationMonth, 'month' | 'schedules' | 'holidays'>) {
  const rowsByDate = new Map<string, EducationSchedule[]>();
  for (const row of schedules) {
    const rows = rowsByDate.get(row.date);
    if (rows) rows.push(row);
    else rowsByDate.set(row.date, [row]);
  }
  const holidaysByDate = new Map(holidays.map(({ date, name }) => [date, name]));
  return monthGrid(`${month}-01`).map((week) => week.map((cell, weekday) => {
    const holiday = holidaysByDate.get(cell.ymd);
    return {
      ...cell,
      holiday,
      tone: educationDayTone(weekday, holiday),
      schedules: rowsByDate.get(cell.ymd) ?? [],
    };
  }));
}
