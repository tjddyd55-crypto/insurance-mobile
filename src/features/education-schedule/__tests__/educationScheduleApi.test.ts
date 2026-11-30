import { apiRequest } from '../../../api/client';
import { loadEducationMonth } from '../educationScheduleApi';

jest.mock('../../../api/client');

const request = jest.mocked(apiRequest);

afterEach(() => request.mockReset());

test('loads a month of education schedules for viewing', async () => {
  const month = {
    month: '2026-12',
    schedules: [],
    holidays: [],
    canCreate: true,
    canSelectScope: false,
    readScopes: [],
    writeScopes: [],
    selectedScope: null,
  };
  request.mockResolvedValue(month);
  await expect(loadEducationMonth('test-token', '2026-12')).resolves.toEqual(month);
  expect(request).toHaveBeenCalledWith('/api/education-schedules?month=2026-12', { token: 'test-token' });
});
