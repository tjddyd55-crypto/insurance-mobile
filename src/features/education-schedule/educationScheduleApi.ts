import { apiRequest } from '../../api/client';

const base = '/api/education-schedules';

export type ScheduleInput = { date: string; title: string; instructor: string };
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
