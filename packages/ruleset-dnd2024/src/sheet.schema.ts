import { z } from 'zod';

export const AbilityScoresSchema = z.object({
  str: z.number().int().min(1).max(30),
  dex: z.number().int().min(1).max(30),
  con: z.number().int().min(1).max(30),
  int: z.number().int().min(1).max(30),
  wis: z.number().int().min(1).max(30),
  cha: z.number().int().min(1).max(30),
});

export const ArmorSchema = z.object({
  type: z.enum(['UNARMORED', 'LIGHT', 'MEDIUM', 'HEAVY']),
  baseAc: z.number().int().min(10).max(25),
  hasShield: z.boolean().default(false),
});

export const Dnd2024SheetSchema = z.object({
  name: z.string().min(1),
  className: z.string().min(1),
  species: z.string().min(1),
  level: z.number().int().min(1).max(20),
  abilities: AbilityScoresSchema,
  hp: z.object({
    current: z.number().int().min(0),
    max: z.number().int().min(1),
    temp: z.number().int().min(0).default(0),
  }),
  armor: ArmorSchema.default({
    type: 'UNARMORED',
    baseAc: 10,
    hasShield: false,
  }),
  proficientSkills: z.array(z.string()).default([]),
  conditions: z.array(z.string()).default([]),
  derived: z
    .object({
      proficiencyBonus: z.number().int().min(2).max(6),
      armorClass: z.number().int().min(1),
      initiative: z.number().int(),
      passivePerception: z.number().int(),
    })
    .optional(),
});

export type Dnd2024Sheet = z.infer<typeof Dnd2024SheetSchema>;

export function getAbilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function getProficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}
