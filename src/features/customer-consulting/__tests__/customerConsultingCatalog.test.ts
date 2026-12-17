import { CUSTOMER_CONSULTING_FEATURES } from '../customerConsultingCatalog';

describe('customer consulting menu', () => {
  it('exposes the three native consulting screens', () => {
    expect(CUSTOMER_CONSULTING_FEATURES.map((feature) => feature.label)).toEqual([
      '내 바인더',
      '시뮬레이션',
      '모바일 명함',
    ]);
    expect(CUSTOMER_CONSULTING_FEATURES.map((feature) => feature.legacyWebPath)).toEqual([
      '/personal-binders',
      '/coverage-simulator',
      '/profile/mobile-card',
    ]);
    expect(CUSTOMER_CONSULTING_FEATURES.every((feature) => feature.nativePath.startsWith('/customer-consulting/'))).toBe(true);
  });
});
