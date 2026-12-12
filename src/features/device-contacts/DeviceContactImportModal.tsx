import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { apiRequest } from '../../api/client';
import { AppText, Button, Inline, ModalShell, Stack, useAppTheme } from '../../design-system';
import { groupContactIds, UNGROUPED_CONTACTS } from './deviceContactQuery';
import type { DeviceContactRecord } from './deviceContactTypes';

import { buildDeviceContactImportPlan, type ImportGroup } from './deviceContactImportPlan';
type Result = { index: number; status: 'created' | 'duplicate' | 'invalid' };
type Progress = { processed: number; created: number; duplicate: number; failed: number };
const INITIAL_PROGRESS = { processed: 0, created: 0, duplicate: 0, failed: 0 };
const BATCH_SIZE = 100;

export function DeviceContactImportModal({ contacts, groups, token, onClose, onImported }: {
  contacts: DeviceContactRecord[];
  groups: ImportGroup[];
  token: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [progress, setProgress] = useState(INITIAL_PROGRESS);
  const [error, setError] = useState('');
  const active = useRef(false);
  const choices = useMemo(() => {
    const ungrouped = groupContactIds(contacts, groups, [UNGROUPED_CONTACTS]);
    return [...groups, { id: UNGROUPED_CONTACTS, name: '그룹 미지정', contactIds: [...(ungrouped ?? [])] }];
  }, [contacts, groups]);
  const byId = useMemo(() => new Map(contacts.map(contact => [contact.contactId, contact])), [contacts]);
  const plan = useMemo(() => buildDeviceContactImportPlan(contacts, choices, selected), [choices, contacts, selected]);
  const theme = useAppTheme();
  const percent = plan.rows.length ? Math.floor(progress.processed * 100 / plan.rows.length) : 0;

  async function submit() {
    if (!review || active.current || !plan.rows.length || done) return;
    active.current = true;
    setBusy(true);
    setError('');
    const update: Progress = { ...INITIAL_PROGRESS };
    try {
      for (let start = 0; start < plan.rows.length; start += BATCH_SIZE) {
        const batch = plan.rows.slice(start, start + BATCH_SIZE);
        const response = await apiRequest<{ results: Result[] }>('/api/customers/import-device-contact-groups', {
          method: 'POST',
          token,
          body: JSON.stringify({ contacts: batch }),
        });
        if (response.results.length !== batch.length) throw new Error('Incomplete import response');
        for (const result of response.results) {
          update.processed++;
          if (result.status === 'created') update.created++;
          else if (result.status === 'duplicate') update.duplicate++;
          else update.failed++;
        }
        setProgress({ ...update });
      }
      setDone(true);
    } catch {
      setError('일부 등록 결과를 확인하지 못했습니다. 다시 동기화하면 이미 등록된 번호는 제외됩니다.');
      setDone(true);
    } finally {
      setBusy(false);
      active.current = false;
    }
  }

  return (
    <ModalShell open title={review ? '동기화 대상 확인' : '가져올 그룹 선택'}
      presentation="fullscreen" onRequestClose={() => { if (!busy) (done ? onImported : onClose)(); }}>
      <Stack gap="sm">
        <AppText>신규 연락처만 미계약고객으로 등록합니다. 문자 수신은 기본 차단됩니다.</AppText>
        {!review ? (
          <>
            <Inline wrap>
              <Button label="전체 선택" size="sm" onPress={() => setSelected(choices.map(group => group.id))} />
              <Button label="전체 해제" size="sm" disabled={!selected.length} onPress={() => setSelected([])} />
            </Inline>
            {choices.map(group => {
              const checked = selected.includes(group.id);
              const members = [...new Set(group.contactIds)].map(id => byId.get(id)).filter(contact => contact !== undefined);
              return (
                <Button key={group.id}
                  label={`${checked ? '☑' : '☐'} ${group.name} · 전체 ${members.length}명 · 미등록 ${members.filter(contact => !contact.matchedCustomerIds.length).length}명`}
                  accessibilityRole="checkbox" accessibilityState={{ checked }}
                  variant={checked ? 'selected' : 'secondary'}
                  onPress={() => setSelected(previous => checked
                    ? previous.filter(id => id !== group.id)
                    : [...previous, group.id])} />
              );
            })}
            <Button label="등록 대상 미리보기" disabled={!selected.length} onPress={() => setReview(true)} />
          </>
        ) : (
          <>
            <AppText>전체 동기화 대상 {plan.rows.length.toLocaleString()}명</AppText>
            <AppText>처리 {progress.processed}명 · 신규 {progress.created}명 · 기존 고객 제외 {plan.existing + progress.duplicate}명</AppText>
            <AppText>중복 번호 제외 {plan.duplicates}명 · 실패 {progress.failed}명 · 남은 인원 {plan.rows.length - progress.processed}명</AppText>
            <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}
              style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: theme.colors.surfaceSubtle }}>
              <View style={{ height: '100%', width: `${percent}%`, backgroundColor: theme.colors.primary }} />
            </View>
            <AppText>{percent}%</AppText>
            {error ? <AppText color="danger">{error}</AppText> : null}
            {done ? <Button label="닫기" onPress={onImported} /> : <>
              <Button label="동기화 실행" loading={busy} disabled={!plan.rows.length} onPress={() => void submit()} />
              {!busy ? <Button label="그룹 다시 선택" onPress={() => setReview(false)} /> : null}
            </>}
          </>
        )}
      </Stack>
    </ModalShell>
  );
}
