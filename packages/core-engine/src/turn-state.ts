import type { TurnPhase } from '@temple-of-dreams/shared';

const ALLOWED_TRANSITIONS: Record<TurnPhase, ReadonlyArray<TurnPhase>> = {
  FREE_PLAY: ['AI_GENERATING', 'AWAITING_ROLL', 'COMBAT_ACTIVE'],
  AI_GENERATING: ['FREE_PLAY', 'AWAITING_ROLL', 'COMBAT_ACTIVE'],
  AWAITING_ROLL: ['AI_GENERATING', 'FREE_PLAY', 'COMBAT_ACTIVE'],
  COMBAT_ACTIVE: ['AI_GENERATING', 'AWAITING_ROLL', 'FREE_PLAY'],
};

export function canTransitionTurnPhase(
  from: TurnPhase,
  to: TurnPhase,
): boolean {
  if (from === to) {
    return true;
  }
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTurnPhaseTransition(
  from: TurnPhase,
  to: TurnPhase,
): void {
  if (!canTransitionTurnPhase(from, to)) {
    throw new Error(`Invalid turn phase transition: ${from} -> ${to}`);
  }
}
