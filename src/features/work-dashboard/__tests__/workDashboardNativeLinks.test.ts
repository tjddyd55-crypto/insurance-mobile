import {
  gaNoticesListNativePath,
  normalizeWorkDashboardPath,
  reminderWithin30NativePath,
  workDashboardNativeLinks,
} from '../config/workDashboardNativeLinks';

describe('workDashboardNativeLinks', () => {
  it('maps status cards to native list routes', () => {
    expect(workDashboardNativeLinks.todosToday).toBe('/todos');
    expect(workDashboardNativeLinks.claimRequestsNew).toBe('/claim-requests');
    expect(workDashboardNativeLinks.unreadNewsletters).toBe('/notifications');
    expect(workDashboardNativeLinks.insuranceClaimDrafts).toBe('/claim-requests/history');
    expect(normalizeWorkDashboardPath(workDashboardNativeLinks.quickClaimNew)).toBe('/claim-requests/new');
  });

  it('builds schedule deep link with date param', () => {
    const target = workDashboardNativeLinks.scheduleToday('2026-12-15');
    expect(normalizeWorkDashboardPath(target)).toBe('/schedule');
    expect(target).toEqual({ pathname: '/schedule', params: { date: '2026-12-15' } });
  });

  it('reminder deep links include the 30-day window', () => {
    const href = reminderWithin30NativePath('car_expiry', '2026-12-15');
    expect(href).toContain('/notifications');
    expect(href).toContain('from=2026-12-15');
    expect(href).toContain('to=2027-01-14');
  });

  it('ga notice list href is not exposed on native admin routes', () => {
    expect(gaNoticesListNativePath('USER')).toBeNull();
    expect(gaNoticesListNativePath('GA_ADMIN')).toBeNull();
  });
});