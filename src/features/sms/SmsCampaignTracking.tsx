import { useSmsCampaignProgress, finishedCampaignStatuses } from './useSmsCampaignProgress';
import { SmsProgressSummary } from './SmsProgressSummary';
import { useRef, useState } from 'react';
import { apiRequest } from '../../api/client';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AppText, Button, Stack } from '../../design-system';
import type { SmsCampaign } from './types';

type Recipient = { customerId: number | null; retryable: boolean };

export function SmsCampaignTracking({ token, campaign, canSend }: { token: string; campaign: SmsCampaign; canSend: boolean }) {
  const [activeId, setActiveId] = useState(campaign.id);
  const [review, setReview] = useState<{ customerIds: number[]; sendableCount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const progress = useSmsCampaignProgress(token, activeId, campaign.status);
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (error) { setNotice(error instanceof Error ? error.message : '발송 결과를 확인하지 못했습니다.'); }
    finally { lock.current = false; setBusy(false); }
  }
  function post<T>(path: string, body: object) {
    return apiRequest<T>(path, { token, method: 'POST', body: JSON.stringify(body) });
  }
  function retryPayload(customerIds: number[]) {
    return { retryCampaignId: campaign.id, customerIds, message: campaign.message,
      senderNumber: campaign.senderNumber, messageType: campaign.messageType };
  }
  const data = progress.data;
  return (
    <Stack gap="xs">
      {data ? <SmsProgressSummary data={data} /> : <AppText>{progress.error?.message ?? '발송 상태를 불러오는 중…'}</AppText>}
      {activeId === campaign.id && data && finishedCampaignStatuses.includes(data.status) && data.failedCount > 0 ? (
        <Button label="실패 대상 재발송 미리보기" loading={busy} onPress={() => void run(async () => {
          const rows = await apiRequest<Recipient[]>(`/api/sms/campaigns/${campaign.id}/recipients`, { token });
          const customerIds = [...new Set(rows.flatMap((row) => row.retryable && row.customerId ? [row.customerId] : []))];
          if (!customerIds.length) { setNotice('재발송 가능한 실패 대상이 없습니다.'); return; }
          const result = await post<{ sendableCount: number }>('/api/sms/campaigns/preview', retryPayload(customerIds));
          setReview({ customerIds, sendableCount: result.sendableCount });
        })} />
      ) : null}
      <ConfirmDialog open={review != null} title="재발송 확인" message={`재발송 가능 ${review?.sendableCount ?? 0}명`}
        busy={busy} confirmLabel={canSend && review?.sendableCount ? '실제 재발송' : '닫기'}
        onCancel={() => setReview(null)} onConfirm={() => {
          if (!canSend || !review?.sendableCount) { setReview(null); return; }
          void run(async () => {
            const created = await post<{ campaignId: number }>('/api/sms/campaigns', retryPayload(review.customerIds));
            setActiveId(created.campaignId);
            setReview(null);
            await post(`/api/sms/campaigns/${created.campaignId}/send`, { previewConfirmed: true });
          });
        }} />
      {notice ? <AppText>{notice}</AppText> : null}
    </Stack>
  );
}
