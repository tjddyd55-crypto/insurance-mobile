jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Share, Linking } from 'react-native';
import { DesignSystemProvider } from '../../../design-system';
import { apiRequest } from '../../../api/client';
import { Editor } from '../Editor';
import { LibraryScreen } from '../MaterialScreen';
import { materials, type Library, type Item } from '../api';
import { save, validate, move } from '../model';
import * as copy from '../../clipboard/copyFeedback';

jest.mock('../../../api/client', () => ({
  apiRequest: jest.fn(),
  resolveApiUrl: (p: string) => 'https://test.invalid' + p,
}));
jest.mock('../../../auth/AuthProvider', () => ({}));
jest.mock('../../../components/AppHeader', () => ({ AppHeader: () => null }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.requireActual('react').useEffect }));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: async () => ({
    canceled: false,
    assets: ['여름', '겨울'].map((name) => ({
      uri: 'file:///' + name + '.png',
      fileName: name + '.png',
      fileSize: 3,
      mimeType: 'image/png',
    })),
  }),
}));
jest.mock('../../clipboard/copyFeedback', () => ({ setStringAsync: jest.fn() }));
const request = jest.mocked(apiRequest);
const item: Item = {
  id: '7',
  title: '한글 자료',
  description: '',
  shareUrl: 'https://test.invalid/m/example',
  shareToken: 'example',
  fileCount: 1,
  totalBytes: 10,
  isActive: true,
  allowDownload: false,
  viewCount: 2,
  updatedAt: '2026-01-01',
  effectiveThumb: { fileId: null, status: 'none', url: null },
};
const lib: Library = {
  items: [item],
  featureEnabled: true,
  usage: { usedBytes: 1, quotaBytes: 20, materialCount: 1, maxMaterials: 5 },
  settings: {
    allowedTypes: ['image', 'pdf', 'html', 'office'],
    maxFileBytes: 10,
    maxFilesPerMaterial: 3,
  },
};
const local = { uri: 'file:///a', name: '한글.pdf', type: 'application/pdf', size: 10 };
const remote = { id: '9', originalName: local.name, sizeBytes: 10 };
afterEach(() => {
  jest.restoreAllMocks();
  request.mockReset();
});
test.each(['ppt', 'pptx', 'doc', 'docx', 'JPG', 'jpeg', 'png', 'webp', 'html', 'htm', 'pdf'])(
  '서버 허용 형식 %s',
  (ext) => {
    expect(() => validate(lib, [{ ...local, name: '설명.' + ext }], true)).not.toThrow();
  },
);
test('제한 및 순서', () => {
  expect(() => validate(lib, [{ ...local, name: 'file.exe' }], true)).toThrow(/지원/);
  expect(() => validate(lib, [{ ...local, size: 11 }], true)).toThrow(/용량/);
  expect(() => validate(lib, [local, local], true)).toThrow(/이미/);
  expect(() => validate(lib, [local, { ...local, uri: 'b' }], true)).toThrow(/저장 용량/);
  expect(() => validate(lib, [local, local, local, local], true)).toThrow(/최대/);
  expect(move([local, { ...local, uri: 'b' }], 1, -1)[1]).toBe(local);
});
test('응답이 끊긴 뒤 서버에 반영된 파일은 재전송하지 않음', async () => {
  const api = materials('test');
  const progress = {};
  const go = () => save(api, lib, null, item, [local], progress, jest.fn());
  request
    .mockResolvedValueOnce(item)
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce({ files: [] })
    .mockRejectedValueOnce(Error('offline'));
  await expect(go()).rejects.toThrow('offline');
  request.mockResolvedValueOnce({ files: [remote] }).mockResolvedValueOnce(item);
  await expect(go()).resolves.toBe('7');
  expect(request.mock.calls.filter(([, o]) => o?.method === 'POST').map(([path]) => path)).toEqual([
    '/api/material-shares',
    '/api/material-shares/7/files',
  ]);
});
test('목록에서 링크만 복사, 공유 및 미리보기하고 다른 계정에는 남기지 않음', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const client = new QueryClient();
  request.mockResolvedValue(lib);
  const screen = (scope: string) => (
    <QueryClientProvider client={client}>
      <DesignSystemProvider>
        <LibraryScreen scope={scope} token="test" key={scope} />
      </DesignSystemProvider>
    </QueryClientProvider>
  );
  const ui = render(screen('u1/ga1'));
  await ui.findByText(item.title);
  fireEvent.press(ui.getByText('공유하기'));
  await waitFor(() =>
    expect(share).toHaveBeenCalledWith({ message: item.title + '\n\n' + item.shareUrl }),
  );
  fireEvent.press(ui.getByText('주소 복사'));
  await waitFor(() => expect(copy.setStringAsync).toHaveBeenCalledWith(item.shareUrl));
  fireEvent.press(ui.getByText('미리보기'));
  await waitFor(() => expect(open).toHaveBeenCalledWith(item.shareUrl));
  request.mockResolvedValue({ ...lib, items: [] });
  await act(async () => {
    ui.rerender(screen('u2/ga2'));
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  expect(ui.queryByText(item.title)).toBeNull();
  await ui.findByText('등록한 자료가 없습니다.');
});
test('사진 두 장 선택 후 중복 저장 차단, 업로드 실패 시 입력 유지 및 재시도', async () => {
  const close = jest.fn();
  const api = materials('test');
  const screen = render(
    <DesignSystemProvider>
      <Editor api={api} lib={lib} initial={null} close={close} refresh={jest.fn()} />
    </DesignSystemProvider>,
  );
  fireEvent.changeText(screen.getByPlaceholderText('제목을 입력해 주세요'), '설명 자료');
  fireEvent.press(screen.getByText('사진첩'));
  await screen.findByText(/2\. 겨울.png/);
  request
    .mockResolvedValueOnce(item)
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce({ files: [] })
    .mockRejectedValueOnce(Error('offline'));
  const submit = screen.getByText('저장');
  await act(async () => {
    fireEvent.press(submit);
    fireEvent.press(submit);
  });
  await screen.findByText(/offline/);
  expect(screen.getByDisplayValue('설명 자료')).toBeTruthy();
  expect(screen.getByText(/여름.png/)).toBeTruthy();
  expect(close).not.toHaveBeenCalled();
  request
    .mockResolvedValueOnce({ files: [] })
    .mockResolvedValueOnce({ files: [{ id: '1' }, { id: '2' }] })
    .mockResolvedValueOnce(item);
  fireEvent.press(screen.getByText('저장'));
  await waitFor(() => expect(close).toHaveBeenCalledWith(true));
  expect(
    request.mock.calls.filter(([path, o]) => path === '/api/material-shares' && o?.method === 'POST'),
  ).toHaveLength(1);
});

test('더보기에서 비활성화한 자료는 새 목록에서 공유를 막고 주소를 보존한다', async () => {
  let active = true;
  request.mockImplementation(async (path, opts) => {
    if (path === '/api/material-shares/7' && opts?.method === 'PATCH') {
      active = JSON.parse(String(opts.body)).isActive;
      return { ...item, isActive: active };
    }
    return { ...lib, items: [{ ...item, isActive: active }] };
  });
  const ui = render(
    <QueryClientProvider client={new QueryClient()}>
      <DesignSystemProvider>
        <LibraryScreen token="test" scope="u1" />
      </DesignSystemProvider>
    </QueryClientProvider>,
  );
  await ui.findByText(item.title);
  fireEvent.press(ui.getByLabelText('더보기'));
  fireEvent.press(await ui.findByText('비활성화'));
  await ui.findByText(/비활성 · 다운로드/);
  expect(ui.getByText('공유하기')).toBeDisabled();
  expect(ui.getByText('주소 복사')).toBeDisabled();
  expect(request).toHaveBeenCalledWith(
    '/api/material-shares/7',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ isActive: false }) }),
  );
  fireEvent.press(ui.getByLabelText('더보기'));
  fireEvent.press(await ui.findByText('활성화'));
  await ui.findByText(/^활성 · 다운로드/);
  expect(ui.getByText('공유하기')).toBeEnabled();
});

test('대표 이미지 버전 보존, 자료 ID 검증, 외부 호스트로 인증 전달 방지',()=>{
 const {coverUrl}=jest.requireActual<typeof import('../CoverThumb')>('../CoverThumb');
 const path='/api/material-shares/12/cover-thumb.jpg';
 expect(coverUrl('12',path+'?v=123')).toBe('https://test.invalid'+path+'?v=123');
 expect(coverUrl('12','https://other.invalid'+path+'?v=124')).toBe('https://test.invalid'+path+'?v=124');
 expect(()=>coverUrl('13',path)).toThrow();
 expect(()=>coverUrl('12','https://other.invalid/image.jpg')).toThrow();
});
