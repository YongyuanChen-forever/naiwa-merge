export type FruitRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface FruitSpec {
  readonly radius: number;
  readonly mergePoints: string;
}

export const FRUITS: readonly FruitSpec[] = Object.freeze([
  Object.freeze({ radius: 14, mergePoints: '10' }),
  Object.freeze({ radius: 17.5, mergePoints: '25' }),
  Object.freeze({ radius: 22, mergePoints: '50' }),
  Object.freeze({ radius: 27, mergePoints: '100' }),
  Object.freeze({ radius: 34, mergePoints: '200' }),
  Object.freeze({ radius: 42, mergePoints: '400' }),
  Object.freeze({ radius: 52, mergePoints: '800' }),
  Object.freeze({ radius: 65, mergePoints: '5000' }),
]);

export const ARENA = Object.freeze({
  left: -169,
  right: 169,
  floor: -255,
  dangerY: 149,
  waitingY: 238,
  wallTop: 263,
  wallThickness: 26,
});

export const PHYSICS = Object.freeze({
  gravityY: -880,
  fixedStep: 1 / 90,
  maxSubSteps: 6,
  velocityIterations: 10,
  positionIterations: 8,
  dropCooldown: 0.5,
  fruit: Object.freeze({ friction: 0.48, restitution: 0.12, density: 1, linearDamping: 0.19, angularDamping: 0.32 }),
  wall: Object.freeze({ friction: 0.55, restitution: 0.06 }),
});

export const DROP_COOLDOWN = PHYSICS.dropCooldown;
export const DANGER_SECONDS = 1.5;
export const COMBO_WINDOW = 1.25;
export const MAX_RANK = FRUITS.length as FruitRank;

interface DropProbabilityConfig {
  readonly basePercents: readonly number[];
  readonly unlockedBasisPoints: readonly number[];
}

const BASE_RANKS = 3;
const BASIS_POINTS_TOTAL = 10_000;
export const SPAWN_WEIGHT = 100;
export const DROP_TICKET_TOTAL = BASIS_POINTS_TOTAL * SPAWN_WEIGHT;

export const DIFFICULTY_PRESETS = Object.freeze(['EASY', 'NORMAL', 'HARD'] as const);
export type DifficultyPreset = typeof DIFFICULTY_PRESETS[number];
export const DEFAULT_DIFFICULTY: DifficultyPreset = 'NORMAL';

// Each entry is the combined budget for the indicated number of unlocked high ranks.
export const DIFFICULTY_HIGH_RANK_BASIS_POINTS: Readonly<Record<DifficultyPreset, readonly number[]>> = Object.freeze({
  EASY: Object.freeze([300, 500, 700, 900, 1200]),
  NORMAL: Object.freeze([400, 700, 1000, 1300, 1600]),
  HARD: Object.freeze([500, 900, 1300, 1700, 2000]),
});
const HIGH_RANK_WEIGHTS = [5, 4, 3, 2, 1] as const;

export const DROP_PROBABILITIES: DropProbabilityConfig = Object.freeze({
  basePercents: Object.freeze([70, 25, 5]),
  unlockedBasisPoints: Object.freeze([0, 0, 0, 200, 150, 150, 150, 150]),
});

export function fruitSpec(rank: FruitRank): FruitSpec {
  return FRUITS[rank - 1];
}

function rankForWeightedTicket(ticket: number, total: number, weights: readonly number[]): FruitRank {
  if (!Number.isInteger(ticket) || ticket < 0 || ticket >= total) {
    throw new RangeError('Invalid fruit drop ticket');
  }
  for (let i = 0; i < weights.length; i++) {
    const weight = weights[i];
    if (ticket < weight) return (i + 1) as FruitRank;
    ticket -= weight;
  }
  throw new RangeError('Fruit drop weights are inconsistent');
}

export function rankForTicket(ticket: number): FruitRank {
  return rankForWeightedTicket(ticket, SPAWN_WEIGHT, DROP_PROBABILITIES.basePercents);
}

function highRankShares(unlocked: readonly FruitRank[], budget: number): readonly number[] {
  if (!unlocked.length) return [];
  const weights = unlocked.map(rank => HIGH_RANK_WEIGHTS[rank - BASE_RANKS - 1]);
  const totalWeight = weights.reduce((total, weight) => total + weight, 0);
  const shares = weights.map(weight => Math.floor((budget * weight) / totalWeight));
  const undistributed = budget - shares.reduce((total, share) => total + share, 0);
  const byRemainder = weights.map((weight, index) => ({ index, remainder: (budget * weight) % totalWeight }))
    .sort((a, b) => b.remainder - a.remainder || unlocked[a.index] - unlocked[b.index]);
  for (const { index } of byRemainder.slice(0, undistributed)) shares[index]++;
  return shares;
}

export class RoundDropPool {
  private readonly basePercents: readonly number[];
  private readonly fixedBasisPoints: readonly number[];
  private readonly highRankCurve: readonly number[] | null;
  private readonly unlocked = new Set<FruitRank>();
  private weights: readonly number[];

  constructor(preset: DifficultyPreset | DropProbabilityConfig = DROP_PROBABILITIES) {
    if (typeof preset === 'string' && !DIFFICULTY_PRESETS.includes(preset)) {
      throw new RangeError('Unknown fruit drop difficulty');
    }
    this.highRankCurve = typeof preset === 'string' ? DIFFICULTY_HIGH_RANK_BASIS_POINTS[preset] : null;
    const config = typeof preset === 'string' ? DROP_PROBABILITIES : preset;
    const base = [...config.basePercents];
    const fixed = [...config.unlockedBasisPoints];
    if (base.length !== BASE_RANKS || base.some(amount => !Number.isInteger(amount) || amount <= 0)
        || base.reduce((total, amount) => total + amount, 0) !== SPAWN_WEIGHT) {
      throw new RangeError('Base fruit percentages must be positive integers adding to 100');
    }
    if (fixed.length !== MAX_RANK || fixed.some(amount => !Number.isInteger(amount) || amount < 0)
        || fixed.slice(0, BASE_RANKS).some(amount => amount !== 0)
        || fixed.reduce((total, amount) => total + amount, 0) >= BASIS_POINTS_TOTAL) {
      throw new RangeError('Invalid fixed fruit drop basis points');
    }
    this.basePercents = base;
    this.fixedBasisPoints = fixed;
    this.weights = this.calculateWeights();
  }

  /** Consecutive rank weights in millionths of the full drop pool. */
  get tickets(): readonly number[] {
    return this.weights;
  }

  get drawRange(): number {
    // With the opening pool, preserve the existing V2 seeded draw sequence.
    return this.unlocked.size === 0 ? SPAWN_WEIGHT : DROP_TICKET_TOTAL;
  }

  rankForDraw(draw: number): FruitRank {
    if (this.unlocked.size === 0) return rankForWeightedTicket(draw, SPAWN_WEIGHT, this.basePercents);
    return rankForWeightedTicket(draw, DROP_TICKET_TOTAL, this.weights);
  }

  unlock(rank: FruitRank): void {
    if (!Number.isInteger(rank) || rank <= BASE_RANKS || rank > MAX_RANK || this.unlocked.has(rank)) return;
    if (!this.highRankCurve && !this.fixedBasisPoints[rank - 1]) return;
    this.unlocked.add(rank);
    this.weights = this.calculateWeights();
  }

  reset(): void {
    this.unlocked.clear();
    this.weights = this.calculateWeights();
  }

  private calculateWeights(): readonly number[] {
    const tickets = new Array<number>(MAX_RANK).fill(0);
    // Cocos' production transform can lower Set spread as Array concatenation.
    const unlocked = Array.from(this.unlocked);
    const highShares = this.highRankCurve
      ? highRankShares(unlocked, this.highRankCurve[unlocked.length - 1] ?? 0)
      : unlocked.map(rank => this.fixedBasisPoints[rank - 1]);
    let remainingBasisPoints = BASIS_POINTS_TOTAL;
    for (let index = 0; index < unlocked.length; index++) {
      const rank = unlocked[index];
      const share = highShares[index];
      tickets[rank - 1] = share * SPAWN_WEIGHT;
      remainingBasisPoints -= share;
    }
    for (let index = 0; index < this.basePercents.length; index++) {
      tickets[index] = this.basePercents[index] * remainingBasisPoints;
    }
    return Object.freeze(tickets);
  }
}

export function clampFruitX(x: number, radius: number, inset = 0): number {
  return Math.max(ARENA.left + radius + inset, Math.min(ARENA.right - radius - inset, x));
}

export function nextRankAfterMerge(rank: FruitRank): FruitRank | null {
  return rank === MAX_RANK ? null : ((rank + 1) as FruitRank);
}

export function nextDangerTime(previous: number, top: number, entered: boolean, delta: number): number {
  return entered && top > ARENA.dangerY ? previous + delta : 0;
}
