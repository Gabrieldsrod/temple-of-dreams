import { describe, expect, it } from 'vitest';
import { rollD20 } from '@temple-of-dreams/core-engine';
import {
  applyLevelUp,
  applyLongRest,
  applyShortRest,
  dnd2024Ruleset,
  equipInventoryItem,
  executePrimitive,
  resolveDeathSave,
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

function createClericSheet(overrides: Partial<Dnd2024Sheet> = {}): Dnd2024Sheet {
  return {
    name: 'Lyra',
    className: 'Cleric',
    species: 'Dwarf',
    level: 1,
    xp: 0,
    speedFt: 30,
    abilities: {
      str: 14,
      dex: 12,
      con: 14,
      int: 10,
      wis: 16,
      cha: 10,
    },
    hp: {
      current: 10,
      max: 10,
      temp: 0,
    },
    armor: {
      type: 'UNARMORED',
      baseAc: 10,
      hasShield: false,
    },
    proficientSkills: ['insight', 'religion'],
    proficientSaves: ['wis', 'cha'],
    spellcastingAbility: 'wis',
    spellSlots: {
      '1': { current: 1, max: 2 },
    },
    preparedSpells: ['cure-wounds', 'guiding-bolt'],
    inventory: [
      {
        id: 'scale-mail',
        name: 'Scale Mail',
        category: 'ARMOR',
        quantity: 1,
        equipped: false,
        armor: { type: 'MEDIUM', baseAc: 14 },
      },
      {
        id: 'chain-mail',
        name: 'Chain Mail',
        category: 'ARMOR',
        quantity: 1,
        equipped: false,
        armor: { type: 'HEAVY', baseAc: 16 },
      },
      {
        id: 'shield',
        name: 'Shield',
        category: 'SHIELD',
        quantity: 1,
        equipped: false,
        shieldBonus: 2,
      },
    ],
    hitDice: {
      die: 'd8',
      current: 1,
      max: 1,
    },
    deathSaves: {
      successes: 0,
      failures: 0,
    },
    conditions: [],
    ...overrides,
  };
}

describe('D&D 2024 primitives, equipment, rests, death saves, and level-up', () => {
  it('computes spell save DC and spell attack bonus for spellcasters', () => {
    const derived = dnd2024Ruleset.computeDerivedStats(createClericSheet());

    expect(derived.derived?.spellSaveDc).toBe(13); // 8 + 2 prof + 3 WIS
    expect(derived.derived?.spellAttackBonus).toBe(5); // 2 prof + 3 WIS
  });

  it('executes MELEE_ATTACK, RANGED_ATTACK, SAVING_THROW, APPLY_CONDITION, and STAT_MODIFIER primitives', () => {
    const cleric = createClericSheet();

    // Melee critical hit doubles damage dice
    const meleeCrit = executePrimitive(cleric, {
      type: 'MELEE_ATTACK',
      targetAc: 18,
      attackRoll: rollD20(0, 'NORMAL', createSequenceRng([20], 20)),
      damageFormula: '1d6+2',
      damageType: 'bludgeoning',
      weaponId: 'mace',
      rng: createSequenceRng([5, 4], 6),
    });
    expect(meleeCrit.resolution.success).toBe(true);
    expect(meleeCrit.resolution.mutations).toEqual([{ type: 'UPDATE_HP', delta: -11 }]);

    // Ranged attack
    const rangedMiss = executePrimitive(cleric, {
      type: 'RANGED_ATTACK',
      targetAc: 16,
      attackRoll: rollD20(0, 'NORMAL', createSequenceRng([10], 20)), // 10 + 1 DEX + 2 prof = 13 < 16
      damageFormula: '1d6+1',
      damageType: 'piercing',
      rng: createSequenceRng([4], 6),
    });
    expect(rangedMiss.resolution.success).toBe(false);

    // Saving throw (proficient WIS: 9 + 3 WIS + 2 prof = 14 >= 14)
    const wisSave = executePrimitive(cleric, {
      type: 'SAVING_THROW',
      ability: 'wis',
      dc: 14,
      roll: rollD20(0, 'NORMAL', createSequenceRng([9], 20)),
    });
    expect(wisSave.resolution.success).toBe(true);

    // Apply condition (idempotent)
    const poisoned = executePrimitive(cleric, {
      type: 'APPLY_CONDITION',
      conditionId: 'POISONED',
    });
    expect(poisoned.updatedSheet.conditions).toContain('POISONED');
    const duplicate = executePrimitive(poisoned.updatedSheet, {
      type: 'APPLY_CONDITION',
      conditionId: 'POISONED',
    });
    expect(duplicate.resolution.mutations).toEqual([]);

    // Stat modifier recalculates derived stats
    const boosted = executePrimitive(cleric, {
      type: 'STAT_MODIFIER',
      stat: 'wis',
      delta: 2,
    });
    expect(boosted.updatedSheet.abilities.wis).toBe(18);
    expect(boosted.updatedSheet.derived?.spellSaveDc).toBe(14);
  });

  it('equips and unequips armor/shield and recalculates AC automatically', () => {
    let sheet = createClericSheet();
    sheet = equipInventoryItem(sheet, 'scale-mail', true);
    expect(sheet.derived?.armorClass).toBe(15); // 14 + 1 DEX

    sheet = equipInventoryItem(sheet, 'shield', true);
    expect(sheet.derived?.armorClass).toBe(17); // 15 + 2 shield

    // Equipping Chain Mail automatically swaps out Scale Mail
    sheet = equipInventoryItem(sheet, 'chain-mail', true);
    expect(sheet.derived?.armorClass).toBe(18); // 16 + 2 shield
    expect(sheet.inventory?.find((i) => i.id === 'scale-mail')?.equipped).toBe(false);

    sheet = equipInventoryItem(sheet, 'shield', false);
    expect(sheet.derived?.armorClass).toBe(16);
  });

  it('handles Short Rest (hit dice healing) and Long Rest (full HP, slots, hit dice, death saves)', () => {
    const wounded = createClericSheet({
      hp: { current: 3, max: 10, temp: 2 },
      hitDice: { die: 'd8', current: 1, max: 1 },
      deathSaves: { successes: 2, failures: 1 },
    });

    const shortRest = applyShortRest(wounded, 1, createSequenceRng([4], 8));
    // 4 + 2 CON = 6 healed -> 3 + 6 = 9 HP
    expect(shortRest.healedAmount).toBe(6);
    expect(shortRest.updatedSheet.hp.current).toBe(9);
    expect(shortRest.updatedSheet.hitDice?.current).toBe(0);

    const longRested = applyLongRest(shortRest.updatedSheet);
    expect(longRested.hp).toEqual({ current: 10, max: 10, temp: 0 });
    expect(longRested.spellSlots?.['1']).toEqual({ current: 2, max: 2 });
    expect(longRested.hitDice?.current).toBe(1);
    expect(longRested.deathSaves).toEqual({ successes: 0, failures: 0 });
  });

  it('resolves Death Saving Throws (nat 20 revive, nat 1 double failure, stabilize, dead)', () => {
    const downed = createClericSheet({
      hp: { current: 0, max: 10, temp: 0 },
      conditions: ['UNCONSCIOUS'],
    });

    // Nat 20 revives at 1 HP and clears UNCONSCIOUS
    const revived = resolveDeathSave(
      downed,
      rollD20(0, 'NORMAL', createSequenceRng([20], 20)),
    );
    expect(revived.outcome).toBe('REVIVED');
    expect(revived.updatedSheet.hp.current).toBe(1);
    expect(revived.updatedSheet.conditions).not.toContain('UNCONSCIOUS');

    // Nat 1 adds 2 failures, then a 5 reaches 3 failures -> DEAD
    const fail2 = resolveDeathSave(
      downed,
      rollD20(0, 'NORMAL', createSequenceRng([1], 20)),
    );
    expect(fail2.updatedSheet.deathSaves?.failures).toBe(2);
    expect(fail2.outcome).toBe('ONGOING');

    const dead = resolveDeathSave(
      fail2.updatedSheet,
      rollD20(0, 'NORMAL', createSequenceRng([5], 20)),
    );
    expect(dead.outcome).toBe('DEAD');

    // Guard: cannot roll death save when HP > 0
    expect(() =>
      resolveDeathSave(
        createClericSheet(),
        rollD20(0, 'NORMAL', createSequenceRng([12], 20)),
      ),
    ).toThrow();
  });

  it('applies level-up (levels 1 -> 2 -> 3) with HP gain, hit dice, and spell slots', () => {
    const lv1 = createClericSheet();
    const lv2 = applyLevelUp(lv1, {
      hitDie: 'd8',
      newSpellSlots: { '1': { current: 3, max: 3 } },
    });
    // Fixed average for d8 = 5 + 2 CON = +7 HP -> 17 max HP
    expect(lv2.level).toBe(2);
    expect(lv2.hp.max).toBe(17);
    expect(lv2.hitDice?.max).toBe(2);
    expect(lv2.spellSlots?.['1']).toEqual({ current: 3, max: 3 });

    const lv3 = applyLevelUp(lv2, {
      hitDie: 'd8',
      newSpellSlots: {
        '1': { current: 4, max: 4 },
        '2': { current: 2, max: 2 },
      },
    });
    expect(lv3.level).toBe(3);
    expect(lv3.hp.max).toBe(24);
    expect(lv3.spellSlots?.['2']).toEqual({ current: 2, max: 2 });
  });
});
