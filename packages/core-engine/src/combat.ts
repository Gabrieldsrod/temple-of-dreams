import type {
  ActionCostType,
  CombatantActionEconomy,
  EncounterCombatant,
} from '@temple-of-dreams/shared';

export interface EncounterState {
  round: number;
  activeTurnIndex: number;
  combatants: EncounterCombatant[];
  environmentTags: string[];
}

export interface EncounterResolution {
  resolved: boolean;
  outcome: 'VICTORY' | 'DEFEAT' | 'ONGOING';
}

function createFreshActionEconomy(speedFt: number): CombatantActionEconomy {
  return {
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    movementRemainingFt: speedFt,
  };
}

function isCombatantTurnSkipped(combatant: EncounterCombatant): boolean {
  return combatant.kind === 'ENEMY' && combatant.hpCurrent <= 0;
}

export function createEncounter(params: {
  combatants: ReadonlyArray<EncounterCombatant>;
  environmentTags?: ReadonlyArray<string>;
}): EncounterState {
  if (params.combatants.length === 0) {
    throw new Error('Cannot start an encounter without combatants');
  }

  const seenIds = new Set<string>();
  for (const combatant of params.combatants) {
    if (seenIds.has(combatant.id)) {
      throw new Error(`Duplicate combatant id "${combatant.id}" in encounter`);
    }
    seenIds.add(combatant.id);
  }

  const sorted = [...params.combatants]
    .map((combatant) => ({
      ...combatant,
      conditions: [...combatant.conditions],
      actionEconomy: createFreshActionEconomy(combatant.speedFt),
    }))
    .sort((a, b) => {
      if (b.initiative !== a.initiative) {
        return b.initiative - a.initiative;
      }
      if (b.dexModifier !== a.dexModifier) {
        return b.dexModifier - a.dexModifier;
      }
      return a.id.localeCompare(b.id);
    });

  const firstActiveIndex = sorted.findIndex(
    (combatant) => !isCombatantTurnSkipped(combatant),
  );

  return {
    round: 1,
    activeTurnIndex: firstActiveIndex === -1 ? 0 : firstActiveIndex,
    combatants: sorted,
    environmentTags: [...(params.environmentTags ?? [])],
  };
}

export function getActiveCombatant(
  encounter: EncounterState,
): EncounterCombatant {
  const combatant = encounter.combatants[encounter.activeTurnIndex];
  if (!combatant) {
    throw new Error(
      `Invalid activeTurnIndex ${encounter.activeTurnIndex} for encounter with ${encounter.combatants.length} combatants`,
    );
  }
  return combatant;
}

export function consumeCombatantAction(
  encounter: EncounterState,
  combatantId: string,
  cost: ActionCostType,
  movementFt = 0,
): EncounterState {
  const active = getActiveCombatant(encounter);
  const targetIndex = encounter.combatants.findIndex(
    (entry) => entry.id === combatantId,
  );
  if (targetIndex === -1) {
    throw new Error(`Combatant "${combatantId}" not found in encounter`);
  }

  if (cost !== 'REACTION' && active.id !== combatantId) {
    throw new Error(
      `Cannot spend ${cost}: it is "${active.name}"'s turn, not "${combatantId}"`,
    );
  }

  const target = encounter.combatants[targetIndex]!;
  if (
    cost !== 'FREE' &&
    (target.hpCurrent <= 0 || target.conditions.includes('UNCONSCIOUS'))
  ) {
    throw new Error(
      `Combatant "${target.name}" is incapacitated/defeated and cannot spend ${cost}`,
    );
  }

  const economy = { ...target.actionEconomy };

  switch (cost) {
    case 'FREE':
      break;
    case 'ACTION':
      if (economy.actionUsed) {
        throw new Error(`Combatant "${target.name}" has already used their Action`);
      }
      economy.actionUsed = true;
      break;
    case 'BONUS_ACTION':
      if (economy.bonusActionUsed) {
        throw new Error(
          `Combatant "${target.name}" has already used their Bonus Action`,
        );
      }
      economy.bonusActionUsed = true;
      break;
    case 'REACTION':
      if (economy.reactionUsed) {
        throw new Error(
          `Combatant "${target.name}" has already used their Reaction`,
        );
      }
      economy.reactionUsed = true;
      break;
    case 'MOVEMENT':
      if (movementFt <= 0) {
        throw new Error('Movement distance must be greater than 0');
      }
      if (economy.movementRemainingFt < movementFt) {
        throw new Error(
          `Insufficient movement for "${target.name}": requested ${movementFt}ft, remaining ${economy.movementRemainingFt}ft`,
        );
      }
      economy.movementRemainingFt -= movementFt;
      break;
  }

  const nextCombatants = encounter.combatants.map((entry, idx) =>
    idx === targetIndex ? { ...entry, actionEconomy: economy } : entry,
  );

  return {
    ...encounter,
    combatants: nextCombatants,
  };
}

export function advanceEncounterTurn(encounter: EncounterState): EncounterState {
  const total = encounter.combatants.length;
  if (total === 0) {
    throw new Error('Encounter has no combatants');
  }

  let nextIndex = encounter.activeTurnIndex;
  let nextRound = encounter.round;

  for (let steps = 0; steps < total; steps += 1) {
    nextIndex += 1;
    if (nextIndex >= total) {
      nextIndex = 0;
      nextRound += 1;
    }

    const candidate = encounter.combatants[nextIndex]!;
    if (!isCombatantTurnSkipped(candidate)) {
      const nextCombatants = encounter.combatants.map((entry, idx) =>
        idx === nextIndex
          ? {
              ...entry,
              actionEconomy: createFreshActionEconomy(entry.speedFt),
            }
          : entry,
      );

      return {
        ...encounter,
        round: nextRound,
        activeTurnIndex: nextIndex,
        combatants: nextCombatants,
      };
    }
  }

  return encounter;
}

export function applyCombatantHpDelta(
  encounter: EncounterState,
  combatantId: string,
  delta: number,
): EncounterState {
  const targetIndex = encounter.combatants.findIndex(
    (entry) => entry.id === combatantId,
  );
  if (targetIndex === -1) {
    throw new Error(`Combatant "${combatantId}" not found in encounter`);
  }

  const nextCombatants = encounter.combatants.map((entry, idx) => {
    if (idx !== targetIndex) {
      return entry;
    }
    const nextHp = Math.max(0, Math.min(entry.hpMax, entry.hpCurrent + delta));
    return {
      ...entry,
      hpCurrent: nextHp,
    };
  });

  return {
    ...encounter,
    combatants: nextCombatants,
  };
}

export function isEncounterResolved(
  encounter: EncounterState,
): EncounterResolution {
  const playersAlive = encounter.combatants.some(
    (entry) =>
      (entry.kind === 'PLAYER' ||
        entry.kind === 'SIDEKICK' ||
        entry.kind === 'ALLY') &&
      entry.hpCurrent > 0,
  );
  const enemiesAlive = encounter.combatants.some(
    (entry) => entry.kind === 'ENEMY' && entry.hpCurrent > 0,
  );

  if (!enemiesAlive) {
    return { resolved: true, outcome: 'VICTORY' };
  }
  if (!playersAlive) {
    return { resolved: true, outcome: 'DEFEAT' };
  }
  return { resolved: false, outcome: 'ONGOING' };
}
