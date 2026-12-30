import { buildSeedScenario } from '../scenarioSeed';
import {
  createSimulationFromScenario,
  createUserScenario,
  duplicateScenario,
  isScenarioRecord,
  isSimulationRecord,
  renameScenario,
} from '../scenarioEdits';

describe('coverage scenario domain', () => {
  it('treats seed scenarios as normal editable scenario records', () => {
    const seed = buildSeedScenario('cancer');
    expect(seed).not.toBeNull();
    expect(isScenarioRecord(seed!)).toBe(true);
    const renamed = renameScenario(seed!, '암 집중 치료');
    expect(renamed?.title).toBe('암 집중 치료');
    const copied = duplicateScenario(seed!);
    expect(copied.recordType).toBe('scenario');
    expect(copied.id).not.toBe(seed!.id);
  });

  it('creates user scenarios without creating simulations', () => {
    const scenario = createUserScenario('갑상선암 치료');
    expect(scenario).not.toBeNull();
    expect(isScenarioRecord(scenario!)).toBe(true);
    expect(isSimulationRecord(scenario!)).toBe(false);
  });

  it('creates simulations as deep copies linked to template id', () => {
    const seed = buildSeedScenario('cancer')!;
    const template = { ...seed, id: 'scenario:1', recordType: 'scenario' as const };
    const simulation = createSimulationFromScenario(template, { id: 'c1', name: '박성현' });
    expect(simulation.templateId).toBe('scenario:1');
    expect(isSimulationRecord(simulation)).toBe(true);
    expect(simulation.items).not.toBe(template.items);
  });
});