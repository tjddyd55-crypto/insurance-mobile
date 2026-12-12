export type SignatureStatus = {
  requestId: number;
  documentRevision?: string;
  documentsReady?: boolean;
  locked?: boolean;
  requiredSigners: { role: string; label: string; personName: string; personKey?: string; missingSigner?: boolean; state: "missing" | "signed" | "stale" }[];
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
