export const SECTION_LOAD_ERROR_LABEL = '불러오지 못했어요';

export function formatCount(value: number | null | undefined, unit: string): string {
  if (value == null || !Number.isFinite(value)) {
    return '-';
  }
  const formatted = `${value.toLocaleString('ko-KR')}${unit ? ` ${unit}` : ''}`;
  return formatted;
}

export function readSectionData<T>(
  sections: Record<string, { status: string; data?: unknown }> | undefined,
  key: string,
): T | null {
  const row = sections?.[key];
  if (!row || row.status !== 'ok' || row.data == null) {
    return null;
  }
  return row.data as T;
}

export function scheduleItemTimeLabel(startAt: string, allDay: boolean): string {
  if (allDay) {
    return '종일';
  }
  const text = String(startAt ?? '');
  if (text.length >= 16) {
    return text.slice(11, 16);
  }
  return text.slice(0, 5) || '—';
}

export function todoStatusBadge(
  status: string,
  todayYmd: string,
  dueDate?: string | null,
): { label: string; tone: 'done' | 'warn' | 'muted' } {
  if (status === 'completed') {
    return { label: '완료', tone: 'done' };
  }
  if (dueDate && dueDate < todayYmd) {
    return { label: '지연됨', tone: 'warn' };
  }
  return { label: '미완료', tone: 'muted' };
}

export function joinBulletLabelParts(...parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => String(part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(' · ');
}