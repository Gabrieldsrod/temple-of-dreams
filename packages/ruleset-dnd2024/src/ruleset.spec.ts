import { describe, expect, it } from 'vitest';
import { rollD20, rollDamageDice } from '@temple-of-dreams/core-engine';
import {
  dnd2024Ruleset,
  getAbilityModifier,
  getProficiencyBonus,
  type Dnd2024Sheet,
} from './index.js';

function createSequenceRng(rolls: number[], sides: number): () => number {
  let index = 0;
  return () => {
    const face = rolls[index] ?? 1;
    index += 1;
    return (face - 1) / sides;
  };
}

function createSampleFighter(overrides: Partial<Dnd2024Sheet> = {}): Dnd2024Sheet {
  return {
    name: 'Aldric',
    className: 'Fighter',
    species: 'Human',
    level: 1,
    abilities: {
      str: 16,
      dex: 14,
      con: 14,
      int: 10,
      wis: 12,
      cha: 8,
    },
    hp: {
      current: 12,
      max: 12,
      temp: 0,
    },
    armor: {
      type: 'MEDIUM',
      baseAc: 14,
      hasShield: true,
    },
    proficientSkills: ['athletics', 'perception'],
    conditions: [],
    ...overrides,
  };
}

describe('@temple-of-dreams/ruleset-dnd2024', () => {
  it('computes ability modifiers and proficiency bonus accurately', () => {
    expect(getAbilityModifier(8)).toBe(-1);
    expect(getAbilityModifier(10)).toBe(0);
    expect(getAbilityModifier(16)).toBe(3);
    expect(getProficiencyBonus(1)).toBe(2);
    expect(getProficiencyBonus(5)).toBe(3);
    expect(getProficiencyBonus(17)).toBe(6);
  });

  it('computes derived stats across armor types and shields', () => {
    const mediumWithShield = dnd2024Ruleset.computeDerivedStats(
      createSampleFighter(),
    );
    expect(mediumWithShield.derived).toEqual({
      proficiencyBonus: 2,
      armorClass: 18, // 14 + min(+2, 2) + 2 shield
      initiative: 2,
      passivePerception: 13, // 10 + 1 WIS + 2 prof
    });

    const heavyArmor = dnd2024Ruleset.computeDerivedStats(
      createSampleFighter({
        armor: { type: 'HEAVY', baseAc: 16, hasShield: false },
      }),
    );
    expect(heavyArmor.derived?.armorClass).toBe(16);

    const mediumCappedDex = dnd2024Ruleset.computeDerivedStats(
      createSampleFighter({
        abilities: { str: 10, dex: 18, con: 12, int: 10, wis: 10, cha: 10 },
        armor: { type: 'MEDIUM', baseAc: 14, hasShield: false },
      }),
    );
    expect(mediumCappedDex.derived?.armorClass).toBe(16); // +4 DEX capped at +2
  });

  it('validates character creation in GUIDED vs HOMEBREW modes', () => {
    const validLevel1 = createSampleFighter();
    expect(
      dnd2024Ruleset.validateCharacterCreation(validLevel1, 'GUIDED').valid,
    ).toBe(true);

    const level5 = createSampleFighter({ level: 5 });
    expect(
      dnd2024Ruleset.validateCharacterCreation(level5, 'GUIDED').valid,
    ).toBe(false);
    expect(
      dnd2024Ruleset.validateCharacterCreation(level5, 'HOMEBREW').valid,
    ).toBe(true);
  });

  it('resolves skill checks with proficiency and advantage/disadvantage', () => {
    const fighter = createSampleFighter();
    const roll = rollD20(0, 'ADVANTAGE', createSequenceRng([5, 11], 20));

    const result = dnd2024Ruleset.resolveSkillCheck({
      sheet: fighter,
      skillId: 'athletics',
      dc: 15,
      roll,
      advantageState: 'ADVANTAGE',
    });

    // kept 11 + 3 STR + 2 prof = 16 >= 15
    expect(result.success).toBe(true);
    expect(result.summary).toContain('16 vs DC 15');
  });

  it('handles critical hits (nat 20 always hits) and critical failures (nat 1 always misses)', () => {
    const fighter = createSampleFighter();

    const nat20 = rollD20(0, 'NORMAL', createSequenceRng([20], 20));
    const critDamage = rollDamageDice('1d8+3', true, createSequenceRng([7, 6], 8));
    const critResult = dnd2024Ruleset.resolveAttack({
      attacker: fighter,
      targetAc: 25,
      attackRoll: nat20,
      damageRoll: critDamage,
      weaponId: 'longsword',
    });

    expect(critResult.success).toBe(true);
    expect(critResult.mutations).toEqual([{ type: 'UPDATE_HP', delta: -16 }]);

    const nat1 = rollD20(10, 'NORMAL', createSequenceRng([1], 20));
    const fumbleResult = dnd2024Ruleset.resolveAttack({
      attacker: fighter,
      targetAc: 5,
      attackRoll: nat1,
      weaponId: 'longsword',
    });

    expect(fumbleResult.success).toBe(false);
    expect(fumbleResult.mutations).toEqual([]);
  });

  it('absorbs temp HP first, clamps HP at 0, and triggers UNCONSCIOUS condition', () => {
    const fighter = createSampleFighter({
      hp: { current: 8, max: 12, temp: 5 },
    });

    const partial = dnd2024Ruleset.applyDamage(fighter, 7, 'slashing');
    expect(partial.updatedSheet.hp).toEqual({ current: 6, max: 12, temp: 0 });
    expect(partial.triggeredConditions).toEqual([]);

    const lethal = dnd2024Ruleset.applyDamage(
      partial.updatedSheet,
      20,
      'slashing',
    );
    expect(lethal.updatedSheet.hp.current).toBe(0);
    expect(lethal.triggeredConditions).toEqual(['UNCONSCIOUS']);
    expect(lethal.updatedSheet.conditions).toContain('UNCONSCIOUS');
  });

  it('handles zero damage cleanly and exposes skills and conditions metadata', () => {
    const fighter = createSampleFighter();
    const zeroResult = dnd2024Ruleset.applyDamage(fighter, 0, 'fire');

    expect(zeroResult.updatedSheet).toBe(fighter);
    expect(dnd2024Ruleset.getSkillsList()).toHaveLength(18);
    expect(
      dnd2024Ruleset.getConditionsList().map((condition) => condition.id),
    ).toContain('UNCONSCIOUS');
  });
});
