import { AppText, Button, Inline, SelectField, Stack, TextField } from '../../design-system';

export const regularSchedules = [
  { value: 'once', label: '단건' }, { value: 'daily', label: '매일' },
  { value: 'weekly', label: '매주' }, { value: 'monthly', label: '매월' },
];
export const aiSchedules = [
  ...regularSchedules.filter((row) => row.value !== 'once'),
  { value: 'biweekly', label: '격주' }, { value: 'every_n_days', label: 'N일마다' },
  { value: 'every_n_weeks', label: 'N주마다' },
];
export const weeklySchedule = (mode: string) => ['weekly', 'biweekly', 'every_n_weeks'].includes(mode);

export function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export type ScheduleFields = {
  scheduleType: string;
  sendTime: string;
  weekdays: number[];
  monthDay: string;
  intervalN: string;
  sendDate: string;
};

export function validSchedule(value: ScheduleFields) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.sendTime)
    && (value.scheduleType !== 'once' || isCalendarDate(value.sendDate))
    && (!weeklySchedule(value.scheduleType) || value.weekdays.length > 0)
    && (value.scheduleType !== 'monthly' || /^(?:[1-9]|[12]\d|3[01])$/.test(value.monthDay))
    && (!value.scheduleType.startsWith('every_n_') || /^[1-9]\d*$/.test(value.intervalN) && Number.isSafeInteger(Number(value.intervalN)));
}

export function SmsScheduleFields({ value, onChange, ai, disabled }: {
  value: ScheduleFields; onChange: (patch: Partial<ScheduleFields>) => void; ai?: boolean; disabled?: boolean;
}) {
  return (
    <Stack gap="sm">
      <SelectField label="발송 주기" value={value.scheduleType} disabled={disabled}
        options={ai ? aiSchedules : regularSchedules} onChange={(scheduleType) => onChange({ scheduleType })} />
      {value.scheduleType === 'once' ? <TextField label="발송 날짜 (YYYY-MM-DD)" value={value.sendDate}
        editable={!disabled} onChangeText={(sendDate) => onChange({ sendDate })} /> : null}
      {weeklySchedule(value.scheduleType) ? (
        <>
          <AppText variant="label">발송 요일</AppText>
          <Inline wrap gap="xs">{['월', '화', '수', '목', '금', '토', '일'].map((day, index) => {
            const weekday = index + 1;
            const selected = value.weekdays.includes(weekday);
            return <Button key={day} size="sm" label={day} disabled={disabled} accessibilityState={{ selected }}
              variant={selected ? 'selected' : 'secondary'} onPress={() => onChange({ weekdays: selected
                ? value.weekdays.filter((item) => item !== weekday) : [...value.weekdays, weekday].sort((a, b) => a - b) })} />;
          })}</Inline>
        </>
      ) : null}
      {value.scheduleType === 'monthly' ? <TextField label="매월 발송일 (1–31)" value={value.monthDay}
        editable={!disabled} keyboardType="number-pad" onChangeText={(monthDay) => onChange({ monthDay })} /> : null}
      {value.scheduleType.startsWith('every_n_') ? <TextField label="반복 간격" value={value.intervalN}
        editable={!disabled} keyboardType="number-pad" onChangeText={(intervalN) => onChange({ intervalN })} /> : null}
      <TextField label="발송 시간 (한국 시간, HH:MM)" value={value.sendTime} editable={!disabled}
        onChangeText={(sendTime) => onChange({ sendTime })} />
    </Stack>
  );
}
