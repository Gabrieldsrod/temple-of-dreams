import { z } from 'zod';

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string().min(1),
  timestamp: z.iso.datetime(),
  database: z.enum(['up', 'down', 'not_configured']).optional(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
