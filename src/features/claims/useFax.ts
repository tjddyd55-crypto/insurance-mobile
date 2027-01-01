import { apiRequest } from "../../api/client";
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
type Job = {
  id: string;
  company: string;
  request_id: number;
  status: string;
  sent: number;
  pages: number;
  reason: string | null;
  recipient: string;
  revision: string;
  created_at: string;
  completed_at: string | null;
};
export type FaxDoc = {
  company: string;
  request: number;
  pages: number;
  revision: string;
  recipient: string;
  last?: Job;
};
type Data = {
  enabled: boolean;
  realSend?: boolean;
  mockMode?: boolean;
  provider?: string;
  unit?: number;
  costConfirmed?: boolean;
  docs?: FaxDoc[];
  history?: Job[];
};
export const SEND_BLOCKED_NOTICE =
  "현재 실제 팩스 발송 준비 중입니다(팝빌 운영전환 승인 대기). 승인 완료 후 실제 발송이 가능합니다.";
export const labels: Record<string, string> = {
  QUEUED: "발송 대기",
  PROCESSING: "처리 중",
  ACCEPTED: "요청 접수",
  SENDING: "전송 중",
  SUCCESS: "발송 성공",
  FAILED: "발송 실패",
  PARTIAL_SUCCESS: "부분 성공",
  UNKNOWN: "결과 확인 중",
  CANCELED: "취소",
};
export const locked = (d: FaxDoc) => !!d.last && !d.last.completed_at;
export const status = (d: FaxDoc) => (d.last ? labels[d.last.status] : "미발송");
export function useFax(
  token: string,
  id: number,
  version: string,
  openFlowNonce = 0,
) {
  const path = "/api/insurance-claim/cases/" + id + "/faxes";
  const [data, setData] = useState<Data>();
  const [selected, set] = useState<FaxDoc[]>([]);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, reload] = useState(0);
  const prevOpenFlowNonce = useRef(openFlowNonce);
  useLayoutEffect(() => {
    if (openFlowNonce > 0 && openFlowNonce !== prevOpenFlowNonce.current) {
      prevOpenFlowNonce.current = openFlowNonce;
      setLoading(true);
      fail("");
    }
  }, [openFlowNonce]);
  useEffect(() => {
    let ignore = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      setLoading(true);
      fail("");
      try {
        const result = await apiRequest<Data>(path, { token });
        if (ignore) return;
        setData(result);
        if (result.history?.some((j) => !j.completed_at))
          timer = setTimeout(read, 4000);
      } catch {
        if (!ignore) fail("팩스 상태를 조회하지 못했습니다.");
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    void read();
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [token, path, version, refresh, openFlowNonce]);
  const docs = data?.docs ?? [];
  const enabled = data?.enabled;
  const mockMode = data?.mockMode === true;
  const realSend = data?.realSend;
  const sendBlocked =
    enabled === true && !mockMode && realSend !== true;
  const ready = selected.filter((d) => d.recipient.trim());
  const invalid = ready.some(
    (d) =>
      !/^0(?:2\d{7,8}|(?:3[1-3]|4[1-4]|5[1-5]|6[1-4]|70)\d{7,8}|50\d{8,9})$/.test(
        d.recipient
          .replace(/[\s-]/g, "")
          .replace(/^\+82\(0\)/, "0")
          .replace(/^\+82/, "0"),
      ),
  );
  const send = async () => {
    if (sendBlocked || !ready.length || invalid || busy) return;
    wait(true);
    fail("");
    try {
      await apiRequest(path, {
        token,
        method: "POST",
        body: JSON.stringify({
          confirmed: true,
          items: ready.map((d) => ({
            request: d.request,
            revision: d.revision,
            recipient: d.recipient,
            previous: d.last?.id,
            resend: !!d.last,
          })),
        }),
      });
      reload((n) => n + 1);
      return true;
    } catch (e) {
      fail(e instanceof Error ? e.message : "요청 실패");
      reload((n) => n + 1);
    } finally {
      wait(false);
    }
  };
  const begin = useCallback((items: FaxDoc[]) => {
    fail("");
    set(items.filter((d) => !locked(d)));
  }, []);
  const sendKind = mockMode ? "모의 발송" : "팩스 발송";
  return {
    docs,
    history: data?.history ?? [],
    enabled,
    mockMode,
    realSend,
    provider: data?.provider,
    unit: data?.unit,
    costConfirmed: data?.costConfirmed,
    sendBlocked,
    selected,
    set,
    ready,
    invalid,
    busy,
    error,
    loading,
    send,
    begin,
    message:
      ready.length +
      "개 보험회사 " +
      sendKind +
      " · 번호 미입력 " +
      (selected.length - ready.length) +
      "곳 제외" +
      (ready.some((d) => d.last) ? " · 재발송 포함" : ""),
  };
}
