import { z } from 'zod';

export const RegisterRequestSchema = z.object({
  email: z.email(),
  displayName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(128),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const UserProfileSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  displayName: z.string().min(1),
  createdAt: z.iso.datetime(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const AuthResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: UserProfileSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const CreateCampaignRequestSchema = z.object({
  title: z.string().trim().min(2).max(120),
  rulesetId: z.string().min(1).default('dnd-2024'),
  blueprintId: z.uuid().optional(),
});
export type CreateCampaignRequest = z.infer<typeof CreateCampaignRequestSchema>;

export const CreateCharacterRequestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  mode: z.enum(['GUIDED', 'HOMEBREW']).default('GUIDED'),
  isSidekick: z.boolean().default(false),
  sheetData: z.record(z.string(), z.unknown()),
});
export type CreateCharacterRequest = z.infer<
  typeof CreateCharacterRequestSchema
>;
