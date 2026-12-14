import { z } from 'zod';
import { AdvantageStateSchema } from './campaign.js';

export const RestTypeSchema = z.enum(['SHORT', 'LONG']);
export type RestType = z.infer<typeof RestTypeSchema>;

export const ActionCostTypeSchema = z.enum([
  'ACTION',
  'BONUS_ACTION',
  'REACTION',
  'MOVEMENT',
  'FREE',
]);
export type ActionCostType = z.infer<typeof ActionCostTypeSchema>;

export const RollDiceCommandSchema = z.object({
  type: z.literal('ROLL_DICE'),
  expectedVersion: z.number().int().min(1),
  characterId: z.uuid(),
  formula: z.string().min(1).optional(),
  advantageState: AdvantageStateSchema.optional(),
});
export type RollDiceCommand = z.infer<typeof RollDiceCommandSchema>;

export const SubmitActionCommandSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('NARRATIVE_INTENT'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
    text: z.string().trim().min(1).max(2000),
    isOoc: z.boolean().default(false),
  }),
  RollDiceCommandSchema,
  z.object({
    type: z.literal('RESOLVE_CHOICE'),
    expectedVersion: z.number().int().min(1),
    optionIndex: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('REST'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
    restType: RestTypeSchema,
  }),
  z.object({
    type: z.literal('EQUIP_ITEM'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
    itemId: z.string().min(1),
    equipped: z.boolean(),
  }),
  z.object({
    type: z.literal('MOVE_PARTY'),
    expectedVersion: z.number().int().min(1),
    mapId: z.uuid(),
    targetNodeId: z.string().min(1).optional(),
    targetZoneId: z.string().min(1).optional(),
    targetX: z.number().int().min(0).optional(),
    targetY: z.number().int().min(0).optional(),
  }),
  z.object({
    type: z.literal('END_TURN'),
    expectedVersion: z.number().int().min(1),
    combatantId: z.string().min(1),
  }),
  z.object({
    type: z.literal('LEVEL_UP'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
  }),
  z.object({
    type: z.literal('EXPLORE_ACTION'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
    actionId: z.string().min(1),
  }),
  z.object({
    type: z.literal('START_ENCOUNTER'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
    encounterKey: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('COMBAT_ATTACK'),
    expectedVersion: z.number().int().min(1),
    characterId: z.uuid(),
    targetId: z.string().min(1),
    weaponId: z.string().min(1).optional(),
    advantageState: AdvantageStateSchema.optional(),
  }),
]).superRefine((command, ctx) => {
  if (command.type !== 'MOVE_PARTY') {
    return;
  }

  const hasNode = command.targetNodeId !== undefined;
  const hasZone = command.targetZoneId !== undefined;
  const hasX = command.targetX !== undefined;
  const hasY = command.targetY !== undefined;

  if (hasX !== hasY) {
    ctx.addIssue({
      code: 'custom',
      message: 'targetX and targetY must both be provided together',
      path: hasX ? ['targetY'] : ['targetX'],
    });
    return;
  }

  if (!hasNode && !hasZone && !(hasX && hasY)) {
    ctx.addIssue({
      code: 'custom',
      message:
        'MOVE_PARTY requires targetNodeId, targetZoneId, or both targetX and targetY',
      path: ['targetNodeId'],
    });
  }
});
export type SubmitActionCommand = z.infer<typeof SubmitActionCommandSchema>;
