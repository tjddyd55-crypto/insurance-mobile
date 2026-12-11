import { createCustomerBasicFormSnapshot } from '../customerFormDraft';
import { EMPTY_CUSTOMER_FORM, customerBasicFormToPayload } from '../customerForm';
import { normalizeCustomer } from '../customerModel';

test('classifies legacy customers and retains the selected status on the edit payload', () => {
  expect(normalizeCustomer({ id: 7, name: 'Fixture' })?.contractStatus).toBe('CONTRACTED');
  const existing = normalizeCustomer({ id: 7, name: 'Fixture', smsOptOut: true, contractStatus: 'UNCONTRACTED' });
  expect(existing?.contractStatus).toBe('UNCONTRACTED');
  const before = { ...EMPTY_CUSTOMER_FORM, name: 'Fixture', contractStatus: 'UNCONTRACTED' as const, smsOptOut: true };
  const after = { ...before, contractStatus: 'CONTRACTED' as const };
  expect(createCustomerBasicFormSnapshot(after)).not.toBe(createCustomerBasicFormSnapshot(before));
  expect(customerBasicFormToPayload(after, existing ?? undefined)).toMatchObject({ contractStatus: 'CONTRACTED', smsOptOut: true });
});
