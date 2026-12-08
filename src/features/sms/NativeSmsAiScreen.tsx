import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiRequest } from "../../api/client";
import { useAuth } from "../../auth/AuthProvider";
import { AppHeader } from "../../components/AppHeader";
import { AppText, Button, Card, Screen, Stack, TextField } from "../../design-system";

type Group = {
  id: number; name: string; groupType?: "MANUAL" | "AI"; recipientCount: number;
  appliedConditions?: string[];
};
type Customer = { customerId: number; name: string; canSend: boolean };
type Preview = {
  previewToken: string | null; suggestedGroupName: string; appliedConditions: string[];
  totalCount: number; sendableCount: number; customers: Customer[];
};
type Reference = { id: number; insurer: string; topic: string; summary: string; status: string };
type Rule = {
  id: number; ruleName: string; nextScheduledAt: string | null; isActive: boolean;
  aiRecurring: Record<string, unknown> & { keywords: string[]; sendTime: string; targetType: string; groupId: number | null };
};
type Run = { id: number; scheduledAt: string; messageBody: string; runOutcomeLabel?: string };

export function NativeSmsAiScreen() {
  const { token } = useAuth();
  const cache = useQueryClient();
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [paste, setPaste] = useState("");
  const [group, setGroup] = useState<Group | null>(null);
  const [newRule, setNewRule] = useState(false);
  const [ruleName, setRuleName] = useState("");
  const [senderId, setSenderId] = useState<number | null>(null);
  const [scheduleType, setScheduleType] = useState("weekly");
  const [weekdays, setWeekdays] = useState([1]);
  const [keywords, setKeywords] = useState("");
  const [sendTime, setSendTime] = useState("");
  const [target, setTarget] = useState<Group | null>(null);
  const [rule, setRule] = useState<Rule | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [createKey, setCreateKey] = useState("");
  const [message, setMessage] = useState("");
  const request = <T,>(path: string, body?: object) =>
    apiRequest<T>(path, { token, ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  const groups = useQuery({ queryKey: ["native-sms-groups"], enabled: Boolean(token),
    queryFn: () => request<Group[]>("/api/sms/recipient-groups") });
  const members = useQuery({ queryKey: ["native-sms-group-members", group?.id], enabled: Boolean(token && group),
    queryFn: () => request<{ customers: Customer[] }>(`/api/sms/recipient-groups/${group?.id}/members`) });
  const references = useQuery({ queryKey: ["native-sms-references"], enabled: Boolean(token),
    queryFn: () => request<Reference[]>("/api/sms/ai-reference-materials") });
  const senders = useQuery({
    queryKey: ["native-sms-senders"], enabled: Boolean(token && newRule),
    queryFn: () => request<{ id: number; label: string; senderNumber: string; status: string }[]>("/api/sms/senders"),
  });
  const rules = useQuery({ queryKey: ["native-sms-rules"], enabled: Boolean(token),
    queryFn: () => request<Rule[]>("/api/sms/ai-recurring-rules") });
  const runs = useQuery({ queryKey: ["native-sms-runs", rule?.id], enabled: Boolean(token && rule),
    queryFn: () => request<Run[]>(`/api/sms/ai-recurring-rules/${rule?.id}/occurrences`) });
  const analyze = useMutation({
    mutationFn: () => request<Preview>("/api/sms/recipient-groups/ai/preview", { text: text.trim() }),
    onMutate: () => setPreview(null),
    onSuccess: (value) => { setPreview(value); setName(value.suggestedGroupName); setCreateKey(`native-${Date.now()}-${Math.random().toString(36).slice(2)}`); },
  });
  const create = useMutation({
    mutationFn: () => {
      if (!preview?.previewToken) throw new Error("조건을 먼저 분석해 주세요.");
      return request("/api/sms/recipient-groups/ai/create", {
        name: name.trim(), previewToken: preview.previewToken,
        customerIds: preview.customers.filter((customer) => customer.canSend).map((customer) => customer.customerId),
        idempotencyKey: createKey,
      });
    },
    onSuccess: () => { setPreview(null); void cache.invalidateQueries({ queryKey: ["native-sms-groups"] }); },
  });
  const ingest = useMutation({
    mutationFn: () => request("/api/sms/ai-reference-materials/ingest", { pasteText: paste.trim() }),
    onSuccess: () => { setPaste(""); void cache.invalidateQueries({ queryKey: ["native-sms-references"] }); },
  });
  const generate = useMutation({
    mutationFn: (id: number) => request<{ messageBody: string; generationError: string | null }>(
      `/api/sms/ai-recurring-rules/${id}/preview`, {},
    ),
    onMutate: () => setMessage(""),
    onSuccess: (value) => setMessage(value.generationError ?? value.messageBody),
  });
  const saveRule = useMutation({
    mutationFn: async () => {
      if (!rule || !/^([01]\d|2[0-3]):[0-5]\d$/.test(sendTime)) throw new Error("발송 시간을 확인해 주세요.");
      const values = keywords.split("\n").map((value) => value.trim()).filter(Boolean);
      return apiRequest<Rule>(`/api/sms/ai-recurring-rules/${rule.id}`, {
        token, method: "PATCH", body: JSON.stringify({
          ruleName: rule.ruleName, isActive: rule.isActive,
          aiRecurring: {
            ...rule.aiRecurring, keywords: values, sendTime,
            ...(target ? { groupId: target.id, targetType: target.groupType === "AI" ? "ai_group" : "manual_group" } : {}),
          },
        }),
      });
    },
    onSuccess: (value) => {
      setRule(value);
      setTarget(null);
      setMessage("예약 규칙을 저장했습니다.");
      void cache.invalidateQueries({ queryKey: ["native-sms-rules"] });
    },
  });
  const createRule = useMutation({
    mutationFn: () => {
      if (!target || !senderId) throw new Error("대상 그룹과 발신번호를 선택해 주세요.");
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(new Date());
      const today = ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
      return request<Rule>("/api/sms/ai-recurring-rules", {
        ruleName: ruleName.trim(), isActive: false, aiRecurring: {
          keywords: keywords.split("\n").map((value) => value.trim()).filter(Boolean),
          keywordMode: "rotate", style: "friendly", length: "normal", scheduleType, sendTime,
          weekdays, monthDay: 1, intervalN: 1, anchorStartDate: today, startDate: today,
          endDate: null, sendMode: "confirm", generationMode: "mixed", referencePeriodDays: 30,
          targetType: target.groupType === "AI" ? "ai_group" : "manual_group",
          groupId: target.id, senderNumberId: senderId, occurrenceIndex: 0,
        },
      });
    },
    onSuccess: (value) => {
      setNewRule(false); setRule(value); setTarget(null); setMessage("중지 상태로 저장했습니다.");
      void cache.invalidateQueries({ queryKey: ["native-sms-rules"] });
    },
  });
  const failed = [groups, members, references, rules, runs, analyze, create, ingest, generate, saveRule, senders, createRule].some((item) => item.isError);

  return (
    <>
      <AppHeader title="AI 문자 관리" />
      <Screen scroll>
        <Stack gap="md">
          {failed ? <AppText color="textSecondary">일부 문자 정보를 불러오거나 저장하지 못했습니다.</AppText> : null}
          <Card variant="outlined">
            <Stack gap="sm">
              <AppText variant="heading">AI 그룹 만들기</AppText>
              <TextField label="고객 검색 조건" value={text} multiline editable={!analyze.isPending && !create.isPending}
                onChangeText={(value) => { setText(value); setPreview(null); }} />
              <Button label="조건 분석" disabled={!text.trim() || analyze.isPending || create.isPending}
                loading={analyze.isPending} onPress={() => analyze.mutate()} />
              {preview ? (
                <Stack gap="xs">
                  {preview.appliedConditions.map((condition, index) => <AppText key={index}>{condition}</AppText>)}
                  <AppText>전체 {preview.totalCount}명 · 발송 가능 {preview.sendableCount}명</AppText>
                  <TextField label="그룹 이름" value={name} onChangeText={setName} />
                  <Button label="AI 그룹 저장" loading={create.isPending}
                    disabled={!name.trim() || !preview.previewToken || !preview.customers.some((customer) => customer.canSend)}
                    onPress={() => create.mutate()} />
                </Stack>
              ) : null}
            </Stack>
          </Card>
          <AppText variant="heading">수동·AI 그룹</AppText>
          {groups.data?.map((item) => (
            <Button key={item.id} label={`${item.groupType === "AI" ? "AI" : "수동"} · ${item.name} · ${item.recipientCount}명`}
              variant={group?.id === item.id ? "selected" : "secondary"} onPress={() => setGroup(item)} />
          ))}
          {group?.appliedConditions?.map((condition, index) => <AppText key={index}>{condition}</AppText>)}
          {members.data?.customers.map((customer) => <AppText key={customer.customerId}>{customer.name}</AppText>)}
          <Card variant="outlined">
            <Stack gap="sm">
              <AppText variant="heading">AI 참고자료</AppText>
              <TextField label="참고자료 붙여넣기" multiline value={paste} onChangeText={setPaste} />
              <Button label="분석 및 등록" disabled={!paste.trim()} loading={ingest.isPending} onPress={() => ingest.mutate()} />
              {references.data?.map((reference) => (
                <Stack key={reference.id} gap="xs">
                  <AppText variant="label">{[reference.insurer, reference.topic, reference.status].filter(Boolean).join(" · ")}</AppText>
                  <AppText>{reference.summary}</AppText>
                </Stack>
              ))}
            </Stack>
          </Card>
          <AppText variant="heading">AI 정기 자동발송</AppText>
          <Button label="새 규칙" variant="secondary" disabled={createRule.isPending} onPress={() => {
            setNewRule(true); setRule(null); setRuleName(""); setKeywords(""); setSendTime("10:00");
            setTarget(null); setSenderId(null); setScheduleType("weekly"); setWeekdays([1]); setMessage("");
          }} />
          {newRule ? (
            <Card variant="outlined">
              <Stack gap="xs">
                <TextField label="규칙 이름" value={ruleName} onChangeText={setRuleName} />
                <TextField label="키워드 (줄마다 하나)" value={keywords} onChangeText={setKeywords} multiline />
                <TextField label="발송 시간 (HH:mm)" value={sendTime} onChangeText={setSendTime} />
                {([["daily", "매일"], ["weekly", "매주"]] as const).map(([value, label]) => (
                  <Button key={value} label={label} variant={scheduleType === value ? "selected" : "secondary"}
                    onPress={() => setScheduleType(value)} />
                ))}
                {scheduleType === "weekly" ? ["일", "월", "화", "수", "목", "금", "토"].map((label, day) => (
                  <Button key={day} label={`${label}요일`} variant={weekdays.includes(day) ? "selected" : "secondary"}
                    onPress={() => setWeekdays((days) => days.includes(day) ? days.filter((value) => value !== day) : [...days, day])} />
                )) : null}
                <AppText variant="label">대상 그룹</AppText>
                {groups.data?.map((item) => <Button key={item.id} label={item.name}
                  variant={target?.id === item.id ? "selected" : "secondary"} onPress={() => setTarget(item)} />)}
                <AppText variant="label">발신번호</AppText>
                {senders.data?.filter((item) => ["verified", "test_passed"].includes(item.status)).map((item) => (
                  <Button key={item.id} label={item.label || item.senderNumber}
                    variant={senderId === item.id ? "selected" : "secondary"} onPress={() => setSenderId(item.id)} />
                ))}
                <Button label="중지 상태로 저장" loading={createRule.isPending}
                  disabled={!ruleName.trim() || !keywords.trim() || !target || !senderId || (scheduleType === "weekly" && !weekdays.length) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(sendTime)}
                  onPress={() => createRule.mutate()} />
              </Stack>
            </Card>
          ) : null}
          {rules.data?.map((item) => (
            <Button key={item.id} variant={rule?.id === item.id ? "selected" : "secondary"}
              label={`${item.ruleName} · ${item.isActive ? "사용 중" : "중지"}`}
              disabled={generate.isPending || saveRule.isPending} onPress={() => {
                setNewRule(false); setRule(item); setMessage(""); setKeywords(item.aiRecurring.keywords.join("\n"));
                setSendTime(item.aiRecurring.sendTime); setTarget(null);
              }} />
          ))}
          {rule ? (
            <Stack gap="sm">
              <TextField label="키워드 (줄마다 하나)" multiline value={keywords} onChangeText={setKeywords} editable={!saveRule.isPending} />
              <TextField label="발송 시간 (HH:mm)" value={sendTime} onChangeText={setSendTime} editable={!saveRule.isPending} />
              <AppText variant="label">대상 그룹 변경</AppText>
              {groups.data?.map((item) => (
                <Button key={item.id} label={item.name} variant={(target?.id ?? rule.aiRecurring.groupId) === item.id ? "selected" : "secondary"}
                  disabled={saveRule.isPending} onPress={() => setTarget(item)} />
              ))}
              <Button label="규칙 수정 저장" loading={saveRule.isPending}
                disabled={!/^([01]\d|2[0-3]):[0-5]\d$/.test(sendTime)} onPress={() => saveRule.mutate()} />
              <Button label="문자 미리보기" loading={generate.isPending} onPress={() => generate.mutate(rule.id)} />
              {message ? <AppText>{message}</AppText> : null}
              <AppText variant="heading">발송내역</AppText>
              {runs.data?.map((item) => (
                <Card key={item.id} variant="outlined">
                  <AppText>{item.scheduledAt} · {item.runOutcomeLabel ?? "처리 기록"}</AppText>
                  <AppText>{item.messageBody}</AppText>
                </Card>
              ))}
            </Stack>
          ) : null}
        </Stack>
      </Screen>
    </>
  );
}
