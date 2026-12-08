import { z } from 'zod';
import { ActorTypeSchema, CampaignEventTypeSchema } from './campaign.js';
import { CombatantPositionSchema } from './maps.js';

export const DiceRollPayloadSchema = z.object({
  formula: z.string().min(1),
  rolls: z.array(z.number().int()),
  kept: z.array(z.number().int()),
  modifier: z.number().int(),
  total: z.number().int(),
  isCriticalSuccess: z.boolean().optional(),
  isCriticalFailure: z.boolean().optional(),
});
export type DiceRollPayload = z.infer<typeof DiceRollPayloadSchema>;

export const CombatantActionEconomySchema = z.object({
  actionUsed: z.boolean().default(false),
  bonusActionUsed: z.boolean().default(false),
  reactionUsed: z.boolean().default(false),
  movementRemainingFt: z.number().int().min(0).default(30),
});
export type CombatantActionEconomy = z.infer<
  typeof CombatantActionEconomySchema
>;

export const CombatantKindSchema = z.enum([
  'PLAYER',
  'SIDEKICK',
  'ALLY',
  'ENEMY',
]);
export type CombatantKind = z.infer<typeof CombatantKindSchema>;

export const EncounterCombatantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: CombatantKindSchema,
  initiative: z.number().int(),
  dexModifier: z.number().int().default(0),
  hpCurrent: z.number().int().min(0),
  hpMax: z.number().int().min(1),
  ac: z.number().int().min(1),
  speedFt: z.number().int().min(0).default(30),
  conditions: z.array(z.string()).default([]),
  actionEconomy: CombatantActionEconomySchema.default({
    actionUsed: false,
    bonusActionUsed: false,
    reactionUsed: false,
    movementRemainingFt: 30,
  }),
  position: CombatantPositionSchema.optional(),
}).refine((combatant) => combatant.hpCurrent <= combatant.hpMax, {
  message: 'hpCurrent cannot exceed hpMax',
  path: ['hpCurrent'],
});
export type EncounterCombatant = z.infer<typeof EncounterCombatantSchema>;

export const CampaignEventRecordSchema = z.object({
  id: z.uuid(),
  campaignId: z.uuid(),
  sessionId: z.uuid(),
  seq: z.number().int().min(1),
  actorType: ActorTypeSchema,
  actorId: z.uuid().nullable(),
  eventType: CampaignEventTypeSchema,
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
});
export type CampaignEventRecord = z.infer<typeof CampaignEventRecordSchema>;
