import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { describeApiError } from '../../api/apiErrorCopy';
import type { AuthUser } from '../../api/authApi';
import { useAuth } from '../../auth/AuthProvider';
import { AppHeader } from '../../components/AppHeader';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { AppText, Button, Inline, Screen, Stack } from '../../design-system';
import { canAccessNativeEducationSchedule } from '../../navigation/nativeMenuPolicy';
import { formatDayTitle, formatMonthTitle, seoulYmd, shiftMonth } from '../schedule/scheduleModel';
import { EducationScheduleCalendar } from './EducationScheduleCalendar';
import { educationEmphasisPresentation, loadEducationMonth } from './educationScheduleApi';
import { buildEducationCalendar } from './educationScheduleModel';

export function EducationScheduleScreen() {
  const { token, user } = useAuth();
  return (
    <>
      <AppHeader title="교육일정" showMenu />
      {token && user && canAccessNativeEducationSchedule(user) ? (
        <EducationScheduleContent
          key={`${user.id}:${user.gaId}:${user.role}`}
          userId={user.id}
          gaId={user.gaId}
          role={user.role}
          token={token}
        />
      ) : (
        <Screen>
          <ErrorState title="교육일정 접근 제한" message="GA 소속 계정에서 교육일정을 이용할 수 있습니다." />
        </Screen>
      )}
    </>
  );
}

type Session = Pick<AuthUser, 'gaId' | 'role'> & { token: string; userId: string };

function EducationScheduleContent({ token, userId, gaId, role }: Session) {
  const [selectedDate, setSelectedDate] = useState(seoulYmd);
  const month = selectedDate.slice(0, 7);
  const query = useQuery({
    queryKey: ['education-schedule', userId, gaId, role, month],
    queryFn: () => loadEducationMonth(token, month),
    retry: false,
  });
  const data = query.isError ? undefined : query.data;
  const weeks = useMemo(() => buildEducationCalendar(data ?? { month, schedules: [], holidays: [] }), [data, month]);
  const selectedDay = weeks.flat().find((day) => day.ymd === selectedDate);
  const selectedHoliday = selectedDay?.holiday ?? data?.holidays.find((item) => item.date === selectedDate)?.name;
  const selectedSchedules = selectedDay?.schedules ?? data?.schedules.filter((row) => row.date === selectedDate) ?? [];

  return (
    <Screen scroll>
      <Stack gap="md">
        <Inline justify="space-between" gap="xs" wrap>
          <Inline gap="xs">
            <Button label="‹" variant="ghost" size="sm" accessibilityLabel="이전 달" onPress={() => setSelectedDate(shiftMonth(selectedDate, -1))} />
            <AppText variant="sectionTitle">{formatMonthTitle(selectedDate)}</AppText>
            <Button label="›" variant="ghost" size="sm" accessibilityLabel="다음 달" onPress={() => setSelectedDate(shiftMonth(selectedDate, 1))} />
          </Inline>
          <Button label="이번 달" size="sm" onPress={() => setSelectedDate(seoulYmd())} />
        </Inline>
        <EducationScheduleCalendar weeks={weeks} selectedDate={selectedDate} onSelect={setSelectedDate} />
        {query.isError ? (
          <ErrorState
            compact
            title="교육일정을 불러오지 못했습니다"
            message={describeApiError(query.error, '잠시 후 다시 시도해 주세요.')}
            onRetry={() => void query.refetch()}
          />
        ) : !data ? (
          <LoadingState message="교육일정을 불러오는 중…" />
        ) : (
          <Stack gap="sm">
            <AppText variant="sectionTitle">{formatDayTitle(selectedDate)}</AppText>
            {selectedHoliday ? <AppText color="danger">{selectedHoliday}</AppText> : null}
            {selectedSchedules.length ? selectedSchedules.map((row) => {
              const emphasis = educationEmphasisPresentation(row.emphasis);
              return (
              <View key={row.id} style={{ borderLeftWidth: 3, borderLeftColor: emphasis?.borderLeftColor ?? '#64748B', paddingLeft: 8, backgroundColor: emphasis?.backgroundColor ?? '#FFFFFF' }}>
                <Stack gap="xs">
                  {emphasis && <AppText style={{ color: emphasis.textColor, fontWeight: '700', fontSize: 12 }}>{emphasis.label}</AppText>}
                  <AppText style={{ color: '#111827', fontWeight: '700', fontSize: 15 }}>{row.title}</AppText>
                  {row.instructor ? (
                    <AppText style={{ color: '#4B5563', fontWeight: '400', fontSize: 13, marginTop: 2 }}>
                      {row.instructor}
                    </AppText>
                  ) : null}
                </Stack>
              </View>
              );
            }) : <AppText color="textSecondary">등록된 교육일정이 없습니다.</AppText>}
          </Stack>
        )}
      </Stack>
    </Screen>
  );
}
