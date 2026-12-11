import type { AuthUser } from '../../api/authApi';
import { findMenuLinkByNativePath } from '../menuConfig';
import {
  buildNativeMenuForSession,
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

describe('Native SMS role policy', () => {
  it('exposes SMS to USER sessions through a dedicated section', () => {
    const labels = buildNativeMenuForSession(user(), capabilities).flatMap((section) =>
      section.children.map((child) => child.label),
    );
    expect(labels.filter((label) => label === '문자 발송')).toHaveLength(1);
    const staffMenu = buildNativeMenuForSession(user({ role: 'GA_STAFF' }), capabilities);
    expect(staffMenu.flatMap((section) => section.children).some((link) => link.nativePath === '/sms/settings')).toBe(false);
    expect(findMenuLinkByNativePath('/sms/settings')?.mode).toBe('PC_ONLY');
  });
});
