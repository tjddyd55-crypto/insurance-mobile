import { useState } from 'react';
import { apiRequest } from '../../api/client';
import { AppText, Button, ModalShell, Stack } from '../../design-system';
import type { DeviceContactRecord } from './deviceContactTypes';

type Result = { index: number; status: 'created' | 'duplicate' | 'invalid' };

export function DeviceContactImportModal({ contacts, token, onClose, onImported }: {
  contacts: DeviceContactRecord[];
  token: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [error, setError] = useState('');
  const approved = contacts.filter((contact) => selected.includes(contact.contactId));

  async function submit() {
    if (!review || busy || !approved.length || results) return;
    setBusy(true);
    setError('');
    try {
      const response = await apiRequest<{ results: Result[] }>('/api/customers/import-device-contacts', {
        method: 'POST',
        token,
        body: JSON.stringify({ contacts: approved.map((contact) => ({
          name: contact.displayName,
          phone: contact.normalizedPhones[0],
        })) }),
      });
      setResults(response.results);
      onImported();
    } catch {
      setError('등록 결과를 확인하지 못했습니다. 다시 시도하면 이미 등록된 번호를 건너뜁니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModalShell open title={review ? '등록 대상 확인' : '가져올 연락처 선택'}
      presentation="fullscreen" onRequestClose={() => { if (!busy) onClose(); }}>
      <Stack gap="sm">
        <AppText>선택한 이름과 대표 전화번호만 서버에 저장합니다. 신규 항목은 미계약고객으로 등록되며 문자 수신은 기본 차단됩니다.</AppText>
        {error ? <AppText color="danger">{error}</AppText> : null}
        {results ? (
          <>
            <AppText>등록 {results.filter((row) => row.status === 'created').length}건</AppText>
            {results.filter((row) => row.status !== 'created').map((row) => (
              <AppText key={row.index}>{approved[row.index]?.displayName} · {row.status === 'duplicate' ? '이미 등록된 번호' : '이름 또는 번호 확인 필요'}</AppText>
            ))}
            <Button label="닫기" onPress={onClose} />
          </>
        ) : (
          <>
            {!review ? <>
              <AppText>선택 {selected.length} / 100건</AppText>
              <Button label={contacts.length > 100 ? '처음 100건 선택' : '전체 선택'} size="sm"
                onPress={() => setSelected(contacts.slice(0, 100).map(contact => contact.contactId))} />
              <Button label="선택 해제" size="sm" disabled={!selected.length} onPress={() => setSelected([])} />
            </> : null}
            {(review ? approved : contacts).map((contact) => {
              const checked = selected.includes(contact.contactId);
              const label = `${contact.displayName} · ${contact.normalizedPhones[0]}`;
              return review ? <AppText key={contact.contactId}>{label}</AppText> : (
                <Button key={contact.contactId} label={label} variant={checked ? 'selected' : 'secondary'}
                  disabled={!checked && selected.length >= 100}
                  accessibilityState={{ selected: checked }}
                  onPress={() => setSelected((previous) => checked
                    ? previous.filter((id) => id !== contact.contactId)
                    : [...previous, contact.contactId])} />
              );
            })}
            {review ? <Button label="선택 연락처 등록" loading={busy} onPress={() => void submit()} />
              : <Button label="등록 대상 미리보기" disabled={!selected.length} onPress={() => setReview(true)} />}
            {review && !busy ? <Button label="선택 수정" onPress={() => setReview(false)} /> : null}
          </>
        )}
      </Stack>
    </ModalShell>
  );
}
