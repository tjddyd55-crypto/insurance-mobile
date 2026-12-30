import { ApiError } from '../../../api/client';
import { createMemoryConsultationStorage } from '../consultationStorage';
import {
  deleteConsultation,
  duplicateConsultation,
  getConsultation,
  listConsultationSummaries,
  listConsultationsByCustomerId,
  listConsultationsByTemplateId,
  listScenarioLibrary,
  renameConsultation,
  resetConsultationRepositorySessionCacheForTests,
  saveConsultation,
} from '../consultationRepository';
import * as storageApi from '../coverageSimulatorStorage.api';
import { buildSeedScenario } from '../scenarioSeed';
import { createSimulationFromScenario, createUserScenario } from '../scenarioEdits';
import type { ApiSimulation, ApiTemplate } from '../coverageSimulatorStorage.api';

jest.mock('../coverageSimulatorStorage.api', () => {
  const actual = jest.requireActual('../coverageSimulatorStorage.api');
  return {
    ...actual,
    fetchTemplates: jest.fn(),
    fetchTemplate: jest.fn(),
    fetchSimulations: jest.fn(),
    fetchSimulation: jest.fn(),
    createTemplate: jest.fn(),
    updateTemplate: jest.fn(),
    createSimulation: jest.fn(),
    updateSimulation: jest.fn(),
    deleteTemplate: jest.fn(),
    deleteSimulation: jest.fn(),
    duplicateTemplate: jest.fn(),
  };
});

const storage = createMemoryConsultationStorage();
const userId = 'user-1';

const templateA: ApiTemplate = {
  id: '10',
  legacyClientId: null,
  name: '암 치료',
  description: '',
  sourceType: 'user',
  diseaseType: 'cancer',
  items: [{ id: 'i1', type: 'coverage', category: 'diagnosis', label: '진단금', currentAmount: 1000, proposedAmount: 2000, order: 0 }],
  createdAt: '2026-01-02T00:00:00.000Z',
  updatedAt: '2026-01-03T00:00:00.000Z',
};

const templateSeedExcluded: ApiTemplate = {
  ...templateA,
  id: '11',
  legacyClientId: 'seed:cancer',
  updatedAt: '2026-01-04T00:00:00.000Z',
};

const templateOlder: ApiTemplate = {
  ...templateA,
  id: '9',
  name: '심장',
  diseaseType: 'heart',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const simulationForA: ApiSimulation = {
  id: '20',
  legacyClientId: null,
  kind: 'consultation',
  title: '상담 1',
  diseaseType: 'cancer',
  description: '',
  customerId: '42',
  customerNameSnapshot: '홍길동',
  templateId: '10',
  templateNameSnapshot: '암 치료',
  consultationDate: '2026-01-02',
  items: templateA.items,
  createdAt: '2026-01-02T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

const simulationOtherTemplate: ApiSimulation = {
  ...simulationForA,
  id: '21',
  templateId: '99',
};

beforeEach(() => {
  jest.resetAllMocks();
  resetConsultationRepositorySessionCacheForTests();
});

describe('server-backed consultationRepository', () => {
  it('lists scenario library from server without seed writes', async () => {
    jest.spyOn(storageApi, 'fetchTemplates').mockResolvedValue([
      templateOlder,
      templateA,
      templateSeedExcluded,
    ]);
    const writeSpy = jest.spyOn(storage, 'write');

    const rows = await listScenarioLibrary(storage, userId);
    expect(rows.map((row) => row.id)).toEqual(['scenario:10', 'scenario:9']);
    expect(rows.every((row) => row.recordType === 'scenario')).toBe(true);
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('returns empty library when server has no templates', async () => {
    jest.spyOn(storageApi, 'fetchTemplates').mockResolvedValue([]);
    expect(await listScenarioLibrary(storage, userId)).toEqual([]);
  });

  it('lists simulations for one customer via customerId query param', async () => {
    const for42: ApiSimulation = { ...simulationForA, id: '20', customerId: '42' };
    const for99: ApiSimulation = { ...simulationForA, id: '21', customerId: '99', title: '다른 고객' };
    const unassigned: ApiSimulation = { ...simulationForA, id: '22', customerId: null, title: '미지정' };
    const fetchSpy = jest
      .spyOn(storageApi, 'fetchSimulations')
      .mockImplementation(async (params) => {
        const filter = params?.customerId?.trim();
        const all = [for42, for99, unassigned];
        if (!filter) return all;
        return all.filter((row) => row.customerId === filter);
      });

    const rows = await listConsultationsByCustomerId(storage, userId, '42');
    expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({ customerId: '42' }));
    expect(rows.map((row) => row.customerId)).toEqual(['42']);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe('simulation:20');

    fetchSpy.mockClear();
    await listConsultationSummaries(storage, userId, 'cancer', '42');
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.objectContaining({ diseaseType: 'cancer', customerId: '42' }),
    );
  });

  it('deleting a scenario template does not delete its simulations', async () => {
    jest.spyOn(storageApi, 'deleteTemplate').mockResolvedValue(undefined);
    const deleteSimSpy = jest.spyOn(storageApi, 'deleteSimulation').mockResolvedValue(undefined);

    await deleteConsultation(storage, userId, 'scenario:10');

    expect(storageApi.deleteTemplate).toHaveBeenCalledWith('10');
    expect(deleteSimSpy).not.toHaveBeenCalled();
  });

  it('filters simulations by template id and legacy template id', async () => {
    const legacyTemplate: ApiTemplate = {
      ...templateA,
      id: '12',
      legacyClientId: 'legacy-tpl',
    };
    const simLegacyLink: ApiSimulation = {
      ...simulationForA,
      id: '22',
      templateId: 'legacy-tpl',
    };

    jest.spyOn(storageApi, 'fetchTemplate').mockResolvedValue(legacyTemplate);
    jest.spyOn(storageApi, 'fetchSimulations').mockResolvedValue([
      simulationForA,
      simulationOtherTemplate,
      simLegacyLink,
    ]);

    const rows = await listConsultationsByTemplateId(storage, userId, 'scenario:12');
    expect(rows.map((row) => row.id)).toEqual(['simulation:22']);

    const customerFiltered = await listConsultationsByTemplateId(storage, userId, 'scenario:10', '42');
    expect(customerFiltered).toHaveLength(1);
    expect(customerFiltered[0]?.customerId).toBe('42');
  });

  it('creates and patches consultations with namespaced ids', async () => {
    const localScenario = createUserScenario('새 시나리오')!;
    jest.spyOn(storageApi, 'createTemplate').mockResolvedValue({
      ...templateA,
      id: '55',
      name: localScenario.title,
    });
    const created = await saveConsultation(storage, userId, localScenario);
    expect(storageApi.createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ legacyClientId: localScenario.id }),
    );
    expect(created.id).toBe('scenario:55');

    jest.spyOn(storageApi, 'updateTemplate').mockResolvedValue({
      ...templateA,
      id: '55',
      name: '수정됨',
    });
    const patched = await saveConsultation(storage, userId, { ...created, title: '수정됨' });
    expect(storageApi.updateTemplate).toHaveBeenCalledWith('55', expect.objectContaining({ name: '수정됨' }));
    expect(patched.id).toBe('scenario:55');

    const seed = buildSeedScenario('cancer')!;
    const simulation = createSimulationFromScenario(
      { ...seed, id: 'scenario:10', recordType: 'scenario' },
      { id: '1', name: '고객' },
    );
    jest.spyOn(storageApi, 'createSimulation').mockResolvedValue({
      ...simulationForA,
      id: '88',
      title: simulation.title,
    });
    const simCreated = await saveConsultation(storage, userId, simulation);
    expect(storageApi.createSimulation).toHaveBeenCalledWith(
      expect.objectContaining({
        legacyClientId: simulation.id,
        templateId: '10',
      }),
    );
    expect(simCreated.id).toBe('simulation:88');
  });

  it('routes template delete rename duplicate to correct server APIs', async () => {
    jest.spyOn(storageApi, 'deleteTemplate').mockResolvedValue(undefined);
    jest.spyOn(storageApi, 'deleteSimulation').mockResolvedValue(undefined);
    await deleteConsultation(storage, userId, 'scenario:10');
    expect(storageApi.deleteTemplate).toHaveBeenCalledWith('10');

    jest.spyOn(storageApi, 'fetchTemplate').mockResolvedValue(templateA);
    jest.spyOn(storageApi, 'updateTemplate').mockResolvedValue({ ...templateA, name: '이름' });
    const renamed = await renameConsultation(storage, userId, 'scenario:10', '이름');
    expect(renamed?.title).toBe('이름');

    jest.spyOn(storageApi, 'duplicateTemplate').mockResolvedValue({ ...templateA, id: '77', name: '암 치료 복사본' });
    const dup = await duplicateConsultation(storage, userId, 'scenario:10');
    expect(storageApi.duplicateTemplate).toHaveBeenCalledWith('10');
    expect(dup?.id).toBe('scenario:77');
  });

  it('runs simulation delete rename duplicate CRUD against server', async () => {
    jest.spyOn(storageApi, 'fetchSimulation').mockResolvedValue(simulationForA);
    jest.spyOn(storageApi, 'deleteSimulation').mockResolvedValue(undefined);
    await deleteConsultation(storage, userId, 'simulation:20');
    expect(storageApi.deleteSimulation).toHaveBeenCalledWith('20');
    expect(storageApi.deleteTemplate).not.toHaveBeenCalled();

    jest.spyOn(storageApi, 'updateSimulation').mockResolvedValue({ ...simulationForA, title: '상담 수정' });
    const renamed = await renameConsultation(storage, userId, 'simulation:20', '상담 수정');
    expect(storageApi.updateSimulation).toHaveBeenCalledWith('20', expect.objectContaining({ title: '상담 수정' }));
    expect(renamed?.title).toBe('상담 수정');

    jest.spyOn(storageApi, 'createSimulation').mockResolvedValue({
      ...simulationForA,
      id: '91',
      title: '상담 1 복사본',
    });
    const dup = await duplicateConsultation(storage, userId, 'simulation:20');
    expect(storageApi.duplicateTemplate).not.toHaveBeenCalled();
    expect(storageApi.createSimulation).toHaveBeenCalled();
    expect(dup?.id).toBe('simulation:91');
    expect(dup?.title).toContain('복사');
  });

  it('resolves cs_ legacyClientId after session map reset', async () => {
    const localId = 'cs_abc';
    const savedRow: ApiSimulation = {
      ...simulationForA,
      id: '93',
      legacyClientId: localId,
    };
    jest.spyOn(storageApi, 'fetchTemplates').mockResolvedValue([templateA]);
    jest.spyOn(storageApi, 'fetchSimulations').mockResolvedValue([savedRow]);
    resetConsultationRepositorySessionCacheForTests();

    const loaded = await getConsultation(storage, userId, localId);
    expect(loaded?.id).toBe('simulation:93');

    jest.spyOn(storageApi, 'fetchSimulations').mockResolvedValue([]);
    expect(await getConsultation(storage, userId, 'cs_unknown')).toBeNull();
  });

  it('returns null from getConsultation on 404', async () => {
    jest.spyOn(storageApi, 'fetchSimulation').mockRejectedValue(new ApiError('없음', 404));
    expect(await getConsultation(storage, userId, 'simulation:404')).toBeNull();
  });

  it('resolves local draft id to saved simulation and patches on second save', async () => {
    const seed = buildSeedScenario('cancer')!;
    const simulation = createSimulationFromScenario(
      { ...seed, id: 'scenario:10', recordType: 'scenario' },
      { id: '1', name: '고객' },
    );
    const localId = simulation.id;

    jest.spyOn(storageApi, 'createSimulation').mockResolvedValue({
      ...simulationForA,
      id: '90',
      title: simulation.title,
      legacyClientId: localId,
    });

    const created = await saveConsultation(storage, userId, simulation);
    expect(created.id).toBe('simulation:90');
    expect(storageApi.createSimulation).toHaveBeenCalledTimes(1);

    const savedRow: ApiSimulation = {
      ...simulationForA,
      id: '90',
      legacyClientId: localId,
      title: simulation.title,
    };
    jest.spyOn(storageApi, 'fetchSimulation').mockResolvedValue(savedRow);
    jest.spyOn(storageApi, 'fetchSimulations').mockResolvedValue([savedRow]);
    jest.spyOn(storageApi, 'fetchTemplates').mockResolvedValue([templateA]);

    const loaded = await getConsultation(storage, userId, localId);
    expect(loaded?.id).toBe('simulation:90');
    expect(loaded?.title).toBe(simulation.title);

    jest.spyOn(storageApi, 'updateSimulation').mockResolvedValue({
      ...simulationForA,
      id: '90',
      title: '수정된 상담',
      legacyClientId: localId,
    });

    const toPatch = { ...simulation, title: '수정된 상담' };
    const patched = await saveConsultation(storage, userId, toPatch);
    expect(storageApi.updateSimulation).toHaveBeenCalledWith('90', expect.objectContaining({ title: '수정된 상담' }));
    expect(storageApi.createSimulation).toHaveBeenCalledTimes(1);
    expect(patched.id).toBe('simulation:90');
  });

  it('resolves legacy template client id for template editor', async () => {
    const legacyTemplate: ApiTemplate = {
      ...templateA,
      id: '12',
      legacyClientId: 'legacy-tpl',
    };
    jest.spyOn(storageApi, 'fetchTemplates').mockResolvedValue([legacyTemplate]);
    jest.spyOn(storageApi, 'fetchSimulations').mockResolvedValue([]);

    const loaded = await getConsultation(storage, userId, 'legacy-tpl', {
      preferTemplateForBareId: true,
    });
    expect(loaded?.id).toBe('scenario:12');
    expect(loaded?.recordType).toBe('scenario');
  });

  it('sends null customerId when unlinking customer on patch body', async () => {
    const { mapScenarioToSimulationBody } = jest.requireActual('../coverageSimulatorStorage.api') as typeof import('../coverageSimulatorStorage.api');
    const unlinked = createSimulationFromScenario(
      { ...buildSeedScenario('cancer')!, id: 'scenario:10', recordType: 'scenario' },
      undefined,
    );
    const body = mapScenarioToSimulationBody({ ...unlinked, customerId: null, customerNameSnapshot: null });
    expect(body.customerId).toBeNull();
  });
});