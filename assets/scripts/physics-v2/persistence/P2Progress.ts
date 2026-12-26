import { isScore } from '../../core/Score';
import { NAIWA_RANK_RULES } from '../../platform/NaiwaFriendsRank';
import type { NaiwaRankRecord } from '../../platform/NaiwaFriendsRank';
import { eligibleP2Reward, P2_MAX_REVIVES, P2_MAX_SUPPLIES } from '../model/P2Round';
import type { P2Reward, P2Round } from '../model/P2Round';
import { RoundProps } from '../model/RoundProps';
import type { SavedRound } from './NaiwaProfile';
import { count, record } from './RoundCheckpoint';
import type { RoundCheckpoint } from './RoundCheckpoint';

export interface P2Progress {
    readonly shakeTrialUsed: boolean;
    readonly bellyBest: number;
    readonly bellyTotal: number;
    readonly rankOptIn: boolean;
    readonly rankBest: NaiwaRankRecord | null;
    readonly rankPending: boolean;
}

export const EMPTY_P2: P2Progress = Object.freeze({
    shakeTrialUsed: false, bellyBest: 0, bellyTotal: 0, rankOptIn: false, rankBest: null, rankPending: false,
});

function flag(value: unknown): boolean {
    if (typeof value !== 'boolean') throw new Error('Invalid P2 flag');
    return value;
}

export function readP2Round(value: unknown, physics: RoundCheckpoint): P2Round {
    const data = record(value);
    const { id, phase } = data;
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,48}$/.test(id)
        || (phase !== 'playing' && phase !== 'revive-offered' && phase !== 'final')
        || physics.ended === (phase === 'playing')) throw new Error('Invalid P2 round identity or phase');
    const revives = count(data.revives, 0, P2_MAX_REVIVES);
    const reviveCredit = flag(data.reviveCredit);
    if ((reviveCredit && phase !== 'revive-offered') || (phase === 'revive-offered' && revives >= P2_MAX_REVIVES)) {
        throw new Error('Invalid P2 revival capacity');
    }
    const lastLaughOrdinal = count(data.lastLaughOrdinal, 0, physics.mergeCount);
    return { id, phase, practice: flag(data.practice), supplyUsed: count(data.supplyUsed, 0, P2_MAX_SUPPLIES),
        revives, reviveCredit, laughs: count(data.laughs, 0, lastLaughOrdinal), lastLaughOrdinal,
        startLaughBest: count(data.startLaughBest) };
}

export function readP2Progress(value: unknown): P2Progress {
    const data = record(value);
    let rankBest: NaiwaRankRecord | null = null;
    if (data.rankBest !== null) {
        const best = record(data.rankBest);
        if (best.rules !== NAIWA_RANK_RULES || typeof best.recordId !== 'string' || !/^[a-z0-9-]{1,48}$/.test(best.recordId)
            || !isScore(best.score)) throw new Error('Invalid P2 rank record');
        rankBest = { rules: NAIWA_RANK_RULES, recordId: best.recordId, score: best.score,
            bellyLaughs: count(best.bellyLaughs), hammerUsed: count(best.hammerUsed), swapUsed: count(best.swapUsed),
            shakeUsed: count(best.shakeUsed), revives: count(best.revives, 0, P2_MAX_REVIVES) };
    }
    const rankPending = flag(data.rankPending);
    if (rankPending && !rankBest) throw new Error('Invalid P2 rank pending state');
    const bellyTotal = count(data.bellyTotal);
    return { shakeTrialUsed: flag(data.shakeTrialUsed), bellyTotal, bellyBest: count(data.bellyBest, 0, bellyTotal),
        rankOptIn: flag(data.rankOptIn), rankBest, rankPending };
}

/** Grant stock or durable revival credit. The board stays frozen and untouched until the claim commits. */
export function applyP2Reward(saved: SavedRound | null, roundId: string, reward: P2Reward, practice: boolean): SavedRound | null {
    const round = saved?.p2;
    if (!saved || !round || round.id !== roundId || !eligibleP2Reward(round, reward)) return null;
    const qualified = round.practice || practice;
    if (reward === 'revive') return { ...saved, p2: { ...round, practice: qualified, reviveCredit: true } };
    const props = new RoundProps(saved.props);
    if (props.grant(reward, 1) !== 1) return null;
    return { ...saved, props: props.snapshot, p2: { ...round, practice: qualified, supplyUsed: round.supplyUsed + 1 } };
}
