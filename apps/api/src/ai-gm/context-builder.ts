import type { Dnd2024Sheet } from '@temple-of-dreams/ruleset-dnd2024';
import type {
  AiModelTier,
  EncounterCombatant,
  SceneState,
} from '@temple-of-dreams/shared';

export const STATIC_GM_SYSTEM_PROMPT = `Você é o Mestre de Jogo (Narrador e Juiz Criativo) de Temple of Dreams, um RPG de mesa solo de D&D 2024 em português do Brasil.

DIRETRIZES DE ESTILO (OBRIGATÓRIAS):
- Tom: dark fantasy arquitetônico, sensorial e preciso (pedra úmida, latão, névoa, aço, silêncio).
- Nunca invente HP, CA, rolagens de dados ou resultados mecânicos: respeite 100% os fatos fornecidos pelo motor do jogo.
- Não repita números frios na prosa literária (ex.: em vez de "você tirou 17 e causou 9 de dano", descreva o impacto físico correspondente ao brief dramático).
- Evite clichês batidos ("um arrepio percorre sua espinha", "seus olhos brilham com determinação") e NÃO termine todo turno com a pergunta mecânica "O que você faz?".
- Em falhas, pratique Fail Forward: a cena avança com tensão, custo ou nova informação, sem travar a história.
- Seja conciso e direto: 1 a 2 parágrafos em exploração/diálogo; 2 a 4 frases ágeis em combate.

EXEMPLOS DE REFERÊNCIA (GOLDEN FEW-SHOTS):
[Combate visceral] A lâmina encontra uma brecha sob o ombro do saqueador; ele recua cambaleando sobre as lajes alagadas, a respiração curta enquanto tenta firmar o escudo lascado.
[Diálogo com subtexto] Elias não desvia o olhar do mapa ao responder. Os dedos trêmulos pousam sobre o contorno das falésias: "Os dois rapazes levaram lanternas de óleo. Nenhuma delas voltou a aparecer no horizonte."
[Fail Forward] O limo cede sob sua bota antes que consiga decifrar o selo inteiro. O barulho ecoa pela nave abobadada — e, atrás da segunda coluna, uma tocha se move.`;

export const STATIC_ADJUDICATION_SYSTEM_PROMPT = `Você é o Juiz de Regras Criativo de Temple of Dreams (D&D 2024).
Analise a intenção do jogador diante da cena atual e decida em JSON estrito:
- NO_ROLL_NEEDED: conversa comum, observação trivial, deslocamento narrativo sem risco ou ação que não exige teste. Use discoverEntityNames para revelar entidades/missões ocultas (ex.: "Os Batedores do Santuário") quando o jogador obtiver essa informação em cena, e recordDeed apenas para decisões morais/narrativas marcantes.
- REQUEST_ROLL: apenas quando houver incerteza real e consequência interessante (ex.: investigar pistas ocultas, persuadir alguém desconfiado, escalar sob chuva, esgueirar-se). Escolha uma perícia D&D 2024 válida em inglês minúsculo (perception, investigation, survival, stealth, athletics, persuasion, deception, insight, arcana, religion, medicine, sleight_of_hand, acrobatics, intimidation, nature, history) e CD entre 10 e 18.
- START_COMBAT: somente se o jogador iniciar hostilidade direta ou cair em confronto armado claro na cena.

Responda estritamente no schema JSON solicitado, com reasoning em 1 frase curta em português.`;

export interface ContextEntitySummary {
  id: string;
  entityType: string;
  name: string;
  status: string;
  summary: string;
  metadata: Record<string, unknown>;
}

export interface ContextEventSummary {
  seq: number;
  eventType: string;
  payload: Record<string, unknown>;
}

export interface CampaignContextInput {
  campaignTitle: string;
  blueprintPremise?: string | null;
  characterName: string;
  sheet: Dnd2024Sheet;
  sceneState: SceneState;
  activeEncounter: {
    round: number;
    activeTurnIndex: number;
    combatants: EncounterCombatant[];
    environmentTags: string[];
  } | null;
  entities: ContextEntitySummary[];
  recentEvents: ContextEventSummary[];
}

export function describeHpRatio(current: number, max: number): string {
  if (current <= 0) return 'Abatido (0 HP)';
  const ratio = current / Math.max(1, max);
  if (ratio > 0.75) return 'Intacto';
  if (ratio > 0.5) return 'Arranhado';
  if (ratio > 0.15) return 'Ferido (Bloodied)';
  return 'À beira do colapso';
}

export function buildCompactCampaignPrompt(input: CampaignContextInput): string {
  const {
    campaignTitle,
    blueprintPremise,
    characterName,
    sheet,
    sceneState,
    activeEncounter,
    entities,
    recentEvents,
  } = input;

  // 1. Static Campaign + Character Identity (cache-friendly)
  const pivotalDeeds = entities.filter(
    (e) =>
      e.entityType === 'DEED' &&
      (e.metadata?.weight === 'PIVOTAL' || e.status === 'ACTIVE'),
  );
  const campaignBlock = [
    `[CAMPANHA] ${campaignTitle}`,
    blueprintPremise ? `Premissa: ${blueprintPremise}` : null,
    `Personagem: ${characterName} (${sheet.species} ${sheet.className} Nv.${sheet.level})`,
    pivotalDeeds.length > 0
      ? `Feitos Marcantes: ${pivotalDeeds.map((d) => `${d.name}: ${d.summary}`).join(' | ')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  // 2. Semi-Static Scene & GM Screen (Lorebook + hidden hooks)
  const sceneEntities = entities
    .filter((e) => e.entityType !== 'DEED')
    .slice(0, 8)
    .map((e) => {
      const voice =
        typeof e.metadata?.voice_style === 'string'
          ? ` | Voz: ${e.metadata.voice_style}`
          : '';
      const hiddenTag =
        e.metadata?.discovered === false || e.status === 'DORMANT'
          ? ' [OCULTO DO JOGADOR — pode revelar se ele descobrir]'
          : '';
      return `- [${e.entityType}] ${e.name}${hiddenTag}: ${e.summary}${voice}`;
    });

  const sceneBlock = [
    `[CENA ATUAL] Local: ${sceneState.location_id ?? 'desconhecido'}`,
    `Descrição: ${sceneState.description}`,
    sceneState.tags.length > 0 ? `Tags: ${sceneState.tags.join(', ')}` : null,
    sceneEntities.length > 0
      ? `Escudo do Mestre (NPCs, Missões e Segredos):\n${sceneEntities.join('\n')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  // 3. Dynamic Turn Snapshot (always at the end to preserve prefix cache)
  const equipped = (sheet.inventory ?? [])
    .filter((i) => i.equipped)
    .map((i) => i.name)
    .join(', ');
  const conditions =
    sheet.conditions.length > 0 ? sheet.conditions.join(', ') : 'nenhuma';

  const snapshotLines = [
    `[ESTADO VIVO] HP: ${sheet.hp.current}/${sheet.hp.max} (${describeHpRatio(sheet.hp.current, sheet.hp.max)}) | CA: ${sheet.derived?.armorClass ?? 10} | Condições: ${conditions}`,
    equipped ? `Equipado: ${equipped}` : null,
  ];

  if (activeEncounter) {
    const combatLines = activeEncounter.combatants.map((c) => {
      const pos = c.position ? `(${c.position.x ?? 0},${c.position.y ?? 0})` : '';
      return `${c.name} [${c.kind}] ${describeHpRatio(c.hpCurrent, c.hpMax)} ${c.hpCurrent}/${c.hpMax} HP CA ${c.ac} ${pos}`;
    });
    snapshotLines.push(
      `[COMBATE ATIVO — Rodada ${activeEncounter.round}] ${combatLines.join(' ; ')}`,
    );
  }

  const windowSize = activeEncounter ? 4 : 7;
  const historySlice = recentEvents.slice(-windowSize).map((ev) => {
    const p = ev.payload;
    if (ev.eventType === 'GM_NARRATION' && typeof p.text === 'string') {
      return `Mestre: ${p.text}`;
    }
    if (ev.eventType === 'PLAYER_INTENT' && typeof p.text === 'string') {
      return `${characterName}: ${p.text}`;
    }
    if (ev.eventType === 'MAP_MOVED') {
      const dest =
        typeof p.label === 'string'
          ? p.label
          : typeof p.x === 'number' && typeof p.y === 'number'
            ? `casa (${p.x},${p.y})`
            : 'novo local';
      return `[Movimento] ${characterName} moveu-se para ${dest}`;
    }
    if (ev.eventType === 'DICE_ROLLED') {
      return `[Rolagem] ${JSON.stringify(p)}`;
    }
    if (ev.eventType === 'COMBAT_STARTED' && typeof p.summary === 'string') {
      return `[Combate] ${p.summary}`;
    }
    if (ev.eventType === 'COMBAT_ENDED' && typeof p.summary === 'string') {
      return `[Fim de Combate] ${p.summary}`;
    }
    if (p.action === 'ENEMY_TURN' && typeof p.summary === 'string') {
      return `[Inimigo] ${p.summary}`;
    }
    return `[${ev.eventType}]`;
  });

  const dynamicBlock = [
    ...snapshotLines.filter(Boolean),
    historySlice.length > 0
      ? `[HISTÓRICO RECENTE]\n${historySlice.join('\n')}`
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  return `${campaignBlock}\n\n${sceneBlock}\n\n${dynamicBlock}`;
}

export function buildOutcomeDramaticBrief(
  event: ContextEventSummary,
  characterName: string,
): { brief: string; tier: AiModelTier; maxOutputTokens: number } {
  const p = event.payload;

  if (event.eventType === 'DICE_ROLLED') {
    const roll = (p.roll ?? {}) as {
      total?: number;
      isCriticalSuccess?: boolean;
      isCriticalFailure?: boolean;
    };
    const attack = p.attack as
      | {
          weaponName?: string;
          targetName?: string;
          hit?: boolean;
          damage?: number;
          targetHpCurrent?: number;
          targetHpMax?: number;
          targetDefeated?: boolean;
        }
      | undefined;

    if (attack) {
      const isDramatic =
        roll.isCriticalSuccess === true ||
        roll.isCriticalFailure === true ||
        attack.targetDefeated === true;
      const hpStatus = describeHpRatio(
        attack.targetHpCurrent ?? 0,
        attack.targetHpMax ?? 1,
      );
      const critNote = roll.isCriticalSuccess
        ? 'ACERTO CRÍTICO devastador!'
        : roll.isCriticalFailure
          ? 'FALHA CRÍTICA desastrosa!'
          : '';
      const brief = attack.hit
        ? `${characterName} acertou ${attack.targetName} com ${attack.weaponName}. ${critNote} Estado físico atual do alvo: ${hpStatus}.${attack.targetDefeated ? ' O inimigo foi abatido!' : ''}`
        : `${characterName} atacou ${attack.targetName} com ${attack.weaponName}, mas o golpe não atravessou a defesa. ${critNote}`;
      return {
        brief,
        tier: isDramatic ? 'FRONTIER' : 'NARRATIVE',
        maxOutputTokens: isDramatic ? 260 : 180,
      };
    }

    const resolution = p.resolution as
      | { success?: boolean; summary?: string }
      | undefined;
    const isDramatic =
      roll.isCriticalSuccess === true || roll.isCriticalFailure === true;
    const brief = resolution
      ? `Resultado oficial do teste de ${characterName}: ${resolution.success ? 'SUCESSO' : 'FALHA'}. ${resolution.summary ?? ''} ${isDramatic ? (roll.isCriticalSuccess ? '(Sucesso extraordinário — 20 natural!)' : '(Falha crítica — 1 natural, aplique Fail Forward!)') : ''}`
      : `${characterName} realizou uma rolagem com resultado final ${roll.total ?? '?'}.`;

    return {
      brief,
      tier: isDramatic ? 'FRONTIER' : 'NARRATIVE',
      maxOutputTokens: 320,
    };
  }

  if (event.eventType === 'COMBAT_ENDED') {
    const summary = typeof p.summary === 'string' ? p.summary : 'Combate encerrado.';
    return {
      brief: `Desfecho do combate: ${summary}`,
      tier: 'FRONTIER',
      maxOutputTokens: 360,
    };
  }

  return {
    brief: `Último evento registrado: ${event.eventType}. Narre brevemente a reação do ambiente à ação de ${characterName}.`,
    tier: 'NARRATIVE',
    maxOutputTokens: 280,
  };
}
