import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { apiRequest } from '../../../api/client';
import { DesignSystemProvider } from '../../../design-system';
import { MobileCardScreen } from '../MobileCardScreen';
import { cardLink, updateCard, type Owner } from '../mobileCard';
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../../api/client', () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (s: string) => 'https://demo.invalid' + s,
}));
jest.mock('../../../auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'test', user: { id: '7', role: 'USER' } }),
}));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('../../../components/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('../../clipboard/copyFeedback', () => ({ setStringAsync: jest.fn() }));
const owner: Owner = {
  profile: { public_slug: 'test', is_published: true, updated_at: 'one', headline: '재무 상담' },
  publicUrl: 'https://demo.invalid/fc/test',
  profilePhotoUrl: null,
  businessCardFrontUrl: null,
  user: { displayName: '합성 설계사' },
};
const request = jest.mocked(apiRequest);
afterEach(() => {
  request.mockReset();
  jest.restoreAllMocks();
});
test('공개 명함은 기존 주소와 이름만 공유', async () => {
  request.mockResolvedValue(owner);
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  const ui = render(
    <DesignSystemProvider>
      <MobileCardScreen />
    </DesignSystemProvider>,
  );
  fireEvent.press(await ui.findByText('공유하기'));
  await waitFor(() =>
    expect(share).toHaveBeenCalledWith({ message: '합성 설계사 모바일 명함\n\n' + owner.publicUrl }),
  );
  expect(request).toHaveBeenCalledTimes(2);
});
test('비공개 상태에서 공유 동작을 노출하지 않음', async () => {
  const hidden = { ...owner, profile: { ...owner.profile, is_published: false } };
  expect(cardLink(hidden)).toBeNull();
  request.mockResolvedValue(hidden);
  const ui = render(
    <DesignSystemProvider>
      <MobileCardScreen />
    </DesignSystemProvider>,
  );
  await ui.findByText('비공개');
  expect(ui.queryByText('공유하기')).toBeNull();
  expect(ui.queryByText('주소 복사')).toBeNull();
});
test('수정한 항목만 전송하고 PC 변경 충돌 시 저장을 중단', async () => {
  request.mockResolvedValueOnce(owner).mockResolvedValueOnce({ profile: owner.profile });
  await updateCard('test', owner, { bio: '소개' });
  expect(request).toHaveBeenLastCalledWith('/api/me/public-profile', {
    token: 'test',
    method: 'PATCH',
    body: JSON.stringify({ bio: '소개' }),
  });
  request.mockResolvedValueOnce({ ...owner, profile: { ...owner.profile, updated_at: 'two' } });
  await expect(updateCard('test', owner, { is_published: true })).rejects.toThrow(/변경/);
  expect(request).toHaveBeenCalledTimes(3);
});

jest.mock('react-native-webview', () => ({ WebView: 'PublicWebView' }));

test.each(['classic', 'brand', 'premium'])(
  '%s 디자인만 변경하고 저장 후 공개 화면 복귀',
  async (theme) => {
    const prior = { ...owner, profilePhotoUrl: 'https://demo.invalid/avatar.jpg' };
    const next = { ...prior, profile: { ...prior.profile, profile_theme: theme, updated_at: 'two' } };
    request
      .mockResolvedValueOnce(prior)
      .mockResolvedValueOnce(prior)
      .mockResolvedValueOnce({ profile: next.profile })
      .mockResolvedValue(next);
    const ui = render(
      <DesignSystemProvider>
        <MobileCardScreen />
      </DesignSystemProvider>,
    );
    fireEvent.press(await ui.findByText('명함 편집'));
    const label = String(['classic', 'brand', 'premium'].indexOf(theme) + 1) + '안';
    fireEvent.press(await ui.findByText(label));
    expect(ui.getByLabelText(label + ' 디자인 예시')).toBeTruthy();
    await act(async () => {
      fireEvent.press(ui.getByText('저장'));
    });
    await waitFor(() => expect(ui.queryByText('명함 디자인')).toBeNull());
    expect(request).toHaveBeenNthCalledWith(3, '/api/me/public-profile', {
      token: 'test',
      method: 'PATCH',
      body: JSON.stringify({ profile_theme: theme }),
    });
    expect(ui.getByText('공개 명함 보기')).toBeTruthy();
  },
);
