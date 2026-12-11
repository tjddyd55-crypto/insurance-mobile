import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AppText, Button, Inline, SelectField, Stack, TextField } from '../../design-system';

const endpoint = '/api/sms/ai-reference-materials';
const queryKey = ['sms', 'ai-reference-materials'];
const statuses = [
  { value: 'available', label: '사용 가능' },
  { value: 'needs_review', label: '확인 필요' },
  { value: 'stopped', label: '사용 중지' },
  { value: 'expired', label: '만료' },
];
type Material = {
  id: number; insurer?: string; product?: string; topic?: string; summary?: string; status?: string;
  category?: string; keywords?: string[]; customerUsableInfo?: string; effectiveFrom?: string; effectiveTo?: string;
};

export function SmsReferenceWorkspace({ token }: { token: string }) {
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<(Material & { keywordText: string }) | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [deleting, setDeleting] = useState(false);
  const list = useQuery({
    queryKey: [...queryKey, statusFilter],
    queryFn: () => apiRequest<Material[]>(endpoint + (statusFilter ? '?status=' + statusFilter : ''), { token }),
  });
  const mutation = useMutation({
    mutationFn: (input: { path: string; method: 'POST' | 'PATCH' | 'DELETE'; body?: object }) =>
      apiRequest(endpoint + input.path, { token, method: input.method, body: input.body && JSON.stringify(input.body) }),
    onSuccess: async (_result, input) => {
      if (input.method === 'POST') setText('');
      if (input.method === 'DELETE' || input.method === 'PATCH') setSelected(null);
      await client.invalidateQueries({ queryKey });
    },
  });
  return (
    <Stack gap="sm">
      <TextField label="참고자료 원문 붙여넣기" value={text} onChangeText={setText} multiline />
      <Button label="참고자료 분석·등록" disabled={!text.trim()} loading={mutation.isPending}
        onPress={() => mutation.mutate({ path: '/ingest', method: 'POST', body: { pasteText: text.trim() } })} />
      {list.isPending ? <AppText>참고자료를 불러오는 중…</AppText> : null}
      <SelectField label="자료 상태" value={statusFilter} options={[{ value: '', label: '상태 전체' }, ...statuses]}
        onChange={(value) => { setStatusFilter(value); setSelected(null); }} />
      {(list.data ?? []).map((row) => <Button key={row.id}
        label={[row.insurer, row.product, row.topic, statuses.find((status) => status.value === row.status)?.label].filter(Boolean).join(' · ') || '참고자료'}
        variant={row.id === selected?.id ? 'selected' : 'secondary'}
        onPress={() => setSelected({ ...row, keywordText: (row.keywords ?? []).join(', ') })} />)}
      {selected ? (
        <>
          <TextField label="보험회사" value={selected.insurer ?? ''} onChangeText={(insurer) => setSelected({ ...selected, insurer })} />
          <TextField label="상품" value={selected.product ?? ''} onChangeText={(product) => setSelected({ ...selected, product })} />
          <TextField label="주제" value={selected.topic ?? ''} onChangeText={(topic) => setSelected({ ...selected, topic })} />
          <TextField label="요약" value={selected.summary ?? ''} onChangeText={(summary) => setSelected({ ...selected, summary })} multiline />
          <TextField label="분류" value={selected.category ?? ''} onChangeText={(category) => setSelected({ ...selected, category })} />
          <TextField label="키워드 (쉼표로 구분)" value={selected.keywordText} onChangeText={(keywordText) => setSelected({ ...selected, keywordText })} />
          <TextField label="고객 안내에 활용할 내용" value={selected.customerUsableInfo ?? ''} onChangeText={(customerUsableInfo) => setSelected({ ...selected, customerUsableInfo })} multiline />
          <TextField label="유효 시작일 (YYYY-MM-DD)" value={selected.effectiveFrom ?? ''} onChangeText={(effectiveFrom) => setSelected({ ...selected, effectiveFrom })} />
          <TextField label="유효 종료일 (YYYY-MM-DD)" value={selected.effectiveTo ?? ''} onChangeText={(effectiveTo) => setSelected({ ...selected, effectiveTo })} />
          <Button label="참고자료 수정" loading={mutation.isPending} onPress={() => mutation.mutate({
            path: `/${selected.id}`, method: 'PATCH',
            body: {
              insurer: selected.insurer, product: selected.product, topic: selected.topic, summary: selected.summary,
              category: selected.category?.trim() || null, customerUsableInfo: selected.customerUsableInfo,
              keywords: selected.keywordText.split(/[,，]/).map((keyword) => keyword.trim()).filter(Boolean),
              effectiveFrom: selected.effectiveFrom?.trim() || null, effectiveTo: selected.effectiveTo?.trim() || null,
            },
          })} />
          <Inline wrap gap="xs">
            {statuses.filter((status) => ['available', 'stopped'].includes(status.value) && status.value !== selected.status).map((status) => (
              <Button key={status.value} label={status.value === 'available' ? '다시 사용' : status.label} size="sm" variant="secondary" disabled={mutation.isPending}
                onPress={() => mutation.mutate({ path: `/${selected.id}/status`, method: 'PATCH', body: { status: status.value } })} />
            ))}
          </Inline>
          <Button label="참고자료 삭제" variant="danger" disabled={mutation.isPending} onPress={() => setDeleting(true)} />
          <ConfirmDialog open={deleting} title="참고자료 삭제" message="선택한 참고자료를 삭제합니다."
            confirmLabel="삭제" busy={mutation.isPending} onCancel={() => setDeleting(false)}
            onConfirm={() => { setDeleting(false); mutation.mutate({ path: `/${selected.id}`, method: 'DELETE' }); }} />
        </>
      ) : null}
      {list.error || mutation.error ? <AppText color="danger">{(mutation.error ?? list.error)?.message}</AppText> : null}
    </Stack>
  );
}
