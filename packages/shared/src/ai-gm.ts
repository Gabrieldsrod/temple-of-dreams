import { z } from 'zod';
import { AdvantageStateSchema } from './campaign.js';

export const AdjudicateIntentOutputSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('NO_ROLL_NEEDED'),
    reasoning: z.string().min(1),
  }),
  z.object({
    decision: z.literal('REQUEST_ROLL'),
    skill: z.string().min(1),
    dc: z.number().int().min(1).max(40),
    advantage: AdvantageStateSchema.default('NORMAL'),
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
