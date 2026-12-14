import { apiRequest } from '../../api/client';

const base = '/api/education-schedules';

export type EducationEmphasis = 'normal' | 'highlight' | 'important';
export type ScheduleInput = { date: string; title: string; instructor: string; emphasis?: EducationEmphasis };
export function educationEmphasisPresentation(value?: EducationEmphasis) {
  if (value === 'important') return { label: '중요 ★', backgroundColor: '#E4FAE8', borderLeftColor: '#16A34A', textColor: '#166534' };
  if (value === 'highlight') return { label: '강조', backgroundColor: '#FFF9DB', borderLeftColor: '#EAB308', textColor: '#854D0E' };
  return null;
}
export type EducationSchedule = ScheduleInput & {
  id: string;
  publicScope: 'GROUP_COMMON' | 'GA_COMMON' | 'BRANCH';
  scopeId: number;
  canEdit: boolean;
  canDelete: boolean;
};
type EducationScope = { key: string; type: EducationSchedule['publicScope']; id: number; label: string };
export type Holiday = { date: string; name: string };
export type EducationMonth = {
  month: string;
  schedules: EducationSchedule[];
  holidays: Holiday[];
  canCreate: boolean;
  canSelectScope: boolean;
  readScopes: EducationScope[];
  writeScopes: EducationScope[];
  selectedScope: string | null;
};

// The server applies the single membership scope for the roles supported in Native.
export function loadEducationMonth(token: string, month: string) {
  return apiRequest<EducationMonth>(`${base}?month=${encodeURIComponent(month)}`, { token });
}
