import kit from '../../vendor/wechat-minigame-kit/src/share.js';
import type { NativeSharePayload, WechatShare, WechatShareApi } from '../../vendor/wechat-minigame-kit/src/share.js';

interface NativeWechatShareApi extends WechatShareApi {
    getDeviceInfo?(): { platform?: string };
    getAccountInfoSync?(): { miniProgram?: { envVersion?: unknown } };
    shareAppMessage?(payload: Partial<NativeSharePayload>): void;
    showShareMenu?(options: { withShareTicket: false; menus?: string[]; success?: () => void; fail?: (error: unknown) => void }): void;
}

type ShareRoute = '封面' | '直调';

export interface NaiwaShare extends WechatShare {
    shareSummary(score: string, laughs: number): ReturnType<WechatShare['shareToFriend']>;
    readonly harmony: boolean;
    shareDirectForReview(): void;
    describe(): string;
    describeDetails(): string;
}

type ShareEvent = 'button' | 'requested' | 'menu';

type FriendListener = () => NativeSharePayload | Record<string, never>;
type ActiveStatus = '未调用' | '已请求' | '失败' | '不支持';
type MenuSetupStatus = ActiveStatus | '已确认';
type MenuActionStatus = '未触发' | '已触发' | '监听失败' | '不支持';

function platformApi(): NativeWechatShareApi {
    const candidate = (globalThis as { wx?: unknown }).wx;
    return candidate && typeof candidate === 'object' && !Array.isArray(candidate)
        ? candidate as NativeWechatShareApi : {};
}

function isHarmony(api: NativeWechatShareApi): boolean {
    try { return api.getDeviceInfo?.()?.platform === 'ohos'; }
    catch { return false; }
}

function environment(api: NativeWechatShareApi): string {
    try {
        const value = api.getAccountInfoSync?.()?.miniProgram?.envVersion;
        if (value === 'develop' || value === 'trial' || value === 'release') return value;
    } catch { /* Diagnostics are optional on older clients. */ }
    return '版本未知';
}

function describeError(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (error && typeof error === 'object' && 'errMsg' in error && typeof error.errMsg === 'string') return error.errMsg;
    return typeof error === 'string' ? error : '无平台错误文本';
}

const SHARE_TITLE = '来合一只奶蛙！｜合成奶家军';

export function createNaiwaShare(report?: (event: ShareEvent, route?: ShareRoute) => void): NaiwaShare {
    const native = platformApi();
    const harmony = isHarmony(native);
    const env = report ? environment(native) : '';
    let disposed = false;
    let buttonClicks = 0;
    let directClicks = 0;
    let activeStatus: ActiveStatus = '未调用';
    let directStatus: ActiveStatus = '未调用';
    let menuSetup: MenuSetupStatus = typeof native.showShareMenu === 'function' ? '未调用' : '不支持';
    let menuAction: MenuActionStatus = typeof native.onShareAppMessage === 'function' ? '未触发' : '不支持';
    let activeError = '';
    let directError = '';
    let menuError = '';
    let listenerError = '';
    const api: WechatShareApi = {};
    let friendPayload: FriendListener | null = null;
    const nativeFriendListener: FriendListener = () => {
        if (disposed || !friendPayload) return {};
        menuAction = '已触发';
        report?.('menu');
        return friendPayload();
    };

    // The OHOS friend routes use actual callable methods. Other capabilities keep the native probes.
    if (typeof native.canIUse === 'function') {
        const canIUse = native.canIUse.bind(native);
        api.canIUse = name => (harmony && (name === 'shareAppMessage' || name === 'onShareAppMessage'
            || name === 'showShareMenu')) || canIUse(name);
    }
    const shareAppMessage = typeof native.shareAppMessage === 'function' ? native.shareAppMessage.bind(native) : null;
    if (shareAppMessage) api.shareAppMessage = payload => {
        try { shareAppMessage(payload); }
        catch (error) {
            if (report) activeError = describeError(error);
            throw error;
        }
    };
    if (typeof native.getLaunchOptionsSync === 'function') api.getLaunchOptionsSync = native.getLaunchOptionsSync.bind(native);
    for (const name of ['onShareTimeline', 'offShareTimeline', 'onAddToFavorites', 'offAddToFavorites'] as const) {
        const method = native[name];
        if (typeof method === 'function') api[name] = method.bind(native);
    }
    if (typeof native.onShareAppMessage === 'function') {
        const listen = native.onShareAppMessage.bind(native);
        api.onShareAppMessage = listener => {
            friendPayload = listener;
            try { listen(nativeFriendListener); }
            catch (error) {
                menuAction = '监听失败';
                if (report) listenerError = describeError(error);
            }
        };
        api.offShareAppMessage = listener => {
            if (friendPayload !== listener) return;
            friendPayload = null;
            if (typeof native.offShareAppMessage === 'function') native.offShareAppMessage(nativeFriendListener);
        };
    }
    if (typeof native.showShareMenu === 'function') {
        const showShareMenu = native.showShareMenu.bind(native);
        api.showShareMenu = options => {
            menuSetup = '已请求';
            if (report) menuError = '';
            const settle = (result: MenuSetupStatus, error?: unknown): void => {
                if (disposed || menuSetup !== '已请求') return;
                menuSetup = result;
                if (report && result === '失败') menuError = describeError(error);
            };
            const base = harmony ? { withShareTicket: false as const } : options;
            try {
                showShareMenu({ ...base, success: () => settle('已确认'), fail: error => {
                    settle('失败', error);
                    if (!disposed && !harmony) options.fail?.(error);
                } });
            } catch (error) {
                settle('失败', error);
                if (!harmony) throw error;
            }
        };
    }

    let summaryTitle: string | null = null;
    const share = kit.createWechatShare({
        api,
        namespace: 'naiwa-v35',
        getContext: () => summaryTitle,
        buildPayload: (context, channel) => ({
            title: typeof context === 'string' ? context : SHARE_TITLE,
            ...(harmony && channel === 'friend' ? { imageUrl: 'naiwa-share-cover.png' } : {}),
        }),
    });

    return {
        ...share,
        harmony,
        shareSummary(score, laughs) {
            summaryTitle = `我这局捧腹${laughs}次，得分${score}分，你能超过我吗？`;
            try { return this.shareToFriend(); }
            finally { summaryTitle = null; }
        },
        shareDirectForReview() {
            if (disposed || !report) return;
            directClicks++;
            report('button', '直调');
            directError = '';
            if (!shareAppMessage) {
                directStatus = '不支持';
                return;
            }
            try {
                shareAppMessage({ title: SHARE_TITLE });
                directStatus = '已请求';
                report('requested', '直调');
            } catch (error) {
                directStatus = '失败';
                directError = describeError(error);
            }
        },
        describe: () => `点击 ${buttonClicks}/${directClicks} · 封面 ${activeStatus} · 直调 ${directStatus}\n${env} · 菜单设置 ${menuSetup} · 菜单 ${menuAction}`,
        describeDetails: () => [
            `分享版本 ${env}`,
            `封面 ${buttonClicks} 次 · ${activeStatus}${activeError ? ' · ' + activeError : ''}`,
            `直调 ${directClicks} 次 · ${directStatus}${directError ? ' · ' + directError : ''}`,
            `菜单设置 ${menuSetup}${menuError ? ' · ' + menuError : ''}`,
            `菜单回调 ${menuAction}${listenerError ? ' · ' + listenerError : ''}`,
        ].join('\n'),
        shareToFriend() {
            if (!disposed && report) {
                buttonClicks++;
                activeError = '';
                report('button', '封面');
            }
            const result = share.shareToFriend();
            if (result.status === 'requested') {
                activeStatus = '已请求';
                report?.('requested', '封面');
            }
            else if (result.status === 'failed') activeStatus = '失败';
            else if (result.status === 'unsupported') activeStatus = '不支持';
            return result;
        },
        dispose() {
            disposed = true;
            share.dispose();
        },
    };
}
