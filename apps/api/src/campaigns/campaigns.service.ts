import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  advanceEncounterTurn,
  moveExplorationNode,
  moveZone,
  rollD20,
  rollDice,
  type RulesetRegistry,
} from '@temple-of-dreams/core-engine';
import {
  Dnd2024SheetSchema,
  applyLevelUp,
  applyLongRest,
  applyShortRest,
  equipInventoryItem,
  type Dnd2024Sheet,
} from '@temple-of-dreams/ruleset-dnd2024';
import {
  ExplorationMapConfigSchema,
  SceneStateSchema,
  ZoneMapConfigSchema,
  type CampaignEventType,
  type CreateCampaignRequest,
  type CreateCharacterRequest,
  type EncounterCombatant,
  type SceneState,
  type SubmitActionCommand,
} from '@temple-of-dreams/shared';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { OfficialBlueprintStructure } from '../blueprints/official-blueprint.seed.js';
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
import { RULESET_REGISTRY } from '../rulesets/rulesets.module.js';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(RULESET_REGISTRY) private readonly rulesetRegistry: RulesetRegistry,
  ) {}

  private requireDb() {
    if (!this.databaseService.db) {
      throw new ServiceUnavailableException('Database is not configured');
    }
    return this.databaseService.db;
  }

  private async requireMembership(campaignId: string, userId: string) {
    const db = this.requireDb();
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
    return member;
  }

  async listUserCampaigns(userId: string) {
    const db = this.requireDb();
    const rows = await db
      .select({
        campaign: campaigns,
        role: campaignMembers.role,
        joinedAt: campaignMembers.joinedAt,
      })
      .from(campaignMembers)
      .innerJoin(campaigns, eq(campaignMembers.campaignId, campaigns.id))
      .where(eq(campaignMembers.userId, userId))
      .orderBy(desc(campaigns.updatedAt));

    return rows.map((row) => ({
      ...row.campaign,
      role: row.role,
      joinedAt: row.joinedAt,
    }));
  }

  async createCampaign(userId: string, input: CreateCampaignRequest) {
    const db = this.requireDb();
    if (!this.rulesetRegistry.has(input.rulesetId)) {
      throw new BadRequestException(`Unsupported ruleset "${input.rulesetId}"`);
    }

    return db.transaction(async (tx) => {
      let blueprintStructure: OfficialBlueprintStructure | null = null;

      if (input.blueprintId) {
        const [bp] = await tx
          .select()
          .from(blueprints)
          .where(eq(blueprints.id, input.blueprintId))
          .limit(1);

        if (!bp) {
          throw new NotFoundException(
            `Blueprint "${input.blueprintId}" not found`,
          );
        }
        blueprintStructure =
          bp.structure as unknown as OfficialBlueprintStructure;
      }

      const initialSceneState: SceneState = SceneStateSchema.parse({
        location_id: blueprintStructure?.startingLocationId ?? 'start',
        description:
          blueprintStructure?.startingSceneDescription ??
          'O início de uma nova jornada.',
        tags: blueprintStructure?.startingSceneTags ?? [],
        clocks: [],
        active_map_id: null,
      });

      const [createdCampaign] = await tx
        .insert(campaigns)
        .values({
          blueprintId: input.blueprintId ?? null,
          rulesetId: input.rulesetId,
          title: input.title,
          status: 'ACTIVE',
          turnPhase: 'FREE_PLAY',
          pendingInteraction: null,
          sceneState: initialSceneState,
          lastSeq: 0,
          version: 1,
        })
        .returning();

      if (!createdCampaign) {
        throw new Error('Failed to create campaign');
      }

      await tx.insert(campaignMembers).values({
        campaignId: createdCampaign.id,
        userId,
        role: 'HOST',
      });

      // Clone initial maps from blueprint (preserving parent_map_key hierarchy)
      let activeMapId: string | null = null;
      let defaultNodeId: string | undefined;
      const mapKeyToId = new Map<string, string>();

      for (const initialMap of blueprintStructure?.initialMaps ?? []) {
        const parentMapId = initialMap.parent_map_key
          ? (mapKeyToId.get(initialMap.parent_map_key) ?? null)
          : null;

        const [createdMap] = await tx
          .insert(maps)
          .values({
            campaignId: createdCampaign.id,
            parentMapId,
            name: initialMap.name,
            mapType: initialMap.map_type,
            imageUrl: initialMap.image_url ?? null,
            config: initialMap.config,
            fogOfWar: initialMap.fog_of_war,
          })
          .returning();

        if (createdMap) {
          mapKeyToId.set(initialMap.key, createdMap.id);
          if (!activeMapId) {
            activeMapId = createdMap.id;
            const parsedExp = ExplorationMapConfigSchema.safeParse(
              initialMap.config,
            );
            if (parsedExp.success) {
              defaultNodeId = parsedExp.data.default_node_id;
            }
          }
        }
      }

      // Seed initial Lorebook entities from blueprint
      for (const entity of blueprintStructure?.initialEntities ?? []) {
        await tx.insert(worldEntities).values({
          campaignId: createdCampaign.id,
          entityType: entity.entityType,
          name: entity.name,
          status: entity.status,
          summary: entity.summary,
          metadata: entity.metadata,
        });
      }

      const [session] = await tx
        .insert(sessions)
        .values({
          campaignId: createdCampaign.id,
          sessionNumber: 1,
          status: 'OPEN',
        })
        .returning();

      if (!session) {
        throw new Error('Failed to create initial session');
      }

      await tx.insert(campaignEvents).values({
        campaignId: createdCampaign.id,
        sessionId: session.id,
        seq: 1,
        actorType: 'SYSTEM',
        actorId: null,
        eventType: 'GM_NARRATION',
        payload: {
          text:
            blueprintStructure?.openingNarration ??
            `Campanha "${createdCampaign.title}" iniciada.`,
        },
      });

      const updatedSceneState: SceneState = {
        ...initialSceneState,
        active_map_id: activeMapId,
        ...(defaultNodeId
          ? { party_position: { node_id: defaultNodeId } }
          : {}),
      };

      const [finalCampaign] = await tx
        .update(campaigns)
        .set({
          sceneState: updatedSceneState,
          lastSeq: 1,
          updatedAt: new Date(),
        })
        .where(eq(campaigns.id, createdCampaign.id))
        .returning();

      return {
        campaign: finalCampaign ?? createdCampaign,
        session,
      };
    });
  }

  async createCharacter(
    campaignId: string,
    userId: string,
    input: CreateCharacterRequest,
  ) {
    const db = this.requireDb();
    const member = await this.requireMembership(campaignId, userId);
    if (member.role === 'SPECTATOR') {
      throw new ForbiddenException('Spectators cannot create characters');
    }

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);

    if (!campaign) {
      throw new NotFoundException(`Campaign "${campaignId}" not found`);
    }

    const plugin = this.rulesetRegistry.get<Dnd2024Sheet>(campaign.rulesetId);
    const parsedSheet = plugin.sheetSchema.safeParse({
      ...input.sheetData,
      name: input.name,
    });
    if (!parsedSheet.success) {
      throw new BadRequestException({
        message: 'Invalid character sheet data',
        issues: parsedSheet.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const validation = plugin.validateCharacterCreation(
      parsedSheet.data,
      input.mode,
    );
    if (!validation.valid) {
      throw new BadRequestException({
        message: 'Character creation failed ruleset validation',
        errors: validation.errors,
      });
    }

    const computedSheet = plugin.computeDerivedStats(parsedSheet.data);

    const [created] = await db
      .insert(characters)
      .values({
        campaignId,
        controlledByUserId: input.isSidekick ? null : userId,
        rulesetId: campaign.rulesetId,
        name: input.name,
        isSidekick: input.isSidekick,
        level: computedSheet.level,
        sheetData: computedSheet as unknown as Record<string, unknown>,
      })
      .returning();

    return created;
  }

  async getCampaignState(campaignId: string, userId: string) {
    const db = this.requireDb();
    const member = await this.requireMembership(campaignId, userId);

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .limit(1);

    if (!campaign) {
      throw new NotFoundException(`Campaign "${campaignId}" not found`);
    }

    const [
      campaignCharacters,
      campaignMaps,
      campaignSessions,
      encounterRows,
      recentEvents,
      entities,
    ] = await Promise.all([
      db
        .select()
        .from(characters)
        .where(eq(characters.campaignId, campaignId))
        .orderBy(asc(characters.createdAt)),
      db
        .select()
        .from(maps)
        .where(eq(maps.campaignId, campaignId))
        .orderBy(asc(maps.createdAt)),
      db
        .select()
        .from(sessions)
        .where(eq(sessions.campaignId, campaignId))
        .orderBy(desc(sessions.sessionNumber))
        .limit(1),
      db
        .select()
        .from(activeEncounters)
        .where(eq(activeEncounters.campaignId, campaignId))
        .limit(1),
      db
        .select()
        .from(campaignEvents)
        .where(eq(campaignEvents.campaignId, campaignId))
        .orderBy(asc(campaignEvents.seq)),
      db
        .select()
        .from(worldEntities)
        .where(eq(worldEntities.campaignId, campaignId)),
    ]);

    return {
      role: member.role,
      campaign,
      activeSession: campaignSessions[0] ?? null,
      characters: campaignCharacters,
      maps: campaignMaps,
      activeEncounter: encounterRows[0] ?? null,
      worldEntities: entities,
      events: recentEvents,
    };
  }

  async submitAction(
    campaignId: string,
    userId: string,
    command: SubmitActionCommand,
  ) {
    const db = this.requireDb();
    const member = await this.requireMembership(campaignId, userId);
    if (member.role === 'SPECTATOR') {
      throw new ForbiddenException('Spectators cannot perform campaign actions');
    }

    return db.transaction(async (tx) => {
      const [campaign] = await tx
        .select()
        .from(campaigns)
        .where(eq(campaigns.id, campaignId))
        .limit(1);

      if (!campaign) {
        throw new NotFoundException(`Campaign "${campaignId}" not found`);
      }

      if (campaign.version !== command.expectedVersion) {
        throw new ConflictException({
          message: 'Campaign version conflict (Optimistic Locking)',
          expectedVersion: command.expectedVersion,
          currentVersion: campaign.version,
        });
      }

      const [openSession] = await tx
        .select()
        .from(sessions)
        .where(
          and(
            eq(sessions.campaignId, campaignId),
            eq(sessions.status, 'OPEN'),
          ),
        )
        .orderBy(desc(sessions.sessionNumber))
        .limit(1);

      if (!openSession) {
        throw new BadRequestException('No open session found for campaign');
      }

      let nextTurnPhase = campaign.turnPhase;
      let nextPendingInteraction = campaign.pendingInteraction;
      let nextSceneState = campaign.sceneState;
      let eventType: CampaignEventType = 'STATE_MUTATED';
      let eventPayload: Record<string, unknown> = {};
      let actorId: string | null = userId;
      let actorType: 'PLAYER' | 'CHARACTER' | 'SYSTEM' = 'PLAYER';

      switch (command.type) {
        case 'NARRATIVE_INTENT': {
          eventType = 'PLAYER_INTENT';
          actorType = 'CHARACTER';
          actorId = command.characterId;
          eventPayload = {
            text: command.text,
            isOoc: command.isOoc,
          };
          break;
        }

        case 'ROLL_DICE': {
          const rollResult = command.formula
            ? rollDice(command.formula)
            : rollD20(0, command.advantageState ?? 'NORMAL');

          eventType = 'DICE_ROLLED';
          actorType = 'CHARACTER';
          actorId = command.characterId;
          eventPayload = { roll: rollResult };

          if (
            campaign.turnPhase === 'AWAITING_ROLL' &&
            campaign.pendingInteraction?.kind === 'SKILL_CHECK'
          ) {
            const [char] = await tx
              .select()
              .from(characters)
              .where(
                and(
                  eq(characters.id, command.characterId),
                  eq(characters.campaignId, campaignId),
                ),
              )
              .limit(1);

            if (char) {
              const plugin = this.rulesetRegistry.get<Dnd2024Sheet>(
                campaign.rulesetId,
              );
              const sheet = Dnd2024SheetSchema.parse(char.sheetData);
              const resolution = plugin.resolveSkillCheck({
                sheet,
                skillId: campaign.pendingInteraction.skillId,
                dc: campaign.pendingInteraction.dc,
                roll: rollResult,
                advantageState: campaign.pendingInteraction.advantageState,
              });
              eventPayload = { roll: rollResult, resolution };
            }
            nextTurnPhase = 'FREE_PLAY';
            nextPendingInteraction = null;
          }
          break;
        }

        case 'MOVE_PARTY': {
          const [mapRecord] = await tx
            .select()
            .from(maps)
            .where(
              and(eq(maps.id, command.mapId), eq(maps.campaignId, campaignId)),
            )
            .limit(1);

          if (!mapRecord) {
            throw new NotFoundException(`Map "${command.mapId}" not found`);
          }

          if (command.targetNodeId) {
            const config = ExplorationMapConfigSchema.parse(mapRecord.config);
            const move = moveExplorationNode(
              config,
              campaign.sceneState.party_position?.node_id,
              command.targetNodeId,
            );
            const existingRevealed = new Set(
              mapRecord.fogOfWar.revealed_node_ids ?? [],
            );
            for (const id of move.revealedNodeIds) {
              existingRevealed.add(id);
            }

            await tx
              .update(maps)
              .set({
                fogOfWar: {
                  ...mapRecord.fogOfWar,
                  revealed_node_ids: Array.from(existingRevealed),
                },
                updatedAt: new Date(),
              })
              .where(eq(maps.id, mapRecord.id));

            nextSceneState = {
              ...campaign.sceneState,
              location_id: move.node.id,
              active_map_id: mapRecord.id,
              party_position: { node_id: move.node.id },
            };
            eventType = 'MAP_MOVED';
            eventPayload = {
              mapId: mapRecord.id,
              targetNodeId: move.node.id,
              label: move.node.label,
            };
          } else if (command.targetZoneId) {
            const config = ZoneMapConfigSchema.parse(mapRecord.config);
            const move = moveZone(
              config,
              campaign.sceneState.party_position?.zone_id,
              command.targetZoneId,
            );
            nextSceneState = {
              ...campaign.sceneState,
              active_map_id: mapRecord.id,
              tags: move.sceneTags,
              party_position: { zone_id: move.zone.id },
            };
            eventType = 'MAP_MOVED';
            eventPayload = {
              mapId: mapRecord.id,
              targetZoneId: move.zone.id,
              name: move.zone.name,
            };
          } else {
            nextSceneState = {
              ...campaign.sceneState,
              active_map_id: mapRecord.id,
              party_position: {
                ...campaign.sceneState.party_position,
                x: command.targetX,
                y: command.targetY,
              },
            };
            eventType = 'MAP_MOVED';
            eventPayload = {
              mapId: mapRecord.id,
              x: command.targetX,
              y: command.targetY,
            };
          }
          break;
        }

        case 'EQUIP_ITEM':
        case 'REST':
        case 'LEVEL_UP': {
          const [char] = await tx
            .select()
            .from(characters)
            .where(
              and(
                eq(characters.id, command.characterId),
                eq(characters.campaignId, campaignId),
              ),
            )
            .limit(1);

          if (!char) {
            throw new NotFoundException(
              `Character "${command.characterId}" not found`,
            );
          }
          if (
            char.controlledByUserId !== userId &&
            member.role !== 'HOST'
          ) {
            throw new ForbiddenException(
              'You do not control this character sheet',
            );
          }

          const currentSheet = Dnd2024SheetSchema.parse(char.sheetData);
          let updatedSheet: Dnd2024Sheet;

          if (command.type === 'EQUIP_ITEM') {
            updatedSheet = equipInventoryItem(
              currentSheet,
              command.itemId,
              command.equipped,
            );
            eventPayload = {
              action: 'EQUIP_ITEM',
              characterId: char.id,
              itemId: command.itemId,
              equipped: command.equipped,
              armorClass: updatedSheet.derived?.armorClass,
            };
          } else if (command.type === 'REST') {
            if (command.restType === 'LONG') {
              updatedSheet = applyLongRest(currentSheet);
              eventPayload = {
                action: 'LONG_REST',
                characterId: char.id,
                hpCurrent: updatedSheet.hp.current,
              };
            } else {
              const shortResult = applyShortRest(
                currentSheet,
                Math.min(1, currentSheet.hitDice?.current ?? 0),
              );
              updatedSheet = shortResult.updatedSheet;
              eventPayload = {
                action: 'SHORT_REST',
                characterId: char.id,
                healedAmount: shortResult.healedAmount,
                diceSpent: shortResult.diceSpent,
              };
            }
          } else {
            updatedSheet = applyLevelUp(currentSheet);
            eventPayload = {
              action: 'LEVEL_UP',
              characterId: char.id,
              newLevel: updatedSheet.level,
              hpMax: updatedSheet.hp.max,
            };
          }

          await tx
            .update(characters)
            .set({
              level: updatedSheet.level,
              sheetData: updatedSheet as unknown as Record<string, unknown>,
              updatedAt: new Date(),
            })
            .where(eq(characters.id, char.id));

          actorType = 'CHARACTER';
          actorId = char.id;
          break;
        }

        case 'END_TURN': {
          const [encounter] = await tx
            .select()
            .from(activeEncounters)
            .where(eq(activeEncounters.campaignId, campaignId))
            .limit(1);

          if (!encounter) {
            throw new BadRequestException('No active encounter in campaign');
          }

          const nextEncounter = advanceEncounterTurn({
            round: encounter.round,
            activeTurnIndex: encounter.activeTurnIndex,
            combatants: encounter.initiativeOrder as EncounterCombatant[],
            environmentTags: encounter.environmentTags,
          });

          await tx
            .update(activeEncounters)
            .set({
              round: nextEncounter.round,
              activeTurnIndex: nextEncounter.activeTurnIndex,
              initiativeOrder: nextEncounter.combatants,
              updatedAt: new Date(),
            })
            .where(eq(activeEncounters.id, encounter.id));

          eventPayload = {
            action: 'END_TURN',
            endedBy: command.combatantId,
            round: nextEncounter.round,
            activeTurnIndex: nextEncounter.activeTurnIndex,
          };
          break;
        }

        case 'RESOLVE_CHOICE': {
          if (
            campaign.turnPhase !== 'AWAITING_ROLL' ||
            campaign.pendingInteraction?.kind !== 'PLAYER_CHOICE'
          ) {
            throw new BadRequestException('No pending player choice to resolve');
          }
          const chosenOption =
            campaign.pendingInteraction.options[command.optionIndex];
          if (!chosenOption) {
            throw new BadRequestException('Invalid choice optionIndex');
          }
          nextTurnPhase = 'FREE_PLAY';
          nextPendingInteraction = null;
          eventPayload = {
            action: 'RESOLVE_CHOICE',
            optionIndex: command.optionIndex,
            chosenOption,
          };
          break;
        }
      }

      const nextSeq = campaign.lastSeq + 1;
      const nextVersion = campaign.version + 1;

      const [savedEvent] = await tx
        .insert(campaignEvents)
        .values({
          campaignId,
          sessionId: openSession.id,
          seq: nextSeq,
          actorType,
          actorId,
          eventType,
          payload: eventPayload,
        })
        .returning();

      const [updatedCampaign] = await tx
        .update(campaigns)
        .set({
          turnPhase: nextTurnPhase,
          pendingInteraction: nextPendingInteraction,
          sceneState: nextSceneState,
          lastSeq: nextSeq,
          version: nextVersion,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(campaigns.id, campaignId),
            eq(campaigns.version, command.expectedVersion),
          ),
        )
        .returning();

      if (!updatedCampaign) {
        throw new ConflictException(
          'Campaign version changed concurrently during transaction',
        );
      }

      return {
        campaign: updatedCampaign,
        event: savedEvent,
      };
    });
  }
}
