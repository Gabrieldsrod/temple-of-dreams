import { z } from 'zod';
import { AdvantageStateSchema, TurnPhaseSchema } from './campaign.js';

export const AiModelTierSchema = z.enum(['FAST', 'NARRATIVE', 'FRONTIER']);
export type AiModelTier = z.infer<typeof AiModelTierSchema>;

export const DeedWeightSchema = z.enum(['MINOR', 'MAJOR', 'PIVOTAL']);
export type DeedWeight = z.infer<typeof DeedWeightSchema>;

export const AdjudicateIntentOutputSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('NO_ROLL_NEEDED'),
    reasoning: z.string().min(1),
    sceneTagsToAdd: z.array(z.string().min(1)).optional(),
    discoverEntityNames: z.array(z.string().min(1)).optional(),
    recordDeed: z
      .object({
        title: z.string().min(1),
        summary: z.string().min(1),
        weight: DeedWeightSchema.default('MINOR'),
        dormantHook: z.string().min(1).optional(),
      })
      .optional(),
  }),
  z.object({
    decision: z.literal('REQUEST_ROLL'),
    skill: z.string().min(1),
    dc: z.number().int().min(5).max(30),
    advantage: AdvantageStateSchema.default('NORMAL'),
    reason: z.string().min(1).optional(),
    onSuccessEffect: z.string().min(1).optional(),
    onFailureEffect: z.string().min(1).optional(),
    reasoning: z.string().min(1),
  }),
  z.object({
    decision: z.literal('START_COMBAT'),
    enemyIds: z.array(z.string().min(1)).min(1),
    environmentTags: z.array(z.string().min(1)).default([]),
    reasoning: z.string().min(1),
  }),
]);

export type AdjudicateIntentOutput = z.infer<
  typeof AdjudicateIntentOutputSchema
>;

export const GmStreamRequestSchema = z.object({
  expectedVersion: z.number().int().min(1),
  characterId: z.uuid(),
  mode: z.enum(['INTENT', 'NARRATE_LAST_EVENT']).default('INTENT'),
  text: z.string().trim().min(1).max(2000).optional(),
  isOoc: z.boolean().default(false),
});
export type GmStreamRequest = z.infer<typeof GmStreamRequestSchema>;

export const AiUsageTelemetrySchema = z.object({
  model: z.string(),
  tier: AiModelTierSchema,
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  latencyMs: z.number().int().nonnegative(),
});
export type AiUsageTelemetry = z.infer<typeof AiUsageTelemetrySchema>;

export const GmStreamEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    message: z.string(),
  }),
  z.object({
    type: z.literal('adjudication'),
    decision: z.enum(['NO_ROLL_NEEDED', 'REQUEST_ROLL', 'START_COMBAT', 'OOC']),
    summary: z.string().optional(),
  }),
  z.object({
    type: z.literal('delta'),
    text: z.string(),
  }),
  z.object({
    type: z.literal('done'),
    campaignVersion: z.number().int().min(1),
    lastSeq: z.number().int().min(0),
    turnPhase: TurnPhaseSchema,
    usage: AiUsageTelemetrySchema.optional(),
  }),
  z.object({
    type: z.literal('error'),
    message: z.string(),
  }),
]);
export type GmStreamEvent = z.infer<typeof GmStreamEventSchema>;
