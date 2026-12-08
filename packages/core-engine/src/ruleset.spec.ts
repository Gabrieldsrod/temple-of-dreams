import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { RulesetRegistry, type RulesetPlugin } from './ruleset.js';

function createStubPlugin(id: string): RulesetPlugin<{ hp: number }> {
  return {
    id,
    name: `Stub ${id}`,
    version: '1.0.0',
    sheetSchema: z.object({ hp: z.number() }),
    computeDerivedStats: (sheet) => sheet,
    validateCharacterCreation: () => ({ valid: true, errors: [] }),
    resolveSkillCheck: () => ({ success: true, summary: 'ok', mutations: [] }),
    resolveAttack: () => ({ success: true, summary: 'hit', mutations: [] }),
    applyDamage: (sheet, amount) => ({
      updatedSheet: { hp: Math.max(0, sheet.hp - amount) },
      triggeredConditions: [],
    }),
    getSkillsList: () => [],
    getConditionsList: () => [],
  };
}

describe('core-engine RulesetRegistry', () => {
  it('registers, lists, and retrieves ruleset plugins', () => {
    const registry = new RulesetRegistry();
    const plugin = createStubPlugin('test-system');

    registry.register(plugin);

    expect(registry.has('test-system')).toBe(true);
    expect(registry.get('test-system')).toBe(plugin);
    expect(registry.list()).toEqual([
      { id: 'test-system', name: 'Stub test-system', version: '1.0.0' },
    ]);
  });

  it('throws on duplicate registration or missing plugin lookup', () => {
    const registry = new RulesetRegistry();
    registry.register(createStubPlugin('dup'));

    expect(() => registry.register(createStubPlugin('dup'))).toThrow();
    expect(() => registry.get('unknown')).toThrow();
  });
});
