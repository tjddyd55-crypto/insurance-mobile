import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Card, useAppTheme } from '../../design-system';
import { formatDayTitle } from '../schedule/scheduleModel';
import { buildEducationCalendar, educationDayTone } from './educationScheduleModel';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
const toneColors = { sunday: 'danger', saturday: 'info', weekday: 'text' } as const;
const line = '#D1D5DB';
const rail = '#64748B';
const titleColor = '#111827';
const instructorColor = '#4B5563';

type Props = {
  weeks: ReturnType<typeof buildEducationCalendar>;
  selectedDate: string;
  onSelect: (date: string) => void;
};

export function EducationScheduleCalendar({ weeks, selectedDate, onSelect }: Props) {
  const theme = useAppTheme();

  return (
    <Card variant="outlined" padding="none" style={[styles.calendar, { borderColor: line, backgroundColor: '#FFFFFF' }]}>
      <View style={styles.week}>
        {weekdays.map((day, weekday) => (
          <AppText key={day} variant="label" align="center" style={styles.weekday} color={toneColors[educationDayTone(weekday)]}>
            {day}
          </AppText>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].ymd} style={[styles.week, styles.weekRow, { borderTopColor: line }]}>
          {week.map((cell) => {
            if (!cell.inMonth) return <View key={cell.ymd} style={[styles.cell, { borderColor: line }]} />;
            const selected = selectedDate === cell.ymd;
            return (
              <Pressable
                key={cell.ymd}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={[formatDayTitle(cell.ymd), cell.holiday, `교육일정 ${cell.schedules.length}건`].filter(Boolean).join(', ')}
                onPress={() => onSelect(cell.ymd)}
                style={({ pressed }) => [
                  styles.cell,
                  { borderColor: line, backgroundColor: '#FFFFFF' },
                  selected && { backgroundColor: theme.colors.surfaceSubtle },
                  pressed && { backgroundColor: theme.colors.surfaceSubtle },
                ]}
              >
                <AppText variant="bodyStrong" color={toneColors[cell.tone]} style={styles.date}>{cell.day}</AppText>
                {cell.holiday ? (
                  <AppText variant="caption" color="danger" style={styles.holiday} numberOfLines={1} ellipsizeMode="tail">
                    {cell.holiday}
                  </AppText>
                ) : null}
                {cell.schedules.map((item, index) => (
                  <View key={item.id} style={[styles.item, index > 0 && styles.itemGap]}>
                    <AppText
                      style={styles.itemTitle}
                      numberOfLines={2}
                      ellipsizeMode="tail"
                      adjustsFontSizeToFit
                      minimumFontScale={0.7}
                    >
                      {item.title}
                    </AppText>
                    {item.instructor ? (
                      <AppText
                        style={styles.itemInstructor}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                      >
                        {item.instructor}
                      </AppText>
                    ) : null}
                  </View>
                ))}
              </Pressable>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  calendar: { overflow: 'hidden', backgroundColor: '#FFFFFF' },
  week: { flexDirection: 'row' },
  weekRow: { alignItems: 'stretch', borderTopWidth: StyleSheet.hairlineWidth },
  weekday: { flex: 1, paddingVertical: 6 },
  cell: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    minHeight: 56,
    paddingHorizontal: 3,
    paddingVertical: 4,
    borderWidth: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#FFFFFF',
  },
  date: { fontSize: 13, fontWeight: '600', marginBottom: 2, textAlign: 'left' },
  holiday: { fontSize: 9, lineHeight: 11, marginBottom: 2, textAlign: 'left' },
  item: {
    alignSelf: 'stretch',
    minWidth: 0,
    overflow: 'hidden',
    borderLeftWidth: 1,
    borderLeftColor: rail,
    paddingLeft: 3,
  },
  itemGap: { marginTop: 4 },
  itemTitle: {
    color: titleColor,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    textAlign: 'left',
    width: '100%',
  },
  itemInstructor: {
    color: instructorColor,
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '400',
    marginTop: 1,
    textAlign: 'left',
    width: '100%',
  },
});
