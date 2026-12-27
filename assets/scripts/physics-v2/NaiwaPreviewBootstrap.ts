import { _decorator, Component, Game, game, Node, ResolutionPolicy, screen, SubContextView, sys, UITransform, view } from 'cc';
import { DEBUG } from 'cc/env';
import { uiNode } from '../render/UIPrimitives';
import { TouchInput } from '../ui/TouchInput';
import type { Point } from '../ui/TouchInput';
import { createCocosStorage } from '../platform/CocosStorage';
import { createNaiwaShare } from '../platform/NaiwaShare';
import { createNaiwaRewardVideo } from '../platform/NaiwaRewardVideo';
import { isNaiwaOfficialRankRuntime, NAIWA_RANK_RULES, NaiwaFriendsRank } from '../platform/NaiwaFriendsRank';
import type { FriendsRankStatus } from '../platform/NaiwaFriendsRank';
import { MergeHaptics } from '../platform/WechatHaptics';
import type { HapticResult } from '../platform/WechatHaptics';
import { compareScore } from '../core/Score';
import { FruitPhysics } from './model/FruitPhysics';
import { ARENA, DEFAULT_DIFFICULTY, FRUITS } from './model/FruitRules';
import type { FruitRank } from './model/FruitRules';
import { ROUND_PROP_LIMITS, RoundProps } from './model/RoundProps';
import type { RoundProp } from './model/RoundProps';
import { eligibleP2Reward, freshP2Round, recordBellyLaugh, P2_MAX_REVIVES } from './model/P2Round';
import type { P2Round, P2Reward } from './model/P2Round';
import { NAIWA_SAVE_NAMESPACE, NaiwaSave } from './persistence/NaiwaSave';
import { applyP2Reward } from './persistence/P2Progress';
import { NaiwaPlaytestLog } from './persistence/NaiwaPlaytestLog';
import { DEFAULT_PREFERENCES } from './persistence/NaiwaProfile';
import type { NaiwaPreferences, SavedRound } from './persistence/NaiwaProfile';
import { V2Audio } from './V2Audio';
import { MapHub } from './MapHub';
import { capsuleCeiling } from './V21MiniGame';
import { NaiwaDiagnostics } from './NaiwaDiagnostics';
import { NAIWA_RELEASE } from './NaiwaRelease';
import { NaiwaLaunchCover } from './view/NaiwaLaunchCover';
import { NAIWA_SAFE_CONTENT_Y, NaiwaGameView } from './view/NaiwaGameView';
import type { GameViewAction, RoundSettlement, RoundViewStats } from './view/NaiwaGameView';
import { NAIWA_RANKS, NaiwaTheme } from './view/NaiwaTheme';
import { ARENA_PALETTES } from './view/NaiwaPalette';
import type { ArenaPaletteId } from './view/NaiwaPalette';

const { ccclass } = _decorator;
const WIDTH = 390;
const HEIGHT = 844;
const DROP_INPUT_TOP = ARENA.waitingY + Math.max(...FRUITS.map(fruit => fruit.radius));
const DROP_INPUT_BOTTOM = -267;
const EMPTY_STATS: RoundViewStats = { mergeCount: 0, maxCombo: 0, highestRank: 0 };
const AUTOSAVE_SECONDS = 2;
const ARENA_PALETTE_IDS = Object.keys(ARENA_PALETTES) as ArenaPaletteId[];
const ADS_ENABLED: boolean = NAIWA_RELEASE.adsEnabled;
const FRIENDS_RANK_ENABLED: boolean = NAIWA_RELEASE.friendsRankEnabled;
const PROP_LIMITS = ADS_ENABLED ? ROUND_PROP_LIMITS : NAIWA_RELEASE.props;
const REVIEW_DIAGNOSTICS = NAIWA_RELEASE.developmentTools && (DEBUG || (globalThis as { __NAIWA_REVIEW__?: unknown }).__NAIWA_REVIEW__ === true);
const REVIEW_BUILD = `V${NAIWA_RELEASE.version}`;
const SIMULATED_REWARDS = ADS_ENABLED && REVIEW_DIAGNOSTICS && sys.isBrowser && !(globalThis as { wx?: unknown }).wx;
const REPLAY_TAP_GUARD_MS = 320;

interface Startup {
    readonly stage: Node;
    readonly cover: NaiwaLaunchCover;
    attempt: number;
    running: boolean;
    elapsed: number;
    theme: NaiwaTheme | null;
    saves: NaiwaSave | null;
}

@ccclass('NaiwaPreviewBootstrap')
export class NaiwaPreviewBootstrap extends Component {
    private maps: MapHub | null = null;
    private returning = false;
    private simulation: FruitPhysics | null = null;
    private display: NaiwaGameView | null = null;
    private controls: TouchInput | null = null;
    private audio: V2Audio | null = null;
    private theme: NaiwaTheme | null = null;
    private sharing: ReturnType<typeof createNaiwaShare> | null = null;
    private readonly video = ADS_ENABLED ? createNaiwaRewardVideo() : null;
    private videoAvailable = this.video?.isSupported() ?? false;
    private startup: Startup | null = null;
    private readonly friends = FRIENDS_RANK_ENABLED ? new NaiwaFriendsRank(status => this.onFriendsStatus(status), undefined,
        REVIEW_DIAGNOSTICS ? record => console.info('[NaiwaFriendsRank]', record) : undefined) : null;
    private friendsSurface: SubContextView | null = null;
    private friendsSurfaceFailed = false;
    private rankWaiting = false;
    private rankDeliveredId: string | null = null;
    private rankBlocked = false;
    private rankRetryAt = 0;
    private round: P2Round = freshP2Round('initial', 0, true);
    private rewardOffer: P2Reward | null = null;
    private rewardBusy = false;
    private rewardAwaitingCommit = false;
    private rewardMessage = '';
    private rewardSequence = 0;
    private summaryShareStatus = '';
    private readonly diagnostics = new NaiwaDiagnostics();
    private readonly haptics = new MergeHaptics(result => this.hapticResult(result), REVIEW_DIAGNOSTICS);
    private preferences = DEFAULT_PREFERENCES;
    private saves: NaiwaSave | null = null;
    private playtest: NaiwaPlaytestLog | null = null;
    private settlement: RoundSettlement | null = null;
    private roundStartBest: string | null = null;
    private roundDiscoveries: FruitRank[] = [];
    private roundReviewId: string | undefined;
    private reviewSequence = 0;
    private replayTapGuardUntil = 0;
    private stats = EMPTY_STATS;
    private displayedRanks: readonly FruitRank[] | null = null;
    private displayedSaveStatus = '';
    private bestCelebrated = false;
    private played = false;
    private savePending = false;
    private autosaveElapsed = 0;
    private pressed: GameViewAction | 'aim' | 'hammerTarget' | null = null;
    private aimOwner: Readonly<{ roundId: string; waitingGeneration: number }> | null = null;
    private roundProps = new RoundProps(undefined, PROP_LIMITS);
    private hammerSelecting = false;
    private hammerTargetId: number | null = null;
    private openDialog: 'restart' | 'album' | 'settings' | 'friends' | null = null;
    private suspended = false;
    private disposed = false;
    private lastWarning = false;
    private diagnosticsCountdown = 0;

    start(): void {
        this.event('startup', 0);
        this.sharing = createNaiwaShare(REVIEW_DIAGNOSTICS ? (event, route) => {
            this.event(event === 'menu' ? 'share-menu' : event === 'button' ? 'share-button' : 'share-request',
                this.simulation?.snapshot.bodyCount ?? 0, route);
        } : undefined);
        this.sharing.register();
        view.setDesignResolutionSize(WIDTH, HEIGHT, ResolutionPolicy.SHOW_ALL);
        const stage = uiNode(this.node, 'NaiwaPreviewStage');
        stage.getComponent(UITransform)!.setContentSize(WIDTH, HEIGHT);
        const visible = view.getVisibleSize();
        const safe = sys.getSafeAreaRect(false);
        const left = Math.max(0, safe.x), right = Math.min(visible.width, safe.x + safe.width);
        const bottom = Math.max(0, safe.y);
        const top = Math.min(visible.height, safe.y + safe.height, capsuleCeiling() ?? visible.height);
        if (right > left && top > bottom) {
            // Fit the same playfield and touch space before creating any rigid bodies.
            const content = NAIWA_SAFE_CONTENT_Y;
            const scale = Math.min(1, (right - left) / WIDTH, (top - bottom) / (content.top - content.bottom));
            const centerY = Math.max(bottom - content.bottom * scale,
                Math.min((bottom + top) / 2, top - content.top * scale));
            stage.setScale(scale, scale, 1);
            stage.setPosition((left + right - visible.width) / 2, centerY - visible.height / 2);
        }
        game.on(Game.EVENT_HIDE, this.hide, this);
        game.on(Game.EVENT_SHOW, this.show, this);
        this.startup = { stage, cover: new NaiwaLaunchCover(stage, () => this.loadStartup()),
            attempt: 0, running: false, elapsed: 0, theme: null, saves: null };
        this.loadStartup();
    }

    private loadStartup(): void {
        const startup = this.startup;
        if (!startup || startup.running || this.disposed) return;
        const attempt = ++startup.attempt;
        startup.running = true;
        startup.elapsed = 0;
        if (startup.theme && startup.saves) {
            startup.cover.setPhase('restoring');
            startup.saves.tick(1);
            this.completeStartup(startup);
            return;
        }
        startup.cover.setPhase('characters');
        void NaiwaTheme.load().then(theme => {
            if (this.startup !== startup || attempt !== startup.attempt) {
                theme.dispose();
                return;
            }
            startup.theme = theme;
            startup.cover.setPhase('restoring');
            startup.saves = new NaiwaSave(createCocosStorage());
            this.completeStartup(startup);
        }).catch((error: unknown) => {
            if (this.startup !== startup || attempt !== startup.attempt) return;
            if (!startup.saves) { startup.theme?.dispose(); startup.theme = null; }
            this.failStartup(startup);
            if (REVIEW_DIAGNOSTICS) console.error(error);
        });
    }

    private failStartup(startup: Startup): void {
        startup.attempt++;
        startup.running = false;
        startup.cover.fail();
    }

    private completeStartup(startup: Startup): void {
        if (!startup.theme || !startup.saves || startup.saves.readPending || this.suspended) return;
        this.launch(startup.stage, startup.theme, startup.saves);
        startup.cover.setPhase('ready');
        startup.cover.dispose();
        this.startup = null;
    }

    update(dt: number): void {
        if (this.suspended) return;
        const liveDelta = Number.isFinite(dt) ? Math.max(0, dt) : 0;
        const feedbackDelta = Math.min(liveDelta, .05);
        const startup = this.startup;
        if (startup) {
            startup.cover.update(feedbackDelta);
            if (startup.running) {
                startup.saves?.tick(feedbackDelta);
                this.completeStartup(startup);
                startup.elapsed += Math.min(liveDelta, .25);
                if (this.startup === startup && startup.elapsed >= NAIWA_RELEASE.startupTimeoutSeconds) this.failStartup(startup);
            }
            return;
        }
        if (this.returning) { this.returning = false; return; }
        if (this.maps && this.maps.current !== 'classic') {
            this.saves?.tick(feedbackDelta);
            this.maps.tick(liveDelta);
            return;
        }
        this.playtest?.flush();
        const phase = this.openDialog === 'settings' ? 'settings' : this.simulation ? 'gameplay' : 'startup';
        const sample = REVIEW_DIAGNOSTICS && this.diagnostics.frame(dt, phase);
        const saves = this.saves;
        saves?.tick(feedbackDelta);
        const reward = ADS_ENABLED ? saves?.takeReward() : null;
        if (reward) this.applyConfirmedReward(reward);
        else if (this.rewardAwaitingCommit && !saves?.savingReward) this.failReward('存档已变化，无法发放奖励');
        if (saves && this.rankDeliveredId && !this.rewardBusy) {
            saves.acknowledgeRank(this.rankDeliveredId);
            this.rankDeliveredId = null;
        }
        this.tryRankSync();
        if (this.played && !this.openDialog && !this.rewardOffer && !this.hammerSelecting && !this.simulation?.snapshot.ended) {
            this.autosaveElapsed += feedbackDelta;
        }
        if (this.savePending || this.autosaveElapsed >= AUTOSAVE_SECONDS) this.saveCheckpoint();
        const physicsStart = sample ? Date.now() : 0;
        this.simulation?.update(dt);
        const viewStart = sample ? Date.now() : 0;
        if (this.openDialog === null && !this.hammerSelecting) this.theme?.update(feedbackDelta);
        this.haptics.tick(feedbackDelta);
        this.audio?.tick(feedbackDelta, liveDelta);
        this.display?.update(feedbackDelta, liveDelta, this.openDialog === null && this.rewardOffer === null
            && this.simulation?.snapshot.ended === false);
        if (this.display?.consumeDangerTutorialSeen() && saves?.noteTutorial('danger')) this.savePending = true;
        this.refresh();
        if (sample) this.diagnostics.phases(viewStart - physicsStart, Date.now() - viewStart,
            this.simulation?.timing, this.simulation?.snapshot.bodyCount);
        if (this.display?.diagnosticsVisible && this.simulation) {
            this.diagnosticsCountdown -= feedbackDelta;
            if (this.diagnosticsCountdown <= 0) {
                this.display.setFrameDiagnostics(this.diagnostics.summary(this.simulation.timing, this.simulation.snapshot.bodyCount));
                this.updatePlatformDiagnostics();
                this.diagnosticsCountdown = .5;
            }
        }
    }

    onDestroy(): void {
        this.disposed = true;
        this.playtest?.flush();
        game.off(Game.EVENT_HIDE, this.hide, this);
        game.off(Game.EVENT_SHOW, this.show, this);
        this.controls?.dispose();
        this.maps?.dispose();
        this.startup?.cover.dispose();
        this.startup?.theme?.dispose();
        this.startup = null;
        this.display?.stopPerformances();
        this.simulation?.dispose();
        this.theme?.dispose();
        this.audio?.dispose();
        this.sharing?.dispose();
        this.video?.dispose();
        this.friends?.close();
        this.haptics.dispose();
    }

    private launch(stage: Node, theme: NaiwaTheme, saves: NaiwaSave): void {
        this.theme = theme;
        const pixelsPerUnit = view.getScaleY() * stage.scale.y / screen.devicePixelRatio;
        const display = this.display = new NaiwaGameView(stage, theme, REVIEW_DIAGNOSTICS, pixelsPerUnit, ADS_ENABLED, FRIENDS_RANK_ENABLED);
        const audio = this.audio = new V2Audio(this.node, theme.frogLaugh.audio);
        const storage = createCocosStorage();
        this.saves = saves;
        if (REVIEW_DIAGNOSTICS) this.playtest = new NaiwaPlaytestLog(storage);
        this.simulation = new FruitPhysics(display.world, {
            mountFruit: (node, rank, fused) => {
                theme.mount(node, rank, FRUITS[rank - 1].radius, fused, true);
            },
            onMerge: event => {
                if (this.settlement || this.simulation?.snapshot.ended !== false) return;
                if (!this.simulation?.injectedRound) saves.noteTutorial('merge');
                const rank = event.resultRank ?? event.rank;
                if (this.simulation?.injectedRound && !this.round.practice) this.round = { ...this.round, practice: true };
                if (event.resultRank === null) {
                    const nextRound = recordBellyLaugh(this.round, event.ordinal);
                    if (nextRound !== this.round) display.playBellyIncrement();
                    this.round = nextRound;
                }
                this.stats = {
                    mergeCount: this.stats.mergeCount + 1,
                    maxCombo: Math.max(this.stats.maxCombo, event.combo),
                    highestRank: this.stats.highestRank > rank ? this.stats.highestRank : rank,
                };
                const startedPerformance = display.effect(event.x, event.y, rank, event.combo,
                    event.resultRank === null, event.points, event.rank);
                const score = this.simulation?.snapshot.score;
                let firstDiscovery = false;
                if (score !== undefined) {
                    const result = saves.noteMerge(event.rank, event.resultRank, score, Date.now());
                    firstDiscovery = result.discovered && saves.openingHistoryKnown;
                    if (event.resultRank !== null && result.discovered) {
                        this.roundDiscoveries.push(event.resultRank);
                        if (firstDiscovery) display.announceDiscovery(event.resultRank);
                    }
                    if (result.record && this.roundStartBest !== null
                        && compareScore(score, this.roundStartBest) > 0 && !this.bestCelebrated) {
                        this.bestCelebrated = true;
                        display.celebrateBest();
                        audio.record();
                    }
                }
                if (event.resultRank !== null || startedPerformance) {
                    audio.merge(event.resultRank, event.combo, firstDiscovery, event.rank);
                }
                this.event('merge', this.simulation?.snapshot.bodyCount ?? 0, `Lv${rank} ×${event.combo}`);
                this.haptics.merge(this.preferences.vibration);
                this.played = true;
                this.savePending = true;
            },
            onDrop: node => theme.react(node, 'drop'),
            onImpact: (speed, first, second) => {
                audio.impact(speed);
                const strength = Math.min(1, speed / 8);
                theme.react(first, 'impact', strength);
                theme.react(second, 'impact', strength);
            },
            onEnd: () => {
                if (this.round.phase !== 'playing') return;
                this.played = true;
                this.leaveHammer('settlement');
                this.controls?.interrupt();
                display.stopPerformances();
                audio.stopPerformance();
                audio.end();
                this.event('end', this.simulation?.snapshot.bodyCount ?? 0);
                if (ADS_ENABLED && this.round.revives < P2_MAX_REVIVES) {
                    this.round = { ...this.round, phase: 'revive-offered' };
                    this.rewardOffer = 'revive';
                    this.rewardMessage = '';
                } else this.finishNaturalRound();
                this.savePending = true;
            },
        }, this.seed());
        this.resume(saves.savedRound, saves.preferences);
        this.event('launch', this.simulation.snapshot.bodyCount);
        if (this.suspended) {
            this.simulation.setSuspended(true);
            audio.setSuspended(true);
        }
        this.maps = new MapHub(this.node,stage,theme,audio,{
            toggleSound: key => {
                const s=this.saves;
                if(!s||s.savingReward)return '正在存档，请稍后再试';
                if(s.warning)return s.warning;
                this.applyPreferences({...this.preferences,[key]:!this.preferences[key]});
                s.checkpoint(s.savedRound,this.preferences);
                return s.warning;
            },
            begin: point => this.begin(point),
            update: point => {
                if (this.pressed === 'aim' && this.ownsAim()) this.simulation?.aim(point.x);
                this.refresh();
            },
            end: point => this.release(point),
            cancel: () => {
                this.pressed = null;
                this.aimOwner = null;
                this.hammerTargetId = null;
            },
            description: () => this.settlement ? '本局结算' : this.played ? '继续合成' : '开始合成',
            leaving: () => {
                this.leaveHammer('map');
                if (this.played || this.savePending) this.saveCheckpoint();
            },
            switched: () => {
                this.syncSuspension();
                if (this.maps?.current !== 'home') this.applyPreferences(this.preferences);
                this.refresh();
            },
        });
        this.controls = new TouchInput(stage, this.maps);
        this.syncSuspension();
        this.refresh();
    }

    private begin(point: Point): boolean {
        const round = this.simulation;
        if (!round || !this.display || this.suspended) return false;
        const action = this.display.actionAt(point.x, point.y);
        if (action) {
            this.pressed = action;
            return true;
        }
        if (this.hammerSelecting && !this.openDialog && !round.snapshot.ended) {
            this.pressed = 'hammerTarget';
            this.hammerTargetId = round.pickTarget(point.x, point.y);
            return true;
        }
        if (Date.now() < this.replayTapGuardUntil && this.display.isReplayPoint(point.x, point.y)) return false;
        if (this.openDialog || this.rewardOffer || round.shaking || round.snapshot.ended || round.snapshot.waitingRank === null
            || Math.abs(point.x) > WIDTH / 2 || point.y < DROP_INPUT_BOTTOM || point.y > DROP_INPUT_TOP) return false;
        this.pressed = 'aim';
        this.aimOwner = { roundId: this.round.id, waitingGeneration: round.waitingGeneration };
        round.aim(point.x);
        this.refresh();
        return true;
    }

    private ownsAim(): boolean {
        return this.aimOwner !== null && this.aimOwner.roundId === this.round.id
            && this.aimOwner.waitingGeneration === this.simulation?.waitingGeneration;
    }

    private release(point: Point): void {
        const command = this.pressed;
        const validAim = command === 'aim' && this.ownsAim();
        this.pressed = null;
        this.aimOwner = null;
        const targetId = this.hammerTargetId;
        this.hammerTargetId = null;
        const round = this.simulation;
        if (!command || !round || this.suspended) return;
        if (command === 'hammerTarget') {
            this.applyHammer(targetId, point);
        } else if (command === 'aim') {
            if (!validAim || this.hammerSelecting || this.openDialog || this.rewardOffer || round.shaking) return;
            this.audio?.unlock();
            round.aim(point.x);
            const rank = round.snapshot.waitingRank;
            if (rank !== null && round.drop()) {
                if (rank > this.stats.highestRank) this.stats = { ...this.stats, highestRank: rank };
                this.saves?.noteDrop(rank, Date.now());
                this.saves?.noteTutorial('drop');
                this.audio?.drop();
                this.event('drop', round.snapshot.bodyCount, `Lv${rank}`);
                this.played = true;
                this.saveCheckpoint();
            }
        } else if (this.display?.actionAt(point.x, point.y) === command) {
            this.audio?.unlock();
            this.perform(command);
        }
        this.refresh();
    }

    private perform(command: GameViewAction): void {
        switch (command) {
            case 'shake':
                this.useShake();
                break;
            case 'requestHammerSupply':
                this.offerSupply('hammer');
                break;
            case 'requestShakeSupply':
                this.offerSupply('shake');
                break;
            case 'confirmRewardVideo':
                void this.requestVideo();
                break;
            case 'confirmRewardSimulation':
                this.simulateVideo();
                break;
            case 'cancelReward':
                if (!this.rewardBusy && this.rewardOffer !== 'revive') this.closeReward();
                break;
            case 'finishRound':
                if (!this.rewardBusy && this.round.phase === 'revive-offered') this.finishNaturalRound();
                break;
            case 'friends':
                if (this.friends) {
                    this.setDialog('friends');
                    this.friends.open();
                }
                break;
            case 'closeFriends':
                if (this.openDialog === 'friends') this.setDialog(null);
                break;
            case 'authorizeFriends':
                if (this.openDialog === 'friends') this.friends?.authorize();
                break;
            case 'authorizeFriendsPrivacy':
                if (this.openDialog === 'friends') this.friends?.authorizePrivacy();
                break;
            case 'openFriendsSettings':
                if (this.openDialog === 'friends') this.friends?.openSettings();
                break;
            case 'retryFriends':
                if (this.openDialog === 'friends') this.friends?.resume();
                break;
            case 'shareSummary': {
                if (!this.settlement) break;
                const outcome = this.sharing?.shareSummary(this.settlement.score, this.settlement.bellyLaughs ?? 0);
                this.summaryShareStatus = outcome?.status === 'requested' ? '已发起微信分享'
                    : outcome?.status === 'failed' ? '暂时无法打开微信分享' : '请在微信小游戏内分享';
                break;
            }
            case 'hammer':
                this.enterHammer();
                break;
            case 'cancelHammer':
                this.leaveHammer('manual');
                break;
            case 'swap':
                this.applySwap();
                break;
            case 'restart':
                if (this.settlement) this.restartRound(true);
                else this.setDialog('restart');
                break;
            case 'confirmRestart':
                if (this.openDialog === 'restart') this.restartRound(false);
                break;
            case 'cancelRestart':
                this.setDialog('settings');
                break;
            case 'closeAlbum':
            case 'closeSettings':
                this.setDialog(null);
                break;
            case 'album':
                this.setDialog('album');
                break;
            case 'settings':
                this.setDialog('settings');
                break;
            case 'showRules':
            case 'closeRules':
                if (this.openDialog === 'settings') this.display?.setRulesOpen(command === 'showRules');
                break;
            case 'testShare':
            case 'testShareDirect':
                if (REVIEW_DIAGNOSTICS) {
                    if (command === 'testShare') this.sharing?.shareToFriend();
                    else this.sharing?.shareDirectForReview();
                    this.updatePlatformDiagnostics();
                }
                break;
            case 'toggleMusic':
                this.togglePreference('music');
                break;
            case 'toggleEffects':
                this.togglePreference('effects');
                break;
            case 'toggleVibration':
                this.togglePreference('vibration');
                break;
            case 'testHaptics':
                if (REVIEW_DIAGNOSTICS) this.haptics.test(this.preferences.vibration);
                break;
            case 'testHapticsDirect':
                if (REVIEW_DIAGNOSTICS) this.haptics.testDirect(this.preferences.vibration);
                break;
            case 'toggleHapticsDetail':
                if (REVIEW_DIAGNOSTICS) this.display?.toggleHapticsDetail();
                break;
            case 'nextHapticsDetail':
                if (REVIEW_DIAGNOSTICS) this.display?.nextHapticsDetail();
                break;
            case 'closeRole':
                this.audio?.stopPreview();
                this.display?.showRoleDetail(null);
                break;
            case 'previewRole': {
                const rank = this.display?.activeRole;
                if (rank && this.display?.playRoleDetail()) this.audio?.preview(rank);
                break;
            }
            default: {
                const palette = ARENA_PALETTE_IDS.find(candidate => command === `palette-${candidate}`);
                if (palette !== undefined) {
                    if (REVIEW_DIAGNOSTICS) this.display?.setArenaPalette(palette);
                    break;
                }
                const rank = NAIWA_RANKS.find(candidate => command === `role-${candidate}`);
                if (rank && this.saves) {
                    this.audio?.stopPreview();
                    this.display?.showRoleDetail(rank, this.saves.role(rank));
                    if (this.display?.playRoleDetail()) this.audio?.preview(rank);
                }
            }
        }
    }

    private restartRound(replaying: boolean): void {
        const round = this.simulation;
        if (!round || replaying !== round.snapshot.ended) return;
        this.leaveHammer('restart');
        if (replaying) {
            if (this.roundReviewId) this.playtest?.replay(this.roundReviewId);
            this.replayTapGuardUntil = Date.now() + REPLAY_TAP_GUARD_MS;
        } else this.recordRound('restart');
        this.setDialog(null);
        round.reset(this.seed(), DEFAULT_DIFFICULTY);
        this.stats = EMPTY_STATS;
        this.settlement = null;
        this.openRound();
        this.bestCelebrated = false;
        this.lastWarning = false;
        this.event('restart', 0);
        this.display?.resetFeedback();
        this.audio?.reset();
        this.played = true;
        this.saveCheckpoint();
    }

    private openRound(): void {
        this.roundProps = new RoundProps(undefined, PROP_LIMITS);
        this.round = freshP2Round(this.roundIdentity(), this.saves?.p2Progress.bellyBest ?? 0,
            !isNaiwaOfficialRankRuntime() || SIMULATED_REWARDS);
        this.rewardOffer = null;
        this.rewardMessage = '';
        this.summaryShareStatus = '';
        this.roundStartBest = this.saves?.openingHistoryKnown ? this.saves.best : null;
        this.roundDiscoveries = [];
        this.roundReviewId = this.createReviewId();
    }

    private createReviewId(): string | undefined {
        return this.playtest ? this.round.id : undefined;
    }

    private roundIdentity(): string {
        return `${Date.now().toString(36)}-${this.seed().toString(36)}-${++this.reviewSequence}`;
    }

    private freezeSettlement(savedBest?: string): boolean {
        const round = this.simulation;
        if (this.settlement || !round || !this.saves || !round.snapshot.ended) return false;
        const score = round.snapshot.score;
        this.settlement = Object.freeze({
            score,
            best: savedBest ?? this.saves.best,
            newRecord: this.roundStartBest !== null && compareScore(score, this.roundStartBest) > 0,
            highestMergedRank: round.diagnostics.highestMergedRank,
            newlyDiscoveredRanks: Object.freeze(this.saves.openingHistoryKnown
                ? [...this.roundDiscoveries].sort((a, b) => a - b) : []),
            ...(this.round.id === 'initial' ? {} : { bellyLaughs: this.round.laughs,
                bellyLaughRecord: this.saves.p2Progress.bellyBest,
                newBellyLaughRecord: !this.round.practice && this.round.laughs > this.round.startLaughBest }),
        });
        return true;
    }

    private recordRound(reason: 'natural' | 'restart'): void {
        if (!this.playtest || !this.roundReviewId || !this.simulation) return;
        const { elapsedSeconds, highestMergedRank } = this.simulation.diagnostics;
        this.playtest.record(this.roundReviewId, reason, elapsedSeconds, highestMergedRank);
    }

    private finishNaturalRound(): void {
        const simulation = this.simulation;
        const saves = this.saves;
        if (this.round.phase === 'final' || !simulation?.snapshot.ended || !saves) return;
        this.round = { ...this.round, phase: 'final', reviveCredit: false,
            practice: this.round.practice || simulation.injectedRound || !saves.openingHistoryKnown };
        if (!this.round.practice) {
            const props = this.roundProps.snapshot;
            saves.noteOfficialRound({
                rules: NAIWA_RANK_RULES, recordId: this.round.id, score: simulation.snapshot.score,
                bellyLaughs: this.round.laughs, hammerUsed: props.hammer.used, swapUsed: props.swap.used,
                shakeUsed: props.shake?.used ?? 0, revives: this.round.revives,
            }, FRIENDS_RANK_ENABLED);
        }
        if (this.freezeSettlement()) this.recordRound('natural');
        this.closeReward();
        this.savePending = true;
    }

    private shakeTrialAvailable(): boolean {
        return ADS_ENABLED && this.saves?.openingHistoryKnown === true && !this.saves.p2Progress.shakeTrialUsed
            && (this.roundProps.snapshot.shake?.used ?? 0) === 0 && this.roundProps.remaining('shake') === 0;
    }

    private useShake(): void {
        const physics = this.simulation;
        const saves = this.saves;
        if (!physics || !saves || this.hammerSelecting || this.propUnavailable()) return;
        if (!this.shakeTrialAvailable() && this.roundProps.remaining('shake') === 0) {
            this.explainEmptyProp('shake');
            return;
        }
        if (!physics.canStartShake()) {
            this.propFailed('shake', 'shake-unavailable');
            return;
        }
        if (this.shakeTrialAvailable()) {
            if (!physics.startShake()) return;
            this.roundProps.grant('shake', 1);
            this.roundProps.use('shake', () => 'started', 'started');
            saves.noteShakeTrial();
        } else {
            const result = this.roundProps.use('shake', () => physics.startShake() ? 'started' : 'shake-unavailable', 'started');
            if (result !== 'started') { this.propFailed('shake', result); return; }
        }
        this.controls?.interrupt();
        this.display?.showPropNotice('');
        this.propUsed('shake');
    }

    private canSupply(reward: Exclude<P2Reward, 'revive'>): boolean {
        if (!ADS_ENABLED) return false;
        const props = this.roundProps.snapshot;
        return eligibleP2Reward(this.round, reward) && (reward === 'hammer'
            ? props.hammer.granted < ROUND_PROP_LIMITS.hammer.maxUses
            : (props.shake?.granted ?? 0) < ROUND_PROP_LIMITS.shake.maxUses && !this.shakeTrialAvailable());
    }

    private offerSupply(reward: Exclude<P2Reward, 'revive'>): void {
        if (this.propUnavailable() || this.hammerSelecting || !this.canSupply(reward)) return;
        if (this.rewardMode === 'unavailable') {
            this.propFailed(reward, 'video-unavailable');
            return;
        }
        this.rewardOffer = reward;
        this.rewardMessage = '';
        this.controls?.interrupt();
        this.syncSuspension();
    }

    private closeReward(): void {
        this.rewardOffer = null;
        this.rewardMessage = '';
        this.rewardBusy = false;
        this.rewardAwaitingCommit = false;
        this.audio?.setSuspended(this.suspended);
        this.controls?.interrupt();
        this.syncSuspension();
    }

    private failReward(message: string): void {
        this.rewardMessage = message;
        this.rewardBusy = false;
        this.rewardAwaitingCommit = false;
        this.audio?.setSuspended(this.suspended);
        this.refresh();
    }

    private get rewardMode(): 'video' | 'simulation' | 'unavailable' {
        if (!ADS_ENABLED) return 'unavailable';
        if (this.videoAvailable) return 'video';
        return SIMULATED_REWARDS ? 'simulation' : 'unavailable';
    }

    private async requestVideo(): Promise<void> {
        const saves = this.saves;
        const reward = this.rewardOffer;
        const video = this.video;
        if (!ADS_ENABLED || !video || this.rewardBusy || this.suspended || !saves || !reward || this.rewardMode !== 'video'
            || !eligibleP2Reward(this.round, reward)) return;
        this.saveCheckpoint();
        const id = this.round.id;
        const intent = { namespace: NAIWA_SAVE_NAMESPACE, placement: reward,
            intentId: `${id}-${Date.now().toString(36)}-${++this.rewardSequence}` };
        const revision = saves.beginVideo(video, intent, id, reward);
        if (revision === null) { this.failReward('存档尚未就绪，请稍后再试'); return; }
        this.rewardBusy = true;
        this.rewardMessage = '';
        this.audio?.setSuspended(true);
        this.controls?.interrupt();
        this.syncSuspension();
        let result: Awaited<ReturnType<ReturnType<typeof createNaiwaRewardVideo>['show']>>;
        try { result = await video.show(intent); }
        catch { result = { status: 'failed' }; }
        this.videoAvailable = video.isSupported();
        if (this.disposed || this.round.id !== id || this.rewardOffer !== reward) {
            saves.abortVideo(intent.intentId);
            return;
        }
        if (result.status !== 'completed' || !result.receipt) {
            saves.abortVideo(intent.intentId);
            this.failReward(result.status === 'cancelled' ? '视频未看完，额度保留'
                : result.status === 'unknown' ? '未收到完整观看回执，额度保留' : '视频暂不可用，额度保留');
            return;
        }
        const receipt = result.receipt;
        if (receipt.intentId !== intent.intentId || receipt.placement !== reward || receipt.namespace !== intent.namespace) {
            saves.abortVideo(intent.intentId);
            this.failReward('奖励与当前请求不匹配');
            return;
        }
        const status = saves.claimVideo(video, receipt, revision, id, reward);
        const confirmed = saves.takeReward();
        if (confirmed) this.applyConfirmedReward(confirmed);
        else if (status === 'save-failed') {
            this.rewardAwaitingCommit = true;
            this.rewardMessage = '正在保存已确认的奖励';
        } else this.failReward('存档已变化，无法发放奖励');
    }

    private simulateVideo(): void {
        const offer = this.rewardOffer;
        if (!SIMULATED_REWARDS || this.rewardMode !== 'simulation' || this.rewardBusy || !offer || !this.saves) return;
        this.saveCheckpoint();
        const draft = applyP2Reward(this.saves.savedRound, this.round.id, offer, true);
        if (!draft?.p2) { this.failReward('模拟奖励已达本局上限'); return; }
        this.round = draft.p2;
        this.roundProps = new RoundProps(draft.props);
        this.saveCheckpoint();
        this.applyConfirmedReward(draft);
    }

    private applyConfirmedReward(saved: SavedRound): void {
        if (!ADS_ENABLED || !saved.p2 || saved.p2.id !== this.round.id) return;
        this.round = saved.p2;
        this.roundProps = new RoundProps(saved.props);
        if (this.round.reviveCredit) {
            if (!this.simulation?.reviveUpper()) { this.failReward('当前盘面暂时无法复活'); return; }
            this.round = { ...this.round, phase: 'playing', reviveCredit: false, revives: this.round.revives + 1 };
            this.closeReward();
            this.display?.resetFeedback();
            this.display?.showPropNotice('已清理上层，继续合成');
            this.saveCheckpoint();
        } else {
            this.closeReward();
            this.display?.showPropNotice('补给已入库存，可继续操作');
        }
        this.refresh();
    }

    private onFriendsStatus(status: FriendsRankStatus): void {
        if (this.disposed || !this.friends) return;
        this.friendsSurfaceFailed = false;
        const surface = this.display?.friendsRankSurface;
        if (status === 'live' && surface && !this.suspended) {
            try {
                if (!this.friendsSurface) {
                    this.friendsSurface = surface.addComponent(SubContextView);
                    this.friendsSurface.fps = 12;
                }
                this.friendsSurface.enabled = true;
                this.saves?.optIntoRank();
                this.rankBlocked = false;
                this.rankRetryAt = 0;
            } catch (error) {
                this.friendsSurfaceFailed = true;
                if (this.friendsSurface) this.friendsSurface.enabled = false;
                if (REVIEW_DIAGNOSTICS) console.info('[NaiwaFriendsRank] display-init-failed', error instanceof Error ? error.name : 'unknown');
            }
        } else if (this.friendsSurface) this.friendsSurface.enabled = false;
        this.refresh();
    }

    private tryRankSync(): void {
        const friends = this.friends;
        if (!friends || friends.status !== 'live' || this.friendsSurfaceFailed) return;
        const saves = this.saves;
        const record = saves?.pendingRank;
        if (!record || !saves || this.rewardBusy || this.rankWaiting || this.rankBlocked || Date.now() < this.rankRetryAt) return;
        this.rankWaiting = true;
        void friends.submit(record).then(result => {
            this.rankWaiting = false;
            if (this.disposed) return;
            if (result === 'uploaded') { this.rankDeliveredId = record.recordId; friends.refresh(); }
            else if (result === 'unauthorized' || result === 'unsupported') this.rankBlocked = true;
            else this.rankRetryAt = Date.now() + 15000;
        });
    }

    private propUnavailable(): boolean {
        return !this.simulation || this.simulation.snapshot.ended || this.suspended || this.openDialog !== null
            || this.rewardOffer !== null || this.simulation.shaking || this.pressed === 'aim' || this.waitingForSave();
    }

    private waitingForSave(): boolean {
        return this.saves?.readPending === true;
    }

    private enterHammer(): void {
        if (this.hammerSelecting) return;
        if (this.propUnavailable()) {
            this.propFailed('hammer', this.waitingForSave() ? 'loading-save' : 'unavailable');
            return;
        }
        if (this.roundProps.remaining('hammer') === 0) {
            this.explainEmptyProp('hammer');
            return;
        }
        this.controls?.interrupt();
        this.hammerSelecting = true;
        this.syncSuspension();
    }

    private leaveHammer(reason?: string): void {
        if (!this.hammerSelecting) return;
        this.hammerSelecting = false;
        this.hammerTargetId = null;
        this.controls?.interrupt();
        if (reason) this.event('prop-cancel', this.simulation?.snapshot.bodyCount ?? 0, reason);
        this.syncSuspension();
    }

    private applyHammer(id: number | null, point: Point): void {
        const round = this.simulation;
        if (!this.hammerSelecting || !round || this.propUnavailable()) return;
        if (id === null) {
            this.propFailed('hammer', 'empty');
            return;
        }
        if (this.display?.actionAt(point.x, point.y) || round.pickTarget(point.x, point.y) !== id) {
            this.propFailed('hammer', 'invalid-target');
            return;
        }
        const result = this.roundProps.use('hammer', () => round.removeTarget(id), 'removed');
        if (result === 'removed') {
            this.leaveHammer();
            this.propUsed('hammer');
        } else this.propFailed('hammer', result);
    }

    private applySwap(): void {
        const round = this.simulation;
        if (!round || this.hammerSelecting || this.propUnavailable()) {
            this.propFailed('swap', this.waitingForSave() ? 'loading-save' : 'unavailable');
            return;
        }
        const result = this.roundProps.use('swap', () => round.swapWaiting(), 'swapped');
        if (result === 'swapped') this.propUsed('swap');
        else this.propFailed('swap', result);
    }

    private propUsed(prop: RoundProp): void {
        this.event('prop-use', this.simulation?.snapshot.bodyCount ?? 0, prop);
        this.played = true;
        this.savePending = true;
        this.saveCheckpoint();
    }

    private propFailed(prop: RoundProp, reason: string): void {
        this.event('prop-failed', this.simulation?.snapshot.bodyCount ?? 0, `${prop}:${reason}`);
        const notices: Readonly<Record<string, string>> = {
            empty: '点在角色圆形范围内',
            'invalid-target': '目标已变化，请重新点选',
            'same-rank': '两位一样，换位次数保留',
            'shake-unavailable': '盘面有角色时才能摇一摇',
            'loading-save': '正在恢复本局道具',
            busy: '盘面正在处理合成',
            spent: '本局已用完',
            'supply-claimed': '本局视频补给已用完',
            'video-unavailable': '视频补给暂不可用',
        };
        this.display?.showPropNotice(notices[reason] ?? (this.hammerSelecting ? '请先结束选取' : '等下一位准备好'));
    }

    private explainEmptyProp(prop: 'hammer' | 'shake'): void {
        const used = this.roundProps.snapshot[prop]?.used ?? 0;
        this.propFailed(prop, !ADS_ENABLED || used >= PROP_LIMITS[prop].maxUses ? 'spent' : 'supply-claimed');
    }

    private syncSuspension(): void {
        this.simulation?.setSuspended(this.suspended || this.openDialog !== null || this.hammerSelecting || this.rewardOffer !== null
            || (this.maps !== null && this.maps.current !== 'classic'));
    }

    private setDialog(dialog: 'restart' | 'album' | 'settings' | 'friends' | null): void {
        if (dialog === 'friends' && !this.friends) return;
        this.controls?.interrupt();
        this.diagnosticsCountdown = 0;
        if (dialog !== this.openDialog) {
            this.display?.stopPerformances();
            this.audio?.stopPerformance();
            const bodies = this.simulation?.snapshot.bodyCount ?? 0;
            if (this.openDialog) this.event('panel-close', bodies, this.openDialog);
            if (dialog) this.event('panel-open', bodies, dialog);
        }
        this.openDialog = dialog;
        if (dialog !== 'friends') this.friends?.close();
        if (dialog) this.leaveHammer(dialog);
        this.display?.setRestartConfirmation(dialog === 'restart');
        this.display?.setAlbumOpen(dialog === 'album');
        this.display?.setRulesOpen(false);
        this.display?.setSettingsOpen(dialog === 'settings');
        if (dialog === 'settings') this.updateHapticsStatus();
        this.updatePlatformDiagnostics();
        if (dialog !== 'album') this.display?.showRoleDetail(null);
        this.syncSuspension();
    }

    private refresh(): void {
        if (!this.simulation || !this.display || !this.saves) return;
        this.maps?.setClassicBack(!this.openDialog && !this.rewardOffer);
        this.display.setTutorial(this.saves.tutorial);
        if (this.displayedRanks !== this.saves.ranks) {
            this.displayedRanks = this.saves.ranks;
            this.display.setDiscoveredRanks(this.displayedRanks);
        }
        if (this.displayedSaveStatus !== this.saves.warning) {
            this.displayedSaveStatus = this.saves.warning;
            this.display.setSaveStatus(this.displayedSaveStatus);
        }
        const snapshot = this.simulation.snapshot;
        const friendStatus = this.friendsSurfaceFailed ? 'open-data-failed' : this.friends?.status ?? 'closed';
        this.display.setP2State({
            hammerRemaining: this.roundProps.remaining('hammer'), swapRemaining: this.roundProps.remaining('swap'),
            shakeRemaining: this.shakeTrialAvailable() ? 1 : this.roundProps.remaining('shake'),
            selectingHammer: this.hammerSelecting, shaking: this.simulation.shaking, shakeTrial: this.shakeTrialAvailable(),
            canSupplyHammer: this.canSupply('hammer'), canSupplyShake: this.canSupply('shake'),
            bellyLaughs: this.round.laughs, bellyLaughRecord: this.saves.p2Progress.bellyBest,
            rewardMode: this.rewardMode, rewardOffer: this.rewardOffer, rewardBusy: this.rewardBusy,
            rewardMessage: this.rewardMessage, friendsOpen: this.openDialog === 'friends', friendsStatus: friendStatus,
            summaryShareStatus: this.summaryShareStatus,
        });
        const dangerous = this.simulation.dangerousBodies;
        const warning = dangerous.size > 0;
        if (warning !== this.lastWarning) {
            this.event(warning ? 'warning' : 'safe', snapshot.bodyCount);
            this.lastWarning = warning;
        }
        this.theme?.setDangerBodies(dangerous);
        this.display.present(snapshot.score, this.saves.best, this.settlement !== null, this.stats, this.settlement ?? undefined);
        this.display.aim(snapshot.waitingX, snapshot.waitingRank, snapshot.nextRank, snapshot.dangerProgress, warning,
            this.simulation.maxDropRadius);
    }

    private hide(): void {
        this.playtest?.flush();
        this.display?.stopPerformances();
        if (this.maps?.current === 'classic' && (this.played || this.savePending)) this.saveCheckpoint();
        this.suspended = true;
        this.maps?.suspend(true);
        this.friends?.suspend();
        this.leaveHammer('background');
        this.diagnostics.suspendClock();
        this.event('hide', this.simulation?.snapshot.bodyCount ?? 0);
        this.controls?.interrupt();
        this.syncSuspension();
        this.audio?.setSuspended(true);
    }

    private show(): void {
        if (this.suspended) this.sharing?.register();
        this.controls?.interrupt();
        this.suspended = false;
        this.returning = true;
        this.maps?.suspend(false);
        this.diagnostics.suspendClock();
        this.event('show', this.simulation?.snapshot.bodyCount ?? 0);
        this.syncSuspension();
        this.audio?.setSuspended(this.rewardBusy);
        if (this.openDialog === 'friends') this.friends?.resume();
        this.refresh();
    }

    private resume(round: SavedRound | null, preferences: NaiwaPreferences): void {
        this.applyPreferences(preferences);
        this.controls?.interrupt();
        if (!round || !this.simulation) {
            this.openRound();
            return;
        }
        this.simulation.restoreRound(round.physics);
        // A pre-ledger round retains the original hammer and swap entitlement without a new shake grant.
        const ledger = round.props ?? new RoundProps().snapshot;
        this.roundProps = new RoundProps(ledger, PROP_LIMITS);
        this.round = round.p2 ?? { ...freshP2Round(this.roundIdentity(), this.saves?.p2Progress.bellyBest ?? 0, true),
            phase: round.physics.ended ? 'final' : 'playing' };
        if (!isNaiwaOfficialRankRuntime() && !this.round.practice) this.round = { ...this.round, practice: true };
        this.stats = { mergeCount: round.physics.mergeCount, maxCombo: round.maxCombo, highestRank: round.highestRank };
        this.bestCelebrated = round.bestCelebrated;
        this.played = round.physics.drops > 0 || round.physics.bodies.length > 0
            || (round.props?.hammer.used ?? 0) > 0 || (round.props?.swap.used ?? 0) > 0;
        const milestones = round.physics.milestones;
        this.roundStartBest = milestones?.startBest ?? null;
        this.roundDiscoveries = [...(milestones?.newDiscoveries ?? [])];
        this.roundReviewId = milestones?.reviewId ?? (round.physics.ended ? undefined : this.createReviewId());
        if (this.round.phase === 'revive-offered') {
            if (ADS_ENABLED) {
                this.rewardOffer = 'revive';
                if (this.round.reviveCredit) this.applyConfirmedReward(round);
            } else this.finishNaturalRound();
        } else if (round.physics.ended) this.freezeSettlement(milestones?.settlementBest);
        this.syncSuspension();
    }

    private togglePreference(control: keyof NaiwaPreferences): void {
        this.applyPreferences({ ...this.preferences, [control]: !this.preferences[control] });
        if (control === 'vibration') this.updateHapticsStatus();
        this.saveCheckpoint();
    }

    private applyPreferences(preferences: NaiwaPreferences): void {
        this.preferences = preferences;
        if (this.audio) {
            this.audio.musicEnabled = preferences.music;
            this.audio.effectsEnabled = preferences.effects;
        }
        this.display?.setPreferences(preferences);
    }

    private saveCheckpoint(): void {
        if (this.rewardBusy) return;
        const start = REVIEW_DIAGNOSTICS ? Date.now() : 0;
        const physics = this.simulation?.captureRound();
        if (!physics || !this.saves) return;
        if (this.simulation?.injectedRound && !this.round.practice) this.round = { ...this.round, practice: true };
        this.saves.checkpoint({
            physics: { ...physics, milestones: {
                startBest: this.roundStartBest,
                newDiscoveries: this.saves.openingHistoryKnown ? [...this.roundDiscoveries].sort((a, b) => a - b) : [],
                ...(this.settlement ? { settlementBest: this.settlement.best } : {}),
                ...(this.roundReviewId ? { reviewId: this.roundReviewId } : {}),
            } },
            highestRank: this.stats.highestRank, maxCombo: this.stats.maxCombo, bestCelebrated: this.bestCelebrated,
            props: this.roundProps.snapshot,
            p2: this.round,
        }, this.preferences);
        if (REVIEW_DIAGNOSTICS) this.diagnostics.save(Date.now() - start);
        this.savePending = false;
        this.autosaveElapsed = 0;
    }

    private hapticResult(result: HapticResult): void {
        if (REVIEW_DIAGNOSTICS && (result.status === 'pending' || result.durationMs !== undefined)) {
            this.event(result.status === 'pending' ? 'haptic-request' : 'haptic-complete',
                this.simulation?.snapshot.bodyCount ?? 0,
                `${result.source}/${result.status}/${result.strength}${result.durationMs === undefined ? '' : ` ${result.durationMs}ms`}${result.detail ? ` ${result.detail}` : ''}`);
        }
        this.updateHapticsStatus(result);
        this.updatePlatformDiagnostics();
    }

    private updateHapticsStatus(result?: HapticResult): void {
        const display = this.display;
        if (!display) return;
        display.setHapticsBusy(this.haptics.busy);
        if (!this.preferences.vibration) display.setHapticsStatus('震动开关已关闭');
        else if (!this.haptics.supported) display.setHapticsStatus('当前环境不支持短震');
        else if (this.haptics.busy) display.setHapticsStatus('等待微信回执…');
        else if (result?.status === 'success' && result.source !== 'merge') {
            display.setHapticsStatus('接口已回执，请确认触感');
        } else if (result?.nextStrength === 'light') display.setHapticsStatus('短震失败，下一次试轻档');
        else if (result?.nextStrength) display.setHapticsStatus('短震失败，可再试一次');
        else if (this.haptics.pausedAutomatic) display.setHapticsStatus('短震暂不可用，可手动复测');
        else if (result?.status === 'throttled') display.setHapticsStatus('请稍候再测试');
        else display.setHapticsStatus('点击测试短震');
    }

    private event(event: Parameters<NaiwaDiagnostics['event']>[0], bodies: number, detail?: string): void {
        if (REVIEW_DIAGNOSTICS) this.diagnostics.event(event, bodies, detail);
    }

    private updatePlatformDiagnostics(): void {
        const display = this.display;
        if (!display?.diagnosticsVisible) return;
        display.setHapticsDiagnostics(`${REVIEW_BUILD} · ${this.haptics.describe()}`);
        const hapticsDetail = this.haptics.describeDetails();
        display.setHapticsDetail([hapticsDetail, this.sharing?.describeDetails(), this.diagnostics.propDetails()].filter(Boolean).join('\n\n'));
        if (this.playtest) display.setPlaytestSummary(this.playtest.describe());
        if (this.sharing) {
            display.setShareDiagnostics(this.sharing.describe());
        }
    }

    private seed(): number {
        return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
    }
}
