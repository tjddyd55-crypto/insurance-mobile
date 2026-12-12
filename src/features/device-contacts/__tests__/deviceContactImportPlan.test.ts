import { buildDeviceContactImportPlan } from '../deviceContactImportPlan';
import type { DeviceContactRecord } from '../deviceContactTypes';

function makeContact(index: number): DeviceContactRecord {
  const phone = `0100000${String(index).padStart(4, '0')}`;
  return {
    contactId: String(index), displayName: `테스트 ${index}`, phones: [phone], organization: '',
    normalizedPhones: [phone], matchState: 'unregistered', matchedCustomerIds: [],
    nameKey: '', companyKey: '', phoneKey: phone,
  };
}

test('plans 6,000 contacts without a selection cap and keeps all selected group labels', () => {
  const contacts = Array.from({ length: 6_000 }, (_, index) => makeContact(index));
  contacts[0].matchedCustomerIds = [42];
  contacts[1].normalizedPhones = contacts[0].normalizedPhones;
  contacts[3].normalizedPhones = contacts[2].normalizedPhones;
  const groups = [
    { id: 'a', name: '동호회', contactIds: contacts.map(contact => contact.contactId) },
    { id: 'b', name: '업무', contactIds: ['2', '3'] },
    { id: 'c', name: '미선택', contactIds: ['2'] },
  ];

  const result = buildDeviceContactImportPlan(contacts, groups, ['a', 'b']);
  expect(result.rows).toHaveLength(5_997);
  expect(result.duplicates).toBe(1);
  expect(result.rows[0]).toMatchObject({ phone: contacts[2].normalizedPhones[0], labels: ['동호회', '업무'] });
  expect(buildDeviceContactImportPlan(contacts, groups, []).rows).toEqual([]);
});
