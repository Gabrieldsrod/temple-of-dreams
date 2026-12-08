import { describe, expect, it } from 'vitest';
import {
  CampaignEventRecordSchema,
  EncounterCombatantSchema,
  SubmitActionCommandSchema,
} from './index.js';

describe('@temple-of-dreams/shared commands & events', () => {
  it('validates narrative intent, OOC flag, and rest commands', () => {
    const intent = SubmitActionCommandSchema.parse({
      type: 'NARRATIVE_INTENT',
      expectedVersion: 3,
      characterId: '11111111-1111-4111-8111-111111111111',
      text: '  Examino as runas na coluna norte  ',
    });

    expect(intent.type).toBe('NARRATIVE_INTENT');
    if (intent.type === 'NARRATIVE_INTENT') {
      expect(intent.text).toBe('Examino as runas na coluna norte');
      expect(intent.isOoc).toBe(false);
    }

    const rest = SubmitActionCommandSchema.parse({
      type: 'REST',
      expectedVersion: 4,
      characterId: '11111111-1111-4111-8111-111111111111',
      restType: 'SHORT',
    });
    expect(rest.type).toBe('REST');
  });

  it('rejects empty narrative text, invalid expectedVersion, empty MOVE_PARTY, and hpCurrent > hpMax', () => {
    expect(() =>
      SubmitActionCommandSchema.parse({
        type: 'NARRATIVE_INTENT',
        expectedVersion: 0,
        characterId: '11111111-1111-4111-8111-111111111111',
        text: '   ',
      }),
    ).toThrow();

    expect(() =>
      SubmitActionCommandSchema.parse({
        type: 'MOVE_PARTY',
        expectedVersion: 1,
        mapId: '11111111-1111-4111-8111-111111111111',
      }),
    ).toThrow();

    expect(() =>
      SubmitActionCommandSchema.parse({
        type: 'MOVE_PARTY',
        expectedVersion: 1,
        mapId: '11111111-1111-4111-8111-111111111111',
        targetX: 3,
      }),
    ).toThrow();

    expect(() =>
      EncounterCombatantSchema.parse({
        id: 'goblin-1',
        name: 'Goblin',
        kind: 'ENEMY',
        initiative: 10,
        hpCurrent: 12,
        hpMax: 7,
        ac: 15,
      }),
    ).toThrow();
  });

  it('validates encounter combatant defaults and campaign event records', () => {
    const combatant = EncounterCombatantSchema.parse({
      id: 'goblin-1',
      name: 'Goblin Batedor',
      kind: 'ENEMY',
      initiative: 14,
      hpCurrent: 7,
      hpMax: 7,
      ac: 15,
    });
    expect(combatant.actionEconomy.movementRemainingFt).toBe(30);

    const event = CampaignEventRecordSchema.parse({
      id: '22222222-2222-4222-8222-222222222222',
      campaignId: '33333333-3333-4333-8333-333333333333',
      sessionId: '44444444-4444-4444-8444-444444444444',
      seq: 12,
      actorType: 'AI_GM',
      actorId: null,
      eventType: 'MAP_MOVED',
      payload: { toZoneId: 'crypt-hall' },
      createdAt: '2026-12-08T17:30:00.000Z',
    });
    expect(event.seq).toBe(12);
  });
});
