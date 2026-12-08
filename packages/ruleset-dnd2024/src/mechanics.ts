import {
  rollDamageDice,
  rollDice,
  type ActionResolution,
  type DiceRollResult,
  type RandomSource,
} from '@temple-of-dreams/core-engine';
import type { AdvantageState } from '@temple-of-dreams/shared';
import { dnd2024Ruleset } from './ruleset.js';
import {
  getAbilityModifier,
  getProficiencyBonus,
  type AbilityKey,
  type Dnd2024Sheet,
  type HitDieType,
  type SpellSlotPool,
} from './sheet.schema.js';

export type Dnd2024Primitive =
  | {
      type: 'MELEE_ATTACK';
      targetAc: number;
      attackRoll: DiceRollResult;
      damageFormula: string;
      damageType: string;
      weaponId?: string;
      finesse?: boolean;
      proficient?: boolean;
      rng?: RandomSource;
    }
  | {
      type: 'RANGED_ATTACK';
      targetAc: number;
      attackRoll: DiceRollResult;
      damageFormula: string;
      damageType: string;
      weaponId?: string;
      proficient?: boolean;
      rng?: RandomSource;
    }
  | {
      type: 'SAVING_THROW';
      ability: AbilityKey;
      dc: number;
      roll: DiceRollResult;
      advantageState?: AdvantageState;
    }
  | {
      type: 'APPLY_CONDITION';
      conditionId: string;
    }
  | {
      type: 'STAT_MODIFIER';
      stat: AbilityKey | 'tempHp';
      delta: number;
    };

export interface PrimitiveExecutionResult {
  updatedSheet: Dnd2024Sheet;
  resolution: ActionResolution;
}

const HIT_DIE_SIDES: Record<HitDieType, number> = {
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
};

export function executePrimitive(
  sheet: Dnd2024Sheet,
  primitive: Dnd2024Primitive,
): PrimitiveExecutionResult {
  switch (primitive.type) {
    case 'MELEE_ATTACK': {
      const strMod = getAbilityModifier(sheet.abilities.str);
      const dexMod = getAbilityModifier(sheet.abilities.dex);
      const abilityMod = primitive.finesse ? Math.max(strMod, dexMod) : strMod;
      const profBonus =
        primitive.proficient === false ? 0 : getProficiencyBonus(sheet.level);
      const keptDie = primitive.attackRoll.kept[0] ?? 0;
      const attackTotal = keptDie + abilityMod + profBonus;
      const adjustedAttackRoll: DiceRollResult = {
        ...primitive.attackRoll,
        modifier: abilityMod + profBonus,
        total: attackTotal,
      };
      const isCrit = adjustedAttackRoll.isCriticalSuccess === true;
      const damageRoll = rollDamageDice(
        primitive.damageFormula,
        isCrit,
        primitive.rng,
      );
      const resolution = dnd2024Ruleset.resolveAttack({
        attacker: sheet,
        targetAc: primitive.targetAc,
        attackRoll: adjustedAttackRoll,
        damageRoll,
        weaponId: primitive.weaponId ?? 'melee weapon',
      });
      return { updatedSheet: sheet, resolution };
    }

    case 'RANGED_ATTACK': {
      const dexMod = getAbilityModifier(sheet.abilities.dex);
      const profBonus =
        primitive.proficient === false ? 0 : getProficiencyBonus(sheet.level);
      const keptDie = primitive.attackRoll.kept[0] ?? 0;
      const attackTotal = keptDie + dexMod + profBonus;
      const adjustedAttackRoll: DiceRollResult = {
        ...primitive.attackRoll,
        modifier: dexMod + profBonus,
        total: attackTotal,
      };
      const isCrit = adjustedAttackRoll.isCriticalSuccess === true;
      const damageRoll = rollDamageDice(
        primitive.damageFormula,
        isCrit,
        primitive.rng,
      );
      const resolution = dnd2024Ruleset.resolveAttack({
        attacker: sheet,
        targetAc: primitive.targetAc,
        attackRoll: adjustedAttackRoll,
        damageRoll,
        weaponId: primitive.weaponId ?? 'ranged weapon',
      });
      return { updatedSheet: sheet, resolution };
    }

    case 'SAVING_THROW': {
      const abilityMod = getAbilityModifier(sheet.abilities[primitive.ability]);
      const isProficient = (sheet.proficientSaves ?? []).includes(
        primitive.ability,
      );
      const profBonus = isProficient ? getProficiencyBonus(sheet.level) : 0;
      const modifier = abilityMod + profBonus;
      const keptDie = primitive.roll.kept[0] ?? 0;
      const total = keptDie + modifier;
      const success = total >= primitive.dc;
      const tag =
        !primitive.advantageState || primitive.advantageState === 'NORMAL'
          ? ''
          : ` [${primitive.advantageState}]`;

      return {
        updatedSheet: sheet,
        resolution: {
          success,
          summary: `${primitive.ability.toUpperCase()} saving throw${tag}: rolled ${keptDie} + ${modifier} = ${total} vs DC ${primitive.dc} (${success ? 'SUCCESS' : 'FAILURE'})`,
          mutations: [],
        },
      };
    }

    case 'APPLY_CONDITION': {
      const alreadyHas = sheet.conditions.includes(primitive.conditionId);
      const nextConditions = alreadyHas
        ? sheet.conditions
        : [...sheet.conditions, primitive.conditionId];

      return {
        updatedSheet: {
          ...sheet,
          conditions: nextConditions,
        },
        resolution: {
          success: true,
          summary: alreadyHas
            ? `${sheet.name} already has condition ${primitive.conditionId}`
            : `${sheet.name} gains condition ${primitive.conditionId}`,
          mutations: alreadyHas
            ? []
            : [{ type: 'ADD_CONDITION', conditionId: primitive.conditionId }],
        },
      };
    }

    case 'STAT_MODIFIER': {
      if (primitive.stat === 'tempHp') {
        const nextTemp = Math.max(0, sheet.hp.temp + primitive.delta);
        const updated = {
          ...sheet,
          hp: { ...sheet.hp, temp: nextTemp },
        };
        return {
          updatedSheet: updated,
          resolution: {
            success: true,
            summary: `${sheet.name} temp HP adjusted by ${primitive.delta} (now ${nextTemp})`,
            mutations: [
              {
                type: 'CUSTOM',
                key: 'STAT_MODIFIER',
                payload: { stat: 'tempHp', delta: primitive.delta, value: nextTemp },
              },
            ],
          },
        };
      }

      const currentScore = sheet.abilities[primitive.stat];
      const nextScore = Math.max(1, Math.min(30, currentScore + primitive.delta));
      const updated = dnd2024Ruleset.computeDerivedStats({
        ...sheet,
        abilities: {
          ...sheet.abilities,
          [primitive.stat]: nextScore,
        },
      });

      return {
        updatedSheet: updated,
        resolution: {
          success: true,
          summary: `${sheet.name}'s ${primitive.stat.toUpperCase()} changed from ${currentScore} to ${nextScore}`,
          mutations: [
            {
              type: 'CUSTOM',
              key: 'STAT_MODIFIER',
              payload: {
                stat: primitive.stat,
                delta: primitive.delta,
                value: nextScore,
              },
            },
          ],
        },
      };
    }
  }
}

export function equipInventoryItem(
  sheet: Dnd2024Sheet,
  itemId: string,
  equipped: boolean,
): Dnd2024Sheet {
  const inventory = sheet.inventory ?? [];
  const target = inventory.find((item) => item.id === itemId);
  if (!target) {
    throw new Error(`Item "${itemId}" not found in ${sheet.name}'s inventory`);
  }

  const nextInventory = inventory.map((item) => {
    if (item.id === itemId) {
      return { ...item, equipped };
    }
    // Equipping new armor or shield automatically unequips the previous one
    if (
      equipped &&
      (target.category === 'ARMOR' || target.category === 'SHIELD') &&
      item.category === target.category
    ) {
      return { ...item, equipped: false };
    }
    return item;
  });

  const equippedArmor = nextInventory.find(
    (item) => item.category === 'ARMOR' && item.equipped && item.armor,
  );
  const equippedShield = nextInventory.find(
    (item) => item.category === 'SHIELD' && item.equipped,
  );

  const nextArmor = equippedArmor?.armor
    ? {
        type: equippedArmor.armor.type,
        baseAc: equippedArmor.armor.baseAc,
        hasShield: Boolean(equippedShield),
      }
    : {
        type: 'UNARMORED' as const,
        baseAc: 10,
        hasShield: Boolean(equippedShield),
      };

  return dnd2024Ruleset.computeDerivedStats({
    ...sheet,
    inventory: nextInventory,
    armor: nextArmor,
  });
}

export interface ShortRestResult {
  updatedSheet: Dnd2024Sheet;
  diceSpent: number;
  healedAmount: number;
  rolls: number[];
}

export function applyShortRest(
  sheet: Dnd2024Sheet,
  hitDiceToSpend: number,
  rng: RandomSource = Math.random,
): ShortRestResult {
  if (hitDiceToSpend < 0) {
    throw new Error('hitDiceToSpend cannot be negative');
  }

  const hitDice = sheet.hitDice ?? {
    die: 'd8' as const,
    current: sheet.level,
    max: sheet.level,
  };

  if (hitDiceToSpend > hitDice.current) {
    throw new Error(
      `Cannot spend ${hitDiceToSpend} hit dice: only ${hitDice.current} available`,
    );
  }

  const conMod = getAbilityModifier(sheet.abilities.con);
  const rolls: number[] = [];
  let totalHealing = 0;

  for (let i = 0; i < hitDiceToSpend; i += 1) {
    const roll = rollDice(`1${hitDice.die}`, rng);
    const dieFace = roll.kept[0] ?? 1;
    rolls.push(dieFace);
    // Minimum 1 HP healed per Hit Die spent
    totalHealing += Math.max(1, dieFace + conMod);
  }

  const nextHp = Math.min(sheet.hp.max, sheet.hp.current + totalHealing);
  const healedAmount = nextHp - sheet.hp.current;
  const nextConditions =
    nextHp > 0
      ? sheet.conditions.filter((condition) => condition !== 'UNCONSCIOUS')
      : sheet.conditions;

  return {
    updatedSheet: {
      ...sheet,
      hp: {
        ...sheet.hp,
        current: nextHp,
      },
      hitDice: {
        ...hitDice,
        current: hitDice.current - hitDiceToSpend,
      },
      conditions: nextConditions,
    },
    diceSpent: hitDiceToSpend,
    healedAmount,
    rolls,
  };
}

export function applyLongRest(sheet: Dnd2024Sheet): Dnd2024Sheet {
  const restoredSlots: Record<string, SpellSlotPool> = {};
  for (const [levelKey, pool] of Object.entries(sheet.spellSlots ?? {})) {
    restoredSlots[levelKey] = {
      current: pool.max,
      max: pool.max,
    };
  }

  // Per D&D 2024 (SRD 5.2.1), a Long Rest restores all spent Hit Point Dice
  const restoredHitDice = sheet.hitDice
    ? {
        ...sheet.hitDice,
        current: sheet.hitDice.max,
      }
    : undefined;

  return {
    ...sheet,
    hp: {
      ...sheet.hp,
      current: sheet.hp.max,
      temp: 0,
    },
    spellSlots: restoredSlots,
    ...(restoredHitDice ? { hitDice: restoredHitDice } : {}),
    deathSaves: { successes: 0, failures: 0 },
    conditions: sheet.conditions.filter(
      (condition) => condition !== 'UNCONSCIOUS',
    ),
  };
}

export interface DeathSaveResult {
  updatedSheet: Dnd2024Sheet;
  outcome: 'REVIVED' | 'STABILIZED' | 'DEAD' | 'ONGOING';
  summary: string;
}

export function resolveDeathSave(
  sheet: Dnd2024Sheet,
  roll: DiceRollResult,
): DeathSaveResult {
  if (sheet.hp.current > 0) {
    throw new Error('Death saving throws only apply at 0 HP');
  }

  const currentSaves = sheet.deathSaves ?? { successes: 0, failures: 0 };
  const die = roll.kept[0] ?? 1;

  if (die === 20 || roll.isCriticalSuccess) {
    return {
      updatedSheet: {
        ...sheet,
        hp: { ...sheet.hp, current: 1 },
        deathSaves: { successes: 0, failures: 0 },
        conditions: sheet.conditions.filter((c) => c !== 'UNCONSCIOUS'),
      },
      outcome: 'REVIVED',
      summary: `${sheet.name} rolled a Natural 20 on death save and regains 1 HP!`,
    };
  }

  let successes = currentSaves.successes;
  let failures = currentSaves.failures;

  if (die === 1 || roll.isCriticalFailure) {
    failures = Math.min(3, failures + 2);
  } else if (die >= 10) {
    successes = Math.min(3, successes + 1);
  } else {
    failures = Math.min(3, failures + 1);
  }

  const outcome: DeathSaveResult['outcome'] =
    failures >= 3 ? 'DEAD' : successes >= 3 ? 'STABILIZED' : 'ONGOING';

  return {
    updatedSheet: {
      ...sheet,
      deathSaves: { successes, failures },
    },
    outcome,
    summary: `${sheet.name} death save rolled ${die}: ${successes} successes / ${failures} failures (${outcome})`,
  };
}

export function applyLevelUp(
  sheet: Dnd2024Sheet,
  options: {
    hitDie?: HitDieType;
    rolledHpGain?: number;
    newSpellSlots?: Record<string, SpellSlotPool>;
  } = {},
): Dnd2024Sheet {
  if (sheet.level >= 20) {
    throw new Error('Character is already at maximum level (20)');
  }

  const nextLevel = sheet.level + 1;
  const hitDie = options.hitDie ?? sheet.hitDice?.die ?? 'd8';
  const conMod = getAbilityModifier(sheet.abilities.con);
  const fixedAverage = Math.floor(HIT_DIE_SIDES[hitDie] / 2) + 1;
  const rawGain = options.rolledHpGain ?? fixedAverage;
  const hpGain = Math.max(1, rawGain + conMod);

  const prevHitDice = sheet.hitDice ?? {
    die: hitDie,
    current: sheet.level,
    max: sheet.level,
  };

  return dnd2024Ruleset.computeDerivedStats({
    ...sheet,
    level: nextLevel,
    hp: {
      ...sheet.hp,
      max: sheet.hp.max + hpGain,
      current: sheet.hp.current + hpGain,
    },
    hitDice: {
      die: hitDie,
      max: prevHitDice.max + 1,
      current: prevHitDice.current + 1,
    },
    ...(options.newSpellSlots ? { spellSlots: options.newSpellSlots } : {}),
  });
}
