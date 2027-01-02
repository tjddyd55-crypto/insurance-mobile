export type SignatureStatus = {
  requestId: number;
  documentRevision?: string;
  documentsReady?: boolean;
  locked?: boolean;
  requiredSigners: {
    role: string;
    label: string;
    personName: string;
    personKey?: string;
    missingSigner?: boolean;
    unifiedWithRole?: string;
    signedBy?: string;
    state: "missing" | "signed" | "stale";
  }[];
};
export type PersonTarget = { requestId: number; revision: string; state: string };
export type Signer = {
  personKey: string;
  role: string;
  label: string;
  personName: string;
  targets: PersonTarget[];
};

export function resolveClaimStrokeTargets(person: Signer, targets: PersonTarget[], requests: SignatureStatus[]) {
  const matches = requests.flatMap(row => {
    const revision = row.documentRevision;
    if (row.locked || !row.documentsReady || !revision) return [];
    return row.requiredSigners.filter(signer => !signer.missingSigner && signer.personKey &&
      signer.role === person.role && signer.personName.trim() === person.personName.trim() &&
      (!targets.length ? signer.state !== "signed" : signer.personKey === person.personKey))
      .map(signer => ({ signer, target: { requestId: row.requestId, revision, state: signer.state } }));
  });
  const applicable = targets.length ? matches.filter(match => targets.some(target =>
    target.requestId === match.target.requestId && target.revision === match.target.revision)) : matches;
  const signerKeys = new Set(applicable.map(match => match.signer.personKey));
  const personKey = applicable[0]?.signer.personKey;
  if (!personKey || signerKeys.size !== 1 || (targets.length && applicable.length !== targets.length)) {
    throw new Error("서명 대상자 또는 문서가 변경되었습니다. 다시 확인해 주세요.");
  }
  return { person: { ...person, personKey }, targets: applicable.map(match => match.target) };
}

export function verifyUploadedSignatures(rows: SignatureStatus[], uploads: {person: Signer; targets: PersonTarget[]}[]) {
  for (const {person, targets} of uploads) {
    for (const target of targets) {
      const row = rows.find(item => item.requestId === target.requestId);
      const match = row?.requiredSigners.find(item =>
        item.role === person.role && item.personKey === person.personKey);
      if (row?.documentRevision !== target.revision || !match || match.missingSigner || match.state !== "signed") {
        throw new Error(person.label + " 서명 저장을 확인하지 못했습니다. 입력한 서명은 유지됩니다. 전송 상태를 확인하고 다시 저장해 주세요.");
      }
      if (person.role === "contractor") {
        const unified = row?.requiredSigners.filter(item => item.unifiedWithRole === "contractor") ?? [];
        for (const signer of unified) {
          if (signer.missingSigner || signer.state !== "signed") {
            throw new Error(person.label + " 서명 저장을 확인하지 못했습니다. 입력한 서명은 유지됩니다. 전송 상태를 확인하고 다시 저장해 주세요.");
          }
        }
      }
    }
  }
}

export function strokesWithoutRole<T extends { person: { role: string } }>(
  strokes: Record<string, T>,
  role: string,
): Record<string, T> {
  return Object.fromEntries(Object.entries(strokes).filter(([, stroke]) => stroke.person.role !== role));
}

export function contractorRemoteSignatureIncomplete(
  person: Signer,
  requests: SignatureStatus[] | undefined,
): boolean {
  if (person.role !== "contractor" || !person.targets.length) return false;
  const requestIds = new Set(person.targets.map(target => target.requestId));
  return (requests ?? []).some(row => requestIds.has(row.requestId) &&
    row.requiredSigners.some(signer =>
      signer.unifiedWithRole === "contractor" && (signer.state !== "signed" || signer.missingSigner)));
}

export function signatureBlockers(rows: SignatureStatus[], companies: {id:number;companyName:string|null}[]) {
  const issues = new Set<string>();
  for (const row of rows) {
    if (!row.documentsReady || row.locked) continue;
    const company = companies.find(item => item.id === row.requestId)?.companyName;
    for (const signer of row.requiredSigners) {
      if (signer.state === "signed" && !signer.missingSigner) continue;
      const reason = signer.missingSigner
        ? (signer.role === "guardian" ? "법정대리인 확인 필요" : "서명자 정보 확인 필요")
        : signer.state === "stale" ? "문서 변경으로 재서명 필요" : "서명 미완료";
      issues.add((company ? company + " · " : "") + signer.label + " " + reason);
    }
  }
  return [...issues].join("\n");
}
