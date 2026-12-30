import type { InsurerSite } from '../../insurer-sites/types';
import {
  resolveAccountVaultInsurerLogoPath,
  resolveAccountVaultInsurerLogoUrl,
} from '../accountVaultInsurerLogo';

function site(partial: Partial<InsurerSite> & Pick<InsurerSite, 'name' | 'category'>): InsurerSite {
  return {
    id: partial.id ?? 1,
    category: partial.category,
    name: partial.name,
    logoPath: partial.logoPath ?? '/assets/insurers/sample.png',
    salesUrl: '',
    homepageUrl: '',
    disclosureUrl: '',
    claimUrl: '',
    sortOrder: 0,
    isActive: partial.isActive ?? true,
  };
}

describe('accountVaultInsurerLogo', () => {
  const lifeSites: InsurerSite[] = [
    site({ id: 10, name: '교보생명', category: 'life', logoPath: '/assets/insurers/kyobo_life.png' }),
    site({ id: 11, name: '농협생명', category: 'life', logoPath: '/assets/insurers/nh_life.png' }),
    site({ id: 12, name: 'iM라이프', category: 'life', logoPath: '/assets/insurers/im_life.png' }),
  ];

  const nonLifeSites: InsurerSite[] = [
    site({
      id: 20,
      name: 'MG손해보험',
      category: 'non_life',
      logoPath: '/assets/insurers/mg_insurance.png',
    }),
    site({ id: 21, name: '라이나손보', category: 'non_life', logoPath: '' }),
  ];

  test('matches 교보생명 on life category', () => {
    expect(
      resolveAccountVaultInsurerLogoPath('교보생명', lifeSites, 'life'),
    ).toBe('/assets/insurers/kyobo_life.png');
  });

  test('matches 농협생명 via nh농협생명 alias', () => {
    expect(
      resolveAccountVaultInsurerLogoPath('NH농협생명', lifeSites, 'life'),
    ).toBe('/assets/insurers/nh_life.png');
  });

  test('does not match life insurer when only non_life sites are provided', () => {
    expect(resolveAccountVaultInsurerLogoPath('교보생명', nonLifeSites, 'non_life')).toBeUndefined();
  });

  test('returns undefined for inactive or duplicate site matches', () => {
    const duplicate = [
      site({ id: 1, name: '교보생명', category: 'life' }),
      site({ id: 2, name: '교보생명', category: 'life' }),
    ];
    expect(resolveAccountVaultInsurerLogoPath('교보생명', duplicate, 'life')).toBeUndefined();

    const inactive = [site({ id: 1, name: '교보생명', category: 'life', isActive: false })];
    expect(resolveAccountVaultInsurerLogoPath('교보생명', inactive, 'life')).toBeUndefined();
  });

  test('rejects external logo paths', () => {
    const external = [
      site({
        name: '교보생명',
        category: 'life',
        logoPath: 'https://cdn.example/logo.png',
      }),
    ];
    expect(resolveAccountVaultInsurerLogoPath('교보생명', external, 'life')).toBeUndefined();
  });

  test('MG and 예별 aliases use yebyeol brand override', () => {
    expect(resolveAccountVaultInsurerLogoPath('MG손해보험', nonLifeSites, 'non_life')).toBe(
      '/assets/insurers/yebyeol_insurance.png',
    );
    expect(resolveAccountVaultInsurerLogoPath('예별손보', nonLifeSites, 'non_life')).toBe(
      '/assets/insurers/yebyeol_insurance.png',
    );
  });

  test('non_life 라이나손보 supplement when site has no path', () => {
    expect(resolveAccountVaultInsurerLogoPath('라이나손해보험', nonLifeSites, 'non_life')).toBe(
      '/assets/insurers/lina_insurance.png',
    );
  });

  test('iM라이프 uses site logo when exactly one active match exists', () => {
    expect(resolveAccountVaultInsurerLogoPath('아이엠라이프', lifeSites, 'life')).toBe(
      '/assets/insurers/im_life.png',
    );
  });

  test('iM라이프 falls back to text when no site match', () => {
    expect(resolveAccountVaultInsurerLogoPath('iM라이프', [], 'life')).toBeUndefined();
  });

  test('resolveAccountVaultInsurerLogoUrl only returns self-hosted URLs', () => {
    const url = resolveAccountVaultInsurerLogoUrl('교보생명', lifeSites, 'life');
    expect(url).toMatch(/\/assets\/insurers\/kyobo_life\.png$/);
    expect(
      resolveAccountVaultInsurerLogoUrl('교보생명', [
        site({
          name: '교보생명',
          category: 'life',
          logoPath: 'https://evil.example/logo.png',
        }),
      ], 'life'),
    ).toBeNull();
  });
});