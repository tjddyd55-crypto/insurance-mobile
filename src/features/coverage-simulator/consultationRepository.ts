import {
  createSimulation,
  createTemplate,
  deleteSimulation,
  deleteTemplate,
  duplicateTemplate,
  fetchSimulation,
  fetchSimulations,
  fetchTemplate,
  fetchTemplates,
  isApiNotFound,
  isExcludedCrmUserTemplate,
  mapApiSimulationToScenario,
  mapApiTemplateToScenario,
  mapScenarioToSimulationBody,
  mapScenarioToTemplateBody,
  simulationBelongsToTemplate,
  toSummaryFromScenario,
  updateSimulation,
  updateTemplate,
} from './coverageSimulatorStorage.api';
import {
  isLocalCoverageClientId,
  isNumericServerId,
  parseMobileCoverageId,
  stripMobileCoverageIdPrefix,
} from './coverageServerIds';
import {
  duplicateScenario,
  isScenarioRecord,
  isSimulationRecord,
  normalizeConsultation,
  renameScenario,
} from './scenarioEdits';
import type { CoverageScenario, DiseaseType, SavedScenarioSummary } from './types';

export type ConsultationStoragePort = {
  read: (userId: string) => Promise<CoverageScenario[]>;
  write: (userId: string, scenarios: CoverageScenario[]) => Promise<void>;
};

/** 로컬 id → 생성된 모바일 서버 id (세션 내 PATCH용). */
const createdMobileIdsByLocalId = new Map<string, string>();

/** @internal jest 전용 */
export function resetConsultationRepositorySessionCacheForTests(): void {
  createdMobileIdsByLocalId.clear();
}

function rememberLocalToMobile(localId: string, mobileServerId: string): void {
  createdMobileIdsByLocalId.set(localId.trim(), mobileServerId);
}

/** 에디터 라우트 id(로컬 초안 id)와 로드된 레코드 id(저장 후 namespaced)가 같은 상담인지 판별한다. */
export function consultationMatchesRouteScenario(
  routeScenarioId: string,
  record: Pick<CoverageScenario, 'id'> | null | undefined,
): boolean {
  if (!record) return false;
  const route = routeScenarioId.trim();
  if (!route) return false;
  if (record.id === route) return true;
  return createdMobileIdsByLocalId.get(route) === record.id;
}

function resolveMobileIdForSave(scenario: CoverageScenario): {
  kind: 'scenario' | 'simulation';
  serverId: string | null;
  localId: string | null;
} {
  const recordType = isScenarioRecord(scenario) ? 'scenario' : 'simulation';
  const parsed = parseMobileCoverageId(scenario.id);
  if (parsed.kind === recordType && parsed.serverId) {
    return { kind: recordType, serverId: parsed.serverId, localId: null };
  }
  if (parsed.kind === null && parsed.serverId && isNumericServerId(parsed.serverId)) {
    return { kind: recordType, serverId: parsed.serverId, localId: null };
  }
  const mapped = createdMobileIdsByLocalId.get(scenario.id.trim());
  if (mapped) {
    const fromMap = parseMobileCoverageId(mapped);
    if (fromMap.kind === recordType && fromMap.serverId) {
      return { kind: recordType, serverId: fromMap.serverId, localId: scenario.id };
    }
  }
  if (isLocalCoverageClientId(scenario.id)) {
    return { kind: recordType, serverId: null, localId: scenario.id };
  }
  return { kind: recordType, serverId: null, localId: null };
}

function sortByUpdatedAtDesc<T extends { updatedAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function summariesFromSimulations(rows: CoverageScenario[]): SavedScenarioSummary[] {
  return sortByUpdatedAtDesc(rows.map((row) => toSummaryFromScenario(row)));
}

export async function readConsultations(
  _storage: ConsultationStoragePort,
  _userId: string,
): Promise<CoverageScenario[]> {
  const [templates, simulations] = await Promise.all([
    fetchTemplates().then((rows) => rows.filter((row) => !isExcludedCrmUserTemplate(row)).map(mapApiTemplateToScenario)),
    fetchSimulations().then((rows) => rows.map(mapApiSimulationToScenario)),
  ]);
  return [...templates, ...simulations];
}

export async function listConsultationSummaries(
  _storage: ConsultationStoragePort,
  _userId: string,
  diseaseType?: DiseaseType,
  customerId?: string | null,
): Promise<SavedScenarioSummary[]> {
  const rows = await fetchSimulations({
    diseaseType,
    customerId: customerId?.trim() ? customerId : undefined,
  });
  const simulations = rows.map(mapApiSimulationToScenario);
  return summariesFromSimulations(simulations);
}

/** 고객 상세 — customerId가 정확히 일치하는 Simulation만 (null 제외) */
export async function listConsultationsByCustomerId(
  _storage: ConsultationStoragePort,
  _userId: string,
  customerId: string,
): Promise<SavedScenarioSummary[]> {
  const normalized = customerId.trim();
  if (!normalized) return [];
  return listConsultationSummaries(_storage, _userId, undefined, normalized);
}

export async function listConsultationsByTemplateId(
  _storage: ConsultationStoragePort,
  _userId: string,
  templateId: string,
  customerId?: string | null,
): Promise<SavedScenarioSummary[]> {
  const normalizedTemplateId = templateId.trim();
  if (!normalizedTemplateId) return [];

  let templateServerId = stripMobileCoverageIdPrefix(normalizedTemplateId);
  let templateLegacy: string | null = null;

  if (isNumericServerId(templateServerId)) {
    try {
      const template = await fetchTemplate(templateServerId);
      templateServerId = String(template.id);
      templateLegacy = template.legacyClientId;
    } catch (error) {
      if (!isApiNotFound(error)) throw error;
      templateLegacy = null;
    }
  } else {
    const templates = await fetchTemplates();
    const match = templates.find(
      (row) => row.legacyClientId === normalizedTemplateId || row.id === normalizedTemplateId,
    );
    if (match) {
      templateServerId = String(match.id);
      templateLegacy = match.legacyClientId;
    }
  }

  const simulations = await fetchSimulations({
    customerId: customerId?.trim() ? customerId : undefined,
  });
  const filtered = simulations
    .map(mapApiSimulationToScenario)
    .filter((row) => simulationBelongsToTemplate(row, templateServerId, templateLegacy));
  return summariesFromSimulations(filtered);
}

export async function listScenarioLibrary(
  _storage: ConsultationStoragePort,
  _userId: string,
): Promise<CoverageScenario[]> {
  const templates = await fetchTemplates();
  return sortByUpdatedAtDesc(
    templates.filter((row) => !isExcludedCrmUserTemplate(row)).map(mapApiTemplateToScenario),
  );
}

export async function listScenarioLibrarySummaries(
  storage: ConsultationStoragePort,
  userId: string,
): Promise<SavedScenarioSummary[]> {
  return (await listScenarioLibrary(storage, userId)).map((row) => toSummaryFromScenario(row));
}

async function getTemplateConsultation(serverId: string): Promise<CoverageScenario | null> {
  try {
    const template = await fetchTemplate(serverId);
    return mapApiTemplateToScenario(template);
  } catch (error) {
    if (isApiNotFound(error)) return null;
    throw error;
  }
}

async function getSimulationConsultation(serverId: string): Promise<CoverageScenario | null> {
  try {
    const simulation = await fetchSimulation(serverId);
    return mapApiSimulationToScenario(simulation);
  } catch (error) {
    if (isApiNotFound(error)) return null;
    throw error;
  }
}

async function findConsultationByLegacyClientId(
  legacyClientId: string,
  options?: { preferTemplateForBareId?: boolean },
): Promise<CoverageScenario | null> {
  const normalized = legacyClientId.trim();
  if (!normalized) return null;

  const templates = (await fetchTemplates()).filter((row) => !isExcludedCrmUserTemplate(row));
  const templateMatch = templates.find((row) => row.legacyClientId === normalized);
  if (options?.preferTemplateForBareId && templateMatch) {
    return mapApiTemplateToScenario(templateMatch);
  }

  const simulations = await fetchSimulations();
  const simulationMatch = simulations.find((row) => row.legacyClientId === normalized);
  if (simulationMatch) {
    return mapApiSimulationToScenario(simulationMatch);
  }

  if (!options?.preferTemplateForBareId && templateMatch) {
    return mapApiTemplateToScenario(templateMatch);
  }
  return null;
}

export async function getConsultation(
  _storage: ConsultationStoragePort,
  _userId: string,
  scenarioId: string,
  options?: { preferTemplateForBareId?: boolean },
): Promise<CoverageScenario | null> {
  const id = scenarioId.trim();
  if (!id) return null;

  const sessionMappedId = createdMobileIdsByLocalId.get(id);
  if (sessionMappedId) {
    return getConsultation(_storage, _userId, sessionMappedId, options);
  }

  const parsed = parseMobileCoverageId(id);
  if (parsed.kind === 'scenario' && parsed.serverId) {
    return getTemplateConsultation(parsed.serverId);
  }
  if (parsed.kind === 'simulation' && parsed.serverId) {
    return getSimulationConsultation(parsed.serverId);
  }
  if (parsed.serverId && isNumericServerId(parsed.serverId)) {
    if (options?.preferTemplateForBareId) {
      const template = await getTemplateConsultation(parsed.serverId);
      if (template) return template;
    }
    const simulation = await getSimulationConsultation(parsed.serverId);
    if (simulation) return simulation;
    if (!options?.preferTemplateForBareId) {
      return getTemplateConsultation(parsed.serverId);
    }
    return null;
  }

  if (isLocalCoverageClientId(id)) {
    return findConsultationByLegacyClientId(id, options);
  }
  return null;
}

export async function saveConsultation(
  _storage: ConsultationStoragePort,
  _userId: string,
  scenario: CoverageScenario,
): Promise<CoverageScenario> {
  const next = normalizeConsultation(scenario);
  const target = resolveMobileIdForSave(next);

  if (isScenarioRecord(next)) {
    if (target.serverId) {
      const updated = await updateTemplate(target.serverId, mapScenarioToTemplateBody(next));
      return mapApiTemplateToScenario(updated);
    }
    const created = await createTemplate(
      mapScenarioToTemplateBody(next, target.localId ?? next.id),
    );
    const mapped = mapApiTemplateToScenario(created);
    if (target.localId) rememberLocalToMobile(target.localId, mapped.id);
    return mapped;
  }

  if (!isSimulationRecord(next)) {
    throw new Error('지원하지 않는 보장 기록 유형입니다.');
  }

  if (target.serverId) {
    const updated = await updateSimulation(target.serverId, mapScenarioToSimulationBody(next));
    return mapApiSimulationToScenario(updated);
  }
  const created = await createSimulation(
    mapScenarioToSimulationBody(next, target.localId ?? next.id),
  );
  const mapped = mapApiSimulationToScenario(created);
  if (target.localId) rememberLocalToMobile(target.localId, mapped.id);
  return mapped;
}

export async function deleteConsultation(
  _storage: ConsultationStoragePort,
  _userId: string,
  scenarioId: string,
): Promise<void> {
  const parsed = parseMobileCoverageId(scenarioId);
  if (parsed.kind === 'scenario' && parsed.serverId) {
    await deleteTemplate(parsed.serverId);
    return;
  }
  if (parsed.kind === 'simulation' && parsed.serverId) {
    await deleteSimulation(parsed.serverId);
    return;
  }
  if (parsed.serverId && isNumericServerId(parsed.serverId)) {
    try {
      await deleteSimulation(parsed.serverId);
      return;
    } catch (error) {
      if (!isApiNotFound(error)) throw error;
    }
    await deleteTemplate(parsed.serverId);
  }
}

export async function renameConsultation(
  storage: ConsultationStoragePort,
  userId: string,
  scenarioId: string,
  title: string,
): Promise<CoverageScenario | null> {
  const current = await getConsultation(storage, userId, scenarioId);
  if (!current) return null;
  const renamed = renameScenario(current, title);
  if (!renamed) return null;
  return saveConsultation(storage, userId, renamed);
}

export async function duplicateConsultation(
  storage: ConsultationStoragePort,
  userId: string,
  scenarioId: string,
): Promise<CoverageScenario | null> {
  const current = await getConsultation(storage, userId, scenarioId);
  if (!current) return null;

  if (isScenarioRecord(current)) {
    const parsed = parseMobileCoverageId(current.id);
    const serverId = parsed.serverId ?? (isNumericServerId(current.id) ? current.id : null);
    if (!serverId) return null;
    const duplicated = await duplicateTemplate(serverId);
    return mapApiTemplateToScenario(duplicated);
  }

  const localCopy = duplicateScenario(current);
  return saveConsultation(storage, userId, localCopy);
}