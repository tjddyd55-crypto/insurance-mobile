import { resolveClaimStrokeTargets, type SignatureStatus } from '../claimStrokeTargets';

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
