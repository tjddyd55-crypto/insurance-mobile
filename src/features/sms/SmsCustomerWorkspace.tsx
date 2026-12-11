import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AppText, Button, Inline, Stack, TextField } from '../../design-system';

type Scope = 'CONTRACTED' | 'UNCONTRACTED' | 'ALL';
type Recipient = { customerId: number; name: string; canSend: boolean; contractStatus?: Scope };
type Group = { id: number; name: string; groupType: 'MANUAL' | 'AI' };
type Preview = { sendableCount: number; skippedCount: number };
type Progress = { totalCount: number; processedCount: number; acceptedCount: number; failedCount: number; excludedCount: number; status: string };
const scopes: { value: Scope; label: string }[] = [
  { value: 'CONTRACTED', label: '계약고객' },
  { value: 'UNCONTRACTED', label: '미계약고객' },
  { value: 'ALL', label: '전체 고객' },
];

export function SmsCustomerWorkspace({ token, sender, canSend }: {
  token: string;
  sender: string;
  canSend: boolean;
}) {
  const client = useQueryClient();
  const [scope, setScope] = useState<Scope>('CONTRACTED');
  const [search, setSearch] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [group, setGroup] = useState<Group | null>(null);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [kind, setKind] = useState<'info' | 'ad'>('info');
  const [scheduleTime, setScheduleTime] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [campaign, setCampaign] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const searchParams = new URLSearchParams({ search: submitted, contractStatus: scope });
  const recipients = useQuery({
    queryKey: ['sms', 'native-recipients', scope, submitted],
    queryFn: () => apiRequest<{ customers: Recipient[] }>(`/api/sms/recipients/customers?${searchParams}`, { token }),
    enabled: Boolean(submitted),
  });
  const groups = useQuery({
    queryKey: ['sms', 'native-groups'],
    queryFn: () => apiRequest<Group[]>('/api/sms/recipient-groups', { token }),
  });
  const progress = useQuery({
    queryKey: ['sms', 'native-progress', campaign],
    queryFn: () => apiRequest<Progress>(`/api/sms/campaigns/${campaign}/progress`, { token }),
    enabled: campaign != null,
    refetchInterval: (query) => ['completed', 'failed', 'cancelled'].includes(query.state.data?.status ?? '') ? false : 2000,
  });
  function post<T>(path: string, body: object) {
    return apiRequest<T>(path, { token, method: 'POST', body: JSON.stringify(body) });
  }
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : '요청에 실패했습니다.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const payload = { senderNumber: sender, message, messageType: kind, customerIds: selected };
  const locked = busy || preview != null;

  return (
    <Stack gap="sm">
      <AppText variant="heading">고객 대상 문자</AppText>
      <Inline wrap>{scopes.map((item) => <Button key={item.value} label={item.label} size="sm"
        variant={scope === item.value ? 'selected' : 'secondary'} disabled={locked} onPress={() => {
          setScope(item.value);
          setSelected([]);
          setGroup(null);
        }} />)}</Inline>
      <TextField label="수신자 이름 또는 번호" value={search} editable={!locked} onChangeText={setSearch} />
      <Button label="수신자 검색" disabled={locked || !search.trim()} loading={recipients.isFetching}
        onPress={() => setSubmitted(search.trim())} />
      {recipients.error ? <AppText color="danger">{recipients.error.message}</AppText> : null}
      {recipients.data?.customers.filter((row) => row.canSend).map((row) => (
        <Button key={row.customerId} label={row.name} disabled={locked}
          variant={selected.includes(row.customerId) ? 'selected' : 'secondary'}
          onPress={() => {
            setGroup(null);
            setSelected((ids) => ids.includes(row.customerId)
              ? ids.filter((id) => id !== row.customerId) : [...ids, row.customerId]);
          }} />
      ))}
      <AppText>선택 {selected.length}명</AppText>
      {(groups.data ?? []).map((item) => <Button key={item.id}
        label={`${item.name} · ${item.groupType === 'AI' ? 'AI' : '수동'}`}
        variant={group?.id === item.id ? 'selected' : 'secondary'} disabled={locked}
        onPress={() => void run(async () => {
          const result = await apiRequest<{ customers: Recipient[] }>(`/api/sms/recipient-groups/${item.id}/members`, { token });
          setGroup(item);
          setSelected(result.customers.filter((row) => row.canSend &&
            (scope === 'ALL' || (row.contractStatus ?? 'CONTRACTED') === scope)).map((row) => row.customerId));
        })} />)}
      <TextField label="그룹 또는 예약 이름" value={name} onChangeText={setName} editable={!locked} />
      <Button label="수동 그룹 저장" disabled={locked || !name.trim() || !selected.length}
        onPress={() => void run(async () => {
          await post('/api/sms/recipient-groups', { name: name.trim(), customerIds: selected });
          await client.invalidateQueries({ queryKey: ['sms', 'native-groups'] });
          setNotice('그룹을 저장했습니다.');
        })} />
      <TextField label="문자 본문" value={message} onChangeText={setMessage} editable={!locked} multiline />
      <Inline gap="xs">
        <Button label="정보" size="sm" variant={kind === 'info' ? 'selected' : 'secondary'} disabled={locked} onPress={() => setKind('info')} />
        <Button label="광고" size="sm" variant={kind === 'ad' ? 'selected' : 'secondary'} disabled={locked} onPress={() => setKind('ad')} />
      </Inline>
      <Button label="발송 대상 미리보기" disabled={locked || !sender || !message.trim() || !selected.length}
        onPress={() => void run(async () => setPreview(await post<Preview>('/api/sms/campaigns/preview', payload)))} />
      <ConfirmDialog open={preview != null} title="문자 발송 확인"
        message={`발송 가능 ${preview?.sendableCount ?? 0}명 · 제외 ${preview?.skippedCount ?? 0}명`}
        confirmLabel={canSend && Boolean(preview?.sendableCount) ? '실제 발송' : '닫기'}
        busy={busy} onCancel={() => setPreview(null)} onConfirm={() => {
          if (!canSend || !preview?.sendableCount) { setPreview(null); return; }
          void run(async () => {
            const created = await post<{ campaignId: number }>('/api/sms/campaigns', payload);
            setCampaign(created.campaignId);
            setPreview(null);
            setSelected([]);
            await post(`/api/sms/campaigns/${created.campaignId}/send`, { previewConfirmed: true });
          });
        }} />
      {progress.data ? <AppText accessibilityLiveRegion="polite">
        처리 {progress.data.processedCount}/{progress.data.totalCount} · 성공 {progress.data.acceptedCount} · 실패 {progress.data.failedCount} · 제외 {progress.data.excludedCount}
      </AppText> : null}
      <TextField label="매일 예약 시간 (HH:MM)" value={scheduleTime} onChangeText={setScheduleTime} editable={!locked} />
      <Button label="매일 예약 저장" disabled={locked || !group || !name.trim() || !message.trim() ||
        !selected.length || !/^([01]\d|2[0-3]):[0-5]\d$/.test(scheduleTime)} onPress={() => void run(async () => {
        await post('/api/sms/scheduled', { name, recipientGroupId: group?.id, messageBody: message, messageType: kind,
          scheduleType: 'daily', sendTime: scheduleTime, contractStatus: scope, enabled: true });
        setNotice('예약을 저장했습니다.');
      })} />
      {notice ? <AppText accessibilityLiveRegion="polite">{notice}</AppText> : null}
    </Stack>
  );
}
