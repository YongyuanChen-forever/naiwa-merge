import kit from '../../../vendor/wechat-minigame-kit/src/store.js';
import type { SaveResult, SaveStore, StoragePort } from '../../../vendor/wechat-minigame-kit/src/store.js';
import { compareScore } from '../../core/Score';
import type { FruitRank } from '../model/FruitRules';
import { DEFAULT_PREFERENCES, MAX_FAMILY_DATE, NEW_TUTORIAL, newProfile, readV34Profile, tutorialFor, validateProfile } from './NaiwaProfile';
import type { FamilyRecord, NaiwaPreferences, NaiwaProfile, SavedRound, TutorialProgress } from './NaiwaProfile';
import type { RewardedIntent, RewardedReceipt, RewardedVideo } from '../../../vendor/wechat-minigame-kit/src/rewarded-video.js';
import type { P2Reward } from '../model/P2Round';
import type { NaiwaRankRecord } from '../../platform/NaiwaFriendsRank';
import { applyP2Reward, EMPTY_P2 } from './P2Progress';

export const NAIWA_SAVE_NAMESPACE = 'fruit-billion-physics-v3.naiwa-v35';
const V34_NAMESPACE = 'fruit-billion-physics-v3.naiwa';
const STARTERS = Object.freeze([1, 2, 3] as const);
type OpeningHistory = Readonly<Pick<NaiwaProfile, 'best' | 'discovered'>>;

export class NaiwaSave {
    private readonly store: SaveStore<NaiwaProfile>;
    private legacy: SaveStore<NaiwaProfile> | null;
    private legacyPending = false;
    private openingState: 'reading' | 'pending' | 'known' | 'unavailable' = 'reading';
    private openingRecovery: OpeningHistory | null = null;
    private revision = 0;
    private issue = '';
    private retryDelay = 0;
    private highest = '0';
    private known: readonly FruitRank[] = STARTERS;
    private family: readonly FamilyRecord[] = newProfile().family;
    private resume: SavedRound | null = null;
    private controls = DEFAULT_PREFERENCES;
    private generation = 0;
    private stagedGeneration = 0;
    private committedGeneration = 0;
    private progress = EMPTY_P2;
    private onboarding = NEW_TUTORIAL;
    private rewardSaving = false;
    private confirmedReward: SavedRound | null = null;
    private videoIntent: { intent: RewardedIntent; revision: number; roundId: string; reward: P2Reward } | null = null;

    constructor(storage: StoragePort) {
        this.store = kit.createSaveStore({
            namespace: NAIWA_SAVE_NAMESPACE,
            schemaVersion: 2,
            storage,
            initial: newProfile,
            validate: validateProfile,
            maxAppliedKeys: 4096,
        });
        this.legacy = kit.createSaveStore({
            namespace: V34_NAMESPACE,
            schemaVersion: 1,
            storage: { read: key => storage.read(key), write: () => false },
            initial: () => ({ ...newProfile(), muted: false }),
            validate: readV34Profile,
        });
        this.accept(this.store.load());
        this.flush();
    }

    get best(): string { return this.highest; }
    get ranks(): readonly FruitRank[] { return this.known; }
    get savedRound(): SavedRound | null { return this.resume; }
    get preferences(): NaiwaPreferences { return this.controls; }
    get readPending(): boolean { return this.issue === 'read-failed'; }
    get openingHistoryKnown(): boolean { return this.openingState === 'known'; }
    get recoveredOpening(): OpeningHistory | null { return this.openingRecovery; }
    get p2Progress() { return this.progress; }
    get tutorial(): TutorialProgress { return this.onboarding; }
    get savingReward(): boolean { return this.rewardSaving; }

    noteTutorial(step: keyof TutorialProgress): boolean {
        if (this.onboarding[step]) return false;
        this.onboarding = { ...this.onboarding, [step]: true };
        return true;
    }

    takeReward(): SavedRound | null {
        const reward = this.confirmedReward;
        this.confirmedReward = null;
        return reward;
    }

    beginVideo(video: RewardedVideo, intent: RewardedIntent, roundId: string, reward: P2Reward): number | null {
        const durable = this.store.getSnapshot();
        if (this.issue || this.rewardSaving || this.videoIntent || !durable || intent.placement !== reward
            || intent.namespace !== this.store.namespace || this.store.hasApplied(video.rewardKey(intent))
            || !applyP2Reward(durable.data.round, roundId, reward, false)) return null;
        this.videoIntent = { intent: { ...intent }, revision: durable.revision, roundId, reward };
        return durable.revision;
    }

    abortVideo(intentId: string): void {
        if (this.videoIntent?.intent.intentId === intentId) this.videoIntent = null;
    }

    claimVideo(video: RewardedVideo, receipt: RewardedReceipt, revision: number, roundId: string, reward: P2Reward): string {
        const active = this.videoIntent;
        if (!active || active.roundId !== roundId || active.reward !== reward || active.revision !== revision
            || active.intent.intentId !== receipt.intentId || active.intent.namespace !== receipt.namespace
            || active.intent.placement !== receipt.placement || this.rewardSaving) return 'invalid-target';
        this.videoIntent = null;
        const result = video.claim(this.store, receipt, revision, data => {
            const round = applyP2Reward(data.round, roundId, reward, false);
            return round ? { status: 'p2-reward', changed: true, state: { ...data, round } }
                : { status: 'ineligible', changed: false, state: data };
        });
        if ('snapshot' in result && (result.status === 'committed' || result.status === 'save-failed' || result.status === 'conflict')) {
            this.rewardSaving = result.status !== 'conflict';
            this.stagedGeneration = this.generation;
            this.accept(result);
        }
        return result.status;
    }

    noteShakeTrial(): void { this.progress = { ...this.progress, shakeTrialUsed: true }; }

    noteOfficialRound(rank: NaiwaRankRecord, recordRank = true): void {
        const previous = this.progress.rankBest;
        const order = previous ? compareScore(rank.score, previous.score) : 1;
        const better = recordRank && (order > 0 || (order === 0 && previous !== null && rank.bellyLaughs > previous.bellyLaughs));
        this.progress = { ...this.progress,
            bellyBest: Math.max(this.progress.bellyBest, rank.bellyLaughs),
            bellyTotal: Math.min(Number.MAX_SAFE_INTEGER, this.progress.bellyTotal + rank.bellyLaughs),
            ...(better ? { rankBest: rank, rankPending: true } : {}),
        };
    }

    optIntoRank(): void {
        if (this.progress.rankOptIn) return;
        this.progress = { ...this.progress, rankOptIn: true };
        this.generation++;
        this.flush();
    }

    get pendingRank(): NaiwaRankRecord | null {
        const durable = this.store.getSnapshot()?.data.progress;
        return !this.issue && durable?.rankOptIn && durable.rankPending
            && durable.rankBest?.recordId === this.progress.rankBest?.recordId && this.progress.rankPending
            ? durable.rankBest : null;
    }

    acknowledgeRank(recordId: string): void {
        if (this.progress.rankBest?.recordId !== recordId || !this.progress.rankPending) return;
        this.progress = { ...this.progress, rankPending: false };
        this.generation++;
        this.flush();
    }

    role(rank: FruitRank): FamilyRecord { return this.family[rank - 1]; }

    get warning(): string {
        switch (this.issue) {
            case '': return '';
            case 'read-failed': return '暂未读到存档，正在重试';
            case 'save-failed': return '本局还没存好，正在重试';
            case 'conflict': return '存档已在其他窗口更新，请重新打开';
            case 'future-schema': return '存档来自新版，请用对应版本打开';
            default: return '原存档已保留，本局暂无法保存';
        }
    }

    noteDrop(rank: FruitRank, at: number): void {
        if (rank <= 3) this.noteFirst(rank, at);
    }

    noteMerge(source: FruitRank, rank: FruitRank | null, score: string, at: number): { discovered: boolean; record: boolean } {
        this.family = this.family.map((entry, index) => index === source - 1
            ? { ...entry, mergeCount: Math.min(entry.mergeCount + 1, Number.MAX_SAFE_INTEGER) } : entry);
        const discovered = rank !== null && !this.known.includes(rank);
        if (discovered) {
            this.known = Object.freeze([...this.known, rank].sort((a, b) => a - b));
            this.noteFirst(rank, at);
        }
        const record = compareScore(score, this.highest) > 0;
        if (record) this.highest = score;
        return { discovered, record };
    }

    checkpoint(round: SavedRound | null, preferences: NaiwaPreferences): void {
        if (this.rewardSaving) return;
        this.resume = round;
        this.controls = preferences;
        this.generation++;
        this.flush();
    }

    tick(dt: number): void {
        if (this.issue !== 'save-failed' && this.issue !== 'read-failed') return;
        this.retryDelay += dt;
        if (this.retryDelay < 1) return;
        this.retryDelay = 0;
        if (this.legacyPending) this.importPrevious();
        else this.accept(this.store.retry());
        this.flush();
    }

    private noteFirst(rank: FruitRank, at: number): void {
        if (this.family[rank - 1].firstDiscoveredAt !== null || !Number.isSafeInteger(at) || at <= 0 || at > MAX_FAMILY_DATE) return;
        this.family = this.family.map((entry, index) => index === rank - 1 ? { ...entry, firstDiscoveredAt: at } : entry);
    }

    private importPrevious(): void {
        if (!this.legacy) return;
        const loaded = this.legacyPending ? this.legacy.retry() : this.legacy.load();
        this.legacyPending = loaded.status === 'read-failed';
        if (this.legacyPending) {
            this.issue = 'read-failed';
            this.openingState = 'pending';
            return;
        }
        this.legacy = null;
        this.issue = '';
        this.finishOpening((loaded.status === 'loaded' || loaded.status === 'new') ? loaded.snapshot?.data ?? null : null);
        if (loaded.status !== 'loaded' || !loaded.snapshot) return;
        const old = loaded.snapshot.data;
        this.onboarding = tutorialFor(old);
        if (compareScore(old.best, this.highest) > 0) this.highest = old.best;
        this.addKnown(old.discovered);
        // V3.4 did not store dates. A local observation during a blocked read cannot date an older discovery.
        this.family = this.family.map((entry, index) => old.discovered.some(rank => rank - 1 === index)
            ? { ...entry, firstDiscoveredAt: null } : entry);
        if (!this.generation) {
            this.resume = old.round;
            this.controls = old.preferences;
        }
        this.generation++;
    }

    private addKnown(discovered: readonly FruitRank[]): void {
        const missing = discovered.filter(rank => !this.known.includes(rank));
        if (missing.length) this.known = Object.freeze([...this.known, ...missing].sort((a, b) => a - b));
    }

    private flush(): void {
        if (this.issue || this.generation === this.committedGeneration) return;
        const data: NaiwaProfile = {
            rulesVersion: '2.3-normal', best: this.highest, discovered: this.known.filter(rank => rank >= 4),
            round: this.resume, preferences: this.controls, family: this.family, progress: this.progress, tutorial: this.onboarding,
        };
        this.stagedGeneration = this.generation;
        this.accept(this.store.transact(this.revision, () => ({ status: 'checkpoint', changed: true, state: data })));
    }

    private accept(result: SaveResult<NaiwaProfile>): void {
        if (!result.snapshot || !['committed', 'loaded', 'new'].includes(result.status)) {
            this.issue = result.status;
            if (this.rewardSaving && result.status !== 'save-failed') this.rewardSaving = false;
            if (this.openingState === 'reading' || this.openingState === 'pending') {
                if (result.status === 'read-failed') this.openingState = 'pending';
                else this.finishOpening(null);
            }
            return;
        }
        this.issue = '';
        this.revision = result.snapshot.revision;
        if (result.status === 'new') {
            this.importPrevious();
            return;
        }
        this.legacy = null;
        const { best, discovered, round, preferences, family, progress } = result.snapshot.data;
        if (result.status === 'loaded') this.finishOpening({ best, discovered });
        if (compareScore(best, this.highest) > 0) this.highest = best;
        this.addKnown(discovered);
        if (result.status === 'committed') {
            this.committedGeneration = this.stagedGeneration;
            if (this.rewardSaving) {
                this.resume = round;
                this.confirmedReward = round;
                this.rewardSaving = false;
            }
        } else if (!this.generation) {
            this.resume = round;
            this.controls = preferences;
            this.family = family;
            this.progress = progress ?? EMPTY_P2;
            this.onboarding = tutorialFor(result.snapshot.data);
        } else {
            if (progress) this.progress = { ...progress, rankOptIn: progress.rankOptIn || this.progress.rankOptIn,
                shakeTrialUsed: progress.shakeTrialUsed || this.progress.shakeTrialUsed };
            this.family = this.family.map((entry, index) => ({
                firstDiscoveredAt: discovered.some(rank => rank - 1 === index)
                    ? family[index].firstDiscoveredAt : family[index].firstDiscoveredAt ?? entry.firstDiscoveredAt,
                mergeCount: Math.min(Number.MAX_SAFE_INTEGER, family[index].mergeCount + entry.mergeCount),
            }));
        }
    }

    private finishOpening(history: OpeningHistory | null): void {
        if (this.openingState === 'known' || this.openingState === 'unavailable') return;
        if (history && this.openingState === 'pending') {
            this.openingRecovery = Object.freeze({ best: history.best, discovered: Object.freeze([...history.discovered]) });
        }
        this.openingState = history ? 'known' : 'unavailable';
    }
}
