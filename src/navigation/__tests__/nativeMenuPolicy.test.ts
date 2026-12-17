import { Platform } from 'react-native';
import type { AuthUser, UserRole } from '../../api/authApi';
import { isBillingAllowedNativePath } from '../../features/billing/billingAccessPolicy';
import { resolveEntitlementMenuNavigationPath } from '../../features/entitlements/featureEntitlementGuard';
import {
  buildNativeMenuForSession,
  canAccessNativeEducationSchedule,
  isExpiredNativePathAllowed,
  isPublicAccountGaOnlyPath,
  type NativeMenuCapabilities,
} from '../nativeMenuPolicy';

const capabilities: NativeMenuCapabilities = {
  isTeamOwner: false,
  dynamicNewsletterBoards: undefined,
};

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'user-1',
    username: 'designer01',
    role: 'USER',
    gaId: 1,
    gaCode: 'TEST',
    gaName: 'Test GA',
    companyId: null,
    displayName: '테스트 사용자',
    teamId: 'team-1',
    tenantCode: '',
    subscription: {
      plan: 'FREE',
      effectiveStatus: 'ACTIVE',
      startedAt: null,
      expiresAt: null,
      remainingDays: null,
      reason: 'free',
      policyActive: true,
    },
    ...overrides,
  };
}

function labels(menu: ReturnType<typeof buildNativeMenuForSession>): string[] {
  return menu.flatMap((section) => section.children.map((child) => child.label));
}

describe('native session menu policy', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
    process.env.EXPO_PUBLIC_FREE_LAUNCH_HIDE_BILLING_UI = 'false';
    process.env.EXPO_PUBLIC_BILLING_REVIEW_ACCESS_ENABLED = 'true';
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(() => {
    process.env = originalEnv;
  });

  test('keeps the USER section and link order aligned with Web', () => {
    const menu = buildNativeMenuForSession(user(), capabilities);
    expect(menu.map((section) => section.label)).toEqual([
      '일정관리',
      '고객관리',
      '고객 상담',
      '소식지',
      '청구하기',
      '문자 발송',
      '메모',
      '팀관리',
      '업무편의',
      '내정보',
    ]);
    expect(labels(menu)).toEqual([
      '일정 관리', '오늘의 TA', '할일', '알림', '교육일정',
      '고객리스트', '고객 지도', '고객소식지',
      '내 바인더', '시뮬레이션', '모바일 명함',
      '원수사소식지', '손해사정사 소식지',
      '신규 청구', '청구내역', '고객앱 청구', '문자 발송', '메모',
      '팀원리스트', '팀 게시판', '팀 자료',
      '원수사 연락처', '보험사 계정관리', '설계사이트', '카드 수납', '자료 공유',
      '내 저장공간', '내정보관리', '쿠폰 적용', '문의요청',
    ]);
  });

  test.each<UserRole>([
    'INSURER_MANAGER',
    'LOSS_ADJUSTER',
  ])('does not expose unsupported Web-only routes to %s', (role) => {
    expect(buildNativeMenuForSession(user({ role }), capabilities)).toEqual([]);
  });

  test('does not expose the USER CRM menu to a SUPER_ADMIN session', () => {
    const menu = buildNativeMenuForSession(user({ role: 'SUPER_ADMIN' }), {
      isTeamOwner: false,
      dynamicNewsletterBoards: undefined,
    });

    expect(menu).toEqual([]);
    expect(canAccessNativeEducationSchedule(user({ role: 'SUPER_ADMIN' }))).toBe(false);
  });

  test('exposes only education schedule to GA_ADMIN', () => {
    const menu = buildNativeMenuForSession(user({ role: 'GA_ADMIN' }), { ...capabilities, isTeamOwner: true });
    expect(menu.map((section) => section.label)).toEqual(['업무편의']);
    expect(labels(menu)).toEqual(['교육일정']);
    expect(menu[0].children[0]).toMatchObject({ nativePath: '/education-schedule', mode: 'NATIVE' });
  });

  test('exposes education schedule and insurer contacts to GA_STAFF in the same section', () => {
    const menu = buildNativeMenuForSession(user({ role: 'GA_STAFF' }), { ...capabilities, isTeamOwner: true });
    expect(menu.map((section) => section.label)).toEqual(['업무편의']);
    expect(labels(menu)).toEqual(['교육일정', '원수사 연락처']);
    expect(menu[0].children.map((child) => child.nativePath)).toEqual([
      '/education-schedule',
      '/insurance/contacts',
    ]);
  });

  test('excludes education schedule for a public USER', () => {
    const publicUser = user({ gaCode: 'GENERAL', gaName: '공용' });
    expect(canAccessNativeEducationSchedule(publicUser)).toBe(false);
    const menu = buildNativeMenuForSession(publicUser, capabilities);
    expect(labels(menu)).not.toContain('교육일정');
    const convenience = menu.find((section) => section.id === 'convenience');
    expect(convenience?.children.map((child) => child.id)).toEqual([
      'insurance-contacts',
      'account-credentials',
      'insurer-sites',
      'premium-payments',
      'material-shares',
    ]);
  });

  test('injects team management only for the team owner', () => {
    expect(labels(buildNativeMenuForSession(user(), capabilities))).not.toContain('팀 관리');
    const ownerMenu = buildNativeMenuForSession(user(), {
      ...capabilities,
      isTeamOwner: true,
    });
    expect(ownerMenu.find((section) => section.id === 'team')?.children.map((item) => item.label)).toEqual([
      '팀원리스트',
      '팀 게시판',
      '팀 자료',
      '팀 관리',
    ]);
  });

  test('injects dynamic newsletter boards while keeping loss-adjuster on fixed path', () => {
    const menu = buildNativeMenuForSession(user(), {
      ...capabilities,
      dynamicNewsletterBoards: [
        { label: '보상 실무 자료', slug: 'loss', boardScope: 'ga', systemKey: 'LOSS_ADJUSTER' },
        { label: '영진서울중앙', slug: 'yeongjin', boardScope: 'ga' },
      ],
    });
    expect(labels(menu)).toContain('보상 실무 자료');
    expect(labels(menu)).not.toContain('손해사정사 소식지');
    expect(labels(menu)).toContain('영진서울중앙');
    const yeongjin = menu
      .flatMap((section) => section.children)
      .find((child) => child.id === 'newsletter-board-yeongjin');
    expect(yeongjin?.nativePath).toBe('/portal/boards/yeongjin');
  });

  test('hides adjuster-news when loaded boards omit LOSS_ADJUSTER', () => {
    const menu = buildNativeMenuForSession(user(), {
      isTeamOwner: false,
      dynamicNewsletterBoards: [{ label: '영진', slug: 'yeongjin', boardScope: 'ga' }],
    });
    expect(labels(menu)).not.toContain('손해사정사 소식지');
    expect(labels(menu)).toContain('영진');
  });

  test('limits expired sessions to profile, billing, and inquiry routes', () => {
    const menu = buildNativeMenuForSession(user({
      subscription: {
        plan: 'EXPIRED',
        effectiveStatus: 'EXPIRED',
        startedAt: null,
        expiresAt: null,
        remainingDays: 0,
        reason: 'forced-expired',
        policyActive: true,
      },
    }), capabilities);
    expect(labels(menu)).toEqual(['내정보관리', '쿠폰 적용', '문의요청']);
    expect(isExpiredNativePathAllowed('/billing')).toBe(true);
    expect(isExpiredNativePathAllowed('/customers')).toBe(false);
  });

  test.each([
    { plan: 'PAID' as const, expiresAt: null, remainingDays: null },
    { plan: 'TRIAL' as const, expiresAt: '2099-12-31T23:59:59.000Z', remainingDays: 30 },
  ])(
    'keeps the complete CRM menu for $plan subscriptions',
    ({ plan, expiresAt, remainingDays }) => {
      const menu = buildNativeMenuForSession(user({
        subscription: {
          plan,
          effectiveStatus: 'ACTIVE',
          startedAt: null,
          expiresAt,
          remainingDays,
          reason: 'test',
          policyActive: true,
        },
      }), capabilities);
      expect(menu).toHaveLength(10);
      // Paid and trial users have the same mobile CRM menu.
      expect(labels(menu)).toEqual([
        '일정 관리', '오늘의 TA', '할일', '알림', '교육일정',
        '고객리스트', '고객 지도', '고객소식지',
        '내 바인더', '시뮬레이션', '모바일 명함',
        '원수사소식지', '손해사정사 소식지',
        '신규 청구', '청구내역', '고객앱 청구', '문자 발송', '메모',
        '팀원리스트', '팀 게시판', '팀 자료',
        '원수사 연락처', '보험사 계정관리', '설계사이트', '카드 수납', '자료 공유',
        '내 저장공간', '내정보관리', '쿠폰 적용', '문의요청',
      ]);
      expect(labels(menu)).toContain('문자 발송');
    },
  );

  test('keeps coupons available during free launch for ordinary and review accounts', () => {
    process.env.EXPO_PUBLIC_FREE_LAUNCH_HIDE_BILLING_UI = 'true';
    expect(labels(buildNativeMenuForSession(user(), capabilities))).toContain('쿠폰 적용');
    expect(labels(buildNativeMenuForSession(user({
      username: 'google_review',
      gaCode: '',
    }), capabilities))).toContain('쿠폰 적용');
  });

  test.each(['ios', 'android'] as const)('applies coupon and locked-menu policy on %s', (platform) => {
    jest.replaceProperty(Platform, 'OS', platform);
    process.env.EXPO_PUBLIC_INSURANCE_BILLING_ENABLED = 'true';
    process.env.EXPO_PUBLIC_INSURANCE_BILLING_ENFORCE_ACCESS = 'true';
    const menu = buildNativeMenuForSession(user({ username: 'apple_review', gaCode: '' }), capabilities);
    const links = menu.flatMap((section) => section.children);
    const coupon = links.find((link) => link.id === 'billing');
    const customers = links.find((link) => link.id === 'customer-list')!;
    const android = platform === 'android';

    expect(coupon?.label).toBe(android ? '쿠폰 적용' : undefined);
    expect(customers.badge).toBe(android ? '유료' : '이용 제한');
    expect(resolveEntitlementMenuNavigationPath(customers)).toBe(android ? '/billing' : '/profile?access=managed');
    expect(isExpiredNativePathAllowed('/billing')).toBe(android);
    expect(isBillingAllowedNativePath('/billing')).toBe(android);
  });

  test('does not show paid badges for ACTIVE_GENERAL users', () => {
    process.env.EXPO_PUBLIC_INSURANCE_BILLING_ENABLED = 'true';
    process.env.EXPO_PUBLIC_INSURANCE_BILLING_ENFORCE_ACCESS = 'true';
    const menu = buildNativeMenuForSession(user({
      gaCode: 'GENERAL',
      gaName: '공용',
    }), {
      ...capabilities,
      hasActivePaidAccess: true,
    });
    const links = menu.flatMap((section) => section.children);
    expect(links.find((link) => link.id === 'customer-list')?.badge).toBeUndefined();
    expect(links.find((link) => link.id === 'customer-map')?.badge).toBeUndefined();
    expect(links.find((link) => link.id === 'insurer-newsletters')?.badge).toBe('GA 전용');
  });

  test('shows entitlement badges for GENERAL users without rewriting paths', () => {
    process.env.EXPO_PUBLIC_INSURANCE_BILLING_ENABLED = 'true';
    process.env.EXPO_PUBLIC_INSURANCE_BILLING_ENFORCE_ACCESS = 'true';
    const menu = buildNativeMenuForSession(user({
      gaCode: 'GENERAL',
      gaName: '공용',
    }), {
      ...capabilities,
      hasActivePaidAccess: false,
    });
    const links = menu.flatMap((section) => section.children);
    const team = links.find((link) => link.id === 'team-members');
    const customers = links.find((link) => link.id === 'customer-list');
    const contacts = links.find((link) => link.id === 'insurance-contacts');
    const insurerNews = links.find((link) => link.id === 'insurer-newsletters');
    expect(team?.nativePath).toBe('/team/members');
    expect(team?.badge).toBe('유료');
    expect(customers?.badge).toBe('유료');
    expect(contacts?.nativePath).toBe('/insurance/contacts');
    expect(contacts?.badge).toBeUndefined();
    expect(insurerNews?.badge).toBe('GA 전용');
    expect(isPublicAccountGaOnlyPath('/team/files')).toBe(false);
    expect(isPublicAccountGaOnlyPath('/portal/newsletters')).toBe(true);
    expect(isPublicAccountGaOnlyPath('/customers')).toBe(false);
  });
});
