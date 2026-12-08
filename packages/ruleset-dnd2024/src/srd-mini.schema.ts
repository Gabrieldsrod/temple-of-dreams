import { z } from 'zod';
import {
  AbilityKeySchema,
  AbilityScoresSchema,
  HitDieTypeSchema,
  InventoryItemSchema,
} from './sheet.schema.js';
import rawSeedSrdMini from './data/seed-srd-mini.json' with { type: 'json' };

export const SrdClassSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hitDie: HitDieTypeSchema,
  primaryAbilities: z.array(AbilityKeySchema).min(1),
  savingThrows: z.array(AbilityKeySchema).length(2),
  spellcastingAbility: AbilityKeySchema.nullable(),
  featuresByLevel: z.record(z.string(), z.array(z.string().min(1))),
  spellSlotsByLevel: z
    .record(z.string(), z.record(z.string(), z.number().int().min(0)))
    .optional(),
});

export const SrdSpeciesSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  speedFt: z.number().int().min(15).max(60),
  darkvisionFt: z.number().int().min(0).default(0),
  traits: z.array(z.string().min(1)).min(1),
});

export const SrdSpellSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  level: z.number().int().min(0).max(9),
  school: z.string().min(1),
  castingTime: z.string().min(1),
  range: z.string().min(1),
  classes: z.array(z.string().min(1)).min(1),
  resolution: z.enum(['SPELL_ATTACK', 'SAVING_THROW', 'AUTO_HIT', 'HEAL', 'UTILITY']),
  saveAbility: AbilityKeySchema.optional(),
  formula: z.string().min(1).optional(),
  damageType: z.string().min(1).optional(),
  summary: z.string().min(1),
});

export const SrdMonsterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  size: z.enum(['TINY', 'SMALL', 'MEDIUM', 'LARGE', 'HUGE', 'GARGANTUAN']),
  creatureType: z.string().min(1),
  cr: z.string().min(1),
  xp: z.number().int().min(0),
  ac: z.number().int().min(5).max(30),
  hp: z.number().int().min(1),
  speedFt: z.number().int().min(0),
  abilities: AbilityScoresSchema,
  attacks: z
    .array(
      z.object({
        name: z.string().min(1),
        kind: z.enum(['MELEE', 'RANGED']),
        toHit: z.number().int(),
        damageFormula: z.string().min(1),
        damageType: z.string().min(1),
      }),
    )
    .min(1),
});

export const SrdMiniSeedSchema = z.object({
  srdVersion: z.string().min(1),
  classes: z.array(SrdClassSchema).min(4),
  species: z.array(SrdSpeciesSchema).min(4),
  equipment: z.array(InventoryItemSchema).min(1),
  spells: z.array(SrdSpellSchema).min(20),
  monsters: z.array(SrdMonsterSchema).min(10),
});

export type SrdMiniSeed = z.infer<typeof SrdMiniSeedSchema>;

export function loadSrdMiniSeed(): SrdMiniSeed {
  return SrdMiniSeedSchema.parse(rawSeedSrdMini);
}
