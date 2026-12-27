import kit from '../../vendor/wechat-minigame-kit/src/share.js';
import type { NativeSharePayload, WechatShare, WechatShareApi } from '../../vendor/wechat-minigame-kit/src/share.js';

interface DeviceInfo {
    platform?: string;
    version?: string;
    SDKVersion?: string;
}
interface NativeWechatShareApi extends WechatShareApi {
    getDeviceInfo?(): DeviceInfo;
    getSystemInfoSync?(): DeviceInfo;
    getAppBaseInfo?(): DeviceInfo;
    getAccountInfoSync?(): { miniProgram?: { envVersion?: unknown } };
    getEnterOptionsSync?(): { query?: unknown };
    shareAppMessage?(payload: Partial<NativeSharePayload>): void;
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
type ActiveStatus = '未调用' | '已请求' | '失败' | '不支持';
declare const wx: unknown;

function platformApi(): NativeWechatShareApi {
    const candidate = (globalThis as { wx?: unknown }).wx ?? (typeof wx === 'undefined' ? null : wx);
    return candidate && typeof candidate === 'object' && !Array.isArray(candidate)
        ? candidate as NativeWechatShareApi : {};
}

function read<T>(get: () => T): T | undefined {
    try { return get(); } catch { return undefined; }
}

function platform(api: NativeWechatShareApi): string {
    const value = read(() => api.getDeviceInfo?.().platform) ?? read(() => api.getSystemInfoSync?.().platform);
    return typeof value === 'string' && /^[a-z0-9_-]{2,16}$/i.test(value) ? value.toLowerCase() : '未知系统';
}

// Never store native messages verbatim. They can contain paths, device IDs and query parameters.
function describeError(error: unknown): string {
    const info = (error && typeof error === 'object' ? error : {}) as { errMsg?: unknown; errCode?: unknown; errno?: unknown };
    const code = info.errCode ?? info.errno;
    const message = error instanceof Error ? error.message : typeof error === 'string' ? error
        : typeof info.errMsg === 'string' ? info.errMsg : '';
    const type = /cancel/i.test(message) ? '取消' : /unsupported|not support/i.test(message) ? '能力不可用'
        : /denied|permission|auth/i.test(message) ? '权限' : /parameter|param|invalid/i.test(message) ? '参数'
        : /timeout/i.test(message) ? '超时' : '异常';
    return type + (typeof code === 'number' && Number.isSafeInteger(code) ? ' ' + code : '');
}

const SHARE_TITLE = '合成奶家军｜一起合奶蛙，来农场做客！';
const SHARE_COVER = 'naiwa-share-cover.png';
const NAMESPACE = 'naiwa-v35';

export function createNaiwaShare(report?: (event: ShareEvent, route?: ShareRoute) => void): NaiwaShare {
    let native = platformApi();
    let os = platform(native);
    let disposed = false;
    let buttonClicks = 0;
    let directClicks = 0;
    let activeStatus: ActiveStatus = '未调用';
    let directStatus: ActiveStatus = '未调用';
    let menuSetup = '未调用';
    let menuCalls = 0;
    let menuAction = 0;
    let friendState = '未注册';
    let errorText = '';
    let received = false;
    const api: WechatShareApi = {};
    const errorAt = (stage: string, error: unknown) => {
        if (report) errorText = stage + ' · ' + describeError(error);
    };
    const harmony = () => /^(ohos|harmony|harmonyos)$/.test(os);

    function bind() {
        if (!native.onShareAppMessage && !native.showShareMenu && !native.shareAppMessage) {
            native = platformApi();
            os = platform(native);
        }
        const host = native;
        // Actual callable friend methods take precedence over unreliable canIUse probes.
        // WeChat currently documents the menus field and the timeline event as Android beta.
        if (!api.shareAppMessage && typeof host.shareAppMessage === 'function') {
            api.shareAppMessage = payload => {
                try { host.shareAppMessage!(payload); }
                catch (error) { errorAt('结算', error); throw error; }
            };
        }
        if (!api.getLaunchOptionsSync && typeof host.getLaunchOptionsSync === 'function')
            api.getLaunchOptionsSync = host.getLaunchOptionsSync.bind(host);
        if (os === 'android' && typeof host.onShareTimeline === 'function' && !api.onShareTimeline &&
            (!host.canIUse || read(() => host.canIUse!('onShareTimeline') &&
                host.canIUse!('showShareMenu.object.menus.shareTimeline')))) {
            api.onShareTimeline = listener => {
                const callback = () => {
                    const payload = listener();
                    // Keep the game canvas and private lab overlays out of timeline previews.
                    return disposed ? {} : { ...payload, imagePreviewUrl: SHARE_COVER };
                };
                host.onShareTimeline!(callback);
                api.offShareTimeline = () => host.offShareTimeline?.(callback);
            };
        }
        if (typeof host.onAddToFavorites === 'function' && !api.onAddToFavorites &&
            (!host.canIUse || read(() => host.canIUse!('onAddToFavorites')))) {
            api.onAddToFavorites = host.onAddToFavorites.bind(host);
            api.offAddToFavorites = host.offAddToFavorites?.bind(host);
        }
        if (!api.onShareAppMessage && typeof host.onShareAppMessage === 'function') {
            api.onShareAppMessage = listener => {
                const callback = () => {
                    if (disposed) return {};
                    menuAction++;
                    report?.('menu');
                    return listener();
                };
                try {
                    host.onShareAppMessage!(callback);
                    friendState = '已注册';
                    api.offShareAppMessage = () => host.offShareAppMessage?.(callback);
                } catch (error) {
                    read(() => host.offShareAppMessage?.(callback));
                    friendState = '监听失败';
                    errorAt('监听', error);
                    throw error;
                }
            };
        }
        if (!api.showShareMenu && typeof host.showShareMenu === 'function') {
            api.showShareMenu = options => {
                const request = ++menuCalls;
                const mode = options.menus ? '好友+朋友圈' : options.withShareTicket === false ? '好友' : '简化好友';
                menuSetup = mode + ' 已请求';
                let settled = false;
                const settle = (ok: boolean, error?: unknown) => {
                    if (disposed || settled || request !== menuCalls) return;
                    settled = true;
                    menuSetup = mode + (ok ? ' 已确认' : ' 失败');
                    if (ok) options.success?.();
                    else {
                        errorAt(mode, error);
                        options.fail?.(error);
                    }
                };
                try {
                    host.showShareMenu!({ ...options, success: () => settle(true), fail: error => settle(false, error) });
                } catch (error) { settle(false, error); }
            };
        }
    }

    bind();
    let summaryTitle: string | null = null;
    const share = kit.createWechatShare({
        api,
        namespace: NAMESPACE,
        getContext: () => summaryTitle,
        buildPayload: context => ({
            title: typeof context === 'string' ? context : SHARE_TITLE,
            imageUrl: SHARE_COVER,
        }),
    });
    return {
        ...share,
        get harmony() { return harmony(); },
        register() {
            if (disposed) return share.capabilities();
            bind();
            const result = share.register();
            if (report && !received) {
                const enter = read(() => native.getEnterOptionsSync?.()?.query);
                received = !!(kit.decodeShareQuery(NAMESPACE, enter) || share.getLaunchInvite());
            }
            return result;
        },
        shareSummary(score, laughs) {
            summaryTitle = `我这局捧腹${laughs}次，得分${score}分，你能超过我吗？`;
            try { return this.shareToFriend(); }
            finally { summaryTitle = null; }
        },
        shareDirectForReview() {
            if (disposed || !report) return;
            directClicks++;
            report('button', '直调');
            if (!native.shareAppMessage) {
                directStatus = '不支持';
                return;
            }
            try {
                native.shareAppMessage({ title: SHARE_TITLE, imageUrl: SHARE_COVER });
                directStatus = '已请求';
                report('requested', '直调');
            } catch (error) {
                directStatus = '失败';
                errorAt('直调', error);
            }
        },
        describe: () => `点击 ${buttonClicks}/${directClicks} · 封面 ${activeStatus} · 直调 ${directStatus}\n菜单 ${menuSetup} · 触发 ${menuAction}`,
        describeDetails() {
            if (!report || disposed) return '';
            const app = read(() => native.getAppBaseInfo?.()) ?? read(() => native.getSystemInfoSync?.());
            const env = read(() => native.getAccountInfoSync?.()?.miniProgram?.envVersion);
            const version = (value: unknown) => typeof value === 'string' && /^[0-9.]{1,16}$/.test(value) ? value : '—';
            const yes = (value: unknown) => typeof value === 'function' ? '有' : '无';
            return [
                `${os} · ${env === 'develop' || env === 'trial' || env === 'release' ? env : '环境未知'} · 匹配入口 ${received ? '是' : '否'}`,
                `微信 ${version(app?.version)} · 基础库 ${version(app?.SDKVersion)}`,
                `监听 ${yes(api.onShareAppMessage)} · 菜单 ${yes(api.showShareMenu)} · 直调 ${yes(api.shareAppMessage)}`,
                `${api.onShareAppMessage ? friendState : '不支持'} · 好友菜单触发 ${menuAction} 次`,
                `设置 ${menuCalls} 次 · ${api.showShareMenu ? menuSetup : '不支持'}`,
                `最近错误　${errorText || '无'}`,
            ].join('\n');
        },
        shareToFriend() {
            if (!disposed && report) {
                buttonClicks++;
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
