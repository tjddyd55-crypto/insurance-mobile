import { UNGROUPED_CONTACTS } from './deviceContactQuery';
import type { ImportGroup } from './deviceContactImportPlan';

const SYSTEM_GROUPS = new Set(['my contacts', 'system group: my contacts', '내 연락처', 'all contacts', '모든 연락처', 'starred in android']);

export function buildDeviceGroupChoices(contacts: readonly { contactId: string }[], groups: readonly ImportGroup[]): ImportGroup[] {
  const addressBookIds = new Set(contacts.map(contact => contact.contactId));
  const byName = new Map<string, { name: string; sourceIds: string[]; members: Set<string> }>();
  const grouped = new Set<string>();
  for (const group of groups) {
    const name = group.name.normalize('NFKC').trim().replace(/\s+/g, ' ');
    const key = name.toLocaleLowerCase();
    if (!key || SYSTEM_GROUPS.has(key)) continue;
    const merged = byName.get(key) ?? { name, sourceIds: [], members: new Set<string>() };
    merged.sourceIds.push(group.id);
    for (const id of group.contactIds) {
      if (!addressBookIds.has(id)) continue;
      merged.members.add(id);
      grouped.add(id);
    }
    byName.set(key, merged);
  }
  const choices = [...byName.values()].filter(group => group.members.size).map(group => ({
    id: JSON.stringify(group.sourceIds.sort()), name: group.name, contactIds: [...group.members],
  }));
  const ungrouped = [...addressBookIds].filter(id => !grouped.has(id));
  if (ungrouped.length) choices.push({ id: UNGROUPED_CONTACTS, name: '그룹 미지정', contactIds: ungrouped });
  return choices;
}

export function matchesDeviceGroupName(name: string, search: string) {
  return name.normalize('NFKC').toLocaleLowerCase().includes(search.normalize('NFKC').trim().toLocaleLowerCase());
}
