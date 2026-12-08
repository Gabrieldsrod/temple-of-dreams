export const DND2024_ABILITIES = [
  'str',
  'dex',
  'con',
  'int',
  'wis',
  'cha',
] as const;

export type Dnd2024Ability = (typeof DND2024_ABILITIES)[number];

export interface Dnd2024SkillDefinition {
  id: string;
  name: string;
  ability: Dnd2024Ability;
}

export const DND2024_SKILLS: ReadonlyArray<Dnd2024SkillDefinition> = [
  { id: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { id: 'animal_handling', name: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', name: 'Arcana', ability: 'int' },
  { id: 'athletics', name: 'Athletics', ability: 'str' },
  { id: 'deception', name: 'Deception', ability: 'cha' },
  { id: 'history', name: 'History', ability: 'int' },
  { id: 'insight', name: 'Insight', ability: 'wis' },
  { id: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { id: 'investigation', name: 'Investigation', ability: 'int' },
  { id: 'medicine', name: 'Medicine', ability: 'wis' },
  { id: 'nature', name: 'Nature', ability: 'int' },
  { id: 'perception', name: 'Perception', ability: 'wis' },
  { id: 'performance', name: 'Performance', ability: 'cha' },
  { id: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { id: 'religion', name: 'Religion', ability: 'int' },
  { id: 'sleight_of_hand', name: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', name: 'Stealth', ability: 'dex' },
  { id: 'survival', name: 'Survival', ability: 'wis' },
];

export interface Dnd2024ConditionDefinition {
  id: string;
  name: string;
  description: string;
}

export const DND2024_CONDITIONS: ReadonlyArray<Dnd2024ConditionDefinition> = [
  {
    id: 'PRONE',
    name: 'Prone',
    description:
      'Disadvantage on attack rolls; melee attacks within 5 ft against the creature have advantage, ranged attacks have disadvantage.',
  },
  {
    id: 'POISONED',
    name: 'Poisoned',
    description: 'Disadvantage on attack rolls and ability checks.',
  },
  {
    id: 'RESTRAINED',
    name: 'Restrained',
    description:
      'Speed becomes 0; disadvantage on attack rolls and DEX saves; attacks against the creature have advantage.',
  },
  {
    id: 'UNCONSCIOUS',
    name: 'Unconscious',
    description:
      'Incapacitated, drops held items, falls prone, and fails STR/DEX saving throws.',
  },
];
