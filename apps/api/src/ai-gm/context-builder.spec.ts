import { describe, expect, it } from 'vitest';
import {
  buildOutcomeDramaticBrief,
  describeHpRatio,
} from './context-builder.js';

describe('ai-gm context builder', () => {
  it('classifies HP ratio into accurate dramatic physical states', () => {
    expect(describeHpRatio(12, 12)).toBe('Intacto');
    expect(describeHpRatio(8, 12)).toBe('Arranhado');
    expect(describeHpRatio(5, 12)).toBe('Ferido (Bloodied)');
    expect(describeHpRatio(1, 12)).toBe('À beira do colapso');
    expect(describeHpRatio(0, 12)).toBe('Abatido (0 HP)');
  });

  it('promotes critical hits and defeated enemies to FRONTIER tier', () => {
    const normalHit = buildOutcomeDramaticBrief(
      {
        seq: 5,
        eventType: 'DICE_ROLLED',
        payload: {
          roll: { total: 15, isCriticalSuccess: false, isCriticalFailure: false },
          attack: {
            weaponName: 'Espada Longa',
            targetName: 'Goblin Saqueador',
            hit: true,
            damage: 5,
            targetHpCurrent: 5,
            targetHpMax: 10,
            targetDefeated: false,
          },
        },
      },
      'Aldric',
    );
    expect(normalHit.tier).toBe('NARRATIVE');
    expect(normalHit.brief).toContain('Ferido (Bloodied)');

    const critKill = buildOutcomeDramaticBrief(
      {
        seq: 6,
        eventType: 'DICE_ROLLED',
        payload: {
          roll: { total: 25, isCriticalSuccess: true, isCriticalFailure: false },
          attack: {
            weaponName: 'Espada Longa',
            targetName: 'Goblin Saqueador',
            hit: true,
            damage: 14,
            targetHpCurrent: 0,
            targetHpMax: 10,
            targetDefeated: true,
          },
        },
      },
      'Aldric',
    );
    expect(critKill.tier).toBe('FRONTIER');
    expect(critKill.brief).toContain('ACERTO CRÍTICO');
    expect(critKill.brief).toContain('abatido');
  });
});
