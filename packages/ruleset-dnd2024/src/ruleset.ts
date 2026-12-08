import type {
  ActionResolution,
  RulesetPlugin,
  StateMutation,
} from '@temple-of-dreams/core-engine';
import { DND2024_CONDITIONS, DND2024_SKILLS } from './constants.js';
import {
  Dnd2024SheetSchema,
  getAbilityModifier,
  getProficiencyBonus,
  getSpellAttackBonus,
  getSpellSaveDc,
  type Dnd2024Sheet,
} from './sheet.schema.js';

function calculateArmorClass(sheet: Dnd2024Sheet): number {
  const dexMod = getAbilityModifier(sheet.abilities.dex);
  const shieldBonus = sheet.armor.hasShield ? 2 : 0;

  switch (sheet.armor.type) {
    case 'UNARMORED':
      return 10 + dexMod + shieldBonus;
    case 'LIGHT':
      return sheet.armor.baseAc + dexMod + shieldBonus;
    case 'MEDIUM':
      return sheet.armor.baseAc + Math.min(dexMod, 2) + shieldBonus;
    case 'HEAVY':
      return sheet.armor.baseAc + shieldBonus;
  }
}

export const dnd2024Ruleset: RulesetPlugin<Dnd2024Sheet> = {
  id: 'dnd-2024',
  name: 'D&D 5e (2024 / SRD 5.2)',
  version: '1.0.0',
  sheetSchema: Dnd2024SheetSchema,

  computeDerivedStats(sheet: Dnd2024Sheet): Dnd2024Sheet {
    const proficiencyBonus = getProficiencyBonus(sheet.level);
    const dexMod = getAbilityModifier(sheet.abilities.dex);
    const wisMod = getAbilityModifier(sheet.abilities.wis);
    const isPerceptionProficient =
      sheet.proficientSkills.includes('perception');

    const spellSaveDc = getSpellSaveDc(sheet);
    const spellAttackBonus = getSpellAttackBonus(sheet);

    return {
      ...sheet,
      derived: {
        proficiencyBonus,
        armorClass: calculateArmorClass(sheet),
        initiative: dexMod,
        passivePerception:
          10 + wisMod + (isPerceptionProficient ? proficiencyBonus : 0),
        ...(spellSaveDc !== undefined ? { spellSaveDc } : {}),
        ...(spellAttackBonus !== undefined ? { spellAttackBonus } : {}),
      },
    };
  },

  validateCharacterCreation(
    sheet: Dnd2024Sheet,
    mode: 'GUIDED' | 'HOMEBREW',
  ): { valid: boolean; errors: string[] } {
    const parsed = Dnd2024SheetSchema.safeParse(sheet);
    if (!parsed.success) {
      return {
        valid: false,
        errors: parsed.error.issues.map(
          (issue) => `${issue.path.join('.') || 'sheet'}: ${issue.message}`,
        ),
      };
    }

    const errors: string[] = [];

    if (sheet.hp.current > sheet.hp.max) {
      errors.push('hp.current cannot exceed hp.max');
    }

    if (mode === 'GUIDED') {
      if (sheet.level < 1 || sheet.level > 3) {
        errors.push('Guided mode supports levels 1 to 3 in M1');
      }

      for (const [ability, score] of Object.entries(sheet.abilities)) {
        if (score < 3 || score > 20) {
          errors.push(`Ability "${ability}" must be between 3 and 20 in guided mode`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  },

  resolveSkillCheck({
    sheet,
    skillId,
    dc,
    roll,
    advantageState = 'NORMAL',
  }): ActionResolution {
    const skill = DND2024_SKILLS.find((entry) => entry.id === skillId);
    if (!skill) {
      throw new Error(`Unknown D&D 2024 skill: "${skillId}"`);
    }

    const abilityMod = getAbilityModifier(sheet.abilities[skill.ability]);
    const profBonus = sheet.proficientSkills.includes(skill.id)
      ? getProficiencyBonus(sheet.level)
      : 0;
    const skillModifier = abilityMod + profBonus;
    const keptDie = roll.kept[0] ?? 0;
    const total = keptDie + skillModifier;
    const success = total >= dc;

    const tag = advantageState === 'NORMAL' ? '' : ` [${advantageState}]`;

    return {
      success,
      summary: `${skill.name} check${tag}: rolled ${keptDie} + ${skillModifier} = ${total} vs DC ${dc} (${success ? 'SUCCESS' : 'FAILURE'})`,
      mutations: [],
    };
  },

  resolveAttack({
    attacker,
    targetAc,
    attackRoll,
    damageRoll,
    weaponId,
  }): ActionResolution {
    const isCrit = attackRoll.isCriticalSuccess === true;
    const isFumble = attackRoll.isCriticalFailure === true;
    const hits = isCrit || (!isFumble && attackRoll.total >= targetAc);
    const weaponLabel = weaponId ?? 'attack';

    if (!hits) {
      const reason = isFumble ? 'CRITICAL MISS (nat 1)' : `rolled ${attackRoll.total} vs AC ${targetAc}`;
      return {
        success: false,
        summary: `${attacker.name}'s ${weaponLabel} missed (${reason})`,
        mutations: [],
      };
    }

    const mutations: StateMutation[] = [];
    let damageSummary = '';

    if (damageRoll) {
      const damageTotal = Math.max(0, damageRoll.total);
      mutations.push({
        type: 'UPDATE_HP',
        delta: -damageTotal,
      });
      damageSummary = ` for ${damageTotal} damage`;
    }

    return {
      success: true,
      summary: `${attacker.name}'s ${weaponLabel} ${isCrit ? 'CRITICALLY HIT' : 'hit'} (rolled ${attackRoll.total} vs AC ${targetAc})${damageSummary}`,
      mutations,
    };
  },

  applyDamage(
    sheet: Dnd2024Sheet,
    amount: number,
    _damageType: string,
  ): { updatedSheet: Dnd2024Sheet; triggeredConditions: string[] } {
    const effectiveDamage = Math.max(0, Math.floor(amount));
    if (effectiveDamage === 0) {
      return { updatedSheet: sheet, triggeredConditions: [] };
    }

    const absorbedByTemp = Math.min(sheet.hp.temp, effectiveDamage);
    const remainingTemp = sheet.hp.temp - absorbedByTemp;
    const hpDamage = effectiveDamage - absorbedByTemp;
    const nextHp = Math.max(0, sheet.hp.current - hpDamage);

    const triggeredConditions: string[] = [];
    const nextConditions = [...sheet.conditions];

    if (nextHp === 0 && !nextConditions.includes('UNCONSCIOUS')) {
      nextConditions.push('UNCONSCIOUS');
      triggeredConditions.push('UNCONSCIOUS');
    }

    return {
      updatedSheet: {
        ...sheet,
        hp: {
          ...sheet.hp,
          current: nextHp,
          temp: remainingTemp,
        },
        conditions: nextConditions,
      },
      triggeredConditions,
    };
  },

  getSkillsList() {
    return DND2024_SKILLS.map((skill) => ({ ...skill }));
  },

  getConditionsList() {
    return DND2024_CONDITIONS.map((condition) => ({ ...condition }));
  },
};
