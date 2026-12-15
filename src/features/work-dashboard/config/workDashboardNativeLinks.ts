/** 카드·패널 탭 시 이동하는 네이티브 라우트 (expo-router). */

import { addDaysYmd } from '../../schedule/scheduleModel';

export type WorkDashboardNativePath =
  | string
  | { pathname: string; params?: Record<string, string> };

export const workDashboardNativeLinks = {
  todosToday: '/todos',
  todosTodayAll: '/todos',
  scheduleToday: (todayYmd: string) =>
    ({ pathname: '/schedule', params: { date: todayYmd } }) satisfies WorkDashboardNativePath,
  scheduleTodayAll: (todayYmd: string) =>
    ({ pathname: '/schedule', params: { date: todayYmd } }) satisfies WorkDashboardNativePath,
  claimRequestsNew: '/claim-requests',
  unreadNewsletters: '/notifications',
  customersAll: '/customers',
  customersContracted: '/customers',
  customersUncontracted: '/customers',
  customersAppLinked: '/customers',
  quickCustomerRegister: '/customers/new',
  quickClaimNew: '/claim-requests/new',
  quickSms: '/sms/settings',
  quickScheduleNew: (todayYmd: string) =>
    ({ pathname: '/schedule', params: { date: todayYmd, create: '1' } }) satisfies WorkDashboardNativePath,
  insuranceClaimNewIntake: '/claim-requests',
  insuranceClaimProcessing: '/claim-requests',
  insuranceClaimDrafts: '/claim-requests/history',
  birthdayToday: '/customers',
  insurerNewsAll: '/portal/newsletters',
  unreadCustomerMessages: '/claim-requests/news',
  scheduledSms: '/sms/settings',
  smsBalance: '/sms/settings',
  recentConsultations: '/customers',
  consultationDetail: (customerId: number) => `/customers/${customerId}/consultations`,
} as const;

export function reminderListNativePath(type: string, fromYmd: string, toYmd: string): string {
  return `/notifications?type=${encodeURIComponent(type)}&from=${encodeURIComponent(fromYmd)}&to=${encodeURIComponent(toYmd)}`;
}

export function reminderWithin30NativePath(type: string, todayYmd: string): string {
  const toYmd = addDaysYmd(todayYmd, 30);
  return reminderListNativePath(type, todayYmd, toYmd);
}

/** 네이티브에는 공지 관리 화면이 없어 USER·GA_STAFF 는 링크 없음. */
export function gaNoticesListNativePath(role: string | undefined): string | null {
  const r = String(role ?? '').trim();
  if (r === 'GA_ADMIN' || r === 'SUPER_ADMIN') {
    return null;
  }
  return null;
}

/** 메뉴 정책·테스트용: 링크 키 → 경로 문자열 정규화 */
export function normalizeWorkDashboardPath(target: WorkDashboardNativePath): string {
  if (typeof target === 'string') {
    return target.split('?')[0] ?? target;
  }
  return target.pathname;
}