import {
  defaultSectionFlagsForRole,
  isWorkDashboardCardNavigable,
  roleHasWorkDashboard,
} from '../config/workDashboardVisibility';
import { workDashboardNativeLinks } from '../config/workDashboardNativeLinks';

describe('workDashboardVisibility', () => {
  it('USER sees all sections', () => {
    expect(defaultSectionFlagsForRole('USER').statusCards).toBe(true);
    expect(defaultSectionFlagsForRole('USER').customerStats).toBe(true);
    expect(roleHasWorkDashboard({ role: 'USER' } as never)).toBe(true);
  });

  it('GA_ADMIN hides FC workload cards', () => {
    expect(defaultSectionFlagsForRole('GA_ADMIN').statusCards).toBe(false);
    expect(defaultSectionFlagsForRole('GA_ADMIN').insurerNews).toBe(true);
    expect(roleHasWorkDashboard({ role: 'GA_ADMIN' } as never)).toBe(true);
  });

  it('status cards hidden for GA_STAFF', () => {
    expect(
      isWorkDashboardCardNavigable(
        'todosToday',
        workDashboardNativeLinks.todosToday,
        { role: 'GA_STAFF' } as never,
        null,
      ),
    ).toBe(false);
  });

  it('unknown role has no dashboard', () => {
    expect(roleHasWorkDashboard({ role: 'LOSS_ADJUSTER' } as never)).toBe(false);
  });
});