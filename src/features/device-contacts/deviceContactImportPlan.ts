import type { DeviceContactRecord } from './deviceContactTypes';
import { UNGROUPED_CONTACTS } from './deviceContactQuery';

export type ImportGroup = { id: string; name: string; contactIds: string[] };

export function buildDeviceContactImportPlan(
  contacts: readonly DeviceContactRecord[],
  choices: readonly ImportGroup[],
  selected: readonly string[],
) {
  const byId = new Map(contacts.map(contact => [contact.contactId, contact]));
  const approved = new Map<string, { name: string; phone: string; labels: Set<string> }>();
  const existingNumbers = new Set(contacts.filter(contact => contact.matchedCustomerIds.length)
    .flatMap(contact => contact.normalizedPhones));
  const included = new Set<string>();
  const existing = new Set<string>();
  for (const group of choices) {
    if (!selected.includes(group.id)) continue;
    for (const id of group.contactIds) {
      const contact = byId.get(id);
      const phone = contact?.normalizedPhones[0];
      if (!contact || !phone || !contact.displayName.trim()) continue;
      if (existingNumbers.has(phone)) {
        existing.add(id);
        continue;
      }
      included.add(id);
      const row = approved.get(phone) ?? { name: contact.displayName.trim(), phone, labels: new Set<string>() };
      if (group.id !== UNGROUPED_CONTACTS) row.labels.add(group.name);
      approved.set(phone, row);
    }
  }
  return {
    rows: [...approved.values()].map(row => ({ ...row, labels: [...row.labels] })),
    duplicates: included.size - approved.size,
    existing: existing.size,
  };
}
