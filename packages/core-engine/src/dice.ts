import type { AdvantageState } from '@temple-of-dreams/shared';

export type RandomSource = () => number;

export interface DiceRollResult {
  formula: string;
  rolls: number[];
  kept: number[];
  modifier: number;
  total: number;
  isCriticalSuccess?: boolean;
  isCriticalFailure?: boolean;
}

export interface ParsedDiceFormula {
  count: number;
  sides: number;
  keepMode?: 'kh' | 'kl';
  keepCount?: number;
  modifier: number;
}

const DICE_FORMULA_REGEX =
  /^(\d*)d(\d+)(?:(kh|kl)(\d+))?([+-]\d+)?$/i;

export function parseDiceFormula(rawFormula: string): ParsedDiceFormula {
  const normalized = rawFormula.replace(/\s+/g, '');
  const match = DICE_FORMULA_REGEX.exec(normalized);

  if (!match) {
    throw new Error(`Invalid dice formula: "${rawFormula}"`);
  }

  const count = match[1] ? Number.parseInt(match[1], 10) : 1;
  const sides = Number.parseInt(match[2] ?? '0', 10);
  const keepMode = match[3]
    ? (match[3].toLowerCase() as 'kh' | 'kl')
    : undefined;
  const keepCount = match[4] ? Number.parseInt(match[4], 10) : undefined;
  const modifier = match[5] ? Number.parseInt(match[5], 10) : 0;

  if (count < 1 || count > 100) {
    throw new Error(`Dice count must be between 1 and 100: "${rawFormula}"`);
  }
  if (sides < 2 || sides > 1000) {
    throw new Error(`Dice sides must be between 2 and 1000: "${rawFormula}"`);
  }
  if (keepCount !== undefined && (keepCount < 1 || keepCount > count)) {
    throw new Error(
      `Keep count (${keepCount}) must be between 1 and dice count (${count}): "${rawFormula}"`,
    );
  }

  return {
    count,
    sides,
    keepMode,
    keepCount,
    modifier,
  };
}

function rollSingleDie(sides: number, rng: RandomSource): number {
  const value = rng();
  if (value < 0 || value >= 1 || Number.isNaN(value)) {
    throw new Error(`Random source must return a number in [0, 1), got ${value}`);
  }
  return Math.floor(value * sides) + 1;
}

export function rollDice(
  formula: string,
  rng: RandomSource = Math.random,
): DiceRollResult {
  const parsed = parseDiceFormula(formula);
  const rolls: number[] = [];

  for (let i = 0; i < parsed.count; i += 1) {
    rolls.push(rollSingleDie(parsed.sides, rng));
  }

  let kept = [...rolls];
  if (parsed.keepMode && parsed.keepCount !== undefined) {
    const sorted = [...rolls].sort((a, b) =>
      parsed.keepMode === 'kh' ? b - a : a - b,
    );
    kept = sorted.slice(0, parsed.keepCount);
  }

  const keptSum = kept.reduce((acc, value) => acc + value, 0);
  const total = keptSum + parsed.modifier;

  const isSingleD20Outcome = parsed.sides === 20 && kept.length === 1;
  const keptDie = kept[0];

  return {
    formula: formula.replace(/\s+/g, ''),
    rolls,
    kept,
    modifier: parsed.modifier,
    total,
    ...(isSingleD20Outcome
      ? {
          isCriticalSuccess: keptDie === 20,
          isCriticalFailure: keptDie === 1,
        }
      : {}),
  };
}

export function rollD20(
  modifier = 0,
  advantageState: AdvantageState = 'NORMAL',
  rng: RandomSource = Math.random,
): DiceRollResult {
  const dicePart =
    advantageState === 'ADVANTAGE'
      ? '2d20kh1'
      : advantageState === 'DISADVANTAGE'
        ? '2d20kl1'
        : '1d20';
  const modPart =
    modifier > 0 ? `+${modifier}` : modifier < 0 ? `${modifier}` : '';

  return rollDice(`${dicePart}${modPart}`, rng);
}

export function rollDamageDice(
  formula: string,
  critical = false,
  rng: RandomSource = Math.random,
): DiceRollResult {
  if (!critical) {
    return rollDice(formula, rng);
  }

  const parsed = parseDiceFormula(formula);
  const doubledCount = parsed.count * 2;
  const keepPart =
    parsed.keepMode && parsed.keepCount !== undefined
      ? `${parsed.keepMode}${parsed.keepCount * 2}`
      : '';
  const modPart =
    parsed.modifier > 0
      ? `+${parsed.modifier}`
      : parsed.modifier < 0
        ? `${parsed.modifier}`
        : '';

  return rollDice(`${doubledCount}d${parsed.sides}${keepPart}${modPart}`, rng);
}
