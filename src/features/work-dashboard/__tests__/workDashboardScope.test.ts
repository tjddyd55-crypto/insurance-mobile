import { QueryClient } from '@tanstack/react-query';
import { workDashboardQueryKeys } from '../queryKeys';

it('does not reuse dashboard details after a change of identity, GA, role, team or insurer', () => {
  const client = new QueryClient();
  const viewer = { id: 'demo', gaId: 1, role: 'USER' as const, teamId: 'a', companyId: null };
  const key = workDashboardQueryKeys.summary;
  client.setQueryData(key(viewer), { total: 123 });
  expect(client.getQueryData(key({ ...viewer }))).toEqual({ total: 123 });
  for (const next of [null, { ...viewer, id: 'other' }, { ...viewer, gaId: 2 },
    { ...viewer, role: 'GA_STAFF' as const }, { ...viewer, teamId: 'b' }, { ...viewer, companyId: 1 }]) {
    expect(client.getQueryData(key(next))).toBeUndefined();
  }
  client.clear();
});
