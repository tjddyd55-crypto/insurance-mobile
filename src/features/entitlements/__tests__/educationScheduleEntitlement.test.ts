import { FEATURE_KEYS, evaluateFeatureAccess } from '../featureEntitlementPolicy';
import { resolveFeatureKeyFromPath } from '../featureRoutePolicy';
import { evaluateRouteFeatureAccess } from '../featureEntitlementGuard';

const FREE_GA = { hasActivePaidAccess: false, isGaMember: true };
const FREE_GENERAL = { hasActivePaidAccess: false, isGaMember: false };

describe('education schedule route entitlement', () => {
  it('maps the path and allows unpaid GA members without a billing block', () => {
    expect(resolveFeatureKeyFromPath('/education-schedule')).toBe(FEATURE_KEYS.EDUCATION_SCHEDULE);
    expect(evaluateFeatureAccess(FEATURE_KEYS.EDUCATION_SCHEDULE, FREE_GA).allowed).toBe(true);
    const access = evaluateRouteFeatureAccess('/education-schedule', FREE_GA);
    expect(access.featureKey).toBe(FEATURE_KEYS.EDUCATION_SCHEDULE);
    expect(access.verdict?.allowed).toBe(true);
  });

  it('keeps public accounts out of the education schedule route', () => {
    const access = evaluateRouteFeatureAccess('/education-schedule', FREE_GENERAL);
    expect(access.verdict?.allowed).toBe(false);
    expect(access.verdict?.reason).toBe('ga_required');
  });
});
