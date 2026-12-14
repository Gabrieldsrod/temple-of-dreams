import { createGoogleGenerativeAI } from '@ai-sdk/google';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Dnd2024SheetSchema } from '@temple-of-dreams/ruleset-dnd2024';
import {
  AdjudicateIntentOutputSchema,
  type AdjudicateIntentOutput,
  type AiModelTier,
  type AiUsageTelemetry,
  type EncounterCombatant,
  type GmStreamEvent,
  type GmStreamRequest,
} from '@temple-of-dreams/shared';
import { generateObject, streamText } from 'ai';
import { and, asc, desc, eq } from 'drizzle-orm';
import {
  EXPLORATION_NODE_SCENES,
  createSanctuaryEncounter,
} from '../campaigns/solo-encounters.js';
import { DatabaseService } from '../database/database.service.js';
import {
  activeEncounters,
  blueprints,
  campaignEvents,
  campaignMembers,
  campaigns,
  characters,
  maps,
  sessions,
  worldEntities,
} from '../database/schema.js';
import {
  STATIC_ADJUDICATION_SYSTEM_PROMPT,
  STATIC_GM_SYSTEM_PROMPT,
  buildCompactCampaignPrompt,
  buildOutcomeDramaticBrief,
} from './context-builder.js';

type StreamEmitter = (event: GmStreamEvent) => void;

@Injectable()
export class AiGmService {
  private readonly googleProvider: ReturnType<
    typeof createGoogleGenerativeAI
  > | null;

  constructor(private readonly databaseService: DatabaseService) {
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
    this.googleProvider = apiKey
      ? createGoogleGenerativeAI({ apiKey })
      : null;
  }

  private getModelId(tier: AiModelTier): string {
    switch (tier) {
      case 'FAST':
        return process.env.AI_MODEL_FAST?.trim() || 'gemini-2.5-flash';
      case 'FRONTIER':
        return process.env.AI_MODEL_FRONTIER?.trim() || 'gemini-2.5-pro';
      case 'NARRATIVE':
      default:
        return process.env.AI_MODEL_NARRATIVE?.trim() || 'gemini-2.5-flash';
    }
  }

  private requireDb() {
    if (!this.databaseService.db) {
      throw new ServiceUnavailableException('Database is not configured');
    }
    return this.databaseService.db;
  }

  private async adjudicateIntent(
    contextPrompt: string,
    playerText: string,
  ): Promise<AdjudicateIntentOutput> {
    if (!this.googleProvider) {
      return {
        decision: 'NO_ROLL_NEEDED',
        reasoning: 'Modo sem chave Gemini configurada.',
      };
    }

    const modelId = this.getModelId('FAST');
    const model = this.googleProvider(modelId);
    const userPrompt = `${contextPrompt}\n\n[INTENÇÃO DO JOGADOR]\n"${playerText}"\n\nDecida a adjudicação mecânica em JSON estrito.`;

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const prompt =
          attempt === 0
            ? userPrompt
            : `${userPrompt}\n\nCorrija o erro de schema anterior: ${lastError instanceof Error ? lastError.message : 'JSON inválido'}`;

        const result = await generateObject({
          model,
          schema: AdjudicateIntentOutputSchema,
          system: STATIC_ADJUDICATION_SYSTEM_PROMPT,
          prompt,
          temperature: 0.1,
          maxOutputTokens: 220,
        });
        return result.object;
      } catch (err) {
        lastError = err;
      }
    }

    return {
      decision: 'NO_ROLL_NEEDED',
      reasoning: 'Fallback narrativo após erro de adjudicação.',
    };
  }

  private async streamNarration(params: {
    tier: AiModelTier;
    systemPrompt: string;
    userPrompt: string;
    maxOutputTokens: number;
    emit: StreamEmitter;
  }): Promise<{ text: string; usage?: AiUsageTelemetry }> {
    const startedAt = Date.now();
    const modelId = this.getModelId(params.tier);

    if (!this.googleProvider) {
      const fallback =
        'O Mestre IA ainda não está conectado: adicione sua chave `GOOGLE_GENERATIVE_AI_API_KEY` no arquivo `.env` na raiz do projeto e reinicie a API para ativar a narração em tempo real com Gemini.';
      params.emit({ type: 'delta', text: fallback });
      return { text: fallback };
    }

    const result = streamText({
      model: this.googleProvider(modelId),
      system: params.systemPrompt,
      prompt: params.userPrompt,
      temperature: 0.8,
      maxOutputTokens: params.maxOutputTokens,
    });

    let fullText = '';
    for await (const delta of result.textStream) {
      if (delta) {
        fullText += delta;
        params.emit({ type: 'delta', text: delta });
      }
    }

    const tokenUsage = await result.usage;
    const usage: AiUsageTelemetry = {
      model: modelId,
      tier: params.tier,
      inputTokens: tokenUsage.inputTokens,
      outputTokens: tokenUsage.outputTokens,
      latencyMs: Date.now() - startedAt,
    };

    return { text: fullText.trim(), usage };
  }

  async handleGmStream(
    campaignId: string,
    userId: string,
    request: GmStreamRequest,
    emit: StreamEmitter,
  ): Promise<void> {
    const db = this.requireDb();

    // 1. Verify membership & load full campaign context
    const [member] = await db
      .select()
      .from(campaignMembers)
      .where(
        and(
          eq(campaignMembers.campaignId, campaignId),
          eq(campaignMembers.userId, userId),
        ),
      )
      .limit(1);

    if (!member) {
      throw new ForbiddenException('You are not a member of this campaign');
    }
    if (member.role === 'SPECTATOR') {
      throw new ForbiddenException('Spectators cannot interact with the AI GM');
    }

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);

    if (!campaign) {
      throw new NotFoundException(`Campaign "${campaignId}" not found`);
    }
    if (campaign.version !== request.expectedVersion) {
      throw new ConflictException({
        message: 'Campaign version conflict (Optimistic Locking)',
        expectedVersion: request.expectedVersion,
        currentVersion: campaign.version,
      });
    }

    const [char] = await db
      .select()
      .from(characters)
      .where(
        and(
          eq(characters.id, request.characterId),
          eq(characters.campaignId, campaignId),
        ),
      )
      .limit(1);

    if (!char) {
      throw new NotFoundException(`Character "${request.characterId}" not found`);
    }

    const [openSession] = await db
      .select()
      .from(sessions)
      .where(
        and(eq(sessions.campaignId, campaignId), eq(sessions.status, 'OPEN')),
      )
      .orderBy(desc(sessions.sessionNumber))
      .limit(1);

    if (!openSession) {
      throw new BadRequestException('No open session found for campaign');
    }

    const [bpRow, encounterRows, entities, recentEvents] = await Promise.all([
      campaign.blueprintId
        ? db
            .select()
            .from(blueprints)
            .where(eq(blueprints.id, campaign.blueprintId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select()
        .from(activeEncounters)
        .where(eq(activeEncounters.campaignId, campaignId))
        .limit(1),
      db
        .select()
        .from(worldEntities)
        .where(eq(worldEntities.campaignId, campaignId)),
      db
        .select()
        .from(campaignEvents)
        .where(eq(campaignEvents.campaignId, campaignId))
        .orderBy(asc(campaignEvents.seq)),
    ]);

    const sheet = Dnd2024SheetSchema.parse(char.sheetData);
    const activeEnc = encounterRows[0] ?? null;

    const contextPrompt = buildCompactCampaignPrompt({
      campaignTitle: campaign.title,
      blueprintPremise: bpRow[0]?.premise ?? null,
      characterName: char.name,
      sheet,
      sceneState: campaign.sceneState,
      activeEncounter: activeEnc
        ? {
            round: activeEnc.round,
            activeTurnIndex: activeEnc.activeTurnIndex,
            combatants: activeEnc.initiativeOrder as EncounterCombatant[],
            environmentTags: activeEnc.environmentTags,
          }
        : null,
      entities: entities.map((e) => ({
        id: e.id,
        entityType: e.entityType,
        name: e.name,
        status: e.status,
        summary: e.summary,
        metadata: (e.metadata ?? {}) as Record<string, unknown>,
      })),
      recentEvents: recentEvents.map((ev) => ({
        seq: ev.seq,
        eventType: ev.eventType,
        payload: ev.payload,
      })),
    });

    // 2. FAST-PATH: Narrate the last deterministic backend event (0 tokens on adjudication!)
    if (request.mode === 'NARRATE_LAST_EVENT') {
      const lastEvent = recentEvents[recentEvents.length - 1];
      if (!lastEvent) {
        throw new BadRequestException('No recent event to narrate');
      }

      emit({ type: 'status', message: 'Mestre narrando desfecho...' });
      const { brief, tier, maxOutputTokens } = buildOutcomeDramaticBrief(
        {
          seq: lastEvent.seq,
          eventType: lastEvent.eventType,
          payload: lastEvent.payload,
        },
        char.name,
      );

      const narration = await this.streamNarration({
        tier,
        systemPrompt: STATIC_GM_SYSTEM_PROMPT,
        userPrompt: `${contextPrompt}\n\n[DESFECHO OFICIAL PARA NARRAR]\n${brief}`,
        maxOutputTokens,
        emit,
      });

      const saved = await db.transaction(async (tx) => {
        const nextSeq = campaign.lastSeq + 1;
        const nextVersion = campaign.version + 1;
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: nextSeq,
          actorType: 'AI_GM',
          actorId: null,
          eventType: 'GM_NARRATION',
          payload: {
            text: narration.text,
            ...(narration.usage ? { usage: narration.usage } : {}),
          },
        });
        const [updated] = await tx
          .update(campaigns)
          .set({
            lastSeq: nextSeq,
            version: nextVersion,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(campaigns.id, campaignId),
              eq(campaigns.version, request.expectedVersion),
            ),
          )
          .returning();
        return updated;
      });

      emit({
        type: 'done',
        campaignVersion: saved?.version ?? campaign.version + 1,
        lastSeq: saved?.lastSeq ?? campaign.lastSeq + 1,
        turnPhase: saved?.turnPhase ?? campaign.turnPhase,
        usage: narration.usage,
      });
      return;
    }

    // 3. INTENT MODE: requires player text
    const playerText = request.text?.trim();
    if (!playerText) {
      throw new BadRequestException('Intent text is required');
    }

    // 3a. OOC Channel (clarify rules / intent without mutating game world)
    if (request.isOoc) {
      emit({ type: 'adjudication', decision: 'OOC' });
      emit({ type: 'status', message: 'Mestre respondendo fora do personagem...' });
      const narration = await this.streamNarration({
        tier: 'FAST',
        systemPrompt:
          'Você é o Mestre de D&D 2024 respondendo uma dúvida ou ajuste FORA DO PERSONAGEM (OOC) em português claro, amigável e conciso (máximo 1 parágrafo). Não avance a cena nem altere o estado do jogo.',
        userPrompt: `${contextPrompt}\n\n[MENSAGEM FORA DO PERSONAGEM]\n"${playerText}"`,
        maxOutputTokens: 240,
        emit,
      });

      const saved = await db.transaction(async (tx) => {
        const seq1 = campaign.lastSeq + 1;
        const seq2 = campaign.lastSeq + 2;
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: seq1,
          actorType: 'CHARACTER',
          actorId: char.id,
          eventType: 'PLAYER_INTENT',
          payload: { text: playerText, isOoc: true },
        });
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: seq2,
          actorType: 'AI_GM',
          actorId: null,
          eventType: 'GM_NARRATION',
          payload: {
            text: narration.text,
            isOoc: true,
            ...(narration.usage ? { usage: narration.usage } : {}),
          },
        });
        const [updated] = await tx
          .update(campaigns)
          .set({
            lastSeq: seq2,
            version: campaign.version + 1,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(campaigns.id, campaignId),
              eq(campaigns.version, request.expectedVersion),
            ),
          )
          .returning();
        return updated;
      });

      emit({
        type: 'done',
        campaignVersion: saved?.version ?? campaign.version + 1,
        lastSeq: saved?.lastSeq ?? campaign.lastSeq + 2,
        turnPhase: saved?.turnPhase ?? campaign.turnPhase,
        usage: narration.usage,
      });
      return;
    }

    // 3b. Stage 1 — Adjudicate Intent (Tier 1 FAST)
    emit({ type: 'status', message: 'Mestre avaliando sua ação...' });
    const adjudication = await this.adjudicateIntent(contextPrompt, playerText);
    emit({
      type: 'adjudication',
      decision: adjudication.decision,
      summary: adjudication.reasoning,
    });

    // 3c. Stage 2 & 3 — Apply deterministic state transition + stream narration
    let narrationText = '';
    let narrationUsage: AiUsageTelemetry | undefined;

    if (adjudication.decision === 'REQUEST_ROLL') {
      emit({ type: 'status', message: 'Mestre preparando o teste...' });
      const checkReason = adjudication.reason ?? adjudication.reasoning;
      const streamed = await this.streamNarration({
        tier: 'NARRATIVE',
        systemPrompt: STATIC_GM_SYSTEM_PROMPT,
        userPrompt: `${contextPrompt}\n\n[AÇÃO DO JOGADOR]\n"${playerText}"\n\n[DECISÃO DO JUIZ]\nExige teste de ${adjudication.skill} (CD ${adjudication.dc}): ${checkReason}.\nNarre em 2 ou 3 frases a tensão imediata do momento e convide o jogador a rolar os dados, SEM revelar ainda se ele passou ou falhou.`,
        maxOutputTokens: 160,
        emit,
      });
      narrationText = streamed.text;
      narrationUsage = streamed.usage;
    } else if (adjudication.decision === 'START_COMBAT') {
      emit({ type: 'status', message: 'Confronto iniciado! Narrando abertura...' });
      const streamed = await this.streamNarration({
        tier: 'FRONTIER',
        systemPrompt: STATIC_GM_SYSTEM_PROMPT,
        userPrompt: `${contextPrompt}\n\n[AÇÃO DO JOGADOR]\n"${playerText}"\n\n[EVENTO]\nUm combate acaba de começar na cena (${adjudication.reasoning}). Narre em 1 parágrafo curto e tenso o início do confronto.`,
        maxOutputTokens: 240,
        emit,
      });
      narrationText = streamed.text;
      narrationUsage = streamed.usage;
    } else {
      emit({ type: 'status', message: 'Mestre narrando...' });
      const streamed = await this.streamNarration({
        tier: 'NARRATIVE',
        systemPrompt: STATIC_GM_SYSTEM_PROMPT,
        userPrompt: `${contextPrompt}\n\n[AÇÃO DO JOGADOR]\n"${playerText}"\n\nNenhum teste de dados é necessário. Narre a consequência imediata da ação e a resposta do ambiente ou NPCs presentes.`,
        maxOutputTokens: 340,
        emit,
      });
      narrationText = streamed.text;
      narrationUsage = streamed.usage;
    }

    // Commit everything atomically in one SQL transaction (Auto-Save + Optimistic Locking)
    const saved = await db.transaction(async (tx) => {
      let currentSeq = campaign.lastSeq + 1;
      let nextTurnPhase = campaign.turnPhase;
      let nextPendingInteraction = campaign.pendingInteraction;
      let nextSceneState = campaign.sceneState;

      // 1. PLAYER_INTENT
      await tx.insert(campaignEvents).values({
        campaignId,
        sessionId: openSession.id,
        seq: currentSeq,
        actorType: 'CHARACTER',
        actorId: char.id,
        eventType: 'PLAYER_INTENT',
        payload: { text: playerText, isOoc: false },
      });

      // 2. Apply adjudication effects deterministically
      if (adjudication.decision === 'REQUEST_ROLL') {
        const checkReason = adjudication.reason ?? adjudication.reasoning;
        nextTurnPhase = 'AWAITING_ROLL';
        nextPendingInteraction = {
          kind: 'SKILL_CHECK',
          characterId: char.id,
          skillId: adjudication.skill,
          dc: adjudication.dc,
          advantageState: adjudication.advantage,
          reason: checkReason,
        };
        currentSeq += 1;
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: currentSeq,
          actorType: 'AI_GM',
          actorId: null,
          eventType: 'ROLL_REQUESTED',
          payload: {
            skillId: adjudication.skill,
            dc: adjudication.dc,
            reason: checkReason,
            advantageState: adjudication.advantage,
          },
        });
      } else if (adjudication.decision === 'START_COMBAT' && !activeEnc) {
        const [tacticalMap] = await tx
          .select()
          .from(maps)
          .where(
            and(
              eq(maps.campaignId, campaignId),
              eq(maps.mapType, 'TACTICAL_GRID'),
            ),
          )
          .limit(1);

        const { encounter: createdEncounter, initiativeRolls } =
          createSanctuaryEncounter({
            characterId: char.id,
            characterName: char.name,
            sheet,
          });

        await tx.insert(activeEncounters).values({
          campaignId,
          mapId: tacticalMap?.id ?? null,
          round: createdEncounter.round,
          activeTurnIndex: createdEncounter.activeTurnIndex,
          initiativeOrder: createdEncounter.combatants,
          environmentTags:
            adjudication.environmentTags.length > 0
              ? adjudication.environmentTags
              : createdEncounter.environmentTags,
        });

        nextTurnPhase = 'COMBAT_ACTIVE';
        nextPendingInteraction = null;
        nextSceneState = {
          ...campaign.sceneState,
          active_map_id: tacticalMap?.id ?? campaign.sceneState.active_map_id,
          description:
            EXPLORATION_NODE_SCENES[campaign.sceneState.location_id ?? '']
              ?.description ?? campaign.sceneState.description,
          party_position: {
            ...campaign.sceneState.party_position,
            x: 3,
            y: 4,
          },
        };

        currentSeq += 1;
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: currentSeq,
          actorType: 'AI_GM',
          actorId: null,
          eventType: 'COMBAT_STARTED',
          payload: {
            round: createdEncounter.round,
            initiativeRolls,
            summary: adjudication.reasoning,
          },
        });
      } else if (adjudication.decision === 'NO_ROLL_NEEDED') {
        if (adjudication.sceneTagsToAdd?.length) {
          const mergedTags = Array.from(
            new Set([
              ...(campaign.sceneState.tags ?? []),
              ...adjudication.sceneTagsToAdd,
            ]),
          );
          nextSceneState = { ...nextSceneState, tags: mergedTags };
        }

        // Progressive Lorebook discovery triggered by AI GM
        if (adjudication.discoverEntityNames?.length) {
          const targets = new Set(
            adjudication.discoverEntityNames.map((n) => n.toLowerCase()),
          );
          for (const entity of entities) {
            if (targets.has(entity.name.toLowerCase())) {
              const prevMeta = (entity.metadata ?? {}) as Record<
                string,
                unknown
              >;
              await tx
                .update(worldEntities)
                .set({
                  status: entity.status === 'DORMANT' ? 'ACTIVE' : entity.status,
                  metadata: { ...prevMeta, discovered: true },
                  updatedAt: new Date(),
                })
                .where(eq(worldEntities.id, entity.id));
            }
          }
        }

        // Causal DEED recording
        if (adjudication.recordDeed) {
          await tx.insert(worldEntities).values({
            campaignId,
            entityType: 'DEED',
            name: adjudication.recordDeed.title,
            status: adjudication.recordDeed.dormantHook ? 'DORMANT' : 'ACTIVE',
            summary: adjudication.recordDeed.summary,
            metadata: {
              weight: adjudication.recordDeed.weight,
              discovered: true,
              ...(adjudication.recordDeed.dormantHook
                ? { dormant_hook: adjudication.recordDeed.dormantHook }
                : {}),
            },
          });
        }
      }

      // 3. GM_NARRATION
      if (narrationText) {
        currentSeq += 1;
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: currentSeq,
          actorType: 'AI_GM',
          actorId: null,
          eventType: 'GM_NARRATION',
          payload: {
            text: narrationText,
            ...(narrationUsage ? { usage: narrationUsage } : {}),
          },
        });
      }

      const [updated] = await tx
        .update(campaigns)
        .set({
          turnPhase: nextTurnPhase,
          pendingInteraction: nextPendingInteraction,
          sceneState: nextSceneState,
          lastSeq: currentSeq,
          version: campaign.version + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(campaigns.id, campaignId),
            eq(campaigns.version, request.expectedVersion),
          ),
        )
        .returning();

      if (!updated) {
        throw new ConflictException(
          'Campaign version changed concurrently during AI GM turn',
        );
      }

      return updated;
    });

    emit({
      type: 'done',
      campaignVersion: saved.version,
      lastSeq: saved.lastSeq,
      turnPhase: saved.turnPhase,
      usage: narrationUsage,
    });
  }
}
