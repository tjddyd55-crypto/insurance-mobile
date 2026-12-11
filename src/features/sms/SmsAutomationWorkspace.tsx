import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { apiRequest } from '../../api/client';
import { AppText, Button, Inline, SelectField, Stack, TextField } from '../../design-system';
import { isCalendarDate, SmsScheduleFields, validSchedule, type ScheduleFields } from './SmsScheduleFields';
import type { SmsSender } from './types';

const tabs = [
  { path: 'automation-rules', title: '기존 자동문자' },
  { path: 'scheduled', title: '예약문자' },
  { path: 'ai-recurring-rules', title: 'AI 정기발송' },
] as const;
type Tab = typeof tabs[number]['path'];
type Options = { value: string; label: string }[];
const options = (values: Record<string, string>): Options => Object.entries(values).map(([value, label]) => ({ value, label }));
const customers = options({ CONTRACTED: '계약고객', UNCONTRACTED: '미계약고객', ALL: '전체 고객' });
const targetTypes = options({ all_sendable: '고객 범위 전체', manual_group: '수동 그룹', ai_group: 'AI 그룹' });
const triggers = options({ BIRTHDAY: '생일', CAR_INSURANCE_EXPIRY: '자동차보험 만기', INSURANCE_AGE: '보험나이', CUSTOMER_SPECIAL_DATE: '고객 지정일' });
const groupsTypes = { manual_group: 'MANUAL', ai_group: 'AI' };
const commonVariables = ['고객명', '담당자명', '담당자연락처', '기준일', 'D일'];
const triggerVariables: Record<string, string[]> = {
  BIRTHDAY: ['생일'],
  CAR_INSURANCE_EXPIRY: ['만기일', '차량번호', '보험회사'],
  INSURANCE_AGE: ['보험나이', '보험나이변경일'],
  CUSTOMER_SPECIAL_DATE: ['기념일명', '타이틀', '기념일날짜'],
};
type Occurrence = {
  id: number; scheduledAt: string; messageBody: string; approvalStatus: string;
  matchedCount?: number; sendableCount?: number; excludedCount?: number;
  excludedReasons?: Record<string, number>; runOutcomeLabel?: string; failureReason?: string;
  runCounts?: { success: number; failed: number };
};
const formatKst = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
type Group = { id: number; name: string; groupType: string };
type Recipient = { name: string; canSend: boolean; contractStatus?: string };
type StoredConfig = Partial<Omit<ScheduleFields, 'monthDay' | 'intervalN' | 'sendDate'>> & {
  monthDay?: number | null; intervalN?: number; sendDate?: string | null; keywords?: string[];
  startDate?: string; endDate?: string | null; anchorStartDate?: string;
  targetType?: string; groupId?: number | null; contractStatus?: string; senderNumberId?: number;
  keywordMode?: string; style?: string; length?: string; extraInstructions?: string | null;
  generationMode?: string; sendMode?: string; referencePeriodDays?: number | null;
};
type Rule = StoredConfig & {
  id: number; ruleName?: string; name?: string; isActive?: boolean; status?: string;
  recipientGroupId?: number; messageBody?: string; messageType?: string; description?: string;
  nextRunAt?: string | null; nextScheduledAt?: string | null; lastRunAt?: string | null;
  lastErrorMessage?: string | null; runCount?: number;
  triggerType?: string; dayOffset?: number; excludeMinors?: boolean; specialDatePurposeType?: string | null;
  aiRecurring?: StoredConfig;
};
type Draft = ScheduleFields & Record<string, string | number[]>;
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());

function toDraft(tab: Tab, row: Rule | null, senderId?: number): Draft {
  const config: StoredConfig = row?.aiRecurring ?? row ?? {};
  const common = {
    name: row?.ruleName ?? row?.name ?? '', messageBody: row?.messageBody ?? '',
    description: row?.description ?? '', messageType: row?.messageType ?? 'info',
    scheduleType: config.scheduleType ?? (tab === 'scheduled' ? 'once' : 'weekly'),
    sendTime: config.sendTime ?? '10:00', weekdays: config.weekdays ?? [],
    monthDay: String(config.monthDay ?? 1), intervalN: String(config.intervalN ?? 2),
    sendDate: config.sendDate ?? today(), contractStatus: config.contractStatus ?? 'CONTRACTED',
    targetType: config.targetType ?? 'all_sendable',
    groupId: String(config.groupId ?? row?.recipientGroupId ?? ''), senderId: String(config.senderNumberId ?? senderId ?? ''),
    startDate: config.startDate ?? (tab === 'scheduled' ? '' : today()), endDate: config.endDate ?? '',
    keywords: config.keywords?.join(', ') ?? '', keywordMode: config.keywordMode ?? 'combine',
    generationMode: config.generationMode ?? 'mixed', sendMode: config.sendMode ?? 'confirm',
    referencePeriod: config.referencePeriodDays === null ? 'all' : String(config.referencePeriodDays ?? 30),
    style: config.style ?? 'friendly', length: config.length ?? 'normal', extraInstructions: config.extraInstructions ?? '',
    triggerType: row?.triggerType ?? 'BIRTHDAY', dayOffset: String(row?.dayOffset ?? 0),
    excludeMinors: row?.excludeMinors ? 'yes' : 'no', purpose: row?.specialDatePurposeType ?? 'ALL',
  };
  return common;
}

function SmsRuleEditor({ token, tab, rule, senders, onSave, onRemove }: {
  token: string; tab: Tab; rule: Rule | null; senders: SmsSender[];
  onSave: (body: object) => Promise<unknown>; onRemove: () => Promise<unknown>;
}) {
  const defaultSender = senders.find((row) => row.isDefault)?.id ?? senders[0]?.id;
  const [draft, setDraft] = useState(() => toDraft(tab, rule, defaultSender));
  const [confirm, setConfirm] = useState<'save' | 'state' | 'delete' | 'approve' | null>(null);
  const [output, setOutput] = useState('');
  const [body, setBody] = useState('');
  const [occurrences, setOccurrences] = useState<Occurrence[] | null>(null);
  const [approval, setApproval] = useState<Occurrence | null>(null);
  const [approvedBody, setApprovedBody] = useState('');
  const [error, setError] = useState('');
  const field = (key: string) => String(draft[key] ?? '');
  const patch = (update: Partial<ScheduleFields> | Record<string, string>) => setDraft((prev) => ({ ...prev, ...update }));
  const ai = tab === 'ai-recurring-rules';
  const scheduled = tab === 'scheduled';
  const active = scheduled ? rule?.status === 'active' : rule?.isActive === true;
  const path = rule ? `/api/sms/${tab}/${rule.id}` : '';
  const groups = useQuery({ queryKey: ['sms', 'native-groups'], enabled: ai || scheduled,
    queryFn: () => apiRequest<Group[]>('/api/sms/recipient-groups', { token }) });
  const eligibleGroups = (groups.data ?? []).filter((group) => scheduled || group.groupType === groupsTypes[field('targetType') as keyof typeof groupsTypes]);
  const senderChoices = senders.map((sender) => ({ value: String(sender.id), label: sender.label || sender.senderNumber }));
  const keywords = field('keywords').split(',').map((word) => word.trim()).filter(Boolean);
  const startDate = field('startDate');
  const endDate = field('endDate');
  const datesValid = (startDate ? isCalendarDate(startDate) : scheduled)
    && (!endDate || (isCalendarDate(endDate) && (!startDate || endDate >= startDate)));
  const groupValid = eligibleGroups.some((group) => String(group.id) === field('groupId'));
  const valid = field('name').trim() && (ai
    ? validSchedule(draft) && datesValid && keywords.length > 0 && senderChoices.some((sender) => sender.value === field('senderId'))
      && (field('targetType') === 'all_sendable' || groupValid)
    : scheduled ? validSchedule(draft) && (draft.scheduleType === 'once' || datesValid) && groupValid && field('messageBody').trim()
      : /^([01]\d|2[0-3]):[0-5]\d$/.test(draft.sendTime) && /^-?\d+$/.test(field('dayOffset')) && field('messageBody').trim());
  const schedule = { scheduleType: draft.scheduleType, sendTime: draft.sendTime,
    weekdays: draft.weekdays, monthDay: Number(draft.monthDay), intervalN: Number(draft.intervalN) };
  const aiConfig = {
    ...schedule, startDate, endDate: endDate || null,
    anchorStartDate: rule?.aiRecurring?.startDate === startDate ? rule.aiRecurring.anchorStartDate ?? startDate : startDate, keywords,
    targetType: field('targetType'), groupId: Number(field('groupId')) || null, contractStatus: field('contractStatus'),
    senderNumberId: Number(field('senderId')), keywordMode: field('keywordMode'), generationMode: field('generationMode'),
    sendMode: field('sendMode'), referencePeriodDays: field('referencePeriod') === 'all' ? null : Number(field('referencePeriod')),
    style: field('style'), length: field('length'), extraInstructions: field('extraInstructions'),
  };
  const request = useMutation({
    mutationFn: async (action: () => Promise<void>) => { await action(); },
    onError: (cause) => setError(cause instanceof Error ? cause.message : '요청을 처리하지 못했습니다.'),
  });
  const run = (action: () => Promise<void>) => { setError(''); request.mutate(action); };
  const save = async () => {
    if (ai) {
      await onSave({ ruleName: field('name'), aiRecurring: aiConfig, ...(rule ? {} : { isActive: false }) });
    } else if (scheduled) {
      await onSave({ ...schedule, name: field('name'), messageBody: field('messageBody'), messageType: field('messageType'),
        description: field('description'), recipientGroupId: Number(field('groupId')), contractStatus: field('contractStatus'),
        sendDate: draft.scheduleType === 'once' ? draft.sendDate : null,
        startDate: draft.scheduleType !== 'once' ? startDate || null : null,
        endDate: draft.scheduleType !== 'once' ? endDate || null : null, timezone: 'Asia/Seoul' });
    } else {
      await onSave({ ruleName: field('name'), sendTime: draft.sendTime, triggerType: field('triggerType'),
        messageBody: field('messageBody'), dayOffset: Number(field('dayOffset')), excludeMinors: field('excludeMinors') === 'yes',
        specialDatePurposeType: field('purpose'), ...(rule ? {} : { isActive: false }) });
    }
  };
  const input = (key: string, label: string, multiline = false) => <TextField label={label} value={field(key)}
    editable={!request.isPending} onChangeText={(value) => patch({ [key]: value })} multiline={multiline} />;
  const select = (key: string, label: string, choices: Options) => <SelectField label={label} value={field(key)}
    options={choices} disabled={request.isPending} onChange={(value) => patch({ [key]: value })} />;
  const preview = async (regenerate: boolean) => {
    const response = await apiRequest<{ messageBody?: string; summary?: object; targetCounts?: object; generationError?: string; targetError?: string; ok?: boolean }>(path + '/preview', {
      token, method: 'POST', body: JSON.stringify(ai ? { draftConfig: aiConfig, regenerate } : {}),
    });
    if (response.ok === false) throw new Error(response.generationError ?? '문자를 생성하지 못했습니다.');
    setBody(response.messageBody ?? '');
    setOutput(response.targetError || JSON.stringify(response.targetCounts ?? response.summary ?? {}, null, 2));
  };
  const loadOccurrences = async () => {
    setOccurrences(await apiRequest<Occurrence[]>(path + '/occurrences', { token }));
  };
  return (
    <Stack gap="sm">
      {input('name', '규칙 이름')}
      {rule?.nextRunAt || rule?.nextScheduledAt ? <AppText>다음 발송 {new Date(rule.nextRunAt ?? rule.nextScheduledAt ?? '').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</AppText> : null}
      {rule?.lastRunAt ? <AppText>최근 발송 {new Date(rule.lastRunAt).toLocaleString('ko-KR')} · {rule.runCount ?? 0}회</AppText> : null}
      {rule?.lastErrorMessage ? <AppText color="danger">{rule.lastErrorMessage}</AppText> : null}
      {ai || scheduled ? (
        <>
          <SmsScheduleFields value={draft} ai={ai} disabled={request.isPending} onChange={patch} />
          {select('contractStatus', '고객 구분', customers)}
          {ai ? select('targetType', '발송 대상 유형', targetTypes) : null}
          {scheduled || field('targetType') !== 'all_sendable' ? select('groupId', '수신자 그룹', eligibleGroups.map((row) => ({ value: String(row.id), label: row.name }))) : null}
          {groups.error ? <AppText color="danger">{groups.error.message}</AppText> : null}
        </>
      ) : (
        <>
          {select('triggerType', '발송 조건', triggers)}
          {field('triggerType') === 'CUSTOMER_SPECIAL_DATE' ? select('purpose', '지정일 유형', options({
            ALL: '전체', CELEBRATION: '축하', THANKS: '감사', NOTICE: '안내', CHECKUP: '점검',
          })) : null}
          {input('dayOffset', '발송 기준일 전후 일수')}
          {input('sendTime', '발송 시간 (HH:MM)')}
          {select('excludeMinors', '미성년자', options({ yes: '제외', no: '포함' }))}
          <AppText>계약고객 대상</AppText>
        </>
      )}
      {scheduled && draft.scheduleType !== 'once' ? (
        <>
          {input('startDate', '반복 시작일 (선택, YYYY-MM-DD)')}
          {input('endDate', '반복 종료일 (선택, YYYY-MM-DD)')}
        </>
      ) : null}
      {ai ? (
        <>
          {input('startDate', '시작일 (YYYY-MM-DD)')}
          {input('endDate', '종료일 (선택)')}
          {input('keywords', '키워드 (쉼표로 구분)')}
          {select('keywordMode', '키워드 활용', options({ combine: '조합', rotate: '순환' }))}
          {select('generationMode', '문자 생성 방식', options({ keyword: '키워드', reference: '참고자료', mixed: '키워드 및 참고자료' }))}
          {select('referencePeriod', '참고자료 조회 기간', options({ 7: '7일', 14: '14일', 30: '30일', 90: '90일', all: '전체' }))}
          {select('style', '문체', options({ friendly: '친근하게', formal: '정중하게', professional: '전문적으로' }))}
          {select('length', '문자 길이', options({ short: '짧게', normal: '보통', long: '길게' }))}
          {input('extraInstructions', '추가 작성 지시', true)}
          {select('senderId', '발신번호', senderChoices)}
          {select('sendMode', '발송 방식', options({ confirm: '확인 후 발송', auto: '자동발송' }))}
        </>
      ) : (
        <>
          {scheduled ? select('messageType', '문자 유형', options({ info: '정보', ad: '광고' })) : null}
          {scheduled ? input('description', '메모') : null}
          {input('messageBody', '문자 본문', true)}
          <Inline wrap gap="xs">
            {[...commonVariables, ...(scheduled ? [] : triggerVariables[field('triggerType')] ?? [])].map((variable) => (
              <Button key={variable} label={variable} size="sm" variant="secondary" disabled={request.isPending}
                onPress={() => patch({ messageBody: field('messageBody') + '{' + variable + '}' })} />
            ))}
          </Inline>
        </>
      )}
      <Button label={rule ? '변경사항 저장' : '새 규칙 저장'} disabled={!valid || request.isPending}
        onPress={() => setConfirm('save')} />
      {scheduled && groupValid ? <Button label="발송 대상 미리보기" disabled={request.isPending} onPress={() => run(async () => {
        const result = await apiRequest<{ customers: Recipient[] }>(`/api/sms/recipient-groups/${field('groupId')}/members`, { token });
        const matched = result.customers.filter((recipient) => field('contractStatus') === 'ALL'
          || (recipient.contractStatus ?? 'CONTRACTED') === field('contractStatus'));
        const sendable = matched.filter((recipient) => recipient.canSend);
        setOutput(`대상 ${matched.length}명 · 발송 가능 ${sendable.length}명\n${sendable.slice(0, 30).map((recipient) => recipient.name).join(' · ')}`);
      })} /> : null}
      {rule && !scheduled ? <Button label="대상 및 문자 미리보기" disabled={request.isPending || (ai && !valid)} onPress={() => run(() => preview(false))} /> : null}
      {rule && ai ? <Button label="문자 재생성" disabled={request.isPending || !valid} onPress={() => run(() => preview(true))} /> : null}
      {rule && ai && body ? (
        <>
          <TextField label="생성 문구 편집" value={body} onChangeText={setBody} multiline />
          <Button label="다음 발송 문구 확정" disabled={request.isPending || !body.trim()} onPress={() => run(async () => {
            const result = await apiRequest<{ ok?: boolean; generationError?: string }>(path + '/preview', { token, method: 'POST', body: JSON.stringify({ messageBody: body, pinNextOccurrenceBody: true }) });
            if (!result.ok) throw new Error(result.generationError ?? '발송 문구를 저장하지 못했습니다.');
            setOutput('다음 발송 문구를 저장했습니다.');
          })} />
        </>
      ) : null}
      {rule ? (
        <Inline wrap gap="xs">
          <Button label={active ? '규칙 중지' : '규칙 사용'} disabled={request.isPending || (scheduled && ['processing', 'completed'].includes(rule.status ?? ''))} onPress={() => setConfirm('state')} />
          <Button label="삭제" variant="danger" disabled={request.isPending} onPress={() => setConfirm('delete')} />
          <Button label="실행 이력" disabled={request.isPending} onPress={() => run(async () => {
            if (scheduled) {
              const rows = await apiRequest<{ scheduledAt: string; status: string; totalCount: number; sentCount: number; failedCount: number; skippedCount: number }[]>(path + '/runs', { token });
              setOutput(rows.map((row) => `${new Date(row.scheduledAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })} · ${row.status} · 대상 ${row.totalCount} · 성공 ${row.sentCount} · 실패 ${row.failedCount} · 제외 ${row.skippedCount}`).join('\n') || '실행 이력이 없습니다.');
            } else if (ai) {
              setOutput('');
              await loadOccurrences();
            } else {
              const data = await apiRequest<unknown>(`/api/sms/automation-runs?ruleId=${rule.id}`, { token });
              setOutput(JSON.stringify(data, null, 2));
            }
          })} />
        </Inline>
      ) : null}
      {output ? <AppText selectable>{output}</AppText> : null}
      {occurrences?.length === 0 ? <AppText>실행 이력이 없습니다.</AppText> : null}
      {occurrences?.map((row) => (
        <Stack key={row.id} gap="xs">
          <AppText>{formatKst(row.scheduledAt)} · {row.runOutcomeLabel ?? (row.approvalStatus === 'PENDING_APPROVAL' ? '승인 대기' : row.approvalStatus)}</AppText>
          <AppText>대상 {row.matchedCount ?? 0} · 발송 가능 {row.sendableCount ?? 0} · 제외 {row.excludedCount ?? 0}</AppText>
          {row.runCounts ? <AppText>성공 {row.runCounts.success} · 실패 {row.runCounts.failed}</AppText> : null}
          {row.failureReason ? <AppText color="danger">{row.failureReason}</AppText> : null}
          {Object.entries(row.excludedReasons ?? {}).map(([reason, count]) => <AppText key={reason}>{reason} {count}건</AppText>)}
          {row.messageBody ? <AppText selectable>{row.messageBody}</AppText> : null}
          {row.approvalStatus === 'PENDING_APPROVAL' ? <Button label="승인·발송 검토" disabled={request.isPending}
            onPress={() => { setApprovedBody(row.messageBody); setApproval(row); }} /> : null}
        </Stack>
      ))}
      {approval ? <TextField label="승인할 발송 문구" value={approvedBody} onChangeText={setApprovedBody} multiline
        editable={!request.isPending} /> : null}
      {approval ? <Inline gap="xs">
        <Button label="취소" variant="secondary" disabled={request.isPending} onPress={() => setApproval(null)} />
        <Button label="실제 발송 확인" disabled={request.isPending || !approvedBody.trim()}
          onPress={() => setConfirm('approve')} />
      </Inline> : null}
      {error ? <AppText color="danger">{error}</AppText> : null}
      <ConfirmDialog open={confirm !== null} title={confirm === 'delete' ? '규칙 삭제' : confirm === 'approve' ? '고객에게 문자 발송' : '규칙 확인'}
        message={confirm === 'delete' ? '선택한 규칙을 삭제합니다.' : confirm === 'approve' ? '검토한 문구를 이 회차의 발송 대상 고객에게 전송합니다.' : '저장된 발송 대상과 일정에 적용됩니다.'}
        confirmLabel={confirm === 'delete' ? '삭제' : confirm === 'approve' ? '발송' : '확인'} busy={request.isPending} onCancel={() => setConfirm(null)}
        onConfirm={() => {
          const action = confirm;
          setConfirm(null);
          if (action === 'delete') run(async () => { await onRemove(); });
          else if (action === 'state') run(async () => { await onSave(scheduled ? { enabled: !active } : { isActive: !active, ...(ai ? { aiRecurring: {} } : {}) }); });
          else if (action === 'save') run(save);
          else if (action === 'approve' && approval) run(async () => {
            await apiRequest(`/api/sms/ai-recurring-occurrences/${approval.id}/approve-send`, {
              token, method: 'POST', body: JSON.stringify({ messageBody: approvedBody.trim(), realSend: true }),
            });
            setApproval(null);
            await loadOccurrences();
          });
        }} />
    </Stack>
  );
}

export function SmsAutomationWorkspace({ token, senders }: { token: string; senders: SmsSender[] }) {
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('automation-rules');
  const [selected, setSelected] = useState<number | null>(null);
  const [editor, setEditor] = useState(false);
  const key = ['sms', 'native-rules', tab];
  const rules = useQuery({ queryKey: key, queryFn: () => apiRequest<Rule[]>(`/api/sms/${tab}`, { token }) });
  const rule = rules.data?.find((row) => row.id === selected) ?? null;
  const refresh = () => client.invalidateQueries({ queryKey: key });
  return (
    <Stack gap="sm">
      <Inline wrap>{tabs.map((item) => <Button key={item.path} label={item.title} size="sm"
        variant={item.path === tab ? 'selected' : 'secondary'} onPress={() => { setTab(item.path); setSelected(null); setEditor(false); }} />)}</Inline>
      {rules.isPending ? <AppText>규칙을 불러오는 중…</AppText> : null}
      {rules.error ? <AppText color="danger">{rules.error.message}</AppText> : null}
      {(rules.data ?? []).map((row) => <Button key={row.id} label={row.ruleName ?? row.name ?? '규칙'}
        variant={selected === row.id ? 'selected' : 'secondary'} onPress={() => { setSelected(row.id); setEditor(true); }} />)}
      <Button label="새 규칙" onPress={() => { setSelected(null); setEditor(true); }} />
      {editor && (selected === null || rule) ? <SmsRuleEditor key={`${tab}:${selected ?? 'new'}`} token={token} tab={tab} rule={rule}
        senders={senders.filter((sender) => sender.status === 'verified')}
        onSave={async (body) => {
          const updated = await apiRequest<Rule>(`/api/sms/${tab}${selected ? `/${selected}` : ''}`, {
            token, method: selected ? 'PATCH' : 'POST', body: JSON.stringify(body),
          });
          await refresh();
          if (!selected) setSelected(updated.id);
        }}
        onRemove={async () => {
          await apiRequest(`/api/sms/${tab}/${selected}`, { token, method: 'DELETE' });
          setEditor(false);
          setSelected(null);
          await refresh();
        }} /> : null}
    </Stack>
  );
}
