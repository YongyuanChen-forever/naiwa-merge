export const SHARE_PROTOCOL_VERSION: 1;
export type ShareChannel = 'friend' | 'timeline' | 'favorites';
export interface SharePayload {
  title: string;
  imageUrl?: string;
  imageUrlId?: string;
  query?: Record<string, string>;
}
export interface NativeSharePayload { title: string; imageUrl?: string; imageUrlId?: string; query: string }
export interface ShareInvite { namespace: string; protocolVersion: 1; data: Record<string, string> }
export interface WechatShareApi {
  canIUse?(name: string): boolean;
  shareAppMessage?(payload: NativeSharePayload): void;
  onShareAppMessage?(listener: () => NativeSharePayload | Record<string, never>): void;
  offShareAppMessage?(listener: () => NativeSharePayload | Record<string, never>): void;
  onShareTimeline?(listener: () => NativeSharePayload | Record<string, never>): void;
  offShareTimeline?(listener: () => NativeSharePayload | Record<string, never>): void;
  onAddToFavorites?(listener: () => NativeSharePayload | Record<string, never>): void;
  offAddToFavorites?(listener: () => NativeSharePayload | Record<string, never>): void;
  showShareMenu?(options: { withShareTicket?: false; menus?: string[]; success?: () => void; fail?: (error: unknown) => void }): void;
  getLaunchOptionsSync?(): unknown;
}
export interface WechatShareOptions {
  api: WechatShareApi;
  namespace: string;
  buildPayload(context: unknown, channel: ShareChannel): SharePayload;
  getContext?(): unknown;
}
export interface ShareCapabilities { friend: boolean; timeline: boolean; favorites: boolean }
export interface WechatShare {
  register(): ShareCapabilities;
  capabilities(): ShareCapabilities;
  /** requested confirms the API call only, never delivery or a reward. */
  shareToFriend(): { status: 'requested' | 'unsupported' | 'failed' | 'disposed' };
  getLaunchInvite(): ShareInvite | null;
  dispose(): void;
}
export function encodeShareQuery(namespace: string, data?: Record<string, string>): string;
export function decodeShareQuery(namespace: string, query: unknown): ShareInvite | null;
export function createWechatShare(options: WechatShareOptions): WechatShare;
