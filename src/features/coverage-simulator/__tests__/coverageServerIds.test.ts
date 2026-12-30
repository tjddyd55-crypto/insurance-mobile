import {
  isLocalCoverageClientId,
  parseMobileCoverageId,
  stripCoverageConsultationIdForServer,
  stripMobileCoverageIdPrefix,
  toMobileScenarioId,
  toMobileSimulationId,
} from '../coverageServerIds';

describe('coverageServerIds', () => {
  it('maps server ids to mobile namespaces', () => {
    expect(toMobileScenarioId('42')).toBe('scenario:42');
    expect(toMobileSimulationId('42')).toBe('simulation:42');
  });

  it('parses mobile ids', () => {
    expect(parseMobileCoverageId('scenario:99')).toEqual({ kind: 'scenario', serverId: '99' });
    expect(parseMobileCoverageId('simulation:7')).toEqual({ kind: 'simulation', serverId: '7' });
    expect(parseMobileCoverageId('12')).toEqual({ kind: null, serverId: '12' });
    expect(parseMobileCoverageId('cs_abc')).toEqual({ kind: null, serverId: null });
  });

  it('strips prefixes for server calls', () => {
    expect(stripMobileCoverageIdPrefix('scenario:5')).toBe('5');
    expect(stripCoverageConsultationIdForServer('simulation:8')).toBe('8');
  });

  it('detects local draft ids', () => {
    expect(isLocalCoverageClientId('cs_170')).toBe(true);
    expect(isLocalCoverageClientId('scenario:1')).toBe(false);
    expect(isLocalCoverageClientId('9')).toBe(false);
  });
});