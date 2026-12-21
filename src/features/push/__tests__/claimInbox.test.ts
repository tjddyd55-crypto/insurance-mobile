import { resolvePushDeepLink } from '../pushDeepLink';

describe('customer claim notifications', () => {
  const pathname = '/customers/[customerId]/claim-requests';
  const route = '/customers/42/claim-requests';
  const target = { pathname, params: { customerId: '42', claimId: '13' } };
  it('keeps the request id alongside a list route', () => {
    expect(resolvePushDeepLink({ route, claimId: '13' })).toEqual(target);
  });
  it('opens only the request in the explicit link', () => {
    expect(resolvePushDeepLink({ route: route + '?claimRequestId=13', claimId: '33' })).toEqual(target);
  });
  it('does not combine different customers', () => {
    expect(resolvePushDeepLink({ route, customerId: '5', claimId: '13' })).toEqual({ pathname, params: { customerId: '42' } });
  });
  it('opens a request directly from its event', () => {
    expect(resolvePushDeepLink({ type: 'claim_request_received', customerId: '42', claimId: '13' })).toEqual(target);
  });
});
