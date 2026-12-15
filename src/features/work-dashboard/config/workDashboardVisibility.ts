import type { AuthUser } from '../../../api/authApi';
import {
  buildFeatureAccessContext,
  evaluateRouteFeatureAccess,
} from '../../entitlements/featureEntitlementGuard';
import type { CheckoutSummary } from '../../billing/types';
import {
  normalizeWorkDashboardPath,
  type WorkDashboardNativePath,
} from './workDashboardNativeLinks';

export type WorkDashboardCardKey =
  | 'todosToday'
  | 'scheduleToday'
  | 'claimRequestsNew'
  | 'unreadNewsletters'
  | 'customerStats'
  | 'quickActions'
  | 'schedulePanels'
  | 'claimPanels'
  | 'customerAlerts'
  | 'insurerNews'
  | 'gaNotices'
  | 'customerAppSms'
  | 'consultations';

export function defaultSectionFlagsForRole(role: string | undefined): Record<string, boolean> {
  const r = String(role ?? '').trim();
  if (r === 'USER') {
    return {
      statusCards: true,
      quickActions: true,
      customerStats: true,
      schedulePanels: true,
      claimPanels: true,
      customerAlerts: true,
      insurerNews: true,
      gaNotices: true,
      customerAppSms: true,
      consultations: true,
    };
  }
  if (r === 'GA_STAFF') {
    return {
      statusCards: false,
      quickActions: false,
      customerStats: false,
      schedulePanels: true,
      claimPanels: false,
      customerAlerts: false,
      insurerNews: true,
      gaNotices: true,
      customerAppSms: false,
      consultations: false,
    };
  }
  if (r === 'GA_ADMIN' || r === 'SUPER_ADMIN') {
    return {
      statusCards: false,
      quickActions: false,
      customerStats: false,
      schedulePanels: false,
      claimPanels: false,
      customerAlerts: false,
      insurerNews: true,
      gaNotices: true,
      customerAppSms: false,
      consultations: false,
    };
  }
  return {};
}

export function roleHasWorkDashboard(user: AuthUser | null | undefined): boolean {
  const flags = defaultSectionFlagsForRole(user?.role);
  return Object.values(flags).some(Boolean);
}

/** 일반 FC(USER)만 로그인 후 홈 상단에 업무 대시보드를 기본 노출한다. */
export function shouldEmbedWorkDashboardOnHome(user: AuthUser | null | undefined): boolean {
  return String(user?.role ?? '').trim() === 'USER';
}

export function canNavigateWorkDashboardTarget(
  target: WorkDashboardNativePath,
  user: AuthUser | null | undefined,
  billingSummary?: CheckoutSummary | null,
): boolean {
  const pathname = normalizeWorkDashboardPath(target);
  const ctx = buildFeatureAccessContext(user, billingSummary);
  const { verdict } = evaluateRouteFeatureAccess(pathname, ctx);
  if (!verdict) {
    return true;
  }
  return verdict.allowed;
}

export function isWorkDashboardCardNavigable(
  key: WorkDashboardCardKey,
  target: WorkDashboardNativePath,
  user: AuthUser | null | undefined,
  billingSummary?: CheckoutSummary | null,
): boolean {
  const role = user?.role ?? undefined;
  if (!defaultSectionFlagsForRole(role)[mapCardToSectionFlag(key)]) {
    return false;
  }
  return canNavigateWorkDashboardTarget(target, user, billingSummary);
}

function mapCardToSectionFlag(key: WorkDashboardCardKey): string {
  switch (key) {
    case 'todosToday':
    case 'scheduleToday':
    case 'claimRequestsNew':
    case 'unreadNewsletters':
      return 'statusCards';
    case 'customerStats':
      return 'customerStats';
    case 'quickActions':
      return 'quickActions';
    case 'schedulePanels':
      return 'schedulePanels';
    case 'claimPanels':
      return 'claimPanels';
    case 'customerAlerts':
      return 'customerAlerts';
    case 'insurerNews':
      return 'insurerNews';
    case 'gaNotices':
      return 'gaNotices';
    case 'customerAppSms':
      return 'customerAppSms';
    case 'consultations':
      return 'consultations';
    default:
      return '';
  }
}