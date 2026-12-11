import { isCalendarDate, validSchedule, type ScheduleFields } from '../SmsScheduleFields';

const schedule: ScheduleFields = {
  scheduleType: 'once', sendDate: '2028-02-29', sendTime: '09:30',
  weekdays: [], monthDay: '31', intervalN: '2',
};

test('accepts a leap day and rejects invalid dates and times', () => {
  expect(validSchedule(schedule)).toBe(true);
  expect(isCalendarDate('2027-02-29')).toBe(false);
  expect(validSchedule({ ...schedule, sendTime: '24:00' })).toBe(false);
});

test('requires weekday and interval fields only for the schedules that use them', () => {
  expect(validSchedule({ ...schedule, scheduleType: 'weekly' })).toBe(false);
  expect(validSchedule({ ...schedule, scheduleType: 'biweekly', weekdays: [1, 5] })).toBe(true);
  expect(validSchedule({ ...schedule, scheduleType: 'every_n_weeks', weekdays: [1], intervalN: '0' })).toBe(false);
  expect(validSchedule({ ...schedule, scheduleType: 'every_n_days' })).toBe(true);
  expect(validSchedule({ ...schedule, scheduleType: 'monthly' })).toBe(true);
  expect(validSchedule({ ...schedule, scheduleType: 'monthly', monthDay: '32' })).toBe(false);
});
