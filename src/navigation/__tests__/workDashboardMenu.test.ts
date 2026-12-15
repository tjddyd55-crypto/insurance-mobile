import { findMenuLinkByNativePath, listSecondaryMenuLabels } from '../menuConfig';

describe('work dashboard menu', () => {
  it('exposes native work dashboard in USER menu', () => {
    const link = findMenuLinkByNativePath('/work-dashboard');
    expect(link?.label).toBe('업무 대시보드');
    expect(link?.mode).toBe('NATIVE');
    expect(link?.nativePath).toBe('/work-dashboard');
  });

  it('adds 업무 대시보드 to secondary labels', () => {
    expect(listSecondaryMenuLabels()).toContain('업무 대시보드');
  });
});