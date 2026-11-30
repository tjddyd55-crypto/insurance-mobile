import { monthGrid } from '../schedule/scheduleModel';
import type { EducationMonth, EducationSchedule } from './educationScheduleApi';

/** `weekday` is JS getDay(): 0 Sunday … 6 Saturday. Holidays use the Sunday (danger) tone. */
export function educationDayTone(weekday: number, holiday?: string): 'sunday' | 'saturday' | 'weekday' {
  if (holiday || weekday === 0) return 'sunday';
  if (weekday === 6) return 'saturday';
  return 'weekday';
}

function weekdayOf(ymd: string): number {
  return new Date(`${ymd}T00:00:00Z`).getUTCDay();
}

export function buildEducationCalendar({ month, schedules, holidays }: Pick<EducationMonth, 'month' | 'schedules' | 'holidays'>) {
  const rowsByDate = new Map<string, EducationSchedule[]>();
  for (const row of schedules) {
    const rows = rowsByDate.get(row.date);
    if (rows) rows.push(row);
    else rowsByDate.set(row.date, [row]);
  }
  const holidaysByDate = new Map(holidays.map(({ date, name }) => [date, name]));
  return monthGrid(`${month}-01`)
    .map((week) => week.slice(1, 6).map((cell) => {
      const holiday = holidaysByDate.get(cell.ymd);
      return {
        ...cell,
        holiday,
        tone: educationDayTone(weekdayOf(cell.ymd), holiday),
        schedules: rowsByDate.get(cell.ymd) ?? [],
      };
    }))
    .filter((week) => week.some((cell) => cell.inMonth));
}
