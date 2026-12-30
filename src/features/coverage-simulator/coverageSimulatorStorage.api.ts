import { ApiError, apiRequest } from '../../api/client';
import { readAuthSession } from '../../auth/secureStorage';
import { formatDeviceLocalYmd } from '../../utils/deviceLocalDate';
import { normalizeConsultation } from './scenarioEdits';
import {
  isNumericServerId,
  parseMobileCoverageId,
  stripMobileCoverageIdPrefix,
  toMobileScenarioId,
  toMobileSimulationId,
} from './coverageServerIds';
import type { CoverageScenario, DiseaseType, SavedScenarioSummary, ScenarioItem } from './types';

export type ApiTemplate = {
  id: string;
  legacyClientId: string | null;
  name: string;
  description: string;
  sourceType: 'user' | 'system' | string;
  diseaseType: DiseaseType;
  items: ScenarioItem[];
  createdAt: string;
  updatedAt: string;
};

export type ApiSimulation = {
  id: string;
  legacyClientId: string | null;
  kind: 'consultation';
  title: string;
  diseaseType: DiseaseType;
  description: string;
  customerId: string | null;
  customerNameSnapshot: string | null;
  templateId: string | null;
  templateNameSnapshot: string | null;
  consultationDate: string;
  items: ScenarioItem[];
  createdAt: string;
  updatedAt: string;
};

async function requireAuthToken(): Promise<string> {
  const session = await readAuthSession();
  const token = session?.token?.trim();
  if (!token) throw new ApiError('로그인이 필요합니다.', 401);
  return token;
}

export function isExcludedCrmUserTemplate(template: ApiTemplate): boolean {
  if (template.sourceType === 'system') return true;
  const id = String(template.id ?? '').trim();
  if (id.startsWith('system:') || id.startsWith('seed:')) return true;
  const legacy = template.legacyClientId?.trim() ?? '';
  if (legacy.startsWith('seed:') || legacy.startsWith('system:')) return true;
  return false;
}

function consultationDateFromRecord(scenario: CoverageScenario): string {
  const fromField = scenario.consultationDate?.trim();
  if (fromField && /^\d{4}-\d{2}-\d{2}$/.test(fromField)) return fromField;
  const fromCreated = formatDeviceLocalYmd(scenario.createdAt);
  if (fromCreated) return fromCreated;
  return formatDeviceLocalYmd(new Date().toISOString()) ?? '';
}

function mapTemplateTemplateIdForMobile(apiTemplateId: string | null | undefined): string | null {
  const raw = apiTemplateId?.trim() ?? '';
  if (!raw) return null;
  if (isNumericServerId(raw)) return toMobileScenarioId(raw);
  return raw;
}

export function mapApiTemplateToScenario(template: ApiTemplate): CoverageScenario {
  const consultationDate =
    formatDeviceLocalYmd(template.createdAt) ?? '';
  return normalizeConsultation({
    id: toMobileScenarioId(String(template.id)),
    title: template.name,
    diseaseType: template.diseaseType,
    description: template.description ?? '',
    customerId: null,
    customerNameSnapshot: null,
    consultationDate,
    items: template.items ?? [],
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
    recordType: 'scenario',
    seedKey: template.legacyClientId?.startsWith('seed:') ? template.legacyClientId : undefined,
  });
}

export function mapApiSimulationToScenario(simulation: ApiSimulation): CoverageScenario {
  return normalizeConsultation({
    id: toMobileSimulationId(String(simulation.id)),
    title: simulation.title,
    diseaseType: simulation.diseaseType,
    description: simulation.description ?? '',
    customerId: simulation.customerId,
    customerNameSnapshot: simulation.customerNameSnapshot,
    consultationDate: simulation.consultationDate,
    items: simulation.items ?? [],
    createdAt: simulation.createdAt,
    updatedAt: simulation.updatedAt,
    recordType: 'simulation',
    templateId: mapTemplateTemplateIdForMobile(simulation.templateId) ?? undefined,
    templateNameSnapshot: simulation.templateNameSnapshot ?? undefined,
  });
}

export function mapScenarioToTemplateBody(scenario: CoverageScenario, legacyClientId?: string) {
  const normalized = normalizeConsultation(scenario);
  return {
    name: normalized.title,
    description: normalized.description || undefined,
    diseaseType: normalized.diseaseType,
    items: normalized.items,
    ...(legacyClientId ? { legacyClientId } : {}),
  };
}

export function mapScenarioToSimulationBody(scenario: CoverageScenario, legacyClientId?: string) {
  const normalized = normalizeConsultation(scenario);
  const templateRaw = normalized.templateId?.trim()
    ? stripMobileCoverageIdPrefix(normalized.templateId)
    : undefined;
  const templateId =
    templateRaw && (isNumericServerId(templateRaw) || templateRaw) ? templateRaw : undefined;
  return {
    title: normalized.title,
    diseaseType: normalized.diseaseType,
    description: normalized.description || undefined,
    customerId: normalized.customerId ?? null,
    customerNameSnapshot: normalized.customerNameSnapshot ?? undefined,
    consultationDate: consultationDateFromRecord(normalized),
    items: normalized.items,
    templateId: templateId || undefined,
    templateNameSnapshot: normalized.templateNameSnapshot ?? undefined,
    ...(legacyClientId ? { legacyClientId } : {}),
  };
}

export function simulationBelongsToTemplate(
  simulation: Pick<CoverageScenario, 'templateId'>,
  templateServerId: string,
  templateLegacyClientId: string | null,
): boolean {
  const tid = simulation.templateId?.trim() ?? '';
  if (!tid) return false;
  const mobileTemplateId = toMobileScenarioId(templateServerId);
  if (tid === mobileTemplateId || tid === templateServerId) return true;
  if (templateLegacyClientId && tid === templateLegacyClientId) return true;
  const parsed = parseMobileCoverageId(tid);
  if (parsed.kind === 'scenario' && parsed.serverId === templateServerId) return true;
  return false;
}

export function toSummaryFromScenario(scenario: CoverageScenario): SavedScenarioSummary {
  const row = normalizeConsultation(scenario);
  return {
    id: row.id,
    title: row.title,
    diseaseType: row.diseaseType,
    customerId: row.customerId ?? null,
    customerNameSnapshot: row.customerNameSnapshot ?? null,
    consultationDate: row.consultationDate,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function fetchTemplates(): Promise<ApiTemplate[]> {
  const token = await requireAuthToken();
  const payload = await apiRequest<{ templates?: ApiTemplate[] }>('/api/coverage-simulator/templates', {
    token,
  });
  return Array.isArray(payload.templates) ? payload.templates : [];
}

export async function fetchTemplate(id: string): Promise<ApiTemplate> {
  const token = await requireAuthToken();
  return apiRequest<ApiTemplate>(`/api/coverage-simulator/templates/${encodeURIComponent(id)}`, { token });
}

export async function createTemplate(body: ReturnType<typeof mapScenarioToTemplateBody>): Promise<ApiTemplate> {
  const token = await requireAuthToken();
  return apiRequest<ApiTemplate>('/api/coverage-simulator/templates', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  });
}

export async function updateTemplate(
  id: string,
  body: Partial<ReturnType<typeof mapScenarioToTemplateBody>>,
): Promise<ApiTemplate> {
  const token = await requireAuthToken();
  return apiRequest<ApiTemplate>(`/api/coverage-simulator/templates/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(body),
  });
}

export async function duplicateTemplate(id: string): Promise<ApiTemplate> {
  const token = await requireAuthToken();
  return apiRequest<ApiTemplate>(
    `/api/coverage-simulator/templates/${encodeURIComponent(id)}/duplicate`,
    { method: 'POST', token },
  );
}

export async function deleteTemplate(id: string): Promise<void> {
  const token = await requireAuthToken();
  await apiRequest<{ ok?: boolean }>(`/api/coverage-simulator/templates/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export async function fetchSimulations(query?: {
  customerId?: string | null;
  diseaseType?: DiseaseType;
}): Promise<ApiSimulation[]> {
  const token = await requireAuthToken();
  const params = new URLSearchParams();
  if (query?.customerId?.trim()) params.set('customerId', query.customerId.trim());
  if (query?.diseaseType) params.set('diseaseType', query.diseaseType);
  const qs = params.toString();
  const path = `/api/coverage-simulator/simulations${qs ? `?${qs}` : ''}`;
  const payload = await apiRequest<{ simulations?: ApiSimulation[] }>(path, { token });
  return Array.isArray(payload.simulations) ? payload.simulations : [];
}

export async function fetchSimulation(id: string): Promise<ApiSimulation> {
  const token = await requireAuthToken();
  return apiRequest<ApiSimulation>(`/api/coverage-simulator/simulations/${encodeURIComponent(id)}`, { token });
}

export async function createSimulation(
  body: ReturnType<typeof mapScenarioToSimulationBody>,
): Promise<ApiSimulation> {
  const token = await requireAuthToken();
  return apiRequest<ApiSimulation>('/api/coverage-simulator/simulations', {
    method: 'POST',
    token,
    body: JSON.stringify(body),
  });
}

export async function updateSimulation(
  id: string,
  body: Partial<ReturnType<typeof mapScenarioToSimulationBody>>,
): Promise<ApiSimulation> {
  const token = await requireAuthToken();
  return apiRequest<ApiSimulation>(`/api/coverage-simulator/simulations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: JSON.stringify(body),
  });
}

export async function deleteSimulation(id: string): Promise<void> {
  const token = await requireAuthToken();
  await apiRequest<{ ok?: boolean }>(`/api/coverage-simulator/simulations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

export function isApiNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}