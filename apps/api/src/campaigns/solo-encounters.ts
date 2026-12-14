import {
  advanceEncounterTurn,
  applyCombatantHpDelta,
  calculateGridDistanceFt,
  createEncounter,
  getActiveCombatant,
  isEncounterResolved,
  rollD20,
  rollDice,
  type EncounterState,
} from '@temple-of-dreams/core-engine';
import type { Dnd2024Sheet } from '@temple-of-dreams/ruleset-dnd2024';
import type {
  EncounterCombatant,
  TacticalGridConfig,
} from '@temple-of-dreams/shared';

export interface NodeScenePreset {
  description: string;
  tags: string[];
}

export const EXPLORATION_NODE_SCENES: Record<string, NodeScenePreset> = {
  'vila-oakhaven': {
    description:
      'Praça de pedra úmida em Oakhaven, iluminada por lanternas de latão sob névoa costeira. O Cronista Elias aguarda perto do mapa da costa.',
    tags: ['névoa-costeira', 'alvorada', 'zona-segura'],
  },
  'estrada-neblina': {
    description:
      'Trilha lamacenta entre pinheiros retorcidos que desce rumo às falésias. Pegadas recentes e uma lanterna quebrada jazem à beira do caminho.',
    tags: ['estrada-lamacenta', 'névoa-densa', 'pegadas'],
  },
  'portao-ruinas': {
    description:
      'Arco de pedra antiga coberto de salitre e cracas, revelado pelo recuo anormal da maré. Sinos de latão ecoam suavemente lá embaixo.',
    tags: ['falésias', 'salitre', 'ecos-submersos'],
  },
  'santuario-submerso': {
    description:
      'A Nave Submersa do templo: colunas partidas emergem de poças rasas e saqueadores vasculham o altar central à luz de tochas.',
    tags: ['santuário', 'poças-rasas', 'perigo-iminente'],
  },
};

export interface ExploreActionDefinition {
  actionId: string;
  kind: 'NARRATION' | 'SKILL_CHECK';
  narration?: string;
  skillId?: string;
  dc?: number;
  reason?: string;
  successText?: string;
  failureText?: string;
}

export const EXPLORE_ACTIONS: Record<string, ExploreActionDefinition> = {
  TALK_ELIAS: {
    actionId: 'TALK_ELIAS',
    kind: 'NARRATION',
    narration:
      'Cronista Elias ajusta os óculos de latão e aponta para o leste no mapa: "Dois batedores partiram pela Estrada da Neblina antes do amanhecer. Se ouvir sinos sob as falésias, tenha cautela — o santuário não ficou vazio."',
  },
  TRACK_SCOUTS: {
    actionId: 'TRACK_SCOUTS',
    kind: 'SKILL_CHECK',
    skillId: 'survival',
    dc: 11,
    reason: 'Rastrear as pegadas dos batedores na Estrada da Neblina',
    successText:
      'Você identifica dois pares de botas seguindo apressados rumo ao Portão das Falésias — acompanhados por pegadas menores e arrastadas.',
    failureText:
      'A lama e a neblina confundem os rastros; você sabe que alguém seguiu para as falésias, mas não quantos eram.',
  },
  INSPECT_GATE: {
    actionId: 'INSPECT_GATE',
    kind: 'SKILL_CHECK',
    skillId: 'perception',
    dc: 12,
    reason: 'Observar o Portão das Falésias em busca de armadilhas ou vigias',
    successText:
      'Você nota marcas frescas de alavanca nos batentes e ouve vozes ásperas vindo da Nave Submersa logo adiante.',
    failureText:
      'O som das ondas abafa os ruídos do interior, deixando apenas o eco metálico dos sinos no ar.',
  },
  SEARCH_ALTAR: {
    actionId: 'SEARCH_ALTAR',
    kind: 'SKILL_CHECK',
    skillId: 'investigation',
    dc: 12,
    reason: 'Examinar as inscrições e o entorno do Santuário Submerso',
    successText:
      'Sob o limo das colunas, você decifra o selo de bronze dos antigos guardiões e localiza a posição exata dos invasores na Nave.',
    failureText:
      'O salitre corroeu parte dos entalhes, mas o brilho de tochas denuncia movimento dentro da Nave Submersa.',
  },
};

export function createSanctuaryEncounter(params: {
  characterId: string;
  characterName: string;
  sheet: Dnd2024Sheet;
}): { encounter: EncounterState; initiativeRolls: Array<{ name: string; total: number }> } {
  const { characterId, characterName, sheet } = params;
  const heroInitMod = sheet.derived?.initiative ?? 0;
  const heroInit = rollD20(heroInitMod, 'NORMAL').total;
  const goblinInit = rollD20(2, 'NORMAL').total;
  const acolyteInit = rollD20(1, 'NORMAL').total;

  const combatants: EncounterCombatant[] = [
    {
      id: characterId,
      name: characterName,
      kind: 'PLAYER',
      initiative: heroInit,
      dexModifier: Math.floor((sheet.abilities.dex - 10) / 2),
      hpCurrent: sheet.hp.current,
      hpMax: sheet.hp.max,
      ac: sheet.derived?.armorClass ?? 10,
      speedFt: sheet.speedFt ?? 30,
      conditions: [...(sheet.conditions ?? [])],
      actionEconomy: {
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false,
        movementRemainingFt: sheet.speedFt ?? 30,
      },
      position: { x: 3, y: 4 },
    },
    {
      id: 'enemy-goblin-saqueador',
      name: 'Goblin Saqueador',
      kind: 'ENEMY',
      initiative: goblinInit,
      dexModifier: 2,
      hpCurrent: 10,
      hpMax: 10,
      ac: 13,
      speedFt: 30,
      conditions: [],
      actionEconomy: {
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false,
        movementRemainingFt: 30,
      },
      position: { x: 8, y: 3 },
    },
    {
      id: 'enemy-acolito-cinzas',
      name: 'Acólito das Cinzas',
      kind: 'ENEMY',
      initiative: acolyteInit,
      dexModifier: 1,
      hpCurrent: 14,
      hpMax: 14,
      ac: 12,
      speedFt: 30,
      conditions: [],
      actionEconomy: {
        actionUsed: false,
        bonusActionUsed: false,
        reactionUsed: false,
        movementRemainingFt: 30,
      },
      position: { x: 10, y: 5 },
    },
  ];

  const encounter = createEncounter({
    combatants,
    environmentTags: ['nave-submersa', 'poças-rasas', 'luz-de-tochas'],
  });

  return {
    encounter,
    initiativeRolls: [
      { name: characterName, total: heroInit },
      { name: 'Goblin Saqueador', total: goblinInit },
      { name: 'Acólito das Cinzas', total: acolyteInit },
    ],
  };
}

function stepEnemyTowardHero(
  enemyPos: { x: number; y: number },
  heroPos: { x: number; y: number },
  maxSteps: number,
  gridConfig: TacticalGridConfig,
  occupied: ReadonlyArray<{ x: number; y: number }>,
): { x: number; y: number } {
  let current = { ...enemyPos };
  const blockedSet = new Set(
    gridConfig.blocked_cells.map((c) => `${c.x},${c.y}`),
  );
  const occupiedSet = new Set(occupied.map((c) => `${c.x},${c.y}`));

  for (let step = 0; step < maxSteps; step += 1) {
    const dist = calculateGridDistanceFt(
      current,
      heroPos,
      gridConfig.cell_size_ft ?? 5,
    );
    if (dist <= 5) break;

    const dx = Math.sign(heroPos.x - current.x);
    const dy = Math.sign(heroPos.y - current.y);
    const candidates = [
      { x: current.x + dx, y: current.y + dy },
      { x: current.x + dx, y: current.y },
      { x: current.x, y: current.y + dy },
    ];

    let moved = false;
    for (const cand of candidates) {
      if (
        cand.x < 0 ||
        cand.x >= gridConfig.width ||
        cand.y < 0 ||
        cand.y >= gridConfig.height
      ) {
        continue;
      }
      const key = `${cand.x},${cand.y}`;
      if (blockedSet.has(key) || occupiedSet.has(key)) continue;
      if (cand.x === heroPos.x && cand.y === heroPos.y) continue;
      current = cand;
      moved = true;
      break;
    }

    if (!moved) break;
  }

  return current;
}

export interface EnemyTurnSummary {
  enemyName: string;
  movedTo?: { x: number; y: number };
  attackTotal?: number;
  hit?: boolean;
  damage?: number;
  summary: string;
}

export function resolveEnemyTurnsUntilPlayer(params: {
  encounter: EncounterState;
  heroId: string;
  heroName: string;
  heroAc: number;
  gridConfig: TacticalGridConfig;
}): {
  encounter: EncounterState;
  heroDamageTaken: number;
  logs: EnemyTurnSummary[];
  resolution: ReturnType<typeof isEncounterResolved>;
} {
  let current = params.encounter;
  let heroDamageTaken = 0;
  const logs: EnemyTurnSummary[] = [];

  // Safety guard against infinite loops
  for (let safety = 0; safety < 12; safety += 1) {
    const res = isEncounterResolved(current);
    if (res.resolved) {
      return { encounter: current, heroDamageTaken, logs, resolution: res };
    }

    const active = getActiveCombatant(current);
    if (active.kind !== 'ENEMY') {
      return { encounter: current, heroDamageTaken, logs, resolution: res };
    }

    const hero = current.combatants.find((c) => c.id === params.heroId);
    const heroPos = hero?.position
      ? { x: hero.position.x ?? 3, y: hero.position.y ?? 4 }
      : { x: 3, y: 4 };
    const enemyPos = active.position
      ? { x: active.position.x ?? 8, y: active.position.y ?? 3 }
      : { x: 8, y: 3 };

    const occupiedOthers = current.combatants
      .filter((c) => c.id !== active.id && c.hpCurrent > 0 && c.position)
      .map((c) => ({ x: c.position!.x ?? 0, y: c.position!.y ?? 0 }));

    const maxCells = Math.max(
      1,
      Math.floor(active.speedFt / (params.gridConfig.cell_size_ft ?? 5)),
    );
    const newPos = stepEnemyTowardHero(
      enemyPos,
      heroPos,
      maxCells,
      params.gridConfig,
      occupiedOthers,
    );

    const updatedCombatants = current.combatants.map((c) =>
      c.id === active.id
        ? { ...c, position: { ...c.position, x: newPos.x, y: newPos.y } }
        : c,
    );
    current = { ...current, combatants: updatedCombatants };

    const distanceAfterMoveFt = calculateGridDistanceFt(
      newPos,
      heroPos,
      params.gridConfig.cell_size_ft ?? 5,
    );

    if (distanceAfterMoveFt <= 5) {
      const atk = rollDice('1d20+4');
      const isHit = atk.isCriticalSuccess || (!atk.isCriticalFailure && atk.total >= params.heroAc);
      if (isHit) {
        const dmg = rollDice(atk.isCriticalSuccess ? '2d6+2' : '1d6+2').total;
        heroDamageTaken += dmg;
        current = applyCombatantHpDelta(current, params.heroId, -dmg);
        logs.push({
          enemyName: active.name,
          movedTo: newPos,
          attackTotal: atk.total,
          hit: true,
          damage: dmg,
          summary: `${active.name} avançou para (${newPos.x}, ${newPos.y}), atacou ${params.heroName} (${atk.total} vs CA ${params.heroAc}) e causou ${dmg} de dano!`,
        });
      } else {
        logs.push({
          enemyName: active.name,
          movedTo: newPos,
          attackTotal: atk.total,
          hit: false,
          summary: `${active.name} avançou para (${newPos.x}, ${newPos.y}), atacou ${params.heroName} (${atk.total} vs CA ${params.heroAc}), mas errou o golpe.`,
        });
      }
    } else if (distanceAfterMoveFt <= 45) {
      const atk = rollDice('1d20+3');
      const isHit = atk.isCriticalSuccess || (!atk.isCriticalFailure && atk.total >= params.heroAc);
      if (isHit) {
        const dmg = rollDice(atk.isCriticalSuccess ? '2d4+1' : '1d4+1').total;
        heroDamageTaken += dmg;
        current = applyCombatantHpDelta(current, params.heroId, -dmg);
        logs.push({
          enemyName: active.name,
          movedTo: newPos,
          attackTotal: atk.total,
          hit: true,
          damage: dmg,
          summary: `${active.name} disparou de (${newPos.x}, ${newPos.y}) contra ${params.heroName} (${atk.total} vs CA ${params.heroAc}) e causou ${dmg} de dano!`,
        });
      } else {
        logs.push({
          enemyName: active.name,
          movedTo: newPos,
          attackTotal: atk.total,
          hit: false,
          summary: `${active.name} disparou de (${newPos.x}, ${newPos.y}) contra ${params.heroName} (${atk.total} vs CA ${params.heroAc}), mas o projétil desviou.`,
        });
      }
    } else {
      logs.push({
        enemyName: active.name,
        movedTo: newPos,
        summary: `${active.name} avançou pelo terreno até (${newPos.x}, ${newPos.y}) aproximando-se de ${params.heroName}.`,
      });
    }

    const afterAttackRes = isEncounterResolved(current);
    if (afterAttackRes.resolved) {
      return {
        encounter: current,
        heroDamageTaken,
        logs,
        resolution: afterAttackRes,
      };
    }

    current = advanceEncounterTurn(current);
  }

  return {
    encounter: current,
    heroDamageTaken,
    logs,
    resolution: isEncounterResolved(current),
  };
}
