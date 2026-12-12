import { buildDeviceGroupChoices } from '../deviceContactGroupChoices';
import { UNGROUPED_CONTACTS } from '../deviceContactQuery';

test('combines groups across accounts and excludes empty and system groups', () => {
  const contacts = ['a', 'b', 'c'].map(contactId => ({ contactId }));
  const groups = [
    { id: 'account-1', name: '업무', contactIds: ['a'] },
    { id: 'account-2', name: ' 업무 ', contactIds: ['a', 'b', 'missing'] },
    { id: 'system', name: 'My Contacts', contactIds: ['a', 'b', 'c'] },
    { id: 'empty', name: '삭제됨', contactIds: ['missing'] },
  ];
  expect(buildDeviceGroupChoices(contacts, groups)).toEqual([
    { id: '["account-1","account-2"]', name: '업무', contactIds: ['a', 'b'] },
    { id: UNGROUPED_CONTACTS, name: '그룹 미지정', contactIds: ['c'] },
  ]);
});
