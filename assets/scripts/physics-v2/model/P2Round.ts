export const P2_MAX_SUPPLIES = 1;
export const P2_MAX_REVIVES = 1;
export type P2Reward = 'hammer' | 'shake' | 'revive';

export interface P2Round {
    readonly id: string;
    readonly phase: 'playing' | 'revive-offered' | 'final';
    readonly practice: boolean;
    readonly supplyUsed: number;
    readonly revives: number;
    readonly reviveCredit: boolean;
    readonly laughs: number;
    readonly lastLaughOrdinal: number;
    readonly startLaughBest: number;
}

export function freshP2Round(id: string, startLaughBest: number, practice: boolean): P2Round {
    return { id, phase: 'playing', practice, supplyUsed: 0, revives: 0, reviveCredit: false,
        laughs: 0, lastLaughOrdinal: 0, startLaughBest };
}

export function recordBellyLaugh(round: P2Round, mergeOrdinal: number): P2Round {
    if (round.phase !== 'playing' || !Number.isSafeInteger(mergeOrdinal) || mergeOrdinal <= round.lastLaughOrdinal) return round;
    return { ...round, laughs: round.laughs + 1, lastLaughOrdinal: mergeOrdinal };
}

export function eligibleP2Reward(round: P2Round, reward: P2Reward): boolean {
    return reward === 'revive'
        ? round.phase === 'revive-offered' && round.revives < P2_MAX_REVIVES && !round.reviveCredit
        : round.phase === 'playing' && round.supplyUsed < P2_MAX_SUPPLIES;
}
