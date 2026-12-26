export const NAIWA_RANK_RULES = 'naiwa-p2-normal-1';
export const NAIWA_RANK_CLOUD_KEY = 'naiwa:p2:normal:best:v1';

export interface NaiwaRankRecord {
    readonly rules: typeof NAIWA_RANK_RULES;
    readonly recordId: string;
    readonly score: string;
    readonly bellyLaughs: number;
    readonly hammerUsed: number;
    readonly swapUsed: number;
    readonly shakeUsed: number;
    readonly revives: number;
}

export type FriendsRankStatus = 'closed' | 'preview' | 'loading' | 'live' | 'authorization-needed' | 'denied'
    | 'unsupported' | 'settings-failed' | 'authorize-failed' | 'open-setting-failed' | 'open-data-failed'
    | 'privacy-required' | 'privacy-failed';
export type RankSubmitResult = 'uploaded' | 'unauthorized' | 'unsupported' | 'failed';

type RankPhase = 'get-setting' | 'authorize' | 'open-setting' | 'get-privacy-setting' | 'require-privacy-authorize'
    | 'open-data' | 'submit';
type GesturePhase = 'authorize' | 'open-setting' | 'require-privacy-authorize';
type RankErrorReason = 'scope-denied' | 'privacy-denied' | 'privacy-not-declared' | 'privacy-not-configured'
    | 'api-unavailable' | 'timeout' | 'exception' | 'malformed' | 'sdk-error';
export interface FriendsRankDiagnostic {
    readonly phase: RankPhase;
    readonly outcome: 'start' | 'success' | 'failure';
    readonly reason?: RankErrorReason;
    readonly errCode?: number;
    readonly errMsg?: string;
}

const SCOPE = 'scope.WxFriendInteraction';
const CHANNEL = 'naiwa-friends-rank-v1';
const REQUEST_TIMEOUT_MS = 8000;
const GESTURE_TIMEOUT_MS = 15000;

interface SettingsResult { readonly authSetting?: Readonly<Record<string, boolean>>; }
interface Reply<T> { success: (value: T) => void; fail: (error: unknown) => void; }
interface RankCommand { readonly type: typeof CHANNEL; readonly action: 'open' | 'close' | 'refresh'; readonly diagnostics?: true; }
interface OpenDataContext { postMessage(options: RankCommand): void; }

interface WechatRankApi {
    getDeviceInfo?: () => { platform?: string };
    getAccountInfoSync?: () => { miniProgram?: { envVersion?: string } };
    getOpenDataContext?: () => OpenDataContext;
    getSetting?: (options: Reply<SettingsResult>) => void;
    authorize?: (options: Reply<unknown> & { scope: typeof SCOPE }) => void;
    openSetting?: (options: Reply<SettingsResult>) => void;
    getPrivacySetting?: (options: Reply<{ readonly needAuthorization: boolean }>) => void;
    requirePrivacyAuthorize?: (options: Reply<unknown>) => void;
    setUserCloudStorage?: (options: Reply<unknown> & { KVDataList: { key: string; value: string }[] }) => void;
}

function readWechat(): WechatRankApi | undefined {
    const api = (globalThis as { wx?: unknown }).wx;
    return typeof api === 'object' && api !== null ? api as WechatRankApi : undefined;
}

function platformMode(api: WechatRankApi | undefined): 'official' | 'preview' | 'unknown' {
    if (!api) return 'preview';
    try {
        const platform = api.getDeviceInfo?.().platform;
        if (platform === 'devtools') return 'preview';
        const environment = api.getAccountInfoSync?.().miniProgram?.envVersion;
        if (environment === 'develop') return 'preview';
        if (platform && (environment === 'trial' || environment === 'release')) return 'official';
    } catch { /* Environment evidence is unavailable. */ }
    return 'unknown';
}

export function isNaiwaOfficialRankRuntime(): boolean { return platformMode(readWechat()) === 'official'; }

function sdkError(error: unknown): Readonly<{ reason: RankErrorReason; errCode?: number; errMsg?: string }> {
    const details = typeof error === 'object' && error !== null
        ? error as { errMsg?: unknown; errCode?: unknown; errno?: unknown } : null;
    const raw = details ? details.errMsg : error;
    const message = typeof raw === 'string' ? raw.slice(0, 192).trim() : '';
    const body = message.replace(/^(?:wx\.)?(?:authorize|openSetting|getSetting|getPrivacySetting|requirePrivacyAuthorize|setUserCloudStorage):fail\s*/i, '');
    const code = details?.errno ?? details?.errCode;
    const errCode = typeof code === 'number' && Number.isSafeInteger(code) && Math.abs(code) <= 9999999 ? code : undefined;
    const knownMessage = /^(?:auth deny|auth denied|scope\.WxFriendInteraction permission denied|privacy permission is not authorized(?: in gap)?|api scope is not declared in the privacy agreement|please go to mp to announce your privacy usage|please implement the privacy pop-up feature|network error|network unavailable)$/i.test(body);
    let reason: RankErrorReason = 'sdk-error';
    if (errCode === 104 || /^privacy permission is not authorized(?: in gap)?$/i.test(body)) reason = 'privacy-denied';
    else if (errCode === 112 || /^api scope is not declared in the privacy agreement$/i.test(body)) reason = 'privacy-not-declared';
    else if (errCode === 1025 || errCode === 1026
        || /^(?:please go to mp to announce your privacy usage|please implement the privacy pop-up feature)$/i.test(body)) reason = 'privacy-not-configured';
    else if (/^(?:auth deny|auth denied|scope\.WxFriendInteraction permission denied)$/i.test(body)) reason = 'scope-denied';
    // Only known SDK phrases leave this adapter. Raw errors can carry user or account identifiers.
    const errMsg = knownMessage ? message : message ? '[redacted]' : undefined;
    return { reason, ...(errCode === undefined ? {} : { errCode }), ...(errMsg === undefined ? {} : { errMsg }) };
}

const GESTURE_FAILURE = {
    authorize: 'authorize-failed', 'open-setting': 'open-setting-failed', 'require-privacy-authorize': 'privacy-failed',
} as const;

function isGesture(phase: RankPhase | null): phase is GesturePhase {
    return phase === 'authorize' || phase === 'open-setting' || phase === 'require-privacy-authorize';
}

/** Validate the rank record before its only cross-domain representation, a cloud KV value. */
function toCloudValue(record: NaiwaRankRecord): string | null {
    const { rules, recordId, score, bellyLaughs, hammerUsed, swapUsed, shakeUsed, revives } = record;
    if (rules !== NAIWA_RANK_RULES || typeof recordId !== 'string' || typeof score !== 'string'
        || !/^[a-z0-9_-]{1,80}$/i.test(recordId) || !/^(0|[1-9][0-9]{0,255})$/.test(score)
        || [bellyLaughs, hammerUsed, swapUsed, shakeUsed, revives].some(value => !Number.isSafeInteger(value) || value < 0)) return null;
    return JSON.stringify({ rules, recordId, score, bellyLaughs, hammerUsed, swapUsed, shakeUsed, revives });
}

/** The main domain only requests display and sends the opted-in player's own rank record to WeChat. */
export class NaiwaFriendsRank {
    private statusValue: FriendsRankStatus = 'closed';
    private opened = false;
    private foreground = true;
    private context: OpenDataContext | null = null;
    private generation = 0;
    private writeOutstanding = false;
    private phase: RankPhase | null = null;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private expiry: (() => void) | null = null;
    private readonly onStatus: (status: FriendsRankStatus) => void;
    private readonly api: () => WechatRankApi | undefined;
    private readonly onDiagnostic?: (event: FriendsRankDiagnostic) => void;

    constructor(onStatus: (status: FriendsRankStatus) => void = () => {}, api = readWechat,
        onDiagnostic?: (event: FriendsRankDiagnostic) => void) {
        this.onStatus = onStatus;
        this.api = api;
        this.onDiagnostic = onDiagnostic;
    }

    get status(): FriendsRankStatus { return this.statusValue; }

    open(): FriendsRankStatus {
        if (this.opened && (this.phase || !this.foreground || this.statusValue === 'live')) return this.statusValue;
        this.opened = true;
        return this.readSettings();
    }

    /** Each native prompt has a separate player action and never opens during a passive settings lookup. */
    authorize(): FriendsRankStatus {
        if (this.statusValue !== 'authorization-needed') return this.statusValue;
        return this.gesture('authorize', (api, reply) => api.authorize?.({ ...reply, scope: SCOPE }), 'authorize');
    }

    openSettings(): FriendsRankStatus {
        if (this.statusValue !== 'denied' && this.statusValue !== 'open-setting-failed') return this.statusValue;
        return this.gesture('open-setting', (api, reply) => api.openSetting?.(reply), 'openSetting');
    }

    authorizePrivacy(): FriendsRankStatus {
        if (this.statusValue !== 'privacy-required') return this.statusValue;
        return this.gesture('require-privacy-authorize', (api, reply) => api.requirePrivacyAuthorize?.(reply), 'requirePrivacyAuthorize');
    }

    suspend(): void {
        if (!this.opened || !this.foreground) return;
        this.foreground = false;
        this.disconnect();
        if (isGesture(this.phase)) this.cancelTimer();
        else this.invalidate();
    }

    resume(): FriendsRankStatus {
        if (!this.opened) return this.statusValue;
        this.foreground = true;
        // Native settings and prompts can hide the game before their callback. Coalesce with that callback.
        if (isGesture(this.phase)) { this.armTimer(GESTURE_TIMEOUT_MS); return this.statusValue; }
        if (this.phase) return this.statusValue;
        this.disconnect();
        return this.readSettings();
    }

    refresh(): void {
        if (this.opened && this.foreground && this.statusValue === 'live') this.dispatch('refresh');
    }

    close(): void {
        if (!this.opened) return;
        this.opened = false;
        this.foreground = true;
        this.invalidate();
        this.disconnect();
        this.setStatus('closed');
    }

    submit(record: NaiwaRankRecord): Promise<RankSubmitResult> {
        const api = this.api();
        const value = toCloudValue(record);
        if (!value) return Promise.resolve('failed');
        if (!api || platformMode(api) !== 'official' || typeof api.setUserCloudStorage !== 'function') return Promise.resolve('unsupported');
        if (this.writeOutstanding) return Promise.resolve('failed');
        this.writeOutstanding = true;
        const write = api.setUserCloudStorage;
        return new Promise(resolve => {
            // A local timeout does not cancel WeChat's write. Keep it serialized until a native callback arrives.
            const timer = setTimeout(() => {
                this.report({ phase: 'submit', outcome: 'failure', reason: 'timeout' });
                resolve('failed');
            }, 10000);
            let settled = false;
            const finish = (uploaded: boolean, error?: unknown) => {
                if (settled) return;
                settled = true;
                this.writeOutstanding = false;
                clearTimeout(timer);
                const detail = uploaded ? null : sdkError(error);
                this.report({ phase: 'submit', outcome: uploaded ? 'success' : 'failure', ...detail });
                resolve(uploaded ? 'uploaded' : detail?.reason === 'scope-denied' ? 'unauthorized' : 'failed');
            };
            this.report({ phase: 'submit', outcome: 'start' });
            try {
                write.call(api, { KVDataList: [{ key: NAIWA_RANK_CLOUD_KEY, value }],
                    success: () => finish(true), fail: error => finish(false, error) });
            } catch (error) { finish(false, error); }
        });
    }

    private readSettings(fallback?: 'authorize-failed' | 'open-setting-failed'): FriendsRankStatus {
        if (!this.foreground) return this.statusValue;
        const api = this.api();
        const mode = platformMode(api);
        if (mode === 'preview') return this.setStatus('preview');
        if (!api || mode !== 'official' || typeof api.getSetting !== 'function') {
            this.report({ phase: 'get-setting', outcome: 'failure', reason: 'api-unavailable' });
            return this.setStatus('unsupported');
        }
        const failed = () => this.setStatus('settings-failed');
        this.read<SettingsResult>('get-setting', reply => api.getSetting?.(reply), settings => {
            const values = settings?.authSetting;
            if (!values || typeof values !== 'object' || Array.isArray(values)) return null;
            const granted = Object.prototype.hasOwnProperty.call(values, SCOPE) ? values[SCOPE] : undefined;
            if (granted === true) return () => this.readPrivacy(api);
            if (granted === false) return () => this.setStatus(fallback === 'open-setting-failed' ? fallback : 'denied');
            return granted === undefined
                ? () => this.setStatus(fallback === 'authorize-failed' ? fallback : 'authorization-needed') : null;
        }, failed);
        return this.statusValue;
    }

    private readPrivacy(api: WechatRankApi): void {
        // Older clients lack this optional preflight. Their standard privacy APIs remain guarded by WeChat.
        if (typeof api.getPrivacySetting !== 'function') { this.openContext(api); return; }
        this.read<{ readonly needAuthorization: boolean }>('get-privacy-setting', reply => api.getPrivacySetting?.(reply), result => {
            if (result?.needAuthorization === false) return () => this.openContext(api);
            if (result?.needAuthorization !== true) return null;
            return () => {
                if (typeof api.requirePrivacyAuthorize === 'function') this.setStatus('privacy-required');
                else {
                    this.report({ phase: 'require-privacy-authorize', outcome: 'failure', reason: 'api-unavailable' });
                    this.setStatus('privacy-failed');
                }
            };
        }, () => this.setStatus('privacy-failed'));
    }

    private openContext(api: WechatRankApi): void {
        if (!this.opened || !this.foreground) return;
        if (typeof api.getOpenDataContext !== 'function') {
            this.report({ phase: 'open-data', outcome: 'failure', reason: 'api-unavailable' });
            this.setStatus('open-data-failed');
            return;
        }
        this.report({ phase: 'open-data', outcome: 'start' });
        try {
            const context = api.getOpenDataContext();
            if (!context || typeof context.postMessage !== 'function') {
                this.report({ phase: 'open-data', outcome: 'failure', reason: 'malformed' });
                this.setStatus('open-data-failed');
                return;
            }
            this.context = context;
        } catch (error) {
            this.report({ phase: 'open-data', outcome: 'failure', ...sdkError(error), reason: 'exception' });
            this.setStatus('open-data-failed');
            return;
        }
        if (this.dispatch('open')) this.setStatus('live');
    }

    private dispatch(action: 'open' | 'refresh'): boolean {
        const context = this.context;
        if (!context) return false;
        try { context.postMessage({ type: CHANNEL, action, ...(action === 'open' && this.onDiagnostic ? { diagnostics: true } : {}) }); }
        catch (error) {
            this.disconnect();
            this.report({ phase: 'open-data', outcome: 'failure', ...sdkError(error), reason: 'exception' });
            this.setStatus('open-data-failed');
            return false;
        }
        this.report({ phase: 'open-data', outcome: 'success' });
        return true;
    }

    private disconnect(): void {
        const context = this.context;
        this.context = null;
        try { context?.postMessage({ type: CHANNEL, action: 'close' }); }
        catch (error) { this.report({ phase: 'open-data', outcome: 'failure', ...sdkError(error), reason: 'exception' }); }
    }

    private read<T>(phase: 'get-setting' | 'get-privacy-setting', run: (reply: Reply<T>) => void,
        resolve: (value: T) => (() => void) | null, fail: () => void): void {
        const id = this.begin(phase, REQUEST_TIMEOUT_MS, fail);
        const failure = (error?: unknown, reason?: RankErrorReason) => {
            if (!this.finish(id)) return;
            const detail = sdkError(error);
            this.report({ phase, outcome: 'failure', ...detail, reason: reason ?? detail.reason });
            fail();
        };
        if (id !== this.generation) return;
        try {
            run({ success: value => {
                if (!this.finish(id)) return;
                const apply = resolve(value);
                if (!apply) { this.report({ phase, outcome: 'failure', reason: 'malformed' }); fail(); return; }
                this.report({ phase, outcome: 'success' });
                apply();
            }, fail: error => failure(error) });
        } catch (error) { failure(error, 'exception'); }
    }

    private gesture(phase: GesturePhase, run: (api: WechatRankApi, reply: Reply<unknown>) => void,
        method: 'authorize' | 'openSetting' | 'requirePrivacyAuthorize'): FriendsRankStatus {
        if (!this.opened || !this.foreground || this.phase) return this.statusValue;
        const api = this.api();
        if (!api || platformMode(api) !== 'official' || typeof api[method] !== 'function') {
            this.report({ phase, outcome: 'failure', reason: 'api-unavailable' });
            return this.setStatus(phase === 'require-privacy-authorize' ? 'privacy-failed' : 'unsupported');
        }
        const fallback = GESTURE_FAILURE[phase];
        const reconcile = (reason?: RankErrorReason) => {
            if (!this.foreground) return;
            if (phase === 'require-privacy-authorize' && reason && reason !== 'timeout') {
                this.setStatus(reason === 'privacy-denied' ? 'privacy-required' : 'privacy-failed');
            } else {
                this.readSettings(reason && reason !== 'scope-denied' && fallback !== 'privacy-failed' ? fallback : undefined);
            }
        };
        const id = this.begin(phase, GESTURE_TIMEOUT_MS, () => reconcile('timeout'));
        const failure = (error: unknown, exception = false) => {
            if (!this.finish(id)) return;
            const detail = sdkError(error);
            this.report({ phase, outcome: 'failure', ...detail, reason: exception ? 'exception' : detail.reason });
            reconcile(exception ? 'exception' : detail.reason);
        };
        if (id !== this.generation) return this.statusValue;
        try {
            run(api, { success: () => {
                if (!this.finish(id)) return;
                this.report({ phase, outcome: 'success' });
                reconcile();
            }, fail: error => failure(error) });
        } catch (error) { failure(error, true); }
        return this.statusValue;
    }

    private begin(phase: RankPhase, timeout: number, onTimeout: () => void): number {
        const id = ++this.generation;
        this.phase = phase;
        this.expiry = () => {
            if (!this.finish(id)) return;
            this.report({ phase, outcome: 'failure', reason: 'timeout' });
            onTimeout();
        };
        this.armTimer(timeout);
        this.report({ phase, outcome: 'start' });
        this.setStatus('loading');
        return id;
    }

    private armTimer(timeout: number): void {
        if (this.timer === null && this.expiry) this.timer = setTimeout(this.expiry, timeout);
    }

    private cancelTimer(): void {
        if (this.timer === null) return;
        clearTimeout(this.timer);
        this.timer = null;
    }

    private finish(id: number): boolean {
        if (!this.opened || this.generation !== id) return false;
        this.invalidate();
        return true;
    }

    private invalidate(): void {
        this.generation++;
        this.phase = null;
        this.expiry = null;
        this.cancelTimer();
    }

    private report(event: FriendsRankDiagnostic): void {
        try { this.onDiagnostic?.(event); }
        catch { /* Developer logging must not alter the authorization flow. */ }
    }

    private setStatus(status: FriendsRankStatus): FriendsRankStatus {
        if (this.statusValue !== status) {
            this.statusValue = status;
            this.onStatus(status);
        }
        return this.statusValue;
    }
}
