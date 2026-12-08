import { z } from 'zod';

export const AbilityKeySchema = z.enum([
  'str',
  'dex',
  'con',
  'int',
  'wis',
  'cha',
]);
export type AbilityKey = z.infer<typeof AbilityKeySchema>;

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

export const CurrencySchema = z.object({
  gp: z.number().int().min(0).default(0),
  sp: z.number().int().min(0).default(0),
  cp: z.number().int().min(0).default(0),
});
export type Currency = z.infer<typeof CurrencySchema>;

export const InventoryItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['WEAPON', 'ARMOR', 'SHIELD', 'CONSUMABLE', 'GEAR']),
  quantity: z.number().int().min(1).default(1),
  equipped: z.boolean().default(false),
  weapon: z
    .object({
      kind: z.enum(['MELEE', 'RANGED']),
      damageFormula: z.string().min(1),
      damageType: z.string().min(1),
      finesse: z.boolean().default(false),
      mastery: z.string().min(1).optional(),
    })
    .optional(),
  armor: z
    .object({
      type: z.enum(['LIGHT', 'MEDIUM', 'HEAVY']),
      baseAc: z.number().int().min(10).max(25),
    })
    .optional(),
  shieldBonus: z.number().int().min(1).max(5).optional(),
  healFormula: z.string().min(1).optional(),
});
export type InventoryItem = z.infer<typeof InventoryItemSchema>;

export const SpellSlotPoolSchema = z
  .object({
    current: z.number().int().min(0),
    max: z.number().int().min(0),
  })
  .refine((pool) => pool.current <= pool.max, {
    message: 'spellSlots.current cannot exceed spellSlots.max',
    path: ['current'],
  });
export type SpellSlotPool = z.infer<typeof SpellSlotPoolSchema>;

export const HitDieTypeSchema = z.enum(['d6', 'd8', 'd10', 'd12']);
export type HitDieType = z.infer<typeof HitDieTypeSchema>;

export const HitDiceSchema = z
  .object({
    die: HitDieTypeSchema.default('d8'),
    current: z.number().int().min(0),
    max: z.number().int().min(1),
  })
  .refine((hd) => hd.current <= hd.max, {
    message: 'hitDice.current cannot exceed hitDice.max',
    path: ['current'],
  });
export type HitDice = z.infer<typeof HitDiceSchema>;

export const DeathSavesSchema = z.object({
  successes: z.number().int().min(0).max(3).default(0),
  failures: z.number().int().min(0).max(3).default(0),
});
export type DeathSaves = z.infer<typeof DeathSavesSchema>;

export const Dnd2024SheetSchema = z.object({
  name: z.string().min(1),
  className: z.string().min(1),
  species: z.string().min(1),
  level: z.number().int().min(1).max(20),
  xp: z.number().int().min(0).default(0).optional(),
  speedFt: z.number().int().min(0).default(30).optional(),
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
  proficientSaves: z.array(AbilityKeySchema).default([]).optional(),
  spellcastingAbility: AbilityKeySchema.nullable().default(null).optional(),
  spellSlots: z.record(z.string(), SpellSlotPoolSchema).default({}).optional(),
  preparedSpells: z.array(z.string()).default([]).optional(),
  inventory: z.array(InventoryItemSchema).default([]).optional(),
  currency: CurrencySchema.optional(),
  hitDice: HitDiceSchema.optional(),
  deathSaves: DeathSavesSchema.optional(),
  conditions: z.array(z.string()).default([]),
  derived: z
    .object({
      proficiencyBonus: z.number().int().min(2).max(6),
      armorClass: z.number().int().min(1),
      initiative: z.number().int(),
      passivePerception: z.number().int(),
      spellSaveDc: z.number().int().optional(),
      spellAttackBonus: z.number().int().optional(),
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

export function getSpellSaveDc(sheet: Dnd2024Sheet): number | undefined {
  if (!sheet.spellcastingAbility) {
    return undefined;
  }
  return (
    8 +
    getProficiencyBonus(sheet.level) +
    getAbilityModifier(sheet.abilities[sheet.spellcastingAbility])
  );
}

export function getSpellAttackBonus(sheet: Dnd2024Sheet): number | undefined {
  if (!sheet.spellcastingAbility) {
    return undefined;
  }
  return (
    getProficiencyBonus(sheet.level) +
    getAbilityModifier(sheet.abilities[sheet.spellcastingAbility])
  );
}
