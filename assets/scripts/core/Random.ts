const UINT32_RANGE = 0x100000000;

export interface RandomDraw {
  readonly value: number;
  readonly state: number;
}

export type RandomSource = (state: number, maxExclusive: number) => RandomDraw;

export function isRngState(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < UINT32_RANGE;
}

export function isDrawRange(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1 && value <= UINT32_RANGE;
}

/**
 * Advance a uint32 counter and scramble it with the Mulberry32 output mixer.
 * Reject the incomplete final bucket to avoid modulo bias.
 */
export const seededRandom: RandomSource = (state, maxExclusive) => {
  if (!isRngState(state) || !isDrawRange(maxExclusive)) throw new RangeError('Invalid random draw');

  const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
  let nextState = state;
  let value: number;
  do {
    nextState = (nextState + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(nextState ^ (nextState >>> 15), nextState | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    value = (mixed ^ (mixed >>> 14)) >>> 0;
  } while (value >= limit);

  return { value: value % maxExclusive, state: nextState };
};

export function draw(random: RandomSource, state: number, maxExclusive: number): RandomDraw {
  const result = random(state, maxExclusive);
  if (!Number.isInteger(result.value) || result.value < 0 || result.value >= maxExclusive
      || !isRngState(result.state)) {
    throw new RangeError('Random source returned a value outside the draw range');
  }
  return result;
}
