import type { StoragePort } from '../../../vendor/wechat-minigame-kit/src/store.js';
import type { FruitRank } from '../model/FruitRules';
import { isRank } from './RoundCheckpoint';

const HISTORY_KEY = 'fruit-billion-physics-v3.naiwa-v35:playtest-rounds';
const HISTORY_LIMIT = 24;

interface PlayedRound {
    readonly id: string;
    readonly reason: 'natural' | 'restart';
    readonly activeSeconds: number;
    readonly highestMergedRank: FruitRank | null;
    readonly replayed: boolean;
}

function isPlayedRound(value: unknown): value is PlayedRound {
    if (!value || typeof value !== 'object') return false;
    const row = value as Partial<PlayedRound>;
    return typeof row.id === 'string' && /^[a-z0-9-]{1,64}$/.test(row.id)
        && (row.reason === 'natural' || row.reason === 'restart')
        && typeof row.activeSeconds === 'number' && Number.isFinite(row.activeSeconds) && row.activeSeconds >= 0
        && (row.highestMergedRank === null || isRank(row.highestMergedRank))
        && typeof row.replayed === 'boolean';
}

/** Local review data. A storage failure never changes the round or its checkpoint. */
export class NaiwaPlaytestLog {
    private rounds: PlayedRound[] = [];
    private dirty = false;

    constructor(private readonly storage: StoragePort) {
        try {
            const text = storage.read(HISTORY_KEY);
            const value: unknown = typeof text === 'string' ? JSON.parse(text) : null;
            if (Array.isArray(value)) this.rounds = value.filter(isPlayedRound).slice(-HISTORY_LIMIT);
        } catch { /* Review history is optional. */ }
    }

    record(id: string, reason: PlayedRound['reason'], activeSeconds: number, highestMergedRank: FruitRank | null): void {
        if (this.rounds.some(round => round.id === id)) return;
        this.rounds = [...this.rounds.slice(1 - HISTORY_LIMIT), { id, reason, activeSeconds, highestMergedRank, replayed: false }];
        this.dirty = true;
    }

    replay(id: string): void {
        const index = this.rounds.findIndex(round => round.id === id && round.reason === 'natural' && !round.replayed);
        if (index < 0) return;
        this.rounds[index] = { ...this.rounds[index], replayed: true };
        this.dirty = true;
    }

    flush(): void {
        if (!this.dirty) return;
        this.dirty = false;
        try { this.storage.write(HISTORY_KEY, JSON.stringify(this.rounds)); }
        catch { /* Leave the in-memory record available for review. */ }
    }

    describe(): string {
        if (!this.rounds.length) return '试玩 · 暂无已结束的对局';
        return ['最近试玩（有效时间）', ...this.rounds.slice(-5).reverse().map(round => {
            const highest = round.highestMergedRank === null ? '未合成' : `Lv.${round.highestMergedRank}`;
            const reason = round.reason === 'restart' ? '主动重开' : round.replayed ? '自然结束 · 已再来' : '自然结束 · 未再来';
            return `${round.activeSeconds.toFixed(1)} 秒 · ${highest}\n${reason}`;
        })].join('\n');
    }
}
