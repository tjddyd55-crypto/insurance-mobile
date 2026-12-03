import {
  buildTelHref,
  categoryOf,
  companyMatches,
  formatPhone,
  normalizeCompanyDirectoryEntry,
  normalizePhone,
} from '../insuranceContactsModel';

describe('insuranceContactsModel', () => {
  const entry = normalizeCompanyDirectoryEntry({ id: 1, name: '현대해상', category: 'NON_LIFE', customer_center: '1588-5656', contacts: [{ id: 2, name: '홍길동', position: '설계매니저', phone: '010 1234 5678' }] })!;
  test('normalizes and filters the operating directory contract', () => {
    expect(categoryOf(entry)).toBe('NON_LIFE');
    expect(companyMatches(entry, '홍길동')).toBe(true);
    expect(companyMatches(entry, '12345678')).toBe(true);
  });
  test('formats and sanitizes phone numbers', () => {
    expect(formatPhone('01012345678')).toBe('010-1234-5678');
    expect(formatPhone('15885656')).toBe('1588-5656');
    expect(formatPhone('15771234')).toBe('1577-1234');
    expect(formatPhone('0212345678')).toBe('02-1234-5678');
    expect(formatPhone('1588-5656')).toBe('1588-5656');
    expect(normalizePhone('02-1234-5678')).toBe('0212345678');
    expect(buildTelHref('010-1234-5678')).toBe('tel:01012345678');
  });
});

test('general request details are normalized and searchable independently', () => {
  const general = normalizeCompanyDirectoryEntry({ id: 3, name: '삼성화재 일반', category: 'GENERAL', general: { description: '일반보험 설계의뢰 정보\n담당자명: "담당자A"\n업무 안내 및 특이사항: "필수서류"', phone: '', fax: '0505-123-4567', email: 'example@example.com' } })!;
  expect(categoryOf(general)).toBe('GENERAL');
  expect(general.general?.fax).toBe('0505-123-4567');
  expect(companyMatches(general, '담당자A')).toBe(true);
  expect(companyMatches(general, '필수서류')).toBe(true);
  expect(companyMatches(general, 'example@example.com')).toBe(true);
});
