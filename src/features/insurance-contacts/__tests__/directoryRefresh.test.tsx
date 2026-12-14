import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { apiRequest } from '../../../api/client';
import { useCompanyDirectory } from '../useCompanyDirectory';

jest.mock('../../../api/client', () => ({ apiRequest: jest.fn() }));
jest.mock('expo-router', () => ({ useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]) }));

test('reads fresh contacts on focus and resume and isolates a new GA during loading', async () => {
  const client = new QueryClient();
  const viewer = { id: 'demo', role: 'USER' as const, gaCode: 'TEST', gaId: 1, companyId: null };
  const read = jest.mocked(apiRequest);
  const app = jest.spyOn(AppState, 'addEventListener');
  const rows = (phone: string) => [{ id: 4, name: '테스트', contacts: [{ id: 5, phone }] }];
  read.mockResolvedValueOnce(rows('000')).mockResolvedValueOnce(rows('001')).mockResolvedValueOnce([]);
  const mount = () => renderHook((gaId: number) => useCompanyDirectory('test', { ...viewer, gaId }), {
    initialProps: 1,
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  const first = mount();
  await waitFor(() => expect(first.result.current.data?.[0].contacts[0].phone).toBe('000'));
  const listener = app.mock.calls.find(([event]) => event === 'change')?.[1];
  act(() => { listener?.('active'); });
  await waitFor(() => expect(first.result.current.data?.[0].contacts[0].phone).toBe('001'));
  first.unmount();
  const next = mount();
  await waitFor(() => expect(next.result.current.data).toEqual([]));
  read.mockResolvedValueOnce(rows('002'));
  next.rerender(2);
  expect(next.result.current.data).toBeUndefined();
  await waitFor(() => expect(next.result.current.data?.[0].contacts[0].phone).toBe('002'));
  next.unmount();
  app.mockRestore();
  client.clear();
});
