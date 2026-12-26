import kit from '../../vendor/wechat-minigame-kit/src/rewarded-video.js';
import type { RewardedVideo, RewardedVideoOptions } from '../../vendor/wechat-minigame-kit/src/rewarded-video.js';

// This AppID has no verified rewarded unit configured in the project.
export const NAIWA_REWARDED_VIDEO_UNIT: string = '';

type WechatSession = RewardedVideoOptions['api'] & {
    getDeviceInfo?(): { platform?: string };
    getAccountInfoSync?(): { miniProgram?: { envVersion?: string } };
};

function wechatSession(): WechatSession | undefined {
    const value = (globalThis as { wx?: unknown }).wx;
    return value && typeof value === 'object' ? value as WechatSession : undefined;
}

export function createNaiwaRewardVideo(unit = NAIWA_REWARDED_VIDEO_UNIT): RewardedVideo {
    return kit.createRewardedVideo({ api: wechatSession() ?? {}, adUnitId: unit });
}

export function isOfficialNaiwaSession(): boolean {
    const api = wechatSession();
    try {
        const channel = api?.getAccountInfoSync?.().miniProgram?.envVersion;
        const platform = api?.getDeviceInfo?.().platform;
        return !!platform && platform !== 'devtools' && (channel === 'trial' || channel === 'release');
    } catch { return false; }
}
