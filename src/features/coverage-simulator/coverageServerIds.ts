const SCENARIO_PREFIX = 'scenario:';
const SIMULATION_PREFIX = 'simulation:';

export type ParsedMobileCoverageId = {
  kind: 'scenario' | 'simulation' | null;
  serverId: string | null;
};

export function isNumericServerId(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

export function toMobileScenarioId(serverId: string): string {
  const id = serverId.trim();
  if (!isNumericServerId(id)) return id;
  return `${SCENARIO_PREFIX}${id}`;
}

export function toMobileSimulationId(serverId: string): string {
  const id = serverId.trim();
  if (!isNumericServerId(id)) return id;
  return `${SIMULATION_PREFIX}${id}`;
}

export function parseMobileCoverageId(rawId: string): ParsedMobileCoverageId {
  const id = rawId.trim();
  if (!id) return { kind: null, serverId: null };
  if (id.startsWith(SCENARIO_PREFIX)) {
    const serverId = id.slice(SCENARIO_PREFIX.length);
    return isNumericServerId(serverId) ? { kind: 'scenario', serverId } : { kind: 'scenario', serverId: null };
  }
  if (id.startsWith(SIMULATION_PREFIX)) {
    const serverId = id.slice(SIMULATION_PREFIX.length);
    return isNumericServerId(serverId) ? { kind: 'simulation', serverId } : { kind: 'simulation', serverId: null };
  }
  if (isNumericServerId(id)) {
    return { kind: null, serverId: id };
  }
  return { kind: null, serverId: null };
}

/** API 경로·templateId 비교용 — 모바일 접두사를 제거한다. */
export function stripMobileCoverageIdPrefix(mobileOrServerId: string): string {
  const parsed = parseMobileCoverageId(mobileOrServerId);
  if (parsed.serverId && (parsed.kind === 'scenario' || parsed.kind === 'simulation')) {
    return parsed.serverId;
  }
  return mobileOrServerId.trim();
}

/** 공유 API consultationId — 숫자 서버 id만 허용한다. */
export function stripCoverageConsultationIdForServer(consultationId: string): string {
  const stripped = stripMobileCoverageIdPrefix(consultationId);
  if (isNumericServerId(stripped)) return stripped;
  return stripped;
}

export function isLocalCoverageClientId(id: string): boolean {
  const trimmed = id.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('cs_')) return true;
  const parsed = parseMobileCoverageId(trimmed);
  if (parsed.kind && parsed.serverId) return false;
  if (isNumericServerId(trimmed)) return false;
  return true;
}