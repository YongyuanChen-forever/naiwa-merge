import { compareScore, isScore } from '../../core/Score';
import { ARENA, DANGER_SECONDS, DROP_COOLDOWN, fruitSpec, MAX_RANK } from '../model/FruitRules';
import type { FruitRank } from '../model/FruitRules';

export interface BodyCheckpoint {
    readonly id: number;
    readonly rank: FruitRank;
    readonly x: number;
    readonly y: number;
    readonly angle: number;
    readonly velocityX: number;
    readonly velocityY: number;
    readonly angularVelocity: number;
    readonly entered: boolean;
    readonly dangerTime: number;
    readonly comboDepth: number;
    readonly mergedAt: number | null;
}

export interface RoundMilestones {
    readonly startBest: string | null;
    readonly newDiscoveries: readonly FruitRank[];
    readonly settlementBest?: string;
    readonly reviewId?: string;
}

export interface RoundCheckpoint {
    readonly bodies: readonly BodyCheckpoint[];
    readonly randomState: number;
    readonly nextId: number;
    readonly waiting: FruitRank | null;
    readonly queued: FruitRank;
    readonly waitingX: number;
    readonly cooldown: number;
    readonly score: string;
    readonly combo: number;
    readonly elapsed: number;
    readonly lastComboAt: number | null;
    readonly drops: number;
    readonly highestMergedRank: FruitRank | null;
    readonly mergeCount: number;
    readonly chainMerges: number;
    readonly boundsRepairs: number;
    readonly unlocked: readonly FruitRank[];
    readonly ended: boolean;
    readonly reviveWaiting?: FruitRank;
    readonly milestones?: RoundMilestones;
}

export function record(raw: unknown): Record<string, unknown> {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid save record');
    return raw as Record<string, unknown>;
}

function finite(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
        throw new Error('Invalid saved number');
    }
    return value;
}

export function count(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number {
    const result = finite(value, min, max);
    if (!Number.isSafeInteger(result)) throw new Error('Invalid saved integer');
    return result;
}

export function isRank(rank: unknown): rank is FruitRank {
    return typeof rank === 'number' && Number.isInteger(rank) && rank >= 1 && rank <= MAX_RANK;
}

function rank(value: unknown): FruitRank {
    if (!isRank(value)) throw new Error('Invalid saved rank');
    return value;
}

export function unlocks(value: unknown): FruitRank[] {
    if (!Array.isArray(value) || value.length > MAX_RANK - 3) throw new Error('Invalid unlocked ranks');
    const ranks = value.map(rank);
    if (ranks.some(item => item < 4) || new Set(ranks).size !== ranks.length) throw new Error('Invalid unlocked ranks');
    return ranks.sort((a, b) => a - b);
}

function flag(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new Error('Invalid saved flag');
    return value;
}

function clock(value: unknown, elapsed: number): number | null {
    return value === null ? null : finite(value, 0, elapsed);
}

function validateBody(raw: unknown, elapsed: number): BodyCheckpoint {
    const body = record(raw);
    const level = rank(body.rank);
    const radius = fruitSpec(level).radius;
    return {
        id: count(body.id, 1), rank: level,
        x: finite(body.x, ARENA.left + radius - 4, ARENA.right - radius + 4),
        y: finite(body.y, ARENA.floor + radius - 4, ARENA.wallTop + 2048),
        angle: finite(body.angle, -360, 360),
        velocityX: finite(body.velocityX, -256, 256), velocityY: finite(body.velocityY, -256, 256),
        angularVelocity: finite(body.angularVelocity, -10000, 10000),
        entered: flag(body.entered), dangerTime: finite(body.dangerTime, 0, DANGER_SECONDS + .1),
        comboDepth: count(body.comboDepth), mergedAt: clock(body.mergedAt, elapsed),
    };
}

function validateMilestones(raw: unknown, ended: boolean, score: string, unlocked: readonly FruitRank[]): RoundMilestones {
    const data = record(raw);
    const { startBest, settlementBest, reviewId } = data;
    if (startBest !== null && !isScore(startBest)) throw new Error('Invalid opening best');
    const newDiscoveries = unlocks(data.newDiscoveries);
    if (newDiscoveries.some(rank => !unlocked.includes(rank))) throw new Error('Invalid round discoveries');
    if (settlementBest !== undefined && (!ended || !isScore(settlementBest) || compareScore(settlementBest, score) < 0
        || (startBest !== null && compareScore(settlementBest, startBest) < 0))) {
        throw new Error('Invalid settlement best');
    }
    if (reviewId !== undefined && (typeof reviewId !== 'string' || reviewId.length < 1 || reviewId.length > 64
        || /[^a-z0-9-]/.test(reviewId))) throw new Error('Invalid round review ID');
    return { startBest, newDiscoveries, ...(settlementBest === undefined ? {} : { settlementBest }),
        ...(reviewId === undefined ? {} : { reviewId }) };
}

export function validateRound(raw: unknown): RoundCheckpoint {
    const data = record(raw);
    if (!isScore(data.score) || !Array.isArray(data.bodies) || data.bodies.length > 2048) {
        throw new Error('Invalid round score or body list');
    }
    const elapsed = finite(data.elapsed, 0);
    const unlocked = unlocks(data.unlocked);
    const bodies = data.bodies.map(body => validateBody(body, elapsed));
    const nextId = count(data.nextId, 1);
    if (bodies.some((body, index) => body.id >= nextId || (index > 0 && body.id <= bodies[index - 1].id))) {
        throw new Error('Invalid saved body IDs');
    }
    const waiting = data.waiting === null ? null : rank(data.waiting);
    const queued = rank(data.queued);
    const ended = flag(data.ended);
    const reviveWaiting = data.reviveWaiting === undefined ? undefined : rank(data.reviveWaiting);
    if ([waiting, queued, reviveWaiting].some(value => value != null && value >= 4 && !unlocked.includes(value))
        || (ended && waiting) || (reviveWaiting !== undefined && (!ended || data.cooldown !== 0))) {
        throw new Error('Invalid queued rank');
    }
    const mergeCount = count(data.mergeCount);
    const milestones = data.milestones === undefined ? undefined : validateMilestones(data.milestones, ended, data.score, unlocked);
    return {
        bodies, nextId, waiting, queued, unlocked, ended, elapsed, mergeCount,
        randomState: count(data.randomState, 0, 0xffffffff),
        waitingX: finite(data.waitingX, ARENA.left, ARENA.right),
        cooldown: finite(data.cooldown, 0, DROP_COOLDOWN), score: data.score,
        combo: count(data.combo, 0, mergeCount), lastComboAt: clock(data.lastComboAt, elapsed),
        drops: count(data.drops), highestMergedRank: data.highestMergedRank === null ? null : rank(data.highestMergedRank),
        chainMerges: count(data.chainMerges, 0, mergeCount), boundsRepairs: count(data.boundsRepairs),
        ...(milestones === undefined ? {} : { milestones }),
        ...(reviveWaiting === undefined ? {} : { reviveWaiting }),
    };
}
