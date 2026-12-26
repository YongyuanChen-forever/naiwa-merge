interface FrameTiming {
    readonly lastSubsteps: number;
    readonly simulatedSteps: number;
    readonly discardedMs: number;
    readonly lastDiscardedMs?: number;
}

export type DiagnosticPhase = 'startup' | 'foreground' | 'settings' | 'gameplay';
type DeviceEvent = 'startup' | 'launch' | 'drop' | 'merge' | 'warning' | 'safe' | 'end' | 'panel-open' | 'panel-close'
    | 'hide' | 'show' | 'restart' | 'haptic' | 'haptic-request' | 'haptic-complete'
    | 'share-button' | 'share-request' | 'share-menu' | 'prop-use' | 'prop-cancel' | 'prop-failed';
type Milestone = DeviceEvent | 'settings-open' | 'settings-close';

interface EventRecord {
    readonly atMs: number;
    readonly event: DeviceEvent;
    readonly bodies: number;
    readonly detail?: string;
}

interface FrameRecord {
    readonly frame: number;
    readonly atMs: number;
    readonly phase: DiagnosticPhase;
    readonly activity: DiagnosticPhase;
    readonly engineDtMs: number | null;
    readonly wallGapMs: number | null;
    readonly nearby: EventRecord[];
    substeps: number | null;
    discardedMs: number | null;
    bodies: number | null;
    physicsMs: number | null;
    viewMs: number | null;
}

const LONG_FRAME_MS = 50;
const HISTORY_LIMIT = 32;
const LONG_FRAME_LIMIT = 12;
const NEARBY_EVENT_LIMIT = 12;
const NEARBY_EVENT_MS = 250;
const FOREGROUND_MS = 500;
const PHASE_LABEL: Record<DiagnosticPhase, string> = { startup: '启动', foreground: '回前台', settings: '设置', gameplay: '对局' };

export class NaiwaDiagnostics {
    private readonly clock: () => number;
    private readonly startedAt: number;
    private elapsedMs = 0;
    private previousFrame: number | null = null;
    private skipNextEngineDelta = false;
    private foregroundAt: number | null = null;
    private launchPending = false;
    private settingsTransitionPending = false;
    private lifecycleDiscardedDt: { atMs: number; engineDtMs: number } | null = null;
    private frames = 0;
    private longFrames = 0;
    private samples = 0;
    private maxPhysicsMs = 0;
    private maxViewMs = 0;
    private checkpointCalls = 0;
    private maxSaveMs = 0;
    private currentFrame: FrameRecord | null = null;
    private engineDtPeak: FrameRecord | null = null;
    private wallGapPeak: FrameRecord | null = null;
    private readonly longFrameSamples: FrameRecord[] = [];
    private readonly recent: EventRecord[] = [];
    private readonly milestones: Partial<Record<Milestone, EventRecord>> = {};

    constructor(clock: () => number = Date.now) {
        this.clock = clock;
        this.startedAt = clock();
    }

    frame(dt: number, activity: DiagnosticPhase = 'gameplay'): boolean {
        const atMs = this.elapsed();
        const wallGapMs = this.previousFrame === null ? null : atMs - this.previousFrame;
        const reported = Number.isFinite(dt) && dt >= 0 ? dt * 1000 : null;
        const engineDtMs = this.skipNextEngineDelta ? null : reported;
        if (this.skipNextEngineDelta && reported !== null) this.lifecycleDiscardedDt = { atMs, engineDtMs: reported };

        // Keep launch and panel transitions attributable when they complete between two update calls.
        const frameActivity = this.launchPending ? 'startup' : this.settingsTransitionPending ? 'settings' : activity;
        const foreground = this.foregroundAt !== null && (this.skipNextEngineDelta || atMs - this.foregroundAt <= FOREGROUND_MS);
        const phase = foreground && frameActivity !== 'startup' ? 'foreground' : frameActivity;
        this.previousFrame = atMs;
        this.skipNextEngineDelta = false;
        this.launchPending = false;
        this.settingsTransitionPending = false;
        this.frames++;
        this.currentFrame = null;

        const observed = Math.max(wallGapMs ?? 0, engineDtMs ?? 0);
        const isLong = observed >= LONG_FRAME_MS;
        const isEnginePeak = (engineDtMs ?? 0) > (this.engineDtPeak?.engineDtMs ?? 0);
        const isWallPeak = (wallGapMs ?? 0) > (this.wallGapPeak?.wallGapMs ?? 0);
        if (!isLong && !isEnginePeak && !isWallPeak) return this.frames % 20 === 0;

        const windowStart = atMs - Math.max(observed, NEARBY_EVENT_MS);
        const frame: FrameRecord = { frame: this.frames, atMs, phase, activity, engineDtMs, wallGapMs,
            nearby: this.recent.filter(event => event.atMs >= windowStart).slice(-NEARBY_EVENT_LIMIT),
            substeps: null, discardedMs: null, bodies: null, physicsMs: null, viewMs: null };
        this.currentFrame = frame;
        if (isEnginePeak) this.engineDtPeak = frame;
        if (isWallPeak) this.wallGapPeak = frame;
        if (isLong) {
            this.longFrames++;
            if (this.longFrameSamples.length === LONG_FRAME_LIMIT) this.longFrameSamples.shift();
            this.longFrameSamples.push(frame);
        }
        return true;
    }

    suspendClock(): void {
        this.previousFrame = null;
        this.skipNextEngineDelta = true;
        this.foregroundAt = null;
    }

    phases(physicsMs: number, viewMs: number, timing?: FrameTiming, bodies?: number): void {
        this.samples++;
        this.maxPhysicsMs = Math.max(this.maxPhysicsMs, physicsMs);
        this.maxViewMs = Math.max(this.maxViewMs, viewMs);
        if (!this.currentFrame) return;
        this.currentFrame.physicsMs = physicsMs;
        this.currentFrame.viewMs = viewMs;
        this.currentFrame.substeps = timing?.lastSubsteps ?? null;
        this.currentFrame.discardedMs = timing?.lastDiscardedMs ?? null;
        this.currentFrame.bodies = bodies ?? null;
    }

    save(ms: number): void {
        this.checkpointCalls++;
        this.maxSaveMs = Math.max(this.maxSaveMs, ms);
    }

    event(event: DeviceEvent, bodies: number, detail?: string): void {
        const atMs = this.elapsed();
        if (event === 'startup') this.previousFrame ??= atMs;
        if (event === 'launch') this.launchPending = true;
        if (event === 'hide') this.suspendClock();
        if (event === 'show') {
            this.previousFrame = atMs;
            this.foregroundAt = atMs;
            this.skipNextEngineDelta = true;
        }
        const record: EventRecord = { atMs, event, bodies, detail };
        if (this.recent.length === HISTORY_LIMIT) this.recent.shift();
        this.recent.push(record);
        this.milestones[event] = record;
        if ((event === 'panel-open' || event === 'panel-close') && detail === 'settings') {
            this.settingsTransitionPending = true;
            this.milestones[event === 'panel-open' ? 'settings-open' : 'settings-close'] = record;
        }
        for (const frame of new Set([this.engineDtPeak, this.wallGapPeak, ...this.longFrameSamples])) {
            if (!frame || atMs - frame.atMs > NEARBY_EVENT_MS) continue;
            if (frame.nearby.length === NEARBY_EVENT_LIMIT) frame.nearby.shift();
            frame.nearby.push(record);
        }
    }

    snapshot() {
        const peak = this.peak();
        const copyFrame = (frame: FrameRecord | null) => frame && { ...frame, nearby: frame.nearby.slice() };
        return {
            frames: this.frames, longFrames: this.longFrames, maxFrameMs: peak.ms, samples: this.samples,
            maxPhysicsMs: this.maxPhysicsMs, maxViewMs: this.maxViewMs, checkpointCalls: this.checkpointCalls,
            maxSaveMs: this.maxSaveMs, recent: this.recent.slice(),
            peaks: { engineDt: copyFrame(this.engineDtPeak), wallGap: copyFrame(this.wallGapPeak),
                overall: { source: peak.source, frame: copyFrame(peak.frame) } },
            longFrameSamples: this.longFrameSamples.map(copyFrame),
            milestones: { ...this.milestones }, lifecycleDiscardedDt: this.lifecycleDiscardedDt,
        };
    }

    summary(timing: FrameTiming, bodies: number): string {
        const peak = this.peak();
        const source = peak.source === 'both' ? '引擎/间隔' : peak.source === 'engine-dt' ? '引擎' : '间隔';
        const context = peak.frame ? `${PHASE_LABEL[peak.frame.phase]} · ${source}` : '采样中';
        const substeps = peak.frame ? peak.frame.substeps : timing.lastSubsteps;
        const discarded = peak.frame ? peak.frame.discardedMs : timing.lastDiscardedMs ?? 0;
        const recordedBodies = peak.frame ? peak.frame.bodies : bodies;
        return `帧峰值 ${Math.round(peak.ms)}ms · ${context} · 长帧 ${this.longFrames}\n`
            + `子步 ${substeps ?? '—'} · 略过 ${discarded === null ? '—' : `${Math.round(discarded)}ms`} · 角色 ${recordedBodies ?? '—'}`;
    }

    propDetails(): string {
        const events = this.recent.filter(entry => entry.event.startsWith('prop-')).slice(-6);
        return events.length ? ['道具记录', ...events.map(entry => {
            const label = entry.event === 'prop-use' ? '成功' : entry.event === 'prop-cancel' ? '取消' : '未执行';
            return `${label} · ${entry.detail ?? ''}`;
        })].join('\n') : '';
    }

    private elapsed(): number {
        this.elapsedMs = Math.max(this.elapsedMs, this.clock() - this.startedAt);
        return this.elapsedMs;
    }

    private peak(): { ms: number; source: 'engine-dt' | 'wall-gap' | 'both' | null; frame: FrameRecord | null } {
        const engine = this.engineDtPeak?.engineDtMs ?? 0;
        const wall = this.wallGapPeak?.wallGapMs ?? 0;
        if (!this.engineDtPeak && !this.wallGapPeak) return { ms: 0, source: null, frame: null };
        if (engine === wall && this.engineDtPeak === this.wallGapPeak) return { ms: engine, source: 'both', frame: this.engineDtPeak };
        if (engine >= wall) return { ms: engine, source: 'engine-dt', frame: this.engineDtPeak };
        return { ms: wall, source: 'wall-gap', frame: this.wallGapPeak };
    }
}
