import { describe, expect, it } from 'vitest';
import {
  AdjudicateIntentOutputSchema,
  HealthResponseSchema,
  PendingInteractionSchema,
  TurnPhaseSchema,
} from './index.js';

describe('@temple-of-dreams/shared schemas', () => {
  it('validates a valid health response', () => {
    const parsed = HealthResponseSchema.parse({
      status: 'ok',
      service: 'api',
      timestamp: '2026-12-08T04:00:00.000Z',
    });

    expect(parsed.status).toBe('ok');
    expect(parsed.service).toBe('api');
  });

  it('rejects an invalid turn phase', () => {
    expect(() => TurnPhaseSchema.parse('INVALID_PHASE')).toThrow();
  });

  it('validates a pending skill check interaction', () => {
    const parsed = PendingInteractionSchema.parse({
      kind: 'SKILL_CHECK',
      characterId: '11111111-1111-4111-8111-111111111111',
      skillId: 'athletics',
      dc: 13,
      reason: 'Escalar a muralha molhada',
    });

    expect(parsed.kind).toBe('SKILL_CHECK');
    if (parsed.kind === 'SKILL_CHECK') {
      expect(parsed.advantageState).toBe('NORMAL');
    }
  });

  it('validates AI GM structured adjudication output', () => {
    const parsed = AdjudicateIntentOutputSchema.parse({
      decision: 'REQUEST_ROLL',
      skill: 'stealth',
      dc: 14,
      advantage: 'DISADVANTAGE',
      onFailureEffect: 'Guards spot the character',
      reasoning: 'Heavy armor clanks in the quiet corridor',
    });

    expect(parsed.decision).toBe('REQUEST_ROLL');
  });
});
