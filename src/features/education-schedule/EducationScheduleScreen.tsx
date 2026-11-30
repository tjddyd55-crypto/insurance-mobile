import { useMemo, useRef, useState } from 'react';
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
import { loadEducationMonth } from './educationScheduleApi';
import { buildEducationCalendar } from './educationScheduleModel';
import { shareEducationSchedulePdf } from './educationSchedulePrint';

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

  const [printing, setPrinting] = useState(false);
  const [actionError, setActionError] = useState('');
  const exporting = useRef(false);

  function selectDate(date: string) {
    setActionError('');
    setSelectedDate(date);
  }

  async function printMonth() {
    if (!data || exporting.current) return;
    exporting.current = true;
    setPrinting(true);
    setActionError('');
    try {
      await shareEducationSchedulePdf(data);
    } catch (error) {
      setActionError(describeApiError(error, '교육일정 PDF를 출력하지 못했습니다.'));
    } finally {
      setPrinting(false);
      exporting.current = false;
    }
  }

  return (
    <Screen scroll>
      <Stack gap="md">
        <Inline justify="space-between" gap="xs" wrap>
          <Inline gap="xs">
            <Button label="‹" variant="ghost" size="sm" accessibilityLabel="이전 달" onPress={() => selectDate(shiftMonth(selectedDate, -1))} />
            <AppText variant="sectionTitle">{formatMonthTitle(selectedDate)}</AppText>
            <Button label="›" variant="ghost" size="sm" accessibilityLabel="다음 달" onPress={() => selectDate(shiftMonth(selectedDate, 1))} />
          </Inline>
          <Button label="이번 달" size="sm" onPress={() => selectDate(seoulYmd())} />
        </Inline>
        <Inline gap="xs" wrap>
          <Button label="출력" size="sm" disabled={!data} loading={printing} onPress={() => void printMonth()} />
        </Inline>
        {actionError ? <AppText color="danger" accessibilityLiveRegion="polite">{actionError}</AppText> : null}
        <EducationScheduleCalendar weeks={weeks} selectedDate={selectedDate} onSelect={selectDate} />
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
            {selectedDay?.holiday ? <AppText color="danger">{selectedDay.holiday}</AppText> : null}
            {selectedDay?.schedules.length ? selectedDay.schedules.map((row) => (
              <View key={row.id} style={{ borderLeftWidth: 3, borderLeftColor: '#64748B', paddingLeft: 8, backgroundColor: '#FFFFFF' }}>
                <Stack gap="xs">
                  <AppText style={{ color: '#111827', fontWeight: '700', fontSize: 15 }}>{row.title}</AppText>
                  {row.instructor ? (
                    <AppText style={{ color: '#4B5563', fontWeight: '400', fontSize: 13, marginTop: 2 }}>
                      {row.instructor}
                    </AppText>
                  ) : null}
                </Stack>
              </View>
            )) : <AppText color="textSecondary">등록된 교육일정이 없습니다.</AppText>}
          </Stack>
        )}
      </Stack>
    </Screen>
  );
}
