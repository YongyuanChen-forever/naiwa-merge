/**
 * Canonical decimal strings retain their exact value in JSON and in runtimes
 * without BigInt support.
 */
export function isScore(value: unknown): value is string {
  return typeof value === 'string'
    && (value === '0' || (/^[1-9]/.test(value) && !/[^0-9]/.test(value)));
}

export function compareScore(left: string, right: string): -1 | 0 | 1 {
  if (left.length !== right.length) return left.length < right.length ? -1 : 1;
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

export function addScore(left: string, right: string): string {
  const digits: number[] = [];
  let leftIndex = left.length - 1;
  let rightIndex = right.length - 1;
  let carry = 0;

  while (leftIndex >= 0 || rightIndex >= 0 || carry > 0) {
    const leftDigit = leftIndex >= 0 ? left.charCodeAt(leftIndex) - 48 : 0;
    const rightDigit = rightIndex >= 0 ? right.charCodeAt(rightIndex) - 48 : 0;
    const sum = leftDigit + rightDigit + carry;
    digits.push(sum % 10);
    carry = Math.floor(sum / 10);
    leftIndex--;
    rightIndex--;
  }

  return digits.reverse().join('');
}

export function multiplyScore(value: string, multiplier: number): string {
  if (!Number.isSafeInteger(multiplier) || multiplier < 0) {
    throw new RangeError('Score multiplier must be a non-negative safe integer');
  }

  let factor = multiplier;
  let term = value;
  let total = '0';
  while (factor > 0) {
    if (factor % 2 === 1) total = addScore(total, term);
    factor = Math.floor(factor / 2);
    if (factor > 0) term = addScore(term, term);
  }
  return total;
}
