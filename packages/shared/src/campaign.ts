import { z } from 'zod';

export const CampaignStatusSchema = z.enum([
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'ARCHIVED',
]);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

export const TurnPhaseSchema = z.enum([
  'FREE_PLAY',
  'AWAITING_ROLL',
  'COMBAT_ACTIVE',
  'AI_GENERATING',
]);
export type TurnPhase = z.infer<typeof TurnPhaseSchema>;

export const CampaignMemberRoleSchema = z.enum([
  'HOST',
  'PLAYER',
  'SPECTATOR',
]);
export type CampaignMemberRole = z.infer<typeof CampaignMemberRoleSchema>;

export const AdvantageStateSchema = z.enum([
  'NORMAL',
  'ADVANTAGE',
  'DISADVANTAGE',
]);
export type AdvantageState = z.infer<typeof AdvantageStateSchema>;

export const ActorTypeSchema = z.enum([
  'PLAYER',
  'CHARACTER',
  'AI_GM',
  'SYSTEM',
]);
export type ActorType = z.infer<typeof ActorTypeSchema>;

export const CampaignEventTypeSchema = z.enum([
  'PLAYER_INTENT',
  'ROLL_REQUESTED',
  'DICE_ROLLED',
  'STATE_MUTATED',
  'GM_NARRATION',
  'COMBAT_STARTED',
  'COMBAT_ENDED',
  'MAP_MOVED',
  'DEED_RECORDED',
]);
export type CampaignEventType = z.infer<typeof CampaignEventTypeSchema>;

export const PendingInteractionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('SKILL_CHECK'),
    characterId: z.uuid(),
    skillId: z.string().min(1),
    dc: z.number().int().min(1),
    advantageState: AdvantageStateSchema.default('NORMAL'),
    reason: z.string().min(1),
  }),
  z.object({
    kind: z.literal('SAVING_THROW'),
    characterId: z.uuid(),
    ability: z.string().min(1),
    dc: z.number().int().min(1),
    advantageState: AdvantageStateSchema.default('NORMAL'),
    reason: z.string().min(1),
  }),
  z.object({
    kind: z.literal('ATTACK_ROLL'),
    characterId: z.uuid(),
    targetId: z.string().min(1),
    weaponId: z.string().min(1).optional(),
    advantageState: AdvantageStateSchema.default('NORMAL'),
  }),
  z.object({
    kind: z.literal('PLAYER_CHOICE'),
    prompt: z.string().min(1),
    options: z.array(z.string().min(1)).min(1),
  }),
]);
export type PendingInteraction = z.infer<typeof PendingInteractionSchema>;
