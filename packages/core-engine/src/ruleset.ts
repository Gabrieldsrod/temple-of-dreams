import type { AdvantageState } from '@temple-of-dreams/shared';
import type { z } from 'zod';
import type { DiceRollResult } from './dice.js';

export type StateMutation =
  | {
      type: 'UPDATE_HP';
      targetId?: string;
      delta: number;
      damageType?: string;
    }
  | {
      type: 'ADD_CONDITION';
      targetId?: string;
      conditionId: string;
    }
  | {
      type: 'REMOVE_CONDITION';
      targetId?: string;
      conditionId: string;
    }
  | {
      type: 'CONSUME_RESOURCE';
      resourceId: string;
      amount: number;
    }
  | {
      type: 'CUSTOM';
      key: string;
      payload: Record<string, unknown>;
    };

export interface ActionResolution {
  success: boolean;
  summary: string;
  mutations: StateMutation[];
}

export interface RulesetPlugin<TSheet = unknown> {
  readonly id: string;
  readonly name: string;
  readonly version: string;

  readonly sheetSchema: z.ZodType<TSheet>;
  computeDerivedStats(sheet: TSheet): TSheet;
  validateCharacterCreation(
    sheet: TSheet,
    mode: 'GUIDED' | 'HOMEBREW',
  ): {
    valid: boolean;
    errors: string[];
  };

  resolveSkillCheck(params: {
    sheet: TSheet;
    skillId: string;
    dc: number;
    roll: DiceRollResult;
    advantageState?: AdvantageState;
  }): ActionResolution;

  resolveAttack(params: {
    attacker: TSheet;
    targetAc: number;
    attackRoll: DiceRollResult;
    damageRoll?: DiceRollResult;
    weaponId?: string;
  }): ActionResolution;

  applyDamage(
    sheet: TSheet,
    amount: number,
    damageType: string,
  ): {
    updatedSheet: TSheet;
    triggeredConditions: string[];
  };

  getSkillsList(): Array<{ id: string; name: string; ability: string }>;
  getConditionsList(): Array<{ id: string; name: string; description: string }>;
}

export class RulesetRegistry {
  private readonly plugins = new Map<string, RulesetPlugin<any>>();

  register<TSheet>(plugin: RulesetPlugin<TSheet>): void {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Ruleset plugin "${plugin.id}" is already registered`);
    }
    this.plugins.set(plugin.id, plugin);
  }

  get<TSheet = unknown>(id: string): RulesetPlugin<TSheet> {
    const plugin = this.plugins.get(id);
    if (!plugin) {
      throw new Error(`Ruleset plugin "${id}" is not registered`);
    }
    return plugin as RulesetPlugin<TSheet>;
  }

  has(id: string): boolean {
    return this.plugins.has(id);
  }

  list(): Array<{ id: string; name: string; version: string }> {
    return Array.from(this.plugins.values()).map(({ id, name, version }) => ({
      id,
      name,
      version,
    }));
  }
}
