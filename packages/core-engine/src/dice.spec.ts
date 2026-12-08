import { describe, expect, it } from 'vitest';
import {
  parseDiceFormula,
  rollD20,
  rollDamageDice,
  rollDice,
} from './dice.js';

function createSequenceRng(rolls: number[], sides: number): () => number {
  let index = 0;
  return () => {
    const face = rolls[index] ?? 1;
    index += 1;
    return (face - 1) / sides;
  };
}

describe('core-engine dice parser and roller', () => {
  it('parses standard and keep-highest/keep-lowest formulas', () => {
    expect(parseDiceFormula('1d20+5')).toEqual({
      count: 1,
      sides: 20,
      keepMode: undefined,
      keepCount: undefined,
      modifier: 5,
    });

    expect(parseDiceFormula('2d20kh1-2')).toEqual({
      count: 2,
      sides: 20,
      keepMode: 'kh',
      keepCount: 1,
      modifier: -2,
    });
  });

  it('rejects invalid dice formulas and bounds', () => {
    expect(() => parseDiceFormula('invalid')).toThrow();
    expect(() => parseDiceFormula('0d20')).toThrow();
    expect(() => parseDiceFormula('1d1')).toThrow();
    expect(() => parseDiceFormula('2d20kh3')).toThrow();
  });

  it('rolls with advantage (keep highest) and detects critical success (nat 20)', () => {
    const rng = createSequenceRng([4, 20], 20);
    const result = rollD20(5, 'ADVANTAGE', rng);

    expect(result.formula).toBe('2d20kh1+5');
    expect(result.rolls).toEqual([4, 20]);
    expect(result.kept).toEqual([20]);
    expect(result.total).toBe(25);
    expect(result.isCriticalSuccess).toBe(true);
    expect(result.isCriticalFailure).toBe(false);
  });

  it('rolls with disadvantage (keep lowest) and detects critical failure (nat 1)', () => {
    const rng = createSequenceRng([18, 1], 20);
    const result = rollD20(3, 'DISADVANTAGE', rng);

    expect(result.formula).toBe('2d20kl1+3');
    expect(result.rolls).toEqual([18, 1]);
    expect(result.kept).toEqual([1]);
    expect(result.total).toBe(4);
    expect(result.isCriticalSuccess).toBe(false);
    expect(result.isCriticalFailure).toBe(true);
  });

  it('doubles dice count on critical damage rolls without doubling modifier', () => {
    const rng = createSequenceRng([6, 5], 8);
    const result = rollDamageDice('1d8+3', true, rng);

    expect(result.formula).toBe('2d8+3');
    expect(result.rolls).toEqual([6, 5]);
    expect(result.total).toBe(14);
  });

  it('supports simple multi-dice formulas without critical flags', () => {
    const rng = createSequenceRng([3, 6], 6);
    const result = rollDice('2d6+1', rng);

    expect(result.total).toBe(10);
    expect(result.isCriticalSuccess).toBeUndefined();
    expect(result.isCriticalFailure).toBeUndefined();
  });
});
