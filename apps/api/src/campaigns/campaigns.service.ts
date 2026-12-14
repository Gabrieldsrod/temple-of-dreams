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
  applyCombatantHpDelta,
  calculateGridDistanceFt,
  consumeCombatantAction,
  getActiveCombatant,
  isEncounterResolved,
  moveExplorationNode,
  moveZone,
  rollD20,
  rollDice,
  validateTacticalCellMove,
  type RulesetRegistry,
} from '@temple-of-dreams/core-engine';
import {
  Dnd2024SheetSchema,
  applyLevelUp,
  applyLongRest,
  applyShortRest,
  equipInventoryItem,
  executePrimitive,
  getAbilityModifier,
  getProficiencyBonus,
  type Dnd2024Sheet,
} from '@temple-of-dreams/ruleset-dnd2024';
import {
  ExplorationMapConfigSchema,
  SceneStateSchema,
  TacticalGridConfigSchema,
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
import {
  EXPLORATION_NODE_SCENES,
  EXPLORE_ACTIONS,
  createSanctuaryEncounter,
  resolveEnemyTurnsUntilPlayer,
} from './solo-encounters.js';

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

    const visibleEntities = entities.filter((entity) => {
      const meta = (entity.metadata ?? {}) as Record<string, unknown>;
      if (meta.discovered === false) return false;
      if (entity.status === 'DORMANT' || entity.status === 'HIDDEN') {
        return false;
      }
      return true;
    });

    return {
      role: member.role,
      campaign,
      activeSession: campaignSessions[0] ?? null,
      characters: campaignCharacters,
      maps: campaignMaps,
      activeEncounter: encounterRows[0] ?? null,
      worldEntities: visibleEntities,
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
      const extraEvents: Array<{
        actorType: 'PLAYER' | 'CHARACTER' | 'SYSTEM';
        actorId: string | null;
        eventType: CampaignEventType;
        payload: Record<string, unknown>;
      }> = [];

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

              const pendingReason = campaign.pendingInteraction.reason;
              const matchedAction = Object.values(EXPLORE_ACTIONS).find(
                (a) => a.reason === pendingReason,
              );
              if (matchedAction) {
                const outcomeNarration = resolution.success
                  ? matchedAction.successText
                  : matchedAction.failureText;
                if (outcomeNarration) {
                  extraEvents.push({
                    actorType: 'SYSTEM',
                    actorId: null,
                    eventType: 'GM_NARRATION',
                    payload: { text: outcomeNarration },
                  });
                }
              }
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

            const nodeScene = EXPLORATION_NODE_SCENES[move.node.id];
            nextSceneState = {
              ...campaign.sceneState,
              location_id: move.node.id,
              description: nodeScene?.description ?? campaign.sceneState.description,
              tags: nodeScene?.tags ?? campaign.sceneState.tags,
              active_map_id: mapRecord.id,
              party_position: {
                ...campaign.sceneState.party_position,
                node_id: move.node.id,
              },
            };
            eventType = 'MAP_MOVED';
            eventPayload = {
              mapId: mapRecord.id,
              targetNodeId: move.node.id,
              label: move.node.label,
            };
            if (nodeScene?.description) {
              extraEvents.push({
                actorType: 'SYSTEM',
                actorId: null,
                eventType: 'GM_NARRATION',
                payload: { text: nodeScene.description },
              });
            }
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
            const targetX = command.targetX ?? 0;
            const targetY = command.targetY ?? 0;
            const gridConfig = TacticalGridConfigSchema.parse(mapRecord.config);
            const fromX = campaign.sceneState.party_position?.x ?? 3;
            const fromY = campaign.sceneState.party_position?.y ?? 4;

            const [encounter] = await tx
              .select()
              .from(activeEncounters)
              .where(eq(activeEncounters.campaignId, campaignId))
              .limit(1);

            const occupiedCells: Array<{ x: number; y: number }> = [];
            if (encounter) {
              const combatants =
                encounter.initiativeOrder as EncounterCombatant[];
              for (const c of combatants) {
                if (c.kind === 'ENEMY' && c.hpCurrent > 0 && c.position) {
                  occupiedCells.push({
                    x: c.position.x ?? 0,
                    y: c.position.y ?? 0,
                  });
                }
              }
            }

            let distanceFt = 0;
            try {
              const validation = validateTacticalCellMove({
                config: gridConfig,
                from: { x: fromX, y: fromY },
                to: { x: targetX, y: targetY },
                occupiedCells,
              });
              distanceFt = validation.distanceFt;
            } catch (err) {
              throw new BadRequestException(
                err instanceof Error ? err.message : 'Invalid tactical move',
              );
            }

            if (encounter && distanceFt > 0) {
              const encounterState = {
                round: encounter.round,
                activeTurnIndex: encounter.activeTurnIndex,
                combatants: encounter.initiativeOrder as EncounterCombatant[],
                environmentTags: encounter.environmentTags,
              };
              const activeCombatant = getActiveCombatant(encounterState);
              if (activeCombatant.kind !== 'PLAYER') {
                throw new BadRequestException('It is not your turn to move');
              }

              let afterMove;
              try {
                afterMove = consumeCombatantAction(
                  encounterState,
                  activeCombatant.id,
                  'MOVEMENT',
                  distanceFt,
                );
              } catch (err) {
                throw new BadRequestException(
                  err instanceof Error ? err.message : 'Insufficient movement',
                );
              }

              const updatedCombatants = afterMove.combatants.map((c) =>
                c.id === activeCombatant.id
                  ? { ...c, position: { ...c.position, x: targetX, y: targetY } }
                  : c,
              );

              await tx
                .update(activeEncounters)
                .set({
                  initiativeOrder: updatedCombatants,
                  updatedAt: new Date(),
                })
                .where(eq(activeEncounters.id, encounter.id));
            }

            nextSceneState = {
              ...campaign.sceneState,
              active_map_id: mapRecord.id,
              party_position: {
                ...campaign.sceneState.party_position,
                x: targetX,
                y: targetY,
              },
            };
            eventType = 'MAP_MOVED';
            eventPayload = {
              mapId: mapRecord.id,
              x: targetX,
              y: targetY,
              distanceFt,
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

          let nextEncounter = advanceEncounterTurn({
            round: encounter.round,
            activeTurnIndex: encounter.activeTurnIndex,
            combatants: encounter.initiativeOrder as EncounterCombatant[],
            environmentTags: encounter.environmentTags,
          });

          const heroCombatant = nextEncounter.combatants.find(
            (c) => c.kind === 'PLAYER',
          );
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

          const gridConfig = tacticalMap
            ? TacticalGridConfigSchema.parse(tacticalMap.config)
            : { width: 16, height: 9, cell_size_ft: 5, blocked_cells: [] };

          let encounterEndedOutcome: 'VICTORY' | 'DEFEAT' | null = null;

          if (heroCombatant) {
            const enemyPhase = resolveEnemyTurnsUntilPlayer({
              encounter: nextEncounter,
              heroId: heroCombatant.id,
              heroName: heroCombatant.name,
              heroAc: heroCombatant.ac,
              gridConfig,
            });
            nextEncounter = enemyPhase.encounter;

            if (enemyPhase.heroDamageTaken > 0) {
              const [heroChar] = await tx
                .select()
                .from(characters)
                .where(eq(characters.id, heroCombatant.id))
                .limit(1);

              if (heroChar) {
                const heroSheet = Dnd2024SheetSchema.parse(heroChar.sheetData);
                const updatedHp = Math.max(
                  0,
                  heroSheet.hp.current - enemyPhase.heroDamageTaken,
                );
                const updatedHeroSheet: Dnd2024Sheet = {
                  ...heroSheet,
                  hp: { ...heroSheet.hp, current: updatedHp },
                };
                await tx
                  .update(characters)
                  .set({
                    sheetData: updatedHeroSheet as unknown as Record<
                      string,
                      unknown
                    >,
                    updatedAt: new Date(),
                  })
                  .where(eq(characters.id, heroChar.id));
              }
            }

            for (const log of enemyPhase.logs) {
              extraEvents.push({
                actorType: 'SYSTEM',
                actorId: null,
                eventType: 'STATE_MUTATED',
                payload: {
                  action: 'ENEMY_TURN',
                  enemyName: log.enemyName,
                  summary: log.summary,
                  damage: log.damage ?? 0,
                  hit: log.hit ?? false,
                },
              });
            }

            if (enemyPhase.resolution.resolved) {
              encounterEndedOutcome =
                enemyPhase.resolution.outcome === 'VICTORY'
                  ? 'VICTORY'
                  : 'DEFEAT';
            }
          }

          if (encounterEndedOutcome) {
            await tx
              .delete(activeEncounters)
              .where(eq(activeEncounters.id, encounter.id));
            nextTurnPhase = 'FREE_PLAY';
            extraEvents.push({
              actorType: 'SYSTEM',
              actorId: null,
              eventType: 'COMBAT_ENDED',
              payload: {
                outcome: encounterEndedOutcome,
                summary:
                  encounterEndedOutcome === 'VICTORY'
                    ? 'Todos os inimigos foram derrotados! A Nave Submersa está segura.'
                    : 'Seu personagem caiu inconsciente! Use Descanso Longo na ficha para se recuperar.',
              },
            });
          } else {
            await tx
              .update(activeEncounters)
              .set({
                round: nextEncounter.round,
                activeTurnIndex: nextEncounter.activeTurnIndex,
                initiativeOrder: nextEncounter.combatants,
                updatedAt: new Date(),
              })
              .where(eq(activeEncounters.id, encounter.id));
          }

          eventPayload = {
            action: 'END_TURN',
            endedBy: command.combatantId,
            round: nextEncounter.round,
            activeTurnIndex: nextEncounter.activeTurnIndex,
          };
          break;
        }

        case 'EXPLORE_ACTION': {
          const actionDef = EXPLORE_ACTIONS[command.actionId];
          if (!actionDef) {
            throw new BadRequestException(
              `Unknown exploration action "${command.actionId}"`,
            );
          }

          if (actionDef.kind === 'NARRATION' && actionDef.narration) {
            eventType = 'GM_NARRATION';
            actorType = 'SYSTEM';
            actorId = null;
            eventPayload = {
              text: actionDef.narration,
              actionId: actionDef.actionId,
            };

            if (actionDef.actionId === 'TALK_ELIAS') {
              const dormantQuests = await tx
                .select()
                .from(worldEntities)
                .where(
                  and(
                    eq(worldEntities.campaignId, campaignId),
                    eq(worldEntities.entityType, 'QUEST'),
                    eq(worldEntities.status, 'DORMANT'),
                  ),
                );
              for (const quest of dormantQuests) {
                const prevMeta = (quest.metadata ?? {}) as Record<
                  string,
                  unknown
                >;
                await tx
                  .update(worldEntities)
                  .set({
                    status: 'ACTIVE',
                    metadata: { ...prevMeta, discovered: true },
                    updatedAt: new Date(),
                  })
                  .where(eq(worldEntities.id, quest.id));
              }
            }
          } else if (
            actionDef.kind === 'SKILL_CHECK' &&
            actionDef.skillId &&
            actionDef.dc &&
            actionDef.reason
          ) {
            nextTurnPhase = 'AWAITING_ROLL';
            nextPendingInteraction = {
              kind: 'SKILL_CHECK',
              characterId: command.characterId,
              skillId: actionDef.skillId,
              dc: actionDef.dc,
              advantageState: 'NORMAL',
              reason: actionDef.reason,
            };
            eventType = 'ROLL_REQUESTED';
            actorType = 'SYSTEM';
            actorId = null;
            eventPayload = {
              skillId: actionDef.skillId,
              dc: actionDef.dc,
              reason: actionDef.reason,
            };
          }
          break;
        }

        case 'START_ENCOUNTER': {
          const [existing] = await tx
            .select()
            .from(activeEncounters)
            .where(eq(activeEncounters.campaignId, campaignId))
            .limit(1);
          if (existing) {
            throw new BadRequestException(
              'Já existe um combate em andamento nesta campanha.',
            );
          }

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

          const sheet = Dnd2024SheetSchema.parse(char.sheetData);
          const { encounter: initialEncounter, initiativeRolls } =
            createSanctuaryEncounter({
              characterId: char.id,
              characterName: char.name,
              sheet,
            });

          const gridConfig = tacticalMap
            ? TacticalGridConfigSchema.parse(tacticalMap.config)
            : { width: 16, height: 9, cell_size_ft: 5, blocked_cells: [] };

          let liveEncounter = initialEncounter;
          const openingEnemyPhase = resolveEnemyTurnsUntilPlayer({
            encounter: liveEncounter,
            heroId: char.id,
            heroName: char.name,
            heroAc: sheet.derived?.armorClass ?? 10,
            gridConfig,
          });
          liveEncounter = openingEnemyPhase.encounter;

          if (openingEnemyPhase.heroDamageTaken > 0) {
            const updatedHp = Math.max(
              0,
              sheet.hp.current - openingEnemyPhase.heroDamageTaken,
            );
            const updatedSheet: Dnd2024Sheet = {
              ...sheet,
              hp: { ...sheet.hp, current: updatedHp },
            };
            await tx
              .update(characters)
              .set({
                sheetData: updatedSheet as unknown as Record<string, unknown>,
                updatedAt: new Date(),
              })
              .where(eq(characters.id, char.id));
          }

          await tx.insert(activeEncounters).values({
            campaignId,
            mapId: tacticalMap?.id ?? null,
            round: liveEncounter.round,
            activeTurnIndex: liveEncounter.activeTurnIndex,
            initiativeOrder: liveEncounter.combatants,
            environmentTags: liveEncounter.environmentTags,
          });

          nextTurnPhase = 'COMBAT_ACTIVE';
          nextPendingInteraction = null;
          nextSceneState = {
            ...campaign.sceneState,
            location_id: 'santuario-submerso',
            description:
              EXPLORATION_NODE_SCENES['santuario-submerso']?.description ??
              campaign.sceneState.description,
            tags:
              EXPLORATION_NODE_SCENES['santuario-submerso']?.tags ??
              campaign.sceneState.tags,
            active_map_id: tacticalMap?.id ?? campaign.sceneState.active_map_id,
            party_position: {
              ...campaign.sceneState.party_position,
              node_id: 'santuario-submerso',
              x: 3,
              y: 4,
            },
          };

          eventType = 'COMBAT_STARTED';
          actorType = 'SYSTEM';
          actorId = null;
          eventPayload = {
            round: liveEncounter.round,
            initiativeRolls,
            summary:
              'Emboscada na Nave Submersa! Um Goblin Saqueador e um Acólito das Cinzas erguem suas armas entre as colunas alagadas.',
          };

          for (const log of openingEnemyPhase.logs) {
            extraEvents.push({
              actorType: 'SYSTEM',
              actorId: null,
              eventType: 'STATE_MUTATED',
              payload: {
                action: 'ENEMY_TURN',
                enemyName: log.enemyName,
                summary: log.summary,
                damage: log.damage ?? 0,
                hit: log.hit ?? false,
              },
            });
          }
          break;
        }

        case 'COMBAT_ATTACK': {
          const [encounter] = await tx
            .select()
            .from(activeEncounters)
            .where(eq(activeEncounters.campaignId, campaignId))
            .limit(1);
          if (!encounter) {
            throw new BadRequestException('Nenhum combate ativo no momento.');
          }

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

          const encounterState = {
            round: encounter.round,
            activeTurnIndex: encounter.activeTurnIndex,
            combatants: encounter.initiativeOrder as EncounterCombatant[],
            environmentTags: encounter.environmentTags,
          };

          const activeCombatant = getActiveCombatant(encounterState);
          if (activeCombatant.id !== char.id) {
            throw new BadRequestException('Não é o turno deste personagem.');
          }

          const target = encounterState.combatants.find(
            (c) => c.id === command.targetId,
          );
          if (!target || target.hpCurrent <= 0) {
            throw new BadRequestException('Alvo inválido ou já derrotado.');
          }

          const heroPos = activeCombatant.position
            ? {
                x: activeCombatant.position.x ?? 3,
                y: activeCombatant.position.y ?? 4,
              }
            : { x: 3, y: 4 };
          const targetPos = target.position
            ? { x: target.position.x ?? 8, y: target.position.y ?? 3 }
            : { x: 8, y: 3 };
          const distanceFt = calculateGridDistanceFt(heroPos, targetPos, 5);

          if (distanceFt > 60) {
            throw new BadRequestException(
              `Alvo fora de alcance (${Math.round(distanceFt * 0.3)}m). Aproxime-se no Mapa de Combate.`,
            );
          }

          let afterAction;
          try {
            afterAction = consumeCombatantAction(
              encounterState,
              char.id,
              'ACTION',
            );
          } catch (err) {
            throw new BadRequestException(
              err instanceof Error ? err.message : 'Ação já utilizada neste turno.',
            );
          }

          const sheet = Dnd2024SheetSchema.parse(char.sheetData);
          const isMelee = distanceFt <= 5;
          const equippedWeapon = (sheet.inventory ?? []).find(
            (item) => item.category === 'WEAPON' && item.equipped,
          );
          const weaponName = isMelee
            ? (equippedWeapon?.name ?? 'Ataque Corpo a Corpo')
            : 'Ataque à Distância';
          const damageFormula = isMelee ? '1d8+3' : '1d6+2';

          const rawAttackRoll = rollD20(0, command.advantageState ?? 'NORMAL');
          const exec = executePrimitive(
            sheet,
            isMelee
              ? {
                  type: 'MELEE_ATTACK',
                  targetAc: target.ac,
                  attackRoll: rawAttackRoll,
                  damageFormula,
                  damageType: 'slashing',
                  weaponId: weaponName,
                }
              : {
                  type: 'RANGED_ATTACK',
                  targetAc: target.ac,
                  attackRoll: rawAttackRoll,
                  damageFormula,
                  damageType: 'piercing',
                  weaponId: weaponName,
                },
          );

          const hpMutation = exec.resolution.mutations.find(
            (m) => m.type === 'UPDATE_HP',
          );
          const damageDealt =
            exec.resolution.success && hpMutation && hpMutation.type === 'UPDATE_HP'
              ? Math.abs(hpMutation.delta)
              : 0;
          const afterDamage =
            damageDealt > 0
              ? applyCombatantHpDelta(afterAction, target.id, -damageDealt)
              : afterAction;

          const updatedTarget = afterDamage.combatants.find(
            (c) => c.id === target.id,
          );
          const resolution = isEncounterResolved(afterDamage);

          if (resolution.resolved) {
            await tx
              .delete(activeEncounters)
              .where(eq(activeEncounters.id, encounter.id));
            nextTurnPhase = 'FREE_PLAY';
            extraEvents.push({
              actorType: 'SYSTEM',
              actorId: null,
              eventType: 'COMBAT_ENDED',
              payload: {
                outcome: resolution.outcome,
                summary:
                  'Vitória! Todos os invasores da Nave Submersa foram derrotados.',
              },
            });
          } else {
            await tx
              .update(activeEncounters)
              .set({
                initiativeOrder: afterDamage.combatants,
                updatedAt: new Date(),
              })
              .where(eq(activeEncounters.id, encounter.id));
          }

          const attackAbilityMod = isMelee
            ? getAbilityModifier(sheet.abilities.str)
            : getAbilityModifier(sheet.abilities.dex);
          const attackBonus = attackAbilityMod + getProficiencyBonus(sheet.level);
          const adjustedRoll = {
            ...rawAttackRoll,
            formula: `${rawAttackRoll.formula}${attackBonus >= 0 ? `+${attackBonus}` : attackBonus}`,
            modifier: attackBonus,
            total: (rawAttackRoll.kept[0] ?? 0) + attackBonus,
          };
          eventType = 'DICE_ROLLED';
          actorType = 'CHARACTER';
          actorId = char.id;
          eventPayload = {
            roll: adjustedRoll,
            attack: {
              weaponName,
              targetId: target.id,
              targetName: target.name,
              targetAc: target.ac,
              hit: exec.resolution.success,
              damage: damageDealt,
              targetHpCurrent: updatedTarget?.hpCurrent ?? 0,
              targetHpMax: target.hpMax,
              targetDefeated: (updatedTarget?.hpCurrent ?? 0) <= 0,
            },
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

      let currentSeq = campaign.lastSeq + 1;
      const nextVersion = campaign.version + 1;

      const [savedEvent] = await tx
        .insert(campaignEvents)
        .values({
          campaignId,
          sessionId: openSession.id,
          seq: currentSeq,
          actorType,
          actorId,
          eventType,
          payload: eventPayload,
        })
        .returning();

      for (const extra of extraEvents) {
        currentSeq += 1;
        await tx.insert(campaignEvents).values({
          campaignId,
          sessionId: openSession.id,
          seq: currentSeq,
          actorType: extra.actorType,
          actorId: extra.actorId,
          eventType: extra.eventType,
          payload: extra.payload,
        });
      }

      const [updatedCampaign] = await tx
        .update(campaigns)
        .set({
          turnPhase: nextTurnPhase,
          pendingInteraction: nextPendingInteraction,
          sceneState: nextSceneState,
          lastSeq: currentSeq,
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
