type ShortVibrationStrength = 'medium' | 'light' | 'default';

interface ShortVibrationOptions {
    type?: Exclude<ShortVibrationStrength, 'default'>;
    success: () => void;
    fail: (result: unknown) => void;
}

interface WechatHapticsApi {
    canIUse?: (key: string) => boolean;
    getDeviceInfo?: () => { platform?: string; system?: string };
    getAppBaseInfo?: () => { version?: string; SDKVersion?: string };
    vibrateShort?: (options: ShortVibrationOptions) => void;
}

type HapticSource = 'merge' | 'test' | 'direct';
type HapticStatus = 'off' | 'unsupported' | 'throttled' | 'pending' | 'success' | 'failed' | 'timeout';

export interface HapticResult {
    readonly source: HapticSource;
    readonly status: HapticStatus;
    readonly strength?: ShortVibrationStrength;
    readonly nextStrength?: ShortVibrationStrength;
    readonly deviceOperationFailed?: true;
    readonly detail?: string;
    readonly durationMs?: number;
}

interface PendingVibration {
    readonly source: HapticSource;
    readonly strength: ShortVibrationStrength;
    readonly startedAt: number;
    remaining: number;
}

function getWechatApi(): WechatHapticsApi | undefined {
    const api = (globalThis as { wx?: unknown }).wx;
    return typeof api === 'object' && api !== null ? api as WechatHapticsApi : undefined;
}

function message(error: unknown): string {
    const fields = typeof error === 'object' && error !== null
        ? error as { errMsg?: unknown; errCode?: unknown; code?: unknown; message?: unknown } : {};
    const detail = fields.errMsg ?? fields.message ?? error;
    const parts = typeof detail === 'string' ? [detail] : [];
    if (typeof fields.errCode === 'number' || typeof fields.errCode === 'string') parts.push(`errCode=${fields.errCode}`);
    if (typeof fields.code === 'number' || typeof fields.code === 'string') parts.push(`code=${fields.code}`);
    return parts.join(' · ').replace(/[\u0000-\u001f\u007f]/g, ' ');
}

function versionField(value: unknown, max: number): string {
    return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) || '—' : '—';
}

const STRENGTH_NAMES: Record<ShortVibrationStrength, string> = { light: '轻档', medium: '中档', default: '默认' };

export class MergeHaptics {
    private cooldown = 0;
    private pending: PendingVibration | null = null;
    private preferredStrength: ShortVibrationStrength | null = null;
    private device: { platform: string; system: string } | null = null;
    private clientVersions: string | null = null;
    private readonly receipts = new Map<ShortVibrationStrength, string>();
    private readonly samples = new Map<HapticSource, HapticResult>();
    private lastWrappedStrength: ShortVibrationStrength | null = null;
    private consecutiveFailures = 0;
    private automaticPaused = false;
    private disposed = false;

    constructor(private readonly report: (result: HapticResult) => void, private readonly diagnosticsEnabled = false,
        private readonly now = Date.now) {}

    get busy(): boolean { return this.pending !== null; }
    get supported(): boolean { return typeof getWechatApi()?.vibrateShort === 'function'; }
    get pausedAutomatic(): boolean { return this.automaticPaused; }

    tick(dt: number): void {
        this.cooldown = Math.max(0, this.cooldown - dt);
        if (!this.pending) return;
        this.pending.remaining -= dt;
        if (this.pending.remaining <= 0 || this.now() - this.pending.startedAt >= 2000) this.complete(this.pending, 'timeout');
    }

    merge(enabled: boolean): void { this.request('merge', enabled); }

    test(enabled: boolean): void { this.request('test', enabled); }
    testDirect(enabled: boolean): void { this.request('direct', enabled); }

    describeDetails(): string {
        const wrapped = this.samples.get('test') ?? this.samples.get('merge');
        const direct = this.samples.get('direct');
        const lines: string[] = [];
        for (const [label, result] of [['封装', wrapped], ['直调', direct]] as const) {
            if (!result) { lines.push(`${label} · 尚未调用`); continue; }
            const parameter = result.strength === 'default' ? '未传 type' : `type=${result.strength}`;
            const status = result.status === 'pending' ? '待回执' : `${result.status} · ${result.durationMs} ms`;
            lines.push(`${label} wx.vibrateShort(${parameter}) · ${status}${result.detail ? `\n${result.detail}` : ''}`);
        }
        if (wrapped?.status === 'failed' && direct?.status === 'failed' && wrapped.strength === direct.strength) {
            lines.push('同参数直调也失败');
        }
        if (wrapped?.deviceOperationFailed || direct?.deviceOperationFailed) lines.push('鸿蒙 14600101 · 操作设备失败');
        return lines.join('\n');
    }

    describe(): string {
        const api = getWechatApi();
        const device = this.readDevice(api);
        if (this.clientVersions === null) {
            let app: ReturnType<NonNullable<WechatHapticsApi['getAppBaseInfo']>> | undefined;
            try { app = api?.getAppBaseInfo?.(); } catch { /* Optional diagnostics. */ }
            this.clientVersions = `微信 ${versionField(app?.version, 16)} · 基础库 ${versionField(app?.SDKVersion, 16)}`;
        }
        const receipts = Array.from(this.receipts, ([strength, result]) => `${STRENGTH_NAMES[strength]} ${result}`);
        return `${device.platform} · ${device.system}\n${this.clientVersions}\n${receipts.join(' · ') || '短震尚未测试'}`;
    }

    dispose(): void {
        this.disposed = true;
        this.pending = null;
    }

    private readDevice(api: WechatHapticsApi | undefined): { platform: string; system: string } {
        if (this.device) return this.device;
        let device: ReturnType<NonNullable<WechatHapticsApi['getDeviceInfo']>> | undefined;
        try { device = api?.getDeviceInfo?.(); } catch { /* Optional platform probe. */ }
        this.device = { platform: versionField(device?.platform, 16), system: versionField(device?.system, 28) };
        return this.device;
    }

    private request(source: HapticSource, enabled: boolean): void {
        if (this.disposed) return;
        if (!enabled) {
            if (source !== 'merge') this.report({ source, status: 'off' });
            return;
        }
        if (source === 'merge' && this.automaticPaused) return;
        const api = getWechatApi();
        if (typeof api?.vibrateShort !== 'function') {
            this.report({ source, status: 'unsupported' });
            return;
        }
        if (this.pending) return;
        if (this.cooldown > 0) {
            if (source !== 'merge') this.report({ source, status: 'throttled' });
            return;
        }

        const harmony = this.readDevice(api).platform === 'ohos';
        if (source !== 'direct' && !this.preferredStrength) {
            // WeChat's HarmonyOS API documents type as required. Keep the explicit strength on this client.
            this.preferredStrength = harmony ? 'light' : 'medium';
            if (!harmony) {
                try {
                    if (api.canIUse?.('vibrateShort.object.type') === false) this.preferredStrength = 'default';
                } catch { /* Optional capability probe. */ }
            }
        }
        // Compare the last real wrapped request with the same arguments, without its fallback policy.
        const strength = (source === 'direct' ? this.lastWrappedStrength : this.preferredStrength)
            ?? (harmony ? 'light' : 'medium');
        if (source !== 'direct') this.lastWrappedStrength = strength;
        this.cooldown = .24;
        const call: PendingVibration = { source, strength, startedAt: this.now(), remaining: 2 };
        this.pending = call;
        const pending: HapticResult = { source, status: 'pending', strength: call.strength };
        if (this.diagnosticsEnabled) this.samples.set(source, pending);
        this.report(pending);
        const options: ShortVibrationOptions = {
            success: () => this.complete(call, 'success'),
            fail: error => this.complete(call, 'failed', message(error)),
        };
        if (strength !== 'default') options.type = strength;
        try {
            api.vibrateShort(options);
        } catch (error) {
            this.complete(call, 'failed', message(error));
        }
    }

    private complete(call: PendingVibration, status: 'success' | 'failed' | 'timeout', detail?: string): void {
        if (this.disposed || this.pending !== call) return;
        this.pending = null;
        let nextStrength: ShortVibrationStrength | undefined;
        const harmony = this.device?.platform === 'ohos';
        const internalError = status === 'failed' && /\binternal error\b/i.test(detail ?? '');
        const deviceOperationFailed = harmony && status === 'failed'
            && /(?:^| · )(?:errCode|code)=14600101(?= · |$)/.test(detail ?? '');
        if (status === 'success' && call.source !== 'direct') {
            this.automaticPaused = false;
            this.consecutiveFailures = 0;
        }
        if (status !== 'success') {
            this.consecutiveFailures++;
            if (call.source !== 'merge' || harmony || this.consecutiveFailures >= 2) this.automaticPaused = true;
        }
        if (status === 'failed' && call.source !== 'direct') {
            const styleRejected = /style is not support/i.test(detail ?? '');
            if (harmony && (internalError || deviceOperationFailed)) {
                nextStrength = call.strength === 'light' ? 'medium' : 'light';
                this.preferredStrength = nextStrength;
            } else if (!harmony && call.strength === 'medium' && (internalError || styleRejected)) {
                this.preferredStrength = 'default';
                nextStrength = 'default';
            } else if (internalError && call.strength === 'default') {
                this.automaticPaused = true;
            }
        }
        if (this.diagnosticsEnabled && call.source !== 'direct') {
            this.receipts.set(call.strength, internalError ? 'internal error' : status === 'success' ? '成功' : status === 'timeout' ? '超时' : '失败');
        }
        // A fallback applies only to a subsequent action. There is one native call per action.
        const result: HapticResult = { source: call.source, status, strength: call.strength,
            detail: this.diagnosticsEnabled ? detail : undefined, nextStrength,
            ...(deviceOperationFailed ? { deviceOperationFailed: true } : {}),
            durationMs: Math.max(0, this.now() - call.startedAt) };
        if (this.diagnosticsEnabled) this.samples.set(call.source, result);
        this.report(result);
    }
}
