import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { apiRequest } from '../../api/client';
import { AppText, Button, Inline, Stack, TextField } from '../../design-system';

type Scope = 'CONTRACTED' | 'UNCONTRACTED' | 'ALL';
type Rule = { id: number; ruleName?: string; name?: string; isActive?: boolean; status?: string; sendTime?: string;
  contractStatus?: Scope; aiRecurring?: { contractStatus?: Scope; sendTime?: string; targetType?: string } };
const tabs = [
  { path: 'automation-rules', title: '기존 자동문자' },
  { path: 'scheduled', title: '예약문자' },
  { path: 'ai-recurring-rules', title: 'AI 정기발송' },
] as const;
const labels = { CONTRACTED: '계약고객', UNCONTRACTED: '미계약고객', ALL: '전체 고객' };

export function SmsAutomationWorkspace({ token, senderId }: { token: string; senderId?: number }) {
  const client = useQueryClient();
  const [tab, setTab] = useState<(typeof tabs)[number]['path']>('automation-rules');
  const [selected, setSelected] = useState<Rule | null>(null);
  const [scope, setScope] = useState<Scope>('CONTRACTED');
  const [name, setName] = useState('');
  const [keywords, setKeywords] = useState('');
  const [confirmActivation, setConfirmActivation] = useState(false);
  const [time, setTime] = useState('10:00');
  const key = ['sms', 'native-rules', tab];
  const rules = useQuery({ queryKey: key, queryFn: () => apiRequest<Rule[]>(`/api/sms/${tab}`, { token }) });
  const save = useMutation({
    mutationFn: (input: { path: string; method: 'POST' | 'PATCH'; body: object }) => apiRequest<Rule>(
      `/api/sms/${input.path}`, { method: input.method, token, body: JSON.stringify(input.body) },
    ),
    onSuccess: (rule) => { setSelected(rule); void client.invalidateQueries({ queryKey: key }); },
  });
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  return (
    <Stack gap="sm">
      <Inline wrap>{tabs.map((item) => <Button key={item.path} label={item.title} size="sm"
        variant={item.path === tab ? 'selected' : 'secondary'} disabled={save.isPending}
        onPress={() => { setTab(item.path); setSelected(null); save.reset(); }} />)}</Inline>
      {rules.isPending ? <AppText>규칙을 불러오는 중…</AppText> : null}
      {rules.error ? <AppText color="danger">{rules.error.message}</AppText> : null}
      {(rules.data ?? []).map((rule) => <Button key={rule.id} label={rule.ruleName ?? rule.name ?? '규칙'}
        disabled={save.isPending} variant={selected?.id === rule.id ? 'selected' : 'secondary'}
        onPress={() => {
          setSelected(rule);
          setScope(rule.aiRecurring?.contractStatus ?? rule.contractStatus ?? 'CONTRACTED');
        }} />)}
      {selected ? <AppText>{selected.ruleName ?? selected.name} · {selected.aiRecurring?.sendTime ?? selected.sendTime ?? ''} · {labels[scope]}</AppText> : null}
      {tab !== 'automation-rules' ? (
        <>
          <Inline wrap>{(Object.keys(labels) as Scope[]).map((value) => <Button key={value}
            label={labels[value]} size="sm" disabled={save.isPending}
            variant={scope === value ? 'selected' : 'secondary'} onPress={() => setScope(value)} />)}</Inline>
          {selected ? <Button label="대상 범위 저장" loading={save.isPending} onPress={() => save.mutate({
            path: `${tab}/${selected.id}`, method: 'PATCH',
            body: tab === 'ai-recurring-rules' ? { aiRecurring: { contractStatus: scope } } : { contractStatus: scope },
          })} /> : null}
        </>
      ) : null}
      {tab === 'ai-recurring-rules' && selected ? (
        <>
          <Button label={selected.isActive ? 'AI 규칙 중지' : 'AI 규칙 사용'} disabled={save.isPending}
            onPress={() => setConfirmActivation(true)} />
          <ConfirmDialog open={confirmActivation} title="AI 규칙 상태 변경"
            message={selected.isActive ? '이 규칙을 중지합니다.' : '이 규칙을 저장된 승인 방식과 일정으로 사용합니다.'}
            confirmLabel={selected.isActive ? '중지' : '사용'} busy={save.isPending}
            onCancel={() => setConfirmActivation(false)} onConfirm={() => {
              setConfirmActivation(false);
              save.mutate({ path: `${tab}/${selected.id}`, method: 'PATCH', body: { aiRecurring: {}, isActive: !selected.isActive } });
            }} />
        </>
      ) : null}
      {tab === 'ai-recurring-rules' ? (
        <>
          <TextField label="새 AI 규칙 이름" value={name} onChangeText={setName} />
          <TextField label="키워드 (쉼표로 구분)" value={keywords} onChangeText={setKeywords} />
          <TextField label="발송 시간 (HH:MM)" value={time} onChangeText={setTime} />
          <Button label="AI 규칙 초안 저장" loading={save.isPending}
            disabled={!senderId || !name.trim() || !keywords.split(',').some((word) => word.trim()) || !validTime}
            onPress={() => save.mutate({
              path: tab, method: 'POST', body: { ruleName: name.trim(), isActive: false, aiRecurring: {
                keywords: keywords.split(',').map((word) => word.trim()).filter(Boolean),
                scheduleType: 'daily', sendTime: time, targetType: 'all_sendable', contractStatus: scope,
                generationMode: 'keyword', sendMode: 'confirm', senderNumberId: senderId,
                startDate: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date()),
              } },
            })} />
        </>
      ) : null}
      {save.error ? <AppText color="danger">{save.error.message}</AppText> : null}
    </Stack>
  );
}
