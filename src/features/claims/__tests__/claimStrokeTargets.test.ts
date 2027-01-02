import {
  contractorRemoteSignatureIncomplete,
  strokesWithoutRole,
  resolveClaimStrokeTargets,
  signatureBlockers,
  verifyUploadedSignatures,
  type SignatureStatus,
  type Signer,
} from '../claimStrokeTargets';

const person = { role: 'insured', label: '피보험자', personName: '홍길동', personKey: 'local', targets: [] };
const status = (requestId: number, key: string, state: 'missing' | 'signed' = 'missing'): SignatureStatus => ({
  requestId, documentRevision: 'v1', documentsReady: true,
  requiredSigners: [{ ...person, personKey: key, state }],
});

test('binds a new local stroke only to matching unsigned documents', () => {
  const result = resolveClaimStrokeTargets(person, [], [
    status(1, 'same'), status(2, 'same', 'signed'), { ...status(3, 'same'), locked: true },
  ]);
  expect(result.person.personKey).toBe('same');
  expect(result.targets.map(row => row.requestId)).toEqual([1]);
});

test('rejects ambiguous signers and any mismatch with previously loaded revisions', () => {
  expect(() => resolveClaimStrokeTargets(person, [], [status(1, 'one'), status(2, 'two')])).toThrow();
  expect(() => resolveClaimStrokeTargets({ ...person, personKey: 'same' },
    [{ requestId: 1, revision: 'old', state: 'missing' }], [status(1, 'same')])).toThrow();
});

test('통합 법정대리인 서명은 계약자 업로드 후 양쪽 서명 상태를 검증한다', () => {
  const contractor = { role: 'contractor', label: '계약자', personName: '부모', personKey: 'c', targets: [] };
  const uploads = [{ person: contractor, targets: [{ requestId: 1, revision: 'v1', state: 'missing' }] }];
  const row: SignatureStatus = {
    requestId: 1, documentRevision: 'v1', documentsReady: true,
    requiredSigners: [
      { ...contractor, state: 'signed' },
      {
        role: 'guardian', label: '법정대리인', personName: '부모', personKey: 'g', state: 'signed',
        unifiedWithRole: 'contractor',
      },
    ],
  };
  expect(() => verifyUploadedSignatures([row], uploads)).not.toThrow();
  expect(() => verifyUploadedSignatures([{
    ...row,
    requiredSigners: [
      row.requiredSigners[0],
      { ...row.requiredSigners[1], state: 'missing' },
    ],
  }], uploads)).toThrow();
});

test('교체되거나 숨겨진 법정대리인 역할의 대기 서명만 제거한다', () => {
  type Row = { person: { role: string }; png: string };
  const strokes: Record<string, Row> = {
    guardian: { person: { role: 'guardian' }, png: 'g' },
    insured: { person: { role: 'insured' }, png: 'i' },
  };
  expect(strokesWithoutRole(strokes, 'guardian')).toEqual({ insured: strokes.insured });
  expect(strokesWithoutRole(strokes, 'insured')).toEqual({ guardian: strokes.guardian });
});

test('계약자는 서명 완료 후에도 통합 법정대리인 미완이면 비대면 재발급이 필요하다', () => {
  const contractor: Signer = {
    role: 'contractor',
    label: '계약자·법정대리인',
    personName: '부모',
    personKey: 'c',
    targets: [{ requestId: 1, revision: 'v1', state: 'signed' }],
  };
  const complete: SignatureStatus[] = [{
    requestId: 1, documentRevision: 'v1', documentsReady: true,
    requiredSigners: [
      { role: 'contractor', label: '계약자', personName: '부모', personKey: 'c', state: 'signed' },
      {
        role: 'guardian', label: '법정대리인', personName: '부모', personKey: 'g', state: 'signed',
        unifiedWithRole: 'contractor',
      },
    ],
  }];
  const pendingGuardian: SignatureStatus[] = [{
    ...complete[0],
    requiredSigners: [
      complete[0].requiredSigners[0],
      { ...complete[0].requiredSigners[1], state: 'missing' },
    ],
  }];
  expect(contractorRemoteSignatureIncomplete(contractor, pendingGuardian)).toBe(true);
  expect(contractorRemoteSignatureIncomplete(contractor, complete)).toBe(false);
});

test('법정대리인 누락 시 확인 안내 문구를 구분한다', () => {
  const row: SignatureStatus = {
    requestId: 2, documentRevision: 'v1', documentsReady: true,
    requiredSigners: [{
      role: 'guardian', label: '법정대리인', personName: '', personKey: 'g', state: 'missing', missingSigner: true,
    }],
  };
  expect(signatureBlockers([row], [{ id: 2, companyName: '테스트생명' }])).toBe('테스트생명 · 법정대리인 법정대리인 확인 필요');
});
