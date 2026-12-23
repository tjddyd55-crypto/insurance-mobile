import { buildKakaoCustomerCopyText } from '../customerCopyText';
import type { CustomerRecord } from '../types';

function customer(
  partial: Partial<CustomerRecord> & Pick<CustomerRecord, 'id' | 'name'>,
): CustomerRecord {
  const { id, name, notes: notesOverride, ...rest } = partial;
  return {
    id,
    userId: 'u1',
    name,
    ssn: '',
    gender: null,
    insuranceAge: null,
    isDriver: null,
    carType: '',
    notes: {
      items: [],
      insuranceHistory: '',
      accountNumber: '',
      treatmentHistoryNote: '',
      medicationHistoryNote: '',
      ...notesOverride,
    },
    phone: '',
    carrier: '',
    address: '',
    height: '',
    weight: '',
    job: '',
    driving: '',
    medical: partial.medical ?? '',
    carNumber: '',
    carModel: '',
    carYear: '',
    renewalDate: '',
    isFavorite: false,
    smsOptOut: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    nextAgeDate: null,
    ...rest,
  };
}

const MEDICAL_HINT = '(질병명, 치료기간, 현재 상태를 적어 주세요)';

function medicalSectionFromCopyText(copyText: string): string {
  const marker = `${MEDICAL_HINT}\n`;
  const index = copyText.indexOf(marker);
  if (index === -1) {
    throw new Error('copy text missing medical hint marker');
  }
  return copyText.slice(index + marker.length).trim();
}

describe('buildKakaoCustomerCopyText medical history', () => {
  it('uses only new note fields when treatment history is present', () => {
    const copyText = buildKakaoCustomerCopyText(
      customer({
        id: 1,
        name: '테스트',
        notes: {
          items: [],
          insuranceHistory: '',
          accountNumber: '',
          treatmentHistoryNote: '  슬관절 수술  ',
          medicationHistoryNote: '',
        },
        medical: '예전 병력 텍스트',
      }),
    );

    expect(medicalSectionFromCopyText(copyText)).toBe('슬관절 수술');
    expect(copyText).not.toContain('예전 병력 텍스트');
  });

  it('does not mix legacy medical when new fields are populated', () => {
    const legacy = '2018년 맹장 수술, 현재 이상 없음';
    const copyText = buildKakaoCustomerCopyText(
      customer({
        id: 2,
        name: '테스트',
        notes: {
          items: [],
          insuranceHistory: '',
          accountNumber: '',
          treatmentHistoryNote: '최근 감기 입원',
          medicationHistoryNote: '혈압약 복용',
        },
        medical: legacy,
      }),
    );

    const medical = medicalSectionFromCopyText(copyText);
    expect(medical).toBe('최근 감기 입원\n\n혈압약 복용');
    expect(medical).not.toContain(legacy);
  });

  it('falls back to legacy medical when both new fields are empty', () => {
    const legacy = ' 과거 치료 이력 ';
    const copyText = buildKakaoCustomerCopyText(
      customer({
        id: 3,
        name: '테스트',
        medical: legacy,
      }),
    );

    expect(medicalSectionFromCopyText(copyText)).toBe('과거 치료 이력');
  });

  it('joins both new fields with blank line when both are present', () => {
    const copyText = buildKakaoCustomerCopyText(
      customer({
        id: 4,
        name: '테스트',
        notes: {
          items: [],
          insuranceHistory: '',
          accountNumber: '',
          treatmentHistoryNote: '치료 A',
          medicationHistoryNote: '약물 B',
        },
      }),
    );

    expect(medicalSectionFromCopyText(copyText)).toBe('치료 A\n\n약물 B');
  });
});