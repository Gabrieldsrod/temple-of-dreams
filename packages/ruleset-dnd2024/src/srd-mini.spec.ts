import { describe, expect, it } from 'vitest';
import { loadSrdMiniSeed } from './srd-mini.schema.js';

describe('@temple-of-dreams/ruleset-dnd2024 seed-srd-mini.json (SRD 5.2.1)', () => {
  it('validates against SrdMiniSeedSchema with expected M1 counts and SRD 5.2.1 updates', () => {
    const seed = loadSrdMiniSeed();

    expect(seed.srdVersion).toBe('5.2.1');
    expect(seed.classes).toHaveLength(4);
    expect(seed.species).toHaveLength(4);
    expect(seed.equipment.length).toBeGreaterThanOrEqual(12);
    expect(seed.spells).toHaveLength(20);
    expect(seed.monsters).toHaveLength(10);

    // Verify D&D 2024 / SRD 5.2.1 specific updates
    const cureWounds = seed.spells.find((s) => s.id === 'cure-wounds');
    expect(cureWounds?.formula).toBe('2d8');

    const goblin = seed.monsters.find((m) => m.id === 'goblin-warrior');
    expect(goblin?.hp).toBe(10);
    expect(goblin?.ac).toBe(15);

    const dwarf = seed.species.find((s) => s.id === 'dwarf');
    expect(dwarf?.speedFt).toBe(30);
  });
});
