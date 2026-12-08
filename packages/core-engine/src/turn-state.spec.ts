import { describe, expect, it } from 'vitest';
import {
  assertTurnPhaseTransition,
  canTransitionTurnPhase,
} from './turn-state.js';

describe('core-engine turn state machine', () => {
  it('allows expected transitions', () => {
    expect(canTransitionTurnPhase('FREE_PLAY', 'AI_GENERATING')).toBe(true);
    expect(canTransitionTurnPhase('AI_GENERATING', 'AWAITING_ROLL')).toBe(true);
    expect(canTransitionTurnPhase('AWAITING_ROLL', 'COMBAT_ACTIVE')).toBe(true);
    expect(canTransitionTurnPhase('COMBAT_ACTIVE', 'FREE_PLAY')).toBe(true);
    expect(canTransitionTurnPhase('FREE_PLAY', 'FREE_PLAY')).toBe(true);
  });

  it('does not throw for valid transitions', () => {
    expect(() =>
      assertTurnPhaseTransition('FREE_PLAY', 'AWAITING_ROLL'),
    ).not.toThrow();
  });
});
