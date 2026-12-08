import { describe, expect, it } from 'vitest';
import type { EncounterCombatant } from '@temple-of-dreams/shared';
import {
  advanceEncounterTurn,
  applyCombatantHpDelta,
  consumeCombatantAction,
  createEncounter,
  getActiveCombatant,
  isEncounterResolved,
} from './combat.js';

function makeCombatant(
  overrides: Partial<EncounterCombatant> & Pick<EncounterCombatant, 'id' | 'name' | 'kind'>,
): EncounterCombatant {
  return {
    initiative: 10,
    dexModifier: 0,
    hpCurrent: 10,
    hpMax: 10,
    ac: 14,
    speedFt: 30,
    conditions: [],
    actionEconomy: {
      actionUsed: false,
      bonusActionUsed: false,
      reactionUsed: false,
      movementRemainingFt: 30,
    },
    ...overrides,
  };
}

describe('core-engine combat initiative & action economy', () => {
  it('sorts combatants deterministically by initiative, dexModifier, and id', () => {
    const encounter = createEncounter({
      combatants: [
        makeCombatant({ id: 'b-goblin', name: 'Goblin B', kind: 'ENEMY', initiative: 15, dexModifier: 2 }),
        makeCombatant({ id: 'a-hero', name: 'Aldric', kind: 'PLAYER', initiative: 15, dexModifier: 3 }),
        makeCombatant({ id: 'c-wolf', name: 'Wolf', kind: 'ENEMY', initiative: 18, dexModifier: 2 }),
      ],
      environmentTags: ['dim-light'],
    });

    expect(encounter.combatants.map((c) => c.id)).toEqual([
      'c-wolf',
      'a-hero',
      'b-goblin',
    ]);
    expect(getActiveCombatant(encounter).id).toBe('c-wolf');
    expect(encounter.round).toBe(1);
  });

  it('enforces turn ownership and action economy budgets (action, bonus, movement, reaction)', () => {
    let encounter = createEncounter({
      combatants: [
        makeCombatant({ id: 'hero', name: 'Aldric', kind: 'PLAYER', initiative: 16 }),
        makeCombatant({ id: 'goblin', name: 'Goblin', kind: 'ENEMY', initiative: 12 }),
      ],
    });

    encounter = consumeCombatantAction(encounter, 'hero', 'ACTION');
    encounter = consumeCombatantAction(encounter, 'hero', 'MOVEMENT', 20);
    // Reaction can be spent out of turn
    encounter = consumeCombatantAction(encounter, 'goblin', 'REACTION');

    expect(getActiveCombatant(encounter).actionEconomy).toEqual({
      actionUsed: true,
      bonusActionUsed: false,
      reactionUsed: false,
      movementRemainingFt: 10,
    });

    expect(() => consumeCombatantAction(encounter, 'hero', 'ACTION')).toThrow();
    expect(() => consumeCombatantAction(encounter, 'hero', 'MOVEMENT', 15)).toThrow();
    expect(() => consumeCombatantAction(encounter, 'goblin', 'ACTION')).toThrow();
  });

  it('advances rounds, resets action economy, skips defeated enemies, and resolves outcome', () => {
    let encounter = createEncounter({
      combatants: [
        makeCombatant({ id: 'hero', name: 'Aldric', kind: 'PLAYER', initiative: 16 }),
        makeCombatant({ id: 'goblin-1', name: 'Goblin 1', kind: 'ENEMY', initiative: 14, hpCurrent: 7, hpMax: 7 }),
        makeCombatant({ id: 'goblin-2', name: 'Goblin 2', kind: 'ENEMY', initiative: 10, hpCurrent: 7, hpMax: 7 }),
      ],
    });

    encounter = consumeCombatantAction(encounter, 'hero', 'ACTION');
    encounter = applyCombatantHpDelta(encounter, 'goblin-1', -10); // defeated (0 HP)
    expect(isEncounterResolved(encounter)).toEqual({
      resolved: false,
      outcome: 'ONGOING',
    });

    // Should skip defeated goblin-1 and go to goblin-2
    encounter = advanceEncounterTurn(encounter);
    expect(getActiveCombatant(encounter).id).toBe('goblin-2');
    expect(encounter.round).toBe(1);

    // Wrapping back to hero increments round to 2 and resets hero's action economy
    encounter = advanceEncounterTurn(encounter);
    expect(getActiveCombatant(encounter).id).toBe('hero');
    expect(encounter.round).toBe(2);
    expect(getActiveCombatant(encounter).actionEconomy.actionUsed).toBe(false);

    // Defeating last enemy resolves encounter as VICTORY
    encounter = applyCombatantHpDelta(encounter, 'goblin-2', -7);
    expect(isEncounterResolved(encounter)).toEqual({
      resolved: true,
      outcome: 'VICTORY',
    });
  });

  it('keeps unconscious PLAYER in turn order (death saves) and detects DEFEAT', () => {
    let encounter = createEncounter({
      combatants: [
        makeCombatant({ id: 'hero', name: 'Aldric', kind: 'PLAYER', initiative: 16, hpCurrent: 0, hpMax: 12 }),
        makeCombatant({ id: 'goblin', name: 'Goblin', kind: 'ENEMY', initiative: 10 }),
      ],
    });

    expect(isEncounterResolved(encounter)).toEqual({
      resolved: true,
      outcome: 'DEFEAT',
    });

    encounter = advanceEncounterTurn(encounter); // goblin
    encounter = advanceEncounterTurn(encounter); // back to unconscious hero
    expect(getActiveCombatant(encounter).id).toBe('hero');
    expect(encounter.round).toBe(2);
  });

  it('rejects duplicate combatant ids, skips defeated top-initiative enemy on start, and blocks incapacitated actions', () => {
    expect(() =>
      createEncounter({
        combatants: [
          makeCombatant({ id: 'dup', name: 'Goblin 1', kind: 'ENEMY', initiative: 12 }),
          makeCombatant({ id: 'dup', name: 'Goblin 2', kind: 'ENEMY', initiative: 10 }),
        ],
      }),
    ).toThrow();

    const encounter = createEncounter({
      combatants: [
        makeCombatant({ id: 'dead-goblin', name: 'Dead Goblin', kind: 'ENEMY', initiative: 20, hpCurrent: 0, hpMax: 7 }),
        makeCombatant({ id: 'hero', name: 'Aldric', kind: 'PLAYER', initiative: 15 }),
        makeCombatant({ id: 'unconscious-ally', name: 'Lyra', kind: 'SIDEKICK', initiative: 10, conditions: ['UNCONSCIOUS'] }),
      ],
    });

    expect(getActiveCombatant(encounter).id).toBe('hero');
    expect(() => consumeCombatantAction(encounter, 'dead-goblin', 'REACTION')).toThrow();
    expect(() => consumeCombatantAction(encounter, 'unconscious-ally', 'REACTION')).toThrow();
    expect(() => consumeCombatantAction(encounter, 'hero', 'MOVEMENT', 0)).toThrow();
  });
});
