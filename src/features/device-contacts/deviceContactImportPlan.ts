import type { DeviceContactRecord } from './deviceContactTypes';
import { UNGROUPED_CONTACTS } from './deviceContactQuery';

export type ImportGroup = { id: string; name: string; contactIds: string[] };

export function buildDeviceContactImportPlan(
  contacts: readonly DeviceContactRecord[],
  choices: readonly ImportGroup[],
  selected: readonly string[],
  mode: 'include' | 'exclude' = 'include',
) {
  const byId = new Map(contacts.map(contact => [contact.contactId, contact]));
  const approved = new Map<string, { name: string; phone: string; labels: Set<string> }>();
  const existingNumbers = new Set(contacts.filter(contact => contact.matchedCustomerIds.length)
    .flatMap(contact => contact.normalizedPhones));
  const selectedSet = new Set(selected);
  const selectedMembers = new Set(choices.filter(group => selectedSet.has(group.id)).flatMap(group => group.contactIds));
  const excludedPhones = new Set(mode === 'exclude'
    ? contacts.filter(contact => selectedMembers.has(contact.contactId)).flatMap(contact => contact.normalizedPhones)
    : []);
  const labelsByContact = new Map<string, Set<string>>();
  for (const group of choices) {
    if (group.id === UNGROUPED_CONTACTS || (mode === 'include' && !selectedSet.has(group.id))) continue;
    for (const id of group.contactIds) {
      const labels = labelsByContact.get(id) ?? new Set<string>();
      labels.add(group.name);
      labelsByContact.set(id, labels);
    }
  }
  const included = new Set<string>();
  const existing = new Set<string>();
  let scoped = 0;
  for (const contact of byId.values()) {
    const id = contact.contactId;
    const phone = contact.normalizedPhones[0];
    if (mode === 'include' ? !selectedMembers.has(id) : selectedMembers.has(id) || contact.normalizedPhones.some(number => excludedPhones.has(number))) continue;
    scoped++;
    if (!phone || !contact.displayName.trim()) continue;
    if (existingNumbers.has(phone)) {
      existing.add(id);
      continue;
    }
    included.add(id);
    const row = approved.get(phone) ?? { name: contact.displayName.trim(), phone, labels: new Set<string>() };
    for (const label of labelsByContact.get(id) ?? []) row.labels.add(label);
    approved.set(phone, row);
  }
  return {
    rows: [...approved.values()].map(row => ({ ...row, labels: [...row.labels] })),
    duplicates: included.size - approved.size,
    existing: existing.size,
    scoped,
  };
}
