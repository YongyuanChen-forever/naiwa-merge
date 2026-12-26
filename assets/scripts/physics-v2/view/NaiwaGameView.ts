import { Graphics, Label, Node, UIOpacity, UITransform } from 'cc';
import { fillBox, hit, paint, title, uiNode } from '../../render/UIPrimitives';
import type { Box } from '../../render/UIPrimitives';
import { ARENA, DANGER_SECONDS, FRUITS } from '../model/FruitRules';
import type { FruitRank } from '../model/FruitRules';
import type { FriendsRankStatus } from '../../platform/NaiwaFriendsRank';
import { NAIWA_CHARACTERS, NAIWA_RANKS, NaiwaTheme } from './NaiwaTheme';
import { COMBO_TEXT, DOUBLE_FROG_TEXT, MEME_TIMING, NAIWA_MERGE_TEXT, ROLE_PERSONALITIES } from './NaiwaMemeConfig';
import { NaiwaRolePerformance } from './NaiwaRolePerformance';
import { ARENA_PALETTES, DEFAULT_ARENA_PALETTE } from './NaiwaPalette';
import type { ArenaPaletteId } from './NaiwaPalette';

export type GameViewAction = 'restart' | 'confirmRestart' | 'cancelRestart' | 'album' | 'closeAlbum'
    | 'settings' | 'closeSettings' | 'showRules' | 'closeRules' | 'toggleMusic' | 'toggleEffects' | 'toggleVibration' | 'testHaptics'
    | 'testHapticsDirect' | 'testShare' | 'testShareDirect' | 'toggleHapticsDetail' | 'nextHapticsDetail'
    | 'hammer' | 'swap' | 'shake' | 'cancelHammer' | 'requestHammerSupply' | 'requestShakeSupply'
    | 'confirmRewardVideo' | 'confirmRewardSimulation' | 'cancelReward' | 'finishRound'
    | 'friends' | 'closeFriends' | 'authorizeFriends' | 'authorizeFriendsPrivacy' | 'openFriendsSettings' | 'retryFriends' | 'shareSummary'
    | `role-${FruitRank}` | 'closeRole' | 'previewRole' | `palette-${ArenaPaletteId}`;

type FeedbackPreferences = Readonly<{ music: boolean; effects: boolean; vibration: boolean }>;
type RoleRecord = Readonly<{ firstDiscoveredAt: number | null; mergeCount: number }>;
type TutorialProgress = Readonly<{ drop: boolean; merge: boolean; danger: boolean }>;

export interface RoundViewStats {
    readonly mergeCount: number;
    readonly maxCombo: number;
    readonly highestRank: FruitRank | 0;
}

export interface RoundSettlement {
    readonly score: string;
    readonly best: string;
    readonly newRecord: boolean;
    readonly highestMergedRank: FruitRank | null;
    readonly newlyDiscoveredRanks: readonly FruitRank[];
    readonly bellyLaughs?: number;
    readonly bellyLaughRecord?: number;
    readonly newBellyLaughRecord?: boolean;
}

export type P2Reward = 'hammer' | 'shake' | 'revive';

export interface P2ViewState {
    readonly hammerRemaining: number;
    readonly swapRemaining: number;
    readonly shakeRemaining: number;
    readonly selectingHammer: boolean;
    readonly shaking: boolean;
    readonly canSupplyHammer: boolean;
    readonly canSupplyShake: boolean;
    readonly shakeTrial: boolean;
    readonly bellyLaughs: number;
    readonly bellyLaughRecord: number;
    readonly rewardMode: 'video' | 'simulation' | 'unavailable';
    readonly rewardOffer: P2Reward | null;
    readonly rewardBusy: boolean;
    readonly rewardMessage?: string;
    readonly friendsOpen: boolean;
    readonly friendsStatus?: FriendsRankStatus;
    readonly summaryShareStatus?: string;
}

interface RewardPanel {
    readonly node: Node;
    readonly description: Label;
    readonly primary: Label;
    readonly secondary: Label;
    readonly feedback: Label;
}

type FriendsPrimaryAction = 'authorizeFriends' | 'authorizeFriendsPrivacy' | 'openFriendsSettings' | 'retryFriends';

interface FriendsPanel {
    readonly node: Node;
    readonly art: Graphics;
    readonly heading: Label;
    readonly surface: Node;
    readonly status: Label;
    readonly primary: Label;
    readonly close: Label;
}

const INK = '#293C32';
const MUTED = '#53675D';
const ORANGE_INK = '#ac431a';
const ORANGE = '#ec732b';
const CREAM = '#FFFCF4';
const PAGE_CREAM = '#FFF1D4';
const FROG = '#35674A';
const FROG_DARK = '#234A36';
const FROG_LIGHT = '#E7EEE2';
const UI_EDGE = '#E0BA87';
const PRIMARY_BUTTON = '#3C7355';
const ARENA_EDGE = '#B68454';
const ARENA_EDGE_LIGHT = '#D6A66F';
const DANGER_METER_STEPS = 24;
const HINT = '左右拖动 · 松手投放';
const MERGE_HINT = '两个同级角色碰到就能合成';
const HINT_X = -74;
const DANGER_TUTORIAL_SECONDS = 4;
const TITLE_Y = 458;
const TOP_ICON_MAX = 80;
const SCOREBAR_Y = 401;
const BELLY_X = 15;
const BELLY_INCREMENT_SECONDS = .62;
const EVOLUTION_ICON_Y = -11;
const HAMMER: Box = { x: -116, y: 342, w: 108, h: 66 };
const SWAP: Box = { ...HAMMER, x: 116 };
const SHAKE: Box = { ...HAMMER, x: 0 };
const ALBUM: Box = { x: 0, y: -304, w: 340, h: 66 };
const PROP_NOTICE_SECONDS = 1.8;
export const NAIWA_SAFE_CONTENT_Y = { top: TITLE_Y + TOP_ICON_MAX / 2, bottom: ALBUM.y - ALBUM.h / 2 - 3 };
const CLOSE_ALBUM: Box = { x: 0, y: -185, w: 246, h: 44 };
const MODAL_RESTART: Box = { x: 0, y: -142, w: 276, h: 66 };
const MODAL_ALBUM: Box = { ...MODAL_RESTART, y: -214 };
const MODAL_SUMMARY_SHARE: Box = { ...MODAL_RESTART, y: -276, w: 188, h: 54 };
const END_MODAL_HEIGHT = 582;
const END_MODAL_Y = -32;
const REWARD_ACCEPT: Box = { x: 0, y: -24, w: 271, h: 66 };
const REWARD_DECLINE: Box = { ...REWARD_ACCEPT, y: -96 };
const FRIENDS_ACTION: Box = { x: 0, y: -46, w: 264, h: 66 };
const CLOSE_FRIENDS: Box = { ...FRIENDS_ACTION, y: -118 };
const CLOSE_FRIENDS_ONLY: Box = { ...CLOSE_FRIENDS, y: -74 };
const FRIENDS_LIVE_ACTION: Box = { ...FRIENDS_ACTION, y: -224 };
const CLOSE_FRIENDS_LIVE: Box = { ...CLOSE_FRIENDS, y: -294 };
const FRIENDS_COPY: Readonly<Record<FriendsRankStatus, {
    readonly message: string;
    readonly label?: string;
    readonly action?: FriendsPrimaryAction;
}>> = {
    closed: { message: '正在准备好友排行…' },
    loading: { message: '正在读取好友排行…' },
    'privacy-required': { message: '确认微信隐私保护指引后，\n即可继续查看好友排行。', label: '查看隐私保护指引', action: 'authorizeFriendsPrivacy' },
    'privacy-failed': { message: '暂未完成隐私授权，\n可重试或返回游戏。', label: '重试', action: 'retryFriends' },
    'authorization-needed': { message: '授权微信好友关系后，\n即可查看好友成绩。', label: '授权查看', action: 'authorizeFriends' },
    denied: { message: '尚未授权微信好友关系。\n可前往微信设置开启权限。', label: '前往微信设置', action: 'openFriendsSettings' },
    unsupported: { message: '当前环境暂不支持好友排行。' },
    preview: { message: '当前为预览环境，\n无法读取微信好友成绩。' },
    'settings-failed': { message: '读取微信授权状态失败，\n请稍后重试。', label: '重试', action: 'retryFriends' },
    'authorize-failed': { message: '此次授权未完成。\n可重试查看授权状态。', label: '重试', action: 'retryFriends' },
    'open-setting-failed': { message: '暂时无法打开微信设置，\n可重试读取授权状态。', label: '重试', action: 'retryFriends' },
    'open-data-failed': { message: '好友成绩暂未加载成功，\n请稍后重试。', label: '重试', action: 'retryFriends' },
    live: { message: '', label: '重新读取', action: 'retryFriends' },
};
const COMPACT_RESULT_OFFSET = 102;
const CONFIRM: Box = { x: 72, y: -48, w: 132, h: 66 };
const CANCEL: Box = { ...CONFIRM, x: -72 };
const CLOSE_DETAIL: Box = { x: 0, y: -172, w: 248, h: 44 };
const PLAY_DETAIL: Box = { x: 0, y: 36, w: 218, h: 176 };
const CLOSE_SETTINGS: Box = { x: -72, y: -151, w: 132, h: 66 };
const CLOSE_REVIEW_SETTINGS: Box = { ...CLOSE_SETTINGS, y: -302 };
const RESTART_SETTINGS: Box = { ...CLOSE_SETTINGS, x: 72 };
const RESTART_REVIEW_SETTINGS: Box = { ...RESTART_SETTINGS, y: CLOSE_REVIEW_SETTINGS.y };
const SHOW_RULES: Box = { x: 0, y: -71, w: 276, h: 66 };
const SHOW_REVIEW_RULES: Box = { x: 95, y: 267, w: 92, h: 64 };
const CLOSE_RULES: Box = { x: 0, y: -154, w: 266, h: 66 };
const REVIEW_HAPTICS: Box = { x: -72, y: 18, w: 132, h: 66 };
const REVIEW_HAPTICS_DIRECT: Box = { ...REVIEW_HAPTICS, x: 72 };
const REVIEW_SHARE: Box = { ...REVIEW_HAPTICS, x: -94, y: -55, w: 88 };
const REVIEW_SHARE_DIRECT: Box = { ...REVIEW_SHARE, x: 0 };
const REVIEW_DETAIL: Box = { ...REVIEW_SHARE, x: 94 };
const REVIEW_DETAIL_NEXT = RESTART_REVIEW_SETTINGS;
const REVIEW_PALETTE_Y = -135;
const REVIEW_SETTINGS_HEIGHT = 688;
const PALETTE_BUTTONS = [
    { id: 'cream-green', name: 'ArenaPaletteCreamGreen', box: { x: -95, y: REVIEW_PALETTE_Y, w: 86, h: 43 } },
    { id: 'sky-blue', name: 'ArenaPaletteSkyBlue', box: { x: 0, y: REVIEW_PALETTE_Y, w: 86, h: 43 } },
    { id: 'dream-purple', name: 'ArenaPaletteDreamPurple', box: { x: 95, y: REVIEW_PALETTE_Y, w: 86, h: 43 } },
] as const;
const FEEDBACK_ROWS = [
    { key: 'music', text: '背景音乐', action: 'toggleMusic', y: 57 },
    { key: 'effects', text: '游戏音效', action: 'toggleEffects', y: 0 },
    { key: 'vibration', text: '合成震动', action: 'toggleVibration', y: -57 },
] as const;
const SPARK = ['#efa33b', '#a45c32', '#569354', '#f39838', '#e56843', '#e89069', '#c85227', '#e6aa35'];
const CHECKED: RoundViewStats = { mergeCount: 0, maxCombo: 0, highestRank: 0 };
const INITIAL_P2: P2ViewState = {
    hammerRemaining: 0, swapRemaining: 0, shakeRemaining: 0, selectingHammer: false, shaking: false,
    canSupplyHammer: false, canSupplyShake: false, shakeTrial: false, bellyLaughs: 0, bellyLaughRecord: 0,
    rewardMode: 'unavailable', rewardOffer: null, rewardBusy: false, friendsOpen: false,
};

function formatScore(value: string): string {
    return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function showHudScore(label: Label, value: string, best: boolean): boolean {
    const formatted = formatScore(value);
    const long = formatted.length > (best ? 13 : 15);
    if ((long ? label.string.replace('\n', '') : label.string) === formatted) return long;
    if (long) {
        const groups = formatted.split(',');
        const split = Math.ceil(groups.length / 2);
        label.string = `${groups.slice(0, split).join(',')},\n${groups.slice(split).join(',')}`;
    } else label.string = formatted;
    label.fontSize = best ? (long ? 8 : 10) : (long ? 11 : 23);
    label.lineHeight = best ? (long ? 7 : 12) : (long ? 9 : 27);
    label.enableWrapText = false;
    label.node.getComponent(UITransform)!.setContentSize(best ? 94 : 125, best ? (long ? 13 : 14) : (long ? 19 : 31));
    label.node.setPosition(label.node.position.x, SCOREBAR_Y + (best ? (long ? -18.5 : -17.3) : (long ? 1.5 : 1)));
    return long;
}

function formatDiscoveryTime(timestamp: number | null): string {
    if (timestamp === null) return '暂无记录';
    const date = new Date(timestamp);
    const two = (value: number): string => ('0' + value).slice(-2);
    return `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

function roleCard(rank: FruitRank): Box {
    const index = rank - 1;
    return { x: (index % 2 - .5) * 155, y: 111 - Math.floor(index / 2) * 78, w: 147, h: 71 };
}

function labelAt(parent: Node, name: string, value: string, x: number, y: number, width: number, size: number, color: string, bold = false): Label {
    const label = title(parent, name, value, width, size, color);
    label.isBold = bold;
    label.node.setPosition(x, y);
    return label;
}

function graphics(parent: Node, name: string): Graphics {
    return uiNode(parent, name).addComponent(Graphics);
}

function circle(g: Graphics, x: number, y: number, r: number, hex: string, alpha = 255): void {
    g.fillColor = paint(hex, alpha);
    g.circle(x, y, r);
    g.fill();
}

function star(g: Graphics, x: number, y: number, size: number, hex: string, alpha = 255): void {
    g.fillColor = paint(hex, alpha);
    g.moveTo(x, y + size);
    g.lineTo(x + size * .25, y + size * .26);
    g.lineTo(x + size, y);
    g.lineTo(x + size * .25, y - size * .26);
    g.lineTo(x, y - size);
    g.lineTo(x - size * .25, y - size * .26);
    g.lineTo(x - size, y);
    g.lineTo(x - size * .25, y + size * .26);
    g.close();
    g.fill();
}

function button(parent: Node, name: string, box: Box, description: string, strong = false, green = false): Label {
    const node = uiNode(parent, name);
    node.setPosition(box.x, box.y);
    const art = node.addComponent(Graphics);
    fillBox(art, 0, -3.2, box.w, box.h, 16, green ? FROG_DARK : strong ? '#a5411b' : '#e7c7a5');
    fillBox(art, 0, 0, box.w, box.h, 16, green ? FROG : strong ? ORANGE_INK : CREAM);
    if (strong) fillBox(art, 0, box.h / 2 - 5, box.w - 25, 2.5, 1.25, green ? '#80ab66' : '#d96e3e');
    return labelAt(node, 'Text', description, 0, 0, box.w - 13, strong ? 17 : 13, strong ? '#fffdf9' : INK, true);
}

function flatButton(parent: Node, name: string, box: Box, description: string, strong = false, height = box.h): Label {
    const node = uiNode(parent, name);
    node.setPosition(box.x, box.y);
    node.getComponent(UITransform)!.setContentSize(box.w, box.h);
    const art = node.addComponent(Graphics);
    fillBox(art, 0, 0, box.w, height, 15, strong ? FROG_DARK : UI_EDGE);
    fillBox(art, 0, 1.25, box.w - 2, height - 3.5, 14, strong ? PRIMARY_BUTTON : CREAM);
    return labelAt(node, 'Text', description, 0, 0, box.w - 16, 17, strong ? CREAM : FROG_DARK, true);
}

function propButton(parent: Node, name: string, countName: string, box: Box, description: string,
    icon: 'hammer' | 'swap' | 'shake'): { badge: Label; drawing: Node } {
    const text = flatButton(parent, name, box, description, false, 56);
    const node = text.node.parent!;
    node.addComponent(UIOpacity).opacity = 208;
    text.fontSize = 14;
    text.lineHeight = 17;
    text.node.getComponent(UITransform)!.setContentSize(94, 19);
    text.node.setPosition(0, -17);
    const drawing = graphics(node, `${name}Icon`);
    drawing.node.setPosition(0, 7);
    drawing.lineCap = Graphics.LineCap.ROUND;
    drawing.lineJoin = Graphics.LineJoin.ROUND;
    if (icon === 'hammer') {
        drawing.strokeColor = paint('#7D4E2C');
        drawing.lineWidth = 7;
        drawing.moveTo(-10, -9);
        drawing.lineTo(1, 6);
        drawing.stroke();
        drawing.strokeColor = paint('#AE773F');
        drawing.lineWidth = 3;
        drawing.moveTo(-10, -8);
        drawing.lineTo(1, 6);
        drawing.stroke();
        drawing.fillColor = paint('#AC6932');
        drawing.moveTo(-11, 9);
        drawing.lineTo(-5, 16);
        drawing.lineTo(13, 4);
        drawing.lineTo(8, -4);
        drawing.close();
        drawing.fill();
        drawing.fillColor = paint('#EAC06A');
        drawing.moveTo(-9, 10);
        drawing.lineTo(-5, 15);
        drawing.lineTo(11, 4);
        drawing.lineTo(8, 0);
        drawing.close();
        drawing.fill();
    } else if (icon === 'swap') {
        circle(drawing, -10, 0, 6.7, '#D7A448');
        circle(drawing, -10, .7, 5.4, '#FFD987');
        circle(drawing, 10, 0, 6.7, '#77A186');
        circle(drawing, 10, .7, 5.4, '#AED2AD');
        drawing.lineWidth = 1.9;
        drawing.strokeColor = paint(FROG_DARK);
        drawing.moveTo(-10, 9);
        drawing.quadraticCurveTo(0, 15, 11, 9);
        drawing.lineTo(6, 9);
        drawing.moveTo(11, 9);
        drawing.lineTo(8, 13);
        drawing.moveTo(11, -8);
        drawing.quadraticCurveTo(0, -13, -11, -8);
        drawing.lineTo(-7, -12);
        drawing.moveTo(-11, -8);
        drawing.lineTo(-6, -8);
        drawing.stroke();
    } else {
        circle(drawing, -6.8, 1, 8.2, '#D1A041');
        circle(drawing, -6.8, 2, 7.2, '#F6D873');
        circle(drawing, 7.8, -1.6, 8, '#E5A147');
        circle(drawing, 7.8, -.5, 7.1, '#FFD88C');
        for (const [x, y] of [[-6.8, 2], [7.8, -.5]]) {
            circle(drawing, x - 2.4, y + 1.5, .85, FROG_DARK);
            circle(drawing, x + 2.4, y + 1.5, .85, FROG_DARK);
            drawing.lineWidth = 1.05;
            drawing.strokeColor = paint(FROG_DARK);
            drawing.moveTo(x - 2, y - 1.8);
            drawing.quadraticCurveTo(x, y - 4.2, x + 2, y - 1.8);
            drawing.stroke();
        }
        drawing.lineWidth = 1.7;
        drawing.strokeColor = paint('#AF7737');
        drawing.moveTo(-17, 6);
        drawing.quadraticCurveTo(-15, 10, -12, 11);
        drawing.moveTo(17, -4);
        drawing.quadraticCurveTo(16, -8, 12, -11);
        drawing.stroke();
    }
    const badgeArt = graphics(node, `${name}Badge`);
    fillBox(badgeArt, 33, 16, 34, 17, 8, '#F2E6CA');
    const badge = labelAt(node, countName, '0', 33, 16, 32, 10, MUTED, true);
    return { badge, drawing: drawing.node };
}

function topIconButton(parent: Node, name: string, box: Box, trophy: boolean): void {
    const node = uiNode(parent, name);
    node.setPosition(box.x, box.y);
    node.getComponent(UITransform)!.setContentSize(box.w, box.h);
    const art = node.addComponent(Graphics);
    fillBox(art, 0, -1, 46, 44, 13, UI_EDGE);
    fillBox(art, 0, 0, 44, 41, 12, CREAM);
    art.strokeColor = paint(FROG_DARK);
    art.lineWidth = 2.15;
    art.lineCap = Graphics.LineCap.ROUND;
    art.lineJoin = Graphics.LineJoin.ROUND;
    if (trophy) {
        art.moveTo(-7, 8);
        art.lineTo(7, 8);
        art.lineTo(7, 5);
        art.quadraticCurveTo(7, -3, 0, -3);
        art.quadraticCurveTo(-7, -3, -7, 5);
        art.close();
        art.moveTo(-7, 6);
        art.lineTo(-12, 6);
        art.quadraticCurveTo(-12, -1, -6, -1);
        art.moveTo(7, 6);
        art.lineTo(12, 6);
        art.quadraticCurveTo(12, -1, 6, -1);
        art.moveTo(0, -3);
        art.lineTo(0, -9);
        art.moveTo(-5, -9);
        art.lineTo(5, -9);
    } else {
        art.circle(0, 0, 7.5);
        art.circle(0, 0, 2.7);
        for (let index = 0; index < 8; index++) {
            const angle = index / 8 * Math.PI * 2;
            art.moveTo(Math.cos(angle) * 7.5, Math.sin(angle) * 7.5);
            art.lineTo(Math.cos(angle) * 10.5, Math.sin(angle) * 10.5);
        }
    }
    art.stroke();
}

function diagnosticLabel(parent: Node, name: string, y: number, height: number, size = 12, lineHeight = 15): Label {
    const label = labelAt(parent, name, '', 0, y, 280, size, MUTED);
    label.node.getComponent(UITransform)!.setContentSize(280, height);
    label.enableWrapText = true;
    label.lineHeight = lineHeight;
    return label;
}

function detailPages(value: string): string[] {
    const columns = 19;
    const linesPerPage = 18;
    const lines: string[] = [];
    for (const line of value.split(/\r\n|\r|\n/)) {
        const characters = Array.from(line);
        for (let index = 0; index < Math.max(1, characters.length); index += columns) {
            lines.push(characters.slice(index, index + columns).join(''));
        }
    }
    const pages: string[] = [];
    for (let index = 0; index < lines.length; index += linesPerPage) {
        pages.push(lines.slice(index, index + linesPerPage).join('\n'));
    }
    return pages;
}

interface Spark {
    readonly x: number;
    readonly y: number;
    readonly dx: number;
    readonly dy: number;
    readonly r: number;
    readonly color: string;
    readonly star: boolean;
}

interface Burst {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly color: string;
    readonly sparks: Spark[];
    readonly duration: number;
    readonly special: boolean;
    elapsed: number;
}

interface FloatingScore {
    readonly node: Node;
    readonly label: Label;
    readonly opacity: UIOpacity;
    active: boolean;
    elapsed: number;
    x: number;
    y: number;
}

/** Arena-local view. FX and overlays never change the Box2D node hierarchy or shape. */
export class NaiwaGameView {
    readonly world: Node;
    readonly friendsRankSurface: Node | null;
    private readonly settingsBox: Box;
    private readonly friendsBox: Box | null;
    private readonly arena: Graphics;
    private readonly shakeAccent: Node;
    private readonly shakeAccentOpacity: UIOpacity;
    private readonly guide: Graphics;
    private readonly dropHint: Label;
    private readonly waiting: Node;
    private readonly next: Node;
    private readonly nextName: Label;
    private readonly danger: Graphics;
    private readonly dangerMeter: Graphics;
    private readonly dangerLabel: Label;
    private readonly dangerTutorial: Label;
    private readonly score: Label;
    private readonly best: Label;
    private readonly toast: Label;
    private readonly propNotice: Label;
    private readonly hammerCount: Label;
    private readonly swapCount: Label;
    private readonly shakeCount: Label;
    private readonly shakeIcon: Node;
    private readonly shakePressed: Node;
    private readonly bellyLaughCount: Label;
    private readonly bellyIncrement: Label;
    private readonly bellyIncrementOpacity: UIOpacity;
    private readonly cancelHammerButton: Node;
    private readonly collectionGoal: Label;
    private readonly controls: Node;
    private readonly footerOpacity: UIOpacity;
    private readonly overlay: Node;
    private readonly confirm: Node;
    private readonly album: Node;
    private readonly albumStates: Label[] = [];
    private readonly albumProgress: Label;
    private readonly albumClose: Label;
    private readonly settings: Node;
    private readonly settingsMain: Node;
    private readonly rulesPanel: Node;
    private readonly hapticsStatus: Label | null;
    private readonly hapticsButtonStates: UIOpacity[] = [];
    private readonly frameDiagnostics: Label | null;
    private readonly hapticsDiagnostics: Label | null;
    private readonly shareDiagnostics: Label | null;
    private readonly hapticsDetail: Label | null;
    private readonly hapticsDetailNumber: Label | null;
    private readonly hapticsDetailNext: Node | null;
    private readonly hapticsDetailPanel: Node | null;
    private readonly preferenceLabels: Label[] = [];
    private readonly paletteLabels = new Map<ArenaPaletteId, Label>();
    private readonly roleDetail: Node;
    private readonly detailPortrait: Node;
    private readonly detailHeading: Label;
    private readonly detailDescription: Label;
    private readonly detailDate: Label;
    private readonly detailCount: Label;
    private readonly detailPrompt: Label;
    private readonly endScore: Label;
    private readonly endBest: Label;
    private readonly endPanel: Graphics;
    private readonly endActions: Node;
    private readonly endRecord: Node;
    private readonly endBellyGroup: Node;
    private readonly endBellyStat: Label;
    private readonly endBellyRecord: Label;
    private readonly endShareStatus: Label;
    private readonly endDiscoveries: Node;
    private readonly endDiscoveryRoles: Node;
    private readonly endMerges: Label;
    private readonly endCombo: Label;
    private readonly endFruit: Label;
    private readonly endFruitIcon: Node;
    private readonly supplyPanel: RewardPanel | null;
    private readonly revivePanel: RewardPanel | null;
    private readonly friendsPanel: FriendsPanel | null;
    private readonly record: Node;
    private readonly discovery: Node;
    private readonly discoveryArt: Graphics;
    private readonly discoveryName: Label;
    private readonly discoveryCaption: Label;
    private readonly celebration: Graphics;
    private readonly laughLeft: Label;
    private readonly laughRight: Label;
    private readonly fx: Graphics;
    private readonly evolutionHighlight: Graphics;
    private readonly albumButtonLabel: Label;
    private readonly discoveryMarks: Node[] = [];
    private readonly floaters: FloatingScore[] = [];
    private readonly bursts: Burst[] = [];
    private ghostRank: number | null = null;
    private previewRank: number | null = null;
    private ghostArt: Node | null = null;
    private ghostMount: Node | null = null;
    private previewArt: Node | null = null;
    private endFruitArt: Node | null = null;
    private shownRank = -1;
    private guideX = Number.NaN;
    private dangerStep = -1;
    private dangerProgress = 0;
    private dangerTenths = -1;
    private dangerActive = false;
    private tutorial: TutorialProgress | null = null;
    private tutorialDangerLeft = 0;
    private tutorialDangerSeen = false;
    private tutorialBoardActive = true;
    private arenaPalette: ArenaPaletteId = DEFAULT_ARENA_PALETTE;
    private toastLeft = 0;
    private toastPriority = 0;
    private toastGuard = 0;
    private propNoticeLeft = 0;
    private hammerRemaining = 0;
    private swapRemaining = 0;
    private selectingHammer = false;
    private p2 = INITIAL_P2;
    private bellyIncrementLeft = 0;
    private shakeAccentAge = 0;
    private scorePulse = 0;
    private breathPhase = 0;
    private readonly detailPerformance: NaiwaRolePerformance;
    private readonly doubleFrogHost: Node;
    private readonly doubleFrogPerformance: NaiwaRolePerformance;
    private detailRank: FruitRank | null = null;
    private recordLeft = 0;
    private discoveryLeft = 0;
    private discoveryDuration = 0;
    private discoveryRank: FruitRank | null = null;
    private discoverySprite: Node | null = null;
    private readonly discoveryQueue: FruitRank[] = [];
    private celebrationLeft = 0;
    private doubleCelebration = false;
    private saveMessage = '';
    private ended = false;
    private confirmationOpen = false;
    private albumOpen = false;
    private settingsOpen = false;
    private hapticsBusy = false;
    private hapticsDetailSource = '';
    private playtestSummary = '';
    private hapticsDetailPages = ['暂无诊断记录'];
    private hapticsDetailIndex = 0;

    get activeRole(): FruitRank | null { return this.detailRank; }
    get diagnosticsVisible(): boolean { return this.settingsOpen && this.showPalettePanel && !this.rulesPanel.active; }

    constructor(parent: Node, private readonly theme: NaiwaTheme, private readonly showPalettePanel = false,
        screenPixelsPerUnit = 1, private readonly adsEnabled = true, private readonly friendsEnabled = true) {
        const unit = Number.isFinite(screenPixelsPerUnit) && screenPixelsPerUnit > 0 ? screenPixelsPerUnit : 1;
        const side = Math.max(48, Math.min(TOP_ICON_MAX, 46 / unit));
        this.settingsBox = { x: 170 - side / 2, y: TITLE_Y, w: side, h: side };
        this.friendsBox = this.friendsEnabled ? { ...this.settingsBox, x: this.settingsBox.x - side - 6 } : null;
        this.drawBackdrop(parent);
        this.drawDropZone(parent);
        this.arena = graphics(parent, 'OpenContainer');
        this.drawArena();
        this.shakeAccent = this.drawShakeAccent(parent);
        this.shakeAccentOpacity = this.shakeAccent.addComponent(UIOpacity);
        this.shakeAccent.active = false;
        this.drawDropTrack(parent);
        this.guide = graphics(parent, 'DropGuide');
        this.fx = graphics(parent, 'MergeEffects');
        this.dropHint = labelAt(parent, 'DropHint', HINT, HINT_X, ARENA.dangerY + 13, 182, 13, FROG_DARK);
        this.dropHint.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.world = uiNode(parent, 'FruitPhysicsWorld');
        this.doubleFrogHost = uiNode(parent, 'DoubleFrogPerformance');
        this.doubleFrogHost.setPosition(95, 31);
        this.doubleFrogHost.active = false;
        this.doubleFrogPerformance = new NaiwaRolePerformance(this.doubleFrogHost, theme, 67);
        this.danger = graphics(parent, 'DangerLine');
        this.dangerMeter = graphics(parent, 'DangerProgressVisual');
        this.dangerLabel = labelAt(parent, 'DangerText', '危险线', 118, ARENA.dangerY + 13, 84, 11, ORANGE_INK, true);
        this.dangerTutorial = labelAt(parent, 'DangerTutorial', `持续越线 ${DANGER_SECONDS} 秒结束`,
            100, ARENA.dangerY + 13, 136, 11, ORANGE_INK);
        this.dangerTutorial.node.active = false;
        this.drawDangerLine();
        this.redrawDanger(0);
        this.waiting = uiNode(parent, 'WaitingFruit');
        this.waiting.setPosition(0, ARENA.waitingY);
        this.waiting.active = false;
        this.celebration = graphics(parent, 'DuoCelebration');
        this.laughLeft = labelAt(parent, 'LaughStickerLeft', '哈！', -143, 82, 48, 23, FROG_DARK, true);
        this.laughRight = labelAt(parent, 'LaughStickerRight', '哈！', 142, -83, 48, 23, ORANGE_INK, true);
        this.laughLeft.node.active = false;
        this.laughRight.node.active = false;

        const floats = uiNode(parent, 'FloatingScores');
        for (let index = 0; index < 6; index++) {
            const label = labelAt(floats, 'FloatingScore' + index, '', 0, 0, 136, 21, ORANGE_INK, true);
            label.enableOutline = true;
            label.outlineColor = paint('#fff9e7');
            label.outlineWidth = 2;
            const opacity = label.node.addComponent(UIOpacity);
            label.node.active = false;
            this.floaters.push({ node: label.node, label, opacity, active: false, elapsed: 0, x: 0, y: 0 });
        }

        const header = uiNode(parent, 'Scoreboard');
        const headerArt = header.addComponent(Graphics);
        const titleWidth = 176;
        const heading = labelAt(header, 'GameTitle', '合成奶家军', -170 + titleWidth / 2, TITLE_Y, titleWidth, 33, FROG_DARK, true);
        heading.horizontalAlign = Label.HorizontalAlign.LEFT;
        fillBox(headerArt, 0, SCOREBAR_Y - 2, 340, 52, 14, '#D9AD75');
        fillBox(headerArt, 0, SCOREBAR_Y, 340, 52, 14, UI_EDGE);
        fillBox(headerArt, 0, SCOREBAR_Y + .4, 338, 50, 13, CREAM);
        for (const x of [-35, 65]) fillBox(headerArt, x, SCOREBAR_Y, 1, 36, .5, UI_EDGE);
        fillBox(headerArt, BELLY_X, SCOREBAR_Y, 94, 47, 11, FROG_LIGHT);
        labelAt(header, 'ScoreLabel', '本局分数', -102, SCOREBAR_Y + 17, 123, 10, MUTED, true);
        labelAt(header, 'BestLabel', '历史最高', -150, SCOREBAR_Y - 17, 35, 8, MUTED, true);
        labelAt(header, 'BellyLaughLabel', '本局捧腹', BELLY_X, SCOREBAR_Y + 15, 87, 11, FROG_DARK, true);
        this.score = labelAt(header, 'Score', '0', -102, SCOREBAR_Y + 1, 125, 23, FROG_DARK, true);
        this.best = labelAt(header, 'Best', '0', -83, SCOREBAR_Y - 17, 94, 10, MUTED, true);
        this.best.enableWrapText = false;
        this.bellyLaughCount = labelAt(header, 'BellyLaughCount', '×0', BELLY_X, SCOREBAR_Y - 7, 78, 32, FROG_DARK, true);
        this.bellyIncrement = labelAt(header, 'BellyLaughPlusOne', '+1', BELLY_X + 33, SCOREBAR_Y - 4, 30, 14, ORANGE_INK, true);
        this.bellyIncrementOpacity = this.bellyIncrement.node.addComponent(UIOpacity);
        this.bellyIncrement.node.active = false;
        labelAt(header, 'NextLabel', '下一位', 117, SCOREBAR_Y + 15, 93, 11, MUTED, true);
        this.next = uiNode(header, 'NextFruit');
        this.next.setPosition(91, SCOREBAR_Y - 8);
        this.nextName = labelAt(header, 'NextName', '', 132, SCOREBAR_Y - 8, 64, 13, FROG_DARK, true);

        this.record = uiNode(parent, 'RecordBanner');
        this.record.setPosition(-116, 209);
        const recordArt = this.record.addComponent(Graphics);
        fillBox(recordArt, 0, -1, 94, 25, 12.5, '#a4b77e');
        fillBox(recordArt, 0, 0, 94, 25, 12.5, FROG_LIGHT);
        star(recordArt, -33, 0, 5.5, '#fff9e7');
        labelAt(this.record, 'RecordText', '新纪录！', 6, 0, 62, 13, FROG_DARK, true);
        this.record.active = false;

        this.discovery = uiNode(parent, 'DiscoveryBanner');
        this.discovery.setPosition(0, 194);
        this.discoveryArt = this.discovery.addComponent(Graphics);
        this.discoveryCaption = labelAt(this.discovery, 'DiscoveryCaption', '新成员诞生！', 19, 13, 173, 11, ORANGE_INK, true);
        this.discoveryName = labelAt(this.discovery, 'DiscoveryName', '', 19, -7, 173, 20, INK, true);
        this.discovery.active = false;

        this.toast = labelAt(parent, 'Instructions', '', 0, -264, 340, 12, ORANGE_INK, true);
        this.controls = uiNode(parent, 'Controls');
        if (this.friendsBox) topIconButton(this.controls, 'FriendsButton', this.friendsBox, true);
        topIconButton(this.controls, 'SettingsButton', this.settingsBox, false);
        const albumButton = uiNode(this.controls, 'AlbumButton');
        albumButton.setPosition(ALBUM.x, ALBUM.y);
        albumButton.getComponent(UITransform)!.setContentSize(ALBUM.w, ALBUM.h);
        const evolution = uiNode(albumButton, 'EvolutionRow');
        const evolutionArt = evolution.addComponent(Graphics);
        fillBox(evolutionArt, 0, -2, 340, 62, 13, '#EDC997');
        fillBox(evolutionArt, 0, 0, 340, 62, 13, '#FFF7E5');
        this.albumButtonLabel = labelAt(evolution, 'EvolutionTitle', '奶家族谱 3/8', -91, 16, 133, 14, FROG_DARK, true);
        this.albumButtonLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.collectionGoal = labelAt(evolution, 'CollectionGoal', '', 65, 16, 174, 11, MUTED);
        this.collectionGoal.horizontalAlign = Label.HorizontalAlign.RIGHT;
        evolutionArt.strokeColor = paint(FROG_DARK);
        evolutionArt.lineWidth = 1.5;
        evolutionArt.moveTo(155, 20);
        evolutionArt.lineTo(159, 16);
        evolutionArt.lineTo(155, 12);
        evolutionArt.stroke();
        this.evolutionHighlight = graphics(evolution, 'CurrentEvolution');
        for (const rank of NAIWA_RANKS) {
            const index = rank - 1;
            const item = uiNode(evolution, 'EvolutionFruit' + rank);
            item.setPosition(this.evolutionX(rank), EVOLUTION_ICON_Y);
            theme.mountThumbnail(item, rank, 9.1 + index * .41);
            const mark = graphics(item, 'DiscoveredMark');
            circle(mark, 8.3, -7, 4.2, '#fffdf8');
            circle(mark, 8.3, -7, 3.4, '#36856e');
            mark.strokeColor = paint('#fffdf8');
            mark.lineWidth = .9;
            mark.moveTo(6.7, -7);
            mark.lineTo(7.8, -8.1);
            mark.lineTo(10.1, -6);
            mark.stroke();
            mark.node.active = false;
            this.discoveryMarks.push(mark.node);
            if (index < FRUITS.length - 1) {
                const x = this.evolutionX(index + 1) + 20.5;
                evolutionArt.strokeColor = paint('#8C826F');
                evolutionArt.lineWidth = 1.1;
                evolutionArt.moveTo(x - 1.5, EVOLUTION_ICON_Y - 2.2);
                evolutionArt.lineTo(x + 1.2, EVOLUTION_ICON_Y);
                evolutionArt.lineTo(x - 1.5, EVOLUTION_ICON_Y + 2.2);
                evolutionArt.stroke();
            }
        }

        const footer = uiNode(this.controls, 'PropsRow');
        this.footerOpacity = footer.addComponent(UIOpacity);
        this.hammerCount = propButton(footer, 'HammerButton', 'HammerCount', HAMMER, '小锤子', 'hammer').badge;
        const shake = propButton(footer, 'ShakeButton', 'ShakeCount', SHAKE, '摇一摇', 'shake');
        this.shakeCount = shake.badge;
        this.shakeIcon = shake.drawing;
        const press = graphics(shake.badge.node.parent!, 'ShakeButtonPressed');
        press.node.setSiblingIndex(0);
        fillBox(press, 0, -3, SHAKE.w - 6, 49, 12, '#F3DEAB');
        this.shakePressed = press.node;
        this.shakePressed.active = false;
        this.swapCount = propButton(footer, 'SwapButton', 'SwapCount', SWAP, '换一位', 'swap').badge;
        this.cancelHammerButton = flatButton(footer, 'CancelHammerButton', HAMMER, '取消消除', false, 56).node.parent!;
        this.cancelHammerButton.active = false;
        this.propNotice = labelAt(this.controls, 'PropNotice', '', 0, -264, 336, 12, FROG_DARK, true);
        this.propNotice.node.active = false;

        this.overlay = uiNode(parent, 'GameOver');
        this.endPanel = graphics(this.overlay, 'FinishedBackdrop');
        this.drawModal(this.endPanel, 326, END_MODAL_HEIGHT, END_MODAL_Y);
        const endArt = graphics(this.overlay, 'FinishedCards');
        star(endArt, -130, 211, 6, '#eaba61');
        star(endArt, 128, 211, 6, '#ee923d');
        labelAt(this.overlay, 'FinishedTitle', '奶家军挤爆啦！', 0, 209, 252, 30, INK, true);
        labelAt(this.overlay, 'FinishedReason', '堆叠持续越线', 0, 177, 242, 13, MUTED);
        fillBox(endArt, -72, 126, 132, 64, 15, '#fff1d7');
        fillBox(endArt, 72, 126, 132, 64, 15, FROG_LIGHT);
        labelAt(this.overlay, 'FinishedScoreLabel', '本局分数', -72, 141, 115, 12, MUTED, true);
        labelAt(this.overlay, 'FinishedBestLabel', '历史最高', 72, 141, 115, 12, FROG_DARK, true);
        this.endScore = labelAt(this.overlay, 'FinishedScore', '', -72, 114, 120, 26, INK, true);
        this.endBest = labelAt(this.overlay, 'FinishedBest', '', 72, 114, 120, 23, FROG_DARK, true);
        const recordArtRound = graphics(this.overlay, 'FinishedRecordBadge');
        this.endRecord = recordArtRound.node;
        fillBox(recordArtRound, -83, 81, 106, 20, 10, '#FFD98D');
        labelAt(this.endRecord, 'FinishedRecordText', '刷新历史最高', -83, 81, 100, 11, ORANGE_INK, true);
        this.endRecord.active = false;
        this.endBellyGroup = uiNode(this.overlay, 'FinishedBellySummary');
        labelAt(this.endBellyGroup, 'FinishedBellyLaughLabel', '本局捧腹', -48, 81, 53, 10, MUTED, true);
        this.endBellyStat = labelAt(this.endBellyGroup, 'FinishedBellyLaughStat', '', 4, 81, 58, 22, FROG_DARK, true);
        this.endBellyRecord = labelAt(this.endBellyGroup, 'FinishedBellyLaughRecord', '', 67, 81, 76, 11, MUTED, true);
        fillBox(endArt, 0, 36, 277, 62, 15, '#FFF0D8');
        labelAt(this.overlay, 'FinishedFruitLabel', '最高合成角色', 21, 54, 145, 12, MUTED, true);
        this.endFruit = labelAt(this.overlay, 'FinishedFruit', '', 21, 36, 161, 18, INK, true);
        labelAt(this.overlay, 'FinishedMergesLabel', '合成', -29, 16, 34, 11, MUTED);
        this.endMerges = labelAt(this.overlay, 'FinishedMerges', '', -2, 16, 32, 11, INK, true);
        labelAt(this.overlay, 'FinishedComboLabel', '连击', 38, 16, 32, 11, MUTED);
        this.endCombo = labelAt(this.overlay, 'FinishedCombo', '', 68, 16, 39, 11, INK, true);
        this.endFruitIcon = uiNode(this.overlay, 'FinishedFruitIcon');
        this.endFruitIcon.setPosition(-106, 36);
        const discoveriesArt = graphics(this.overlay, 'FinishedDiscoveries');
        this.endDiscoveries = discoveriesArt.node;
        fillBox(discoveriesArt, 0, -56, 277, 91, 15, FROG_LIGHT);
        labelAt(this.endDiscoveries, 'FinishedDiscoveriesTitle', '本局新成员', 0, -26, 211, 13, FROG_DARK, true);
        this.endDiscoveryRoles = uiNode(this.endDiscoveries, 'FinishedDiscoveryRoles');
        this.endDiscoveries.active = false;
        this.endActions = uiNode(this.overlay, 'FinishedActions');
        flatButton(this.endActions, 'GameOverRestart', MODAL_RESTART, '再来一局', true);
        flatButton(this.endActions, 'SettlementAlbumButton', MODAL_ALBUM, '查看奶家族谱');
        flatButton(this.endActions, 'SettlementShareButton', MODAL_SUMMARY_SHARE, '分享本局', false, 42);
        this.endShareStatus = labelAt(this.endActions, 'SettlementShareStatus', '', 0, -312, 270, 10, MUTED);
        this.overlay.active = false;

        this.confirm = uiNode(parent, 'RestartConfirm');
        this.modalArt(this.confirm, 315, 189);
        labelAt(this.confirm, 'ConfirmRestartTitle', '重新开始这一局？', 0, 48, 270, 25, INK, true);
        labelAt(this.confirm, 'ConfirmRestartDescription', '本局进度会清空，族谱和最高分会保留', 0, 10, 273, 13, MUTED);
        flatButton(this.confirm, 'ConfirmRestartButton', CONFIRM, '确认重开', true, 48);
        flatButton(this.confirm, 'CancelRestartButton', CANCEL, '返回设置', false, 48);
        this.confirm.active = false;

        this.album = uiNode(parent, 'RoleAlbum');
        const albumArt = this.modalArt(this.album, 350, 454);
        labelAt(this.album, 'AlbumTitle', '奶家族谱', 0, 181, 280, 29, INK, true);
        this.albumProgress = labelAt(this.album, 'AlbumProgress', '', 0, 153, 270, 11, MUTED, true);
        for (const rank of NAIWA_RANKS) {
            const item = uiNode(this.album, 'AlbumRole' + rank);
            const { x, y, w, h } = roleCard(rank);
            item.setPosition(x, y);
            fillBox(albumArt, x, y, w, h, 14, rank === 8 ? FROG_LIGHT : '#fff1dc');
            circle(albumArt, x - 45, y + 5, 23, '#fff9e7');
            const portrait = uiNode(item, 'FamilyPortrait');
            portrait.setPosition(-45, 5);
            theme.mount(portrait, rank, 21);
            labelAt(item, 'RoleLevel', `Lv.${rank}`, -45, -27, 38, 10, MUTED, true);
            labelAt(item, 'RoleName', NAIWA_CHARACTERS[rank].name, 26, 16, 83, 15, INK, true);
            this.albumStates.push(labelAt(item, 'DiscoveryState', '', 26, -1, 83, 11, MUTED, true));
            const description = labelAt(item, 'RoleDescription', NAIWA_CHARACTERS[rank].description, 24, -19, 87, 10, MUTED);
            description.node.getComponent(UITransform)!.setContentSize(87, 26);
        }
        this.albumClose = button(this.album, 'CloseAlbumButton', CLOSE_ALBUM, '返回游戏', true, true);
        this.album.active = false;

        this.roleDetail = uiNode(parent, 'RoleDetail');
        const detailArt = this.modalArt(this.roleDetail, 326, 422);
        circle(detailArt, 0, 53, 69, '#edf2d8');
        star(detailArt, -89, 75, 7, '#97b66c');
        star(detailArt, 91, 19, 6, ORANGE);
        fillBox(detailArt, 0, -109, 267, 61, 15, '#f6edda');
        this.detailHeading = labelAt(this.roleDetail, 'RoleDetailTitle', '', 0, 153, 258, 28, INK, true);
        this.detailPortrait = uiNode(this.roleDetail, 'RoleDetailPortrait');
        this.detailPortrait.setPosition(0, 53);
        this.detailPerformance = new NaiwaRolePerformance(this.detailPortrait, theme, 55);
        this.detailPrompt = labelAt(this.roleDetail, 'RoleDetailReplay', '点它再演一次', 0, -27, 148, 12, FROG_DARK, true);
        this.detailDescription = labelAt(this.roleDetail, 'RoleDetailDescription', '', 0, -58, 273, 13, MUTED);
        this.detailDate = labelAt(this.roleDetail, 'RoleDetailDate', '', 0, -97, 246, 13, MUTED);
        this.detailCount = labelAt(this.roleDetail, 'RoleDetailCount', '', 0, -121, 246, 13, MUTED);
        button(this.roleDetail, 'CloseRoleButton', CLOSE_DETAIL, '返回族谱', true, true);
        this.roleDetail.active = false;

        this.settings = uiNode(parent, 'FeedbackSettings');
        const settingsHeight = this.showPalettePanel ? REVIEW_SETTINGS_HEIGHT : 445;
        this.settingsMain = uiNode(this.settings, 'SettingsMain');
        const settingsArt = this.modalArt(this.settingsMain, 326, settingsHeight);
        labelAt(this.settingsMain, 'SettingsTitle', this.showPalettePanel ? '声音与震动' : '设置',
            this.showPalettePanel ? -39 : 0, this.showPalettePanel ? 267 : 184, this.showPalettePanel ? 164 : 252, 26, INK, true);
        const names = ['MusicToggle', 'EffectsToggle', 'VibrationToggle'];
        for (let index = 0; index < FEEDBACK_ROWS.length; index++) {
            const row = FEEDBACK_ROWS[index];
            const y = this.settingRowY(row.y);
            fillBox(settingsArt, 0, y, 277, this.showPalettePanel ? 46 : 54, 14, '#f6edda');
            labelAt(this.settingsMain, names[index] + 'Label', row.text, -65, y, 111, 15, INK, true);
            this.preferenceLabels.push(button(this.settingsMain, names[index],
                { x: 85, y, w: 86, h: 39 }, '开启', true, true));
        }
        this.hapticsStatus = this.showPalettePanel
            ? labelAt(this.settingsMain, 'HapticsStatus', '点击测试短震', 0, 62, 280, 13, MUTED, true)
            : null;
        this.frameDiagnostics = this.showPalettePanel ? diagnosticLabel(this.settingsMain, 'FrameDiagnostics', -251, 32) : null;
        this.hapticsDiagnostics = this.showPalettePanel ? diagnosticLabel(this.settingsMain, 'HapticsDiagnostics', -180, 42, 11, 13) : null;
        this.shareDiagnostics = this.showPalettePanel ? diagnosticLabel(this.settingsMain, 'ShareDiagnostics', -219, 30, 11, 13) : null;
        this.hapticsDetailPanel = this.showPalettePanel ? uiNode(this.settings, 'HapticsDetailPanel') : null;
        this.hapticsDetail = this.hapticsDetailPanel ? diagnosticLabel(this.hapticsDetailPanel, 'HapticsDetail', 2, 455, 14, 21) : null;
        this.hapticsDetailNumber = this.hapticsDetailPanel
            ? labelAt(this.hapticsDetailPanel, 'HapticsDetailPage', '', 0, -245, 190, 13, MUTED) : null;
        this.hapticsDetailNext = this.hapticsDetailPanel
            ? flatButton(this.hapticsDetailPanel, 'HapticsDetailNextButton', REVIEW_DETAIL_NEXT, '下一页').node.parent : null;
        if (this.showPalettePanel) {
            const test = flatButton(this.settingsMain, 'TestHapticsButton', REVIEW_HAPTICS, '测试震动', false, 42);
            this.hapticsButtonStates.push(test.node.parent!.addComponent(UIOpacity));
            const direct = flatButton(this.settingsMain, 'HapticsDirectButton', REVIEW_HAPTICS_DIRECT, '直测短震', false, 42);
            this.hapticsButtonStates.push(direct.node.parent!.addComponent(UIOpacity));
            flatButton(this.settingsMain, 'ShareProbeButton', REVIEW_SHARE, '封面分享', false, 42);
            flatButton(this.settingsMain, 'ShareDirectButton', REVIEW_SHARE_DIRECT, '直调分享', false, 42);
            flatButton(this.settingsMain, 'HapticsDetailButton', REVIEW_DETAIL, '诊断详情', false, 42);
            this.drawPalettePanel();
        }
        if (this.hapticsDetailPanel && this.hapticsDetail) {
            const detailArt = graphics(this.hapticsDetailPanel, 'HapticsDetailBackground');
            detailArt.node.setSiblingIndex(0);
            fillBox(detailArt, 0, 0, 326, REVIEW_SETTINGS_HEIGHT, 28, CREAM);
            fillBox(detailArt, 0, REVIEW_SETTINGS_HEIGHT / 2 - 18, 46, 4, 2, '#edac66');
            labelAt(this.hapticsDetailPanel, 'HapticsDetailTitle', '诊断详情', 0, 267, 252, 26, INK, true);
            this.hapticsDetail.horizontalAlign = Label.HorizontalAlign.LEFT;
            this.hapticsDetail.verticalAlign = Label.VerticalAlign.TOP;
            flatButton(this.hapticsDetailPanel, 'CloseHapticsDetailButton', CLOSE_REVIEW_SETTINGS, '返回设置', true);
            this.renderHapticsDetail();
            this.hapticsDetailPanel.active = false;
        }
        flatButton(this.settingsMain, 'ShowRulesButton', this.showRulesBox, '玩法说明', false, this.showPalettePanel ? 42 : 46);
        flatButton(this.settingsMain, 'CloseSettingsButton', this.closeSettingsBox, '返回游戏', true);
        flatButton(this.settingsMain, 'RestartButton', this.restartSettingsBox, '重新开始');
        this.rulesPanel = this.buildRulesPanel(this.settings);
        this.settings.active = false;

        this.supplyPanel = this.adsEnabled ? this.buildRewardPanel(parent, false) : null;
        this.revivePanel = this.adsEnabled ? this.buildRewardPanel(parent, true) : null;
        this.friendsPanel = this.friendsEnabled ? this.buildFriendsPanel(parent) : null;
        this.friendsRankSurface = this.friendsPanel?.surface ?? null;
        this.renderFriendsPanel();
    }

    setDiscoveredRanks(ranks: readonly FruitRank[]): void {
        for (let index = 0; index < this.discoveryMarks.length; index++) {
            const discovered = ranks.some(rank => rank === index + 1);
            this.discoveryMarks[index].active = discovered;
            this.albumStates[index].string = discovered ? '已发现' : '待进化';
            this.albumStates[index].color = paint(discovered ? '#3d7447' : MUTED);
        }
        this.albumButtonLabel.string = `奶家族谱 ${ranks.length}/${FRUITS.length}`;
        this.albumProgress.string = `已发现 ${ranks.length} / ${FRUITS.length} 位成员 · 点角色查看`;
        const nextRank = NAIWA_RANKS.find(rank => !ranks.includes(rank));
        this.collectionGoal.string = nextRank === undefined ? '家族集齐 · 挑战个人最高分' : `下一位目标 · 合成${NAIWA_CHARACTERS[nextRank].name}`;
        this.collectionGoal.color = paint(nextRank === undefined ? FROG_DARK : MUTED);
    }

    present(score: string, best: string, ended: boolean, stats: RoundViewStats = CHECKED, settlement?: RoundSettlement): void {
        if (ended && this.ended) return;
        const previousScore = this.score.string;
        const longScore = showHudScore(this.score, score, false);
        showHudScore(this.best, best, true);
        if (this.score.string !== previousScore && score !== '0' && !ended) {
            this.scorePulse = longScore ? 0 : .24;
            if (longScore) this.score.node.setScale(1, 1, 1);
        }
        if (this.shownRank !== stats.highestRank) {
            this.shownRank = stats.highestRank;
            this.evolutionHighlight.clear();
            if (this.shownRank > 0) {
                circle(this.evolutionHighlight, this.evolutionX(this.shownRank), EVOLUTION_ICON_Y, 14, '#E1C797');
                circle(this.evolutionHighlight, this.evolutionX(this.shownRank), EVOLUTION_ICON_Y, 12.7, '#FFF6DD');
            }
        }
        if (this.ended !== ended) {
            this.ended = ended;
            if (ended) {
                this.setRestartConfirmation(false);
                this.setAlbumOpen(false);
                this.setSettingsOpen(false);
                this.renderSettlement(settlement ?? { score, best, newRecord: false, highestMergedRank: null, newlyDiscoveredRanks: [] }, stats);
            }
            this.overlay.active = ended;
            this.syncControls();
            if (!ended) this.resetFeedback();
        }
    }

    private renderSettlement(settlement: RoundSettlement, stats: RoundViewStats): void {
        this.endScore.string = formatScore(settlement.score);
        this.endBest.string = formatScore(settlement.best);
        this.endRecord.active = settlement.newRecord;
        const laughs = settlement.bellyLaughs ?? this.p2.bellyLaughs;
        const record = settlement.bellyLaughRecord ?? this.p2.bellyLaughRecord;
        this.endBellyGroup.setPosition(settlement.newRecord ? 36 : 0, 0);
        this.endBellyStat.string = `×${formatScore(String(laughs))}`;
        this.endBellyRecord.string = `最佳 ×${formatScore(String(record))}${settlement.newBellyLaughRecord ? ' · 新高' : ''}`;
        this.endMerges.string = String(stats.mergeCount);
        this.endCombo.string = '×' + stats.maxCombo;
        const rank = settlement.highestMergedRank;
        if (this.endFruitArt) {
            this.endFruitArt.active = false;
            this.endFruitArt.destroy();
        }
        this.endFruitIcon.active = rank !== null;
        this.endFruitArt = rank === null ? null : this.theme.mount(this.endFruitIcon, rank, 22);
        this.endFruit.string = rank === null ? '尚未合成角色' : `Lv.${rank} ${NAIWA_CHARACTERS[rank].name}`;

        for (const portrait of this.endDiscoveryRoles.children.slice()) {
            portrait.active = false;
            portrait.destroy();
        }
        const ranks = settlement.newlyDiscoveredRanks;
        const spacing = Math.min(58, 267 / Math.max(1, ranks.length));
        for (const [index, discovered] of ranks.entries()) {
            const role = uiNode(this.endDiscoveryRoles, `FinishedDiscoveryRole${discovered}`);
            role.setPosition((index - (ranks.length - 1) / 2) * spacing, -58);
            this.theme.mount(role, discovered, Math.min(17, (spacing - 8) / 2));
            labelAt(role, `FinishedDiscoveryName${discovered}`, NAIWA_CHARACTERS[discovered].name, 0, -25, spacing, 11, FROG_DARK, true);
        }
        const hasDiscoveries = ranks.length > 0;
        this.endDiscoveries.active = hasDiscoveries;
        const offset = hasDiscoveries ? 0 : COMPACT_RESULT_OFFSET;
        this.endActions.setPosition(0, offset);
        this.drawModal(this.endPanel, 326, END_MODAL_HEIGHT - offset, END_MODAL_Y + offset / 2);
    }

    aim(x: number, rank: FruitRank | null, nextRank: FruitRank, dangerProgress = 0, warningActive = dangerProgress > 0,
        maxDropRadius = FRUITS[FRUITS.length - 1].radius): void {
        const hintY = Math.max(ARENA.dangerY + 13, ARENA.waitingY - maxDropRadius - 15);
        if (this.dropHint.node.position.y !== hintY) this.dropHint.node.setPosition(HINT_X, hintY);
        if (nextRank !== this.previewRank) {
            this.previewArt?.destroy();
            this.previewRank = nextRank;
            this.previewArt = this.theme.mountThumbnail(this.next, nextRank, 12);
            this.nextName.string = NAIWA_CHARACTERS[nextRank].name;
        }
        if (rank !== this.ghostRank) {
            if (this.ghostMount) {
                this.ghostMount.active = false;
                this.ghostMount.destroy();
            }
            this.ghostRank = rank;
            this.ghostMount = rank === null ? null : uiNode(this.waiting, 'WaitingRoleVisual');
            this.ghostArt = rank === null || !this.ghostMount ? null
                : this.theme.mount(this.ghostMount, rank, FRUITS[rank - 1].radius, false, true);
            this.breathPhase = 0;
            this.waiting.active = rank !== null;
            this.guideX = Number.NaN;
        }
        this.guide.node.active = rank !== null;
        if (rank !== null) {
            this.waiting.setPosition(x, ARENA.waitingY);
            if (Math.abs(x - this.guideX) > .3 || Number.isNaN(this.guideX)) {
                this.guideX = x;
                this.redrawGuide(x, FRUITS[rank - 1].radius);
            }
        }
        this.redrawDanger(dangerProgress, warningActive);
    }

    setArenaPalette(id: ArenaPaletteId): void {
        if (id === this.arenaPalette) return;
        this.arenaPalette = id;
        this.theme.setArenaPalette(id);
        this.drawArena();
        if (this.ghostRank !== null && Number.isFinite(this.guideX)) this.redrawGuide(this.guideX, FRUITS[this.ghostRank - 1].radius);
        this.drawDangerLine();
        this.redrawDanger(this.dangerProgress, this.dangerActive, true);
        this.updatePaletteLabels();
    }

    setSettingsOpen(open: boolean): void {
        this.settingsOpen = open && !this.ended;
        if (!this.settingsOpen) this.setRulesOpen(false);
        this.settings.active = this.settingsOpen;
        this.syncControls();
    }

    setRulesOpen(open: boolean): void {
        const show = open && this.settingsOpen;
        this.rulesPanel.active = show;
        if (this.hapticsDetailPanel) this.hapticsDetailPanel.active = false;
        this.settingsMain.active = !show;
    }

    setTutorial(progress: TutorialProgress): void {
        const previous = this.tutorial;
        if (previous?.drop === progress.drop && previous.merge === progress.merge && previous.danger === progress.danger) return;
        this.tutorial = progress;
        if (progress.danger) {
            this.tutorialDangerLeft = 0;
            this.tutorialDangerSeen = false;
        } else if (!previous || previous.danger) {
            this.tutorialDangerLeft = DANGER_TUTORIAL_SECONDS;
        }
        this.dropHint.string = progress.drop ? MERGE_HINT : HINT;
        this.refreshTutorial();
    }

    consumeDangerTutorialSeen(): boolean {
        const seen = this.tutorialDangerSeen;
        this.tutorialDangerSeen = false;
        return seen;
    }

    private refreshTutorial(): void {
        if (!this.tutorial) return;
        const boardVisible = this.tutorialBoardActive && this.controls.active && !this.selectingHammer && !this.p2.shaking;
        this.dropHint.node.active = boardVisible && (!this.tutorial.drop || !this.tutorial.merge);
        const dangerVisible = boardVisible && this.tutorialDangerLeft > 0 && !this.dangerActive;
        this.dangerTutorial.node.active = dangerVisible;
        this.dangerLabel.node.active = !dangerVisible;
    }

    private buildRulesPanel(parent: Node): Node {
        const panel = uiNode(parent, 'RulesPanel');
        const art = this.modalArt(panel, 326, 445);
        labelAt(panel, 'RulesTitle', '玩法说明', 0, 175, 252, 26, INK, true);
        const rules = [
            { name: 'RuleDrop', y: 104, title: '左右拖动，松手投放', text: '按住游戏区左右移动角色。' },
            { name: 'RuleMerge', y: 16, title: '同级相撞就合成', text: '每次合成获得分数。\n双奶蛙相撞会消除并触发捧腹大笑。' },
            { name: 'RuleDanger', y: -72, title: '守住危险线', text: `参与堆叠的角色碰撞圆上缘\n持续越线 ${DANGER_SECONDS} 秒，本局结束。` },
        ];
        for (const { name, y, title: ruleTitle, text } of rules) {
            fillBox(art, 0, y, 276, 76, 14, '#f6edda');
            labelAt(panel, name + 'Title', ruleTitle, 0, y + 20, 250, 17, FROG_DARK, true);
            const description = diagnosticLabel(panel, name, y - 10, 36, 14, 19);
            description.string = text;
        }
        flatButton(panel, 'CloseRulesButton', CLOSE_RULES, '返回设置', true, 48);
        panel.active = false;
        return panel;
    }

    setHapticsStatus(message: string): void {
        if (this.hapticsStatus && this.hapticsStatus.string !== message) this.hapticsStatus.string = message;
    }

    setHapticsBusy(busy: boolean): void {
        if (this.hapticsBusy === busy) return;
        this.hapticsBusy = busy;
        for (const button of this.hapticsButtonStates) button.opacity = busy ? 132 : 255;
    }

    setFrameDiagnostics(text: string): void {
        if (this.frameDiagnostics && this.frameDiagnostics.string !== text) this.frameDiagnostics.string = text;
    }

    setHapticsDiagnostics(text: string): void {
        if (this.hapticsDiagnostics && this.hapticsDiagnostics.string !== text) this.hapticsDiagnostics.string = text;
    }

    setShareDiagnostics(text: string): void {
        if (this.shareDiagnostics && this.shareDiagnostics.string !== text) this.shareDiagnostics.string = text;
    }

    setHapticsDetail(text: string): void {
        if (!this.hapticsDetail || this.hapticsDetailSource === text) return;
        this.hapticsDetailSource = text;
        this.hapticsDetailIndex = 0;
        this.refreshDetailPages();
    }

    setPlaytestSummary(text: string): void {
        if (!this.hapticsDetail || this.playtestSummary === text) return;
        this.playtestSummary = text;
        this.refreshDetailPages();
    }

    private refreshDetailPages(): void {
        const review = this.playtestSummary ? `试玩记录\n${this.playtestSummary}` : '';
        const details = [this.hapticsDetailSource, review].filter(Boolean).join('\n\n');
        this.hapticsDetailPages = detailPages(details || '暂无诊断记录');
        this.hapticsDetailIndex = Math.min(this.hapticsDetailIndex, this.hapticsDetailPages.length - 1);
        this.renderHapticsDetail();
    }

    toggleHapticsDetail(): void {
        if (!this.settingsOpen || this.rulesPanel.active || !this.hapticsDetailPanel) return;
        this.hapticsDetailPanel.active = !this.hapticsDetailPanel.active;
        this.settingsMain.active = !this.hapticsDetailPanel.active;
    }

    nextHapticsDetail(): void {
        if (!this.hapticsDetailPanel?.active || this.hapticsDetailPages.length < 2) return;
        this.hapticsDetailIndex = (this.hapticsDetailIndex + 1) % this.hapticsDetailPages.length;
        this.renderHapticsDetail();
    }

    private renderHapticsDetail(): void {
        if (!this.hapticsDetail || !this.hapticsDetailNumber || !this.hapticsDetailNext) return;
        this.hapticsDetail.string = this.hapticsDetailPages[this.hapticsDetailIndex];
        const total = this.hapticsDetailPages.length;
        this.hapticsDetailNumber.string = total > 1 ? `${this.hapticsDetailIndex + 1} / ${total}` : '';
        this.hapticsDetailNext.active = total > 1;
    }

    setPreferences(preferences: FeedbackPreferences): void {
        for (let index = 0; index < FEEDBACK_ROWS.length; index++) {
            const row = FEEDBACK_ROWS[index];
            const label = this.preferenceLabels[index];
            label.string = preferences[row.key] ? '开启' : '关闭';
            label.color = paint(preferences[row.key] ? '#fffdf9' : '#dce9d1');
        }
    }

    showRoleDetail(rank: FruitRank | null, record?: RoleRecord): void {
        if (rank !== null && !this.albumOpen) return;
        this.detailPerformance.select(rank);
        this.detailRank = rank;
        this.roleDetail.active = rank !== null;
        this.album.active = this.albumOpen && rank === null;
        if (rank === null) return;
        this.detailHeading.string = `Lv.${rank} ${NAIWA_CHARACTERS[rank].name}`;
        this.detailDescription.string = ROLE_PERSONALITIES[rank];
        const discovered = this.discoveryMarks[rank - 1].active;
        const time = discovered ? formatDiscoveryTime(record?.firstDiscoveredAt ?? null) : '尚未发现';
        this.detailDate.string = `首次发现 · ${time}`;
        this.detailCount.string = `累计合成 · ${formatScore(String(record?.mergeCount ?? 0))} 次`;
        this.detailPrompt.string = '点它再演一次';
    }

    playRoleDetail(): boolean {
        return this.detailPerformance.play();
    }

    stopPerformances(): void {
        this.detailPerformance.stop();
        this.doubleFrogPerformance.stop();
        this.doubleFrogHost.active = false;
        if (this.doubleCelebration) {
            this.celebrationLeft = 0;
            this.doubleCelebration = false;
            this.drawCelebration(0);
        }
        if (this.toastPriority === 3) {
            this.toastLeft = 0;
            this.toastPriority = 0;
            this.showHint();
        }
    }

    setSaveStatus(message: string): void {
        if (this.saveMessage === message) return;
        this.saveMessage = message;
        if (this.toastLeft === 0) this.showHint();
    }

    setP2State(state: P2ViewState): void {
        const previous = this.p2;
        this.p2 = state;
        this.setProps(state.hammerRemaining, state.swapRemaining, state.selectingHammer);
        if (previous.hammerRemaining !== state.hammerRemaining || previous.shakeRemaining !== state.shakeRemaining
            || previous.shakeTrial !== state.shakeTrial || previous.canSupplyHammer !== state.canSupplyHammer
            || previous.canSupplyShake !== state.canSupplyShake || previous.rewardMode !== state.rewardMode) {
            this.updateSupply(this.hammerCount, state.hammerRemaining, state.canSupplyHammer, false);
            this.updateSupply(this.shakeCount, state.shakeRemaining, state.canSupplyShake, state.shakeTrial);
        }
        if (previous.shaking !== state.shaking) {
            this.footerOpacity.opacity = state.shaking ? 203 : 255;
            this.shakeAccent.active = state.shaking;
            this.shakePressed.active = state.shaking;
            this.shakeAccentAge = 0;
            this.shakeAccent.setPosition(0, 0);
            this.shakeIcon.setPosition(0, state.shaking ? 3 : 7);
            this.shakeIcon.angle = 0;
            if (state.shaking) {
                this.shakeAccentOpacity.opacity = 200;
                this.showPropNotice('摇起来！');
            } else if (this.propNotice.string === '摇起来！') this.showPropNotice('');
            this.refreshTutorial();
        }
        if (previous.bellyLaughs !== state.bellyLaughs) this.bellyLaughCount.string = `×${formatScore(String(state.bellyLaughs))}`;
        if (previous.summaryShareStatus !== state.summaryShareStatus) this.endShareStatus.string = state.summaryShareStatus ?? '';
        if (previous.rewardOffer !== state.rewardOffer || previous.rewardMode !== state.rewardMode
            || previous.rewardBusy !== state.rewardBusy || previous.rewardMessage !== state.rewardMessage) {
            this.renderRewardOffer();
        }
        const friendsChanged = this.friendsEnabled && previous.friendsOpen !== state.friendsOpen;
        if (this.friendsEnabled && (friendsChanged || previous.friendsStatus !== state.friendsStatus)) this.renderFriendsPanel();
        if (friendsChanged || (this.adsEnabled && previous.rewardOffer !== state.rewardOffer)) {
            if ((this.friendsEnabled && state.friendsOpen) || (this.adsEnabled && state.rewardOffer)) this.showPropNotice('');
            this.syncControls();
        }
    }

    private buildFriendsPanel(parent: Node): FriendsPanel {
        const node = uiNode(parent, 'FriendsRankPanel');
        const art = node.addComponent(Graphics);
        const heading = labelAt(node, 'FriendsRankTitle', '好友排行', 0, 120, 255, 28, INK, true);
        const surface = uiNode(node, 'FriendsRankSurface');
        surface.setPosition(0, 25);
        surface.getComponent(UITransform)!.setContentSize(284, 426);
        const status = diagnosticLabel(node, 'FriendsRankStatus', 39, 58, 16, 22);
        const primary = flatButton(node, 'FriendsRankActionButton', FRIENDS_ACTION, '', true, 50);
        const close = flatButton(node, 'CloseFriendsButton', CLOSE_FRIENDS, '返回游戏', false, 50);
        return { node, art, heading, surface, status, primary, close };
    }

    private renderFriendsPanel(): void {
        const panel = this.friendsPanel;
        if (!panel) return;
        const status = this.p2.friendsStatus ?? 'closed';
        const copy = FRIENDS_COPY[status];
        const live = status === 'live';
        const buttons = this.friendsButtonBoxes(status);
        this.drawModal(panel.art, 326, live ? 688 : 346);
        panel.heading.node.setPosition(0, live ? 267 : 117);
        panel.surface.active = live;
        panel.status.string = copy.message;
        panel.status.node.active = !live;
        panel.primary.string = copy.label ?? '';
        panel.primary.node.parent!.setPosition(buttons.primary.x, buttons.primary.y);
        panel.primary.node.parent!.active = !!copy.action;
        panel.close.node.parent!.setPosition(buttons.close.x, buttons.close.y);
        panel.node.active = this.p2.friendsOpen;
    }

    private friendsButtonBoxes(status: FriendsRankStatus): { primary: Box; close: Box } {
        if (status === 'live') return { primary: FRIENDS_LIVE_ACTION, close: CLOSE_FRIENDS_LIVE };
        return { primary: FRIENDS_ACTION, close: FRIENDS_COPY[status].action ? CLOSE_FRIENDS : CLOSE_FRIENDS_ONLY };
    }

    playBellyIncrement(): void {
        this.bellyIncrementLeft = BELLY_INCREMENT_SECONDS;
        this.bellyIncrement.node.setPosition(BELLY_X + 33, SCOREBAR_Y - 4);
        this.bellyIncrementOpacity.opacity = 255;
        this.bellyIncrement.node.active = true;
    }

    private resetBellyIncrement(): void {
        this.bellyIncrementLeft = 0;
        this.bellyIncrement.node.active = false;
        this.bellyLaughCount.node.setScale(1, 1, 1);
    }

    private updateSupply(label: Label, uses: number, canSupply: boolean, trial: boolean): void {
        this.updatePropCount(label, uses);
        if (uses > 0) {
            if (trial && this.adsEnabled) label.string = `免费×${uses}`;
            return;
        }
        if (!this.adsEnabled || !canSupply) return;
        const mode = this.p2.rewardMode;
        label.string = mode === 'video' ? '视频' : mode === 'simulation' ? '模拟' : '0';
        label.node.parent!.getComponent(UIOpacity)!.opacity = mode === 'unavailable' ? 208 : 255;
    }

    private buildRewardPanel(parent: Node, revive: boolean): RewardPanel {
        const node = uiNode(parent, revive ? 'ReviveOffer' : 'P2RewardOffer');
        this.modalArt(node, 326, 334);
        labelAt(node, revive ? 'ReviveTitle' : 'SupplyTitle', revive ? '还能继续这局' : '补充道具', 0, 108, 244, 26, INK, true);
        const description = diagnosticLabel(node, revive ? 'ReviveDescription' : 'SupplyDescription', 54, 52, 14, 18);
        const primary = flatButton(node, revive ? 'WatchReviveButton' : 'ConfirmRewardButton', REWARD_ACCEPT, '', true);
        const secondary = flatButton(node, revive ? 'FinishRoundButton' : 'CancelRewardButton', REWARD_DECLINE,
            revive ? '结束本局' : '取消', false, 55);
        primary.node.parent!.addComponent(UIOpacity);
        secondary.node.parent!.addComponent(UIOpacity);
        const feedback = labelAt(node, revive ? 'ReviveStatus' : 'SupplyStatus', '', 0, -143, 281, 12, MUTED);
        node.active = false;
        return { node, description, primary, secondary, feedback };
    }

    private renderRewardOffer(): void {
        if (!this.supplyPanel || !this.revivePanel) return;
        const { rewardOffer, rewardBusy, rewardMode, rewardMessage } = this.p2;
        this.supplyPanel.node.active = rewardOffer === 'hammer' || rewardOffer === 'shake';
        this.revivePanel.node.active = rewardOffer === 'revive';
        if (!rewardOffer) return;
        const revive = rewardOffer === 'revive';
        const panel = revive ? this.revivePanel : this.supplyPanel;
        const prop = rewardOffer === 'hammer' ? '小锤子' : '摇一摇';
        panel.description.string = revive ? '清理容器上层，保留这局的分数与进度。'
            : `完整观看后，本局补充 1 次${prop}。`;
        if (rewardBusy) panel.primary.string = '等待视频回执…';
        else if (rewardMode === 'unavailable') panel.primary.string = '视频暂不可用';
        else if (rewardMode === 'simulation') panel.primary.string = revive ? '开发模拟 · 清理上层并继续' : '开发模拟 · 补充 1 次';
        else panel.primary.string = revive ? '看视频，清理上层并继续' : `播放视频，补充 1 次${prop}`;
        panel.primary.node.parent!.getComponent(UIOpacity)!.opacity = rewardBusy || rewardMode === 'unavailable' ? 152 : 255;
        panel.secondary.node.parent!.getComponent(UIOpacity)!.opacity = rewardBusy ? 152 : 255;
        panel.feedback.string = rewardMessage ?? '';
    }

    setProps(hammerRemaining: number, swapRemaining: number, selectingHammer: boolean): void {
        if (this.hammerRemaining !== hammerRemaining) {
            this.hammerRemaining = hammerRemaining;
            this.updatePropCount(this.hammerCount, hammerRemaining);
        }
        if (this.swapRemaining !== swapRemaining) {
            this.swapRemaining = swapRemaining;
            this.updatePropCount(this.swapCount, swapRemaining);
        }
        if (this.selectingHammer !== selectingHammer) {
            this.selectingHammer = selectingHammer;
            this.hammerCount.node.parent!.active = !selectingHammer;
            this.cancelHammerButton.active = selectingHammer;
            this.propNoticeLeft = 0;
            this.refreshPropNotice();
            this.refreshTutorial();
        }
    }

    showPropNotice(text: string): void {
        this.propNoticeLeft = text ? PROP_NOTICE_SECONDS : 0;
        this.propNotice.string = text;
        this.refreshPropNotice();
    }

    private updatePropCount(label: Label, uses: number): void {
        label.string = uses > 0 ? `×${uses}` : '0';
        label.color = paint(uses > 0 ? FROG_DARK : MUTED);
        label.node.parent!.getComponent(UIOpacity)!.opacity = uses > 0 ? 255 : 208;
    }

    private refreshPropNotice(): void {
        if (this.propNoticeLeft === 0) this.propNotice.string = this.selectingHammer ? '点击一只角色消除' : '';
        const visible = this.propNotice.string !== '';
        this.propNotice.node.active = visible;
        this.toast.node.active = !visible;
    }

    announceDiscovery(rank: FruitRank): void {
        if (this.discoveryRank === rank || this.discoveryQueue.includes(rank)) return;
        if (this.discoveryRank !== null && rank < 7) {
            this.discoveryQueue.push(rank);
            return;
        }
        this.showDiscovery(rank);
    }

    private showDiscovery(rank: FruitRank): void {
        this.discoveryRank = rank;
        const topRank = rank === 8;
        const special = rank >= 7;
        const width = special ? 244 : 221;
        const art = this.discoveryArt;
        art.clear();
        fillBox(art, 0, -2, width, 50, 17, topRank ? '#9bb176' : '#db9c55');
        fillBox(art, 0, 0, width, 50, 17, topRank ? FROG_LIGHT : special ? '#ffd9b3' : '#fff4d9');
        circle(art, -83, 0, 19, '#fff9e7');
        if (special) {
            star(art, 102, 11, 7, '#fff8de');
            star(art, 105, -9, 3.5, ORANGE);
        }
        this.discoverySprite?.destroy();
        this.discoverySprite = uiNode(this.discovery, 'DiscoveredPortrait');
        this.discoverySprite.setPosition(-83, 0);
        this.theme.mount(this.discoverySprite, rank, 16, true);
        this.discoveryCaption.string = topRank ? NAIWA_MERGE_TEXT[8] : rank === 7 ? '憋笑冠军到场' : '新成员诞生！';
        this.discoveryCaption.color = paint(topRank ? FROG_DARK : ORANGE_INK);
        this.discoveryName.string = `Lv.${rank} ${NAIWA_CHARACTERS[rank].name}`;
        this.discoveryDuration = topRank ? 2.6 : special ? 2.1 : 1.6;
        this.discoveryLeft = this.discoveryDuration;
        this.discovery.setScale(.92, .92, 1);
        this.discovery.active = true;
        this.record.active = false;
        if (topRank && !this.doubleCelebration) this.celebrationLeft = .94;
    }

    setRestartConfirmation(open: boolean): void {
        this.confirmationOpen = open && !this.ended;
        this.confirm.active = this.confirmationOpen;
        this.syncControls();
    }

    setAlbumOpen(open: boolean): void {
        this.albumOpen = open;
        this.albumClose.string = this.ended ? '返回结算' : '返回游戏';
        this.overlay.active = this.ended && !open;
        this.showRoleDetail(null);
        this.syncControls();
    }

    isReplayPoint(x: number, y: number): boolean {
        return hit(MODAL_RESTART, x, y - this.endActions.position.y);
    }

    private syncControls(): void {
        const commonModal = this.albumOpen || (this.friendsEnabled && this.p2.friendsOpen)
            || (this.adsEnabled && this.p2.rewardOffer !== null);
        this.overlay.active = this.ended && !commonModal;
        this.controls.active = !this.ended && !this.confirmationOpen && !this.settingsOpen && !commonModal;
        this.refreshTutorial();
    }

    celebrateBest(): void {
        this.recordLeft = 2.2;
        this.record.active = !this.discovery.active;
        this.record.setScale(.8, .8, 1);
    }

    resetFeedback(): void {
        this.stopPerformances();
        this.resetBellyIncrement();
        this.propNoticeLeft = 0;
        this.refreshPropNotice();
        this.toastLeft = 0;
        this.toastPriority = 0;
        this.toastGuard = 0;
        this.scorePulse = 0;
        this.score.node.setScale(1, 1, 1);
        this.showHint();
        this.recordLeft = 0;
        this.record.active = false;
        this.discoveryLeft = 0;
        this.discoveryRank = null;
        this.discovery.active = false;
        this.discoveryQueue.length = 0;
        this.celebrationLeft = 0;
        this.drawCelebration(0);
        this.doubleCelebration = false;
        this.bursts.length = 0;
        this.fx.clear();
        for (const floating of this.floaters) {
            floating.active = false;
            floating.node.active = false;
        }
    }

    actionAt(x: number, y: number): GameViewAction | null {
        const { rewardOffer, rewardMode, rewardBusy, friendsOpen, friendsStatus = 'closed', shaking,
            shakeRemaining, canSupplyHammer, canSupplyShake } = this.p2;
        if (this.adsEnabled && rewardOffer) {
            if (rewardBusy) return null;
            if (hit(REWARD_DECLINE, x, y)) return rewardOffer === 'revive' ? 'finishRound' : 'cancelReward';
            if (rewardMode !== 'unavailable' && hit(REWARD_ACCEPT, x, y)) {
                return rewardMode === 'video' ? 'confirmRewardVideo' : 'confirmRewardSimulation';
            }
            return null;
        }
        if (this.friendsEnabled && friendsOpen) {
            const buttons = this.friendsButtonBoxes(friendsStatus);
            if (hit(buttons.close, x, y)) return 'closeFriends';
            return hit(buttons.primary, x, y) ? FRIENDS_COPY[friendsStatus].action ?? null : null;
        }
        if (this.albumOpen) {
            if (this.detailRank !== null) {
                if (hit(CLOSE_DETAIL, x, y)) return 'closeRole';
                return hit(PLAY_DETAIL, x, y) ? 'previewRole' : null;
            }
            if (hit(CLOSE_ALBUM, x, y)) return 'closeAlbum';
            const rank = NAIWA_RANKS.find(candidate => hit(roleCard(candidate), x, y));
            return rank === undefined ? null : `role-${rank}`;
        }
        if (this.ended) {
            if (this.isReplayPoint(x, y)) return 'restart';
            const actionY = y - this.endActions.position.y;
            if (hit(MODAL_ALBUM, x, actionY)) return 'album';
            return hit(MODAL_SUMMARY_SHARE, x, actionY) ? 'shareSummary' : null;
        }
        if (this.settingsOpen) {
            if (this.rulesPanel.active) return hit(CLOSE_RULES, x, y) ? 'closeRules' : null;
            if (this.hapticsDetailPanel?.active) {
                if (hit(CLOSE_REVIEW_SETTINGS, x, y)) return 'toggleHapticsDetail';
                return this.hapticsDetailPages.length > 1 && hit(REVIEW_DETAIL_NEXT, x, y) ? 'nextHapticsDetail' : null;
            }
            if (hit(this.closeSettingsBox, x, y)) return 'closeSettings';
            if (hit(this.restartSettingsBox, x, y)) return 'restart';
            if (hit(this.showRulesBox, x, y)) return 'showRules';
            if (this.showPalettePanel) {
                if (hit(REVIEW_HAPTICS, x, y)) return this.hapticsBusy ? null : 'testHaptics';
                if (hit(REVIEW_HAPTICS_DIRECT, x, y)) return this.hapticsBusy ? null : 'testHapticsDirect';
                if (hit(REVIEW_SHARE, x, y)) return 'testShare';
                if (hit(REVIEW_SHARE_DIRECT, x, y)) return 'testShareDirect';
                if (hit(REVIEW_DETAIL, x, y)) return 'toggleHapticsDetail';
                const choice = PALETTE_BUTTONS.find(option => hit(option.box, x, y));
                if (choice) return `palette-${choice.id}`;
            }
            const rowHalfHeight = this.showPalettePanel ? 23 : 33;
            return FEEDBACK_ROWS.find(row => Math.abs(y - this.settingRowY(row.y)) <= rowHalfHeight && Math.abs(x) <= 139)?.action ?? null;
        }
        if (this.confirmationOpen) {
            if (hit(CONFIRM, x, y)) return 'confirmRestart';
            if (hit(CANCEL, x, y)) return 'cancelRestart';
            return null;
        }
        if (hit(this.settingsBox, x, y)) return 'settings';
        if (shaking) return null;
        if (hit(ALBUM, x, y)) return 'album';
        if (this.friendsBox && hit(this.friendsBox, x, y)) return 'friends';
        if (hit(HAMMER, x, y)) {
            if (this.selectingHammer) return 'cancelHammer';
            return this.adsEnabled && this.hammerRemaining === 0 && canSupplyHammer ? 'requestHammerSupply' : 'hammer';
        }
        if (hit(SHAKE, x, y)) {
            return this.adsEnabled && shakeRemaining === 0 && canSupplyShake ? 'requestShakeSupply' : 'shake';
        }
        if (hit(SWAP, x, y)) return 'swap';
        return null;
    }

    effect(x: number, y: number, rank: FruitRank, combo: number, celebrate: boolean, points?: string, mergeRank = rank): boolean {
        let startedPerformance = false;
        if (celebrate && !this.doubleFrogPerformance.playing) {
            this.doubleFrogPerformance.select(8);
            this.doubleFrogHost.active = true;
            startedPerformance = this.doubleFrogPerformance.play();
            this.celebrationLeft = this.doubleFrogPerformance.durationSeconds;
            this.doubleCelebration = true;
        }
        const advanced = rank >= 6;
        const priority = celebrate ? 3 : combo > 1 ? 2 : 1;
        if (priority > this.toastPriority || (priority === this.toastPriority && this.toastGuard === 0 && combo > 1)) {
            this.toastPriority = priority;
            this.toastGuard = MEME_TIMING.repeatGuard;
            this.toastLeft = celebrate ? this.celebrationLeft : combo > 1 ? MEME_TIMING.combo : MEME_TIMING.ordinary;
            this.toast.string = celebrate ? DOUBLE_FROG_TEXT
                : combo > 1 ? `${COMBO_TEXT} ×${combo} · ${NAIWA_MERGE_TEXT[mergeRank]}` : NAIWA_MERGE_TEXT[mergeRank];
            this.toast.color = paint(celebrate ? FROG_DARK : ORANGE_INK);
        }
        const color = celebrate ? FROG : SPARK[rank - 1];
        const count = celebrate ? 28 : advanced ? 17 : 11;
        const radius = FRUITS[rank - 1].radius;
        const sparks: Spark[] = [];
        for (let index = 0; index < count; index++) {
            const angle = Math.PI * 2 * index / count + rank * .3;
            const force = (celebrate ? 116 : advanced ? 91 : 52) + (index % 4) * 13;
            sparks.push({
                x: x + Math.cos(angle) * radius * .37,
                y: y + Math.sin(angle) * radius * .37,
                dx: Math.cos(angle) * force,
                dy: Math.sin(angle) * force + 32,
                r: (celebrate ? 2.9 : 1.7) + index % 3 * .6,
                color: celebrate ? SPARK[index % SPARK.length] : index % 3 === 0 ? '#f4b64d' : color,
                star: index % 3 === 0 && (celebrate || advanced),
            });
        }
        if (this.bursts.length >= 6) this.bursts.shift();
        this.bursts.push({ x, y, radius, color, sparks, duration: celebrate ? .82 : advanced ? .58 : .44, special: celebrate || advanced, elapsed: 0 });
        if (points !== undefined) this.floatScore(x, y + radius * .38, points, celebrate);
        return startedPerformance;
    }

    update(dt: number, sourceDelta = dt, tutorialBoardActive = true): void {
        if (this.tutorialBoardActive !== tutorialBoardActive) {
            this.tutorialBoardActive = tutorialBoardActive;
            this.refreshTutorial();
        }
        if (this.dangerTutorial.node.activeInHierarchy && this.tutorialDangerLeft > 0) {
            this.tutorialDangerLeft = Math.max(0, this.tutorialDangerLeft - dt);
            if (this.tutorialDangerLeft === 0) {
                this.tutorialDangerSeen = true;
                this.refreshTutorial();
            }
        }
        if (this.ghostArt && !this.ended && !this.confirmationOpen && !this.albumOpen && !this.settingsOpen) {
            this.breathPhase = (this.breathPhase + dt * 2.8) % (2 * Math.PI);
            const breath = 1 + Math.sin(this.breathPhase) * .022;
            this.ghostArt.setScale(breath, 2 - breath, 1);
        }
        this.detailPerformance.update(this.detailPerformance.rank === 8 ? sourceDelta : dt);
        if (this.doubleFrogPerformance.playing) {
            this.doubleFrogPerformance.update(sourceDelta);
            if (!this.doubleFrogPerformance.playing) this.doubleFrogHost.active = false;
        }
        if (this.scorePulse > 0) {
            this.scorePulse = Math.max(0, this.scorePulse - dt);
            const scale = 1 + Math.sin(this.scorePulse / .24 * Math.PI) * .12;
            this.score.node.setScale(scale, scale, 1);
        }
        if (this.bellyIncrementLeft > 0) {
            this.bellyIncrementLeft = Math.max(0, this.bellyIncrementLeft - dt);
            if (this.bellyIncrementLeft === 0) this.resetBellyIncrement();
            else {
                const progress = 1 - this.bellyIncrementLeft / BELLY_INCREMENT_SECONDS;
                this.bellyIncrement.node.setPosition(BELLY_X + 33 + 2 * progress, SCOREBAR_Y - 4 + 20 * progress);
                this.bellyIncrementOpacity.opacity = Math.round(255 * Math.min(1, (1 - progress) * 2));
                const scale = 1 + .13 * Math.sin(Math.PI * Math.min(progress * 1.6, 1));
                this.bellyLaughCount.node.setScale(scale, scale, 1);
            }
        }
        if (this.p2.shaking) {
            this.shakeAccentAge += dt;
            const swing = Math.sin(this.shakeAccentAge * 45);
            this.shakeAccent.setPosition(2.2 * swing, 0);
            this.shakeAccentOpacity.opacity = Math.round(124 + 92 * Math.abs(swing));
            const pressMotion = Math.max(0, 1 - this.shakeAccentAge / .48);
            this.shakeIcon.setPosition(swing * pressMotion * 2.8, 3 + 2.4 * Math.abs(swing) * pressMotion);
            this.shakeIcon.angle = swing * pressMotion * 13;
        }
        this.toastGuard = Math.max(0, this.toastGuard - dt);
        if (this.propNoticeLeft > 0) {
            this.propNoticeLeft = Math.max(0, this.propNoticeLeft - dt);
            if (this.propNoticeLeft === 0) this.refreshPropNotice();
        }
        if (this.toastLeft > 0) {
            this.toastLeft = Math.max(0, this.toastLeft - (this.toastPriority === 3 ? sourceDelta : dt));
            if (this.toastLeft === 0) {
                this.toastPriority = 0;
                this.showHint();
            }
        }
        if (this.discoveryLeft > 0) {
            this.discoveryLeft = Math.max(0, this.discoveryLeft - dt);
            const scale = Math.min(1, .92 + (this.discoveryDuration - this.discoveryLeft) * .72);
            this.discovery.setScale(scale, scale, 1);
            if (this.discoveryLeft === 0) {
                this.discovery.active = false;
                this.discoveryRank = null;
                this.record.active = this.recordLeft > 0;
                const next = this.discoveryQueue.shift();
                if (next !== undefined) this.showDiscovery(next);
            }
        }
        if (this.recordLeft > 0) {
            this.recordLeft = Math.max(0, this.recordLeft - dt);
            const scale = Math.min(1.05, .78 + (2.2 - this.recordLeft) * 2.8);
            this.record.setScale(scale, scale, 1);
            if (this.recordLeft === 0) this.record.active = false;
        }
        if (this.celebrationLeft > 0) {
            this.celebrationLeft = Math.max(0, this.celebrationLeft - (this.doubleCelebration ? sourceDelta : dt));
            this.drawCelebration(this.celebrationLeft);
            if (this.celebrationLeft === 0) this.doubleCelebration = false;
        }
        for (const floating of this.floaters) {
            if (!floating.active) continue;
            floating.elapsed += dt;
            const fraction = floating.elapsed / .82;
            if (fraction >= 1) {
                floating.active = false;
                floating.node.active = false;
                continue;
            }
            floating.opacity.opacity = Math.round(Math.min(1, (1 - fraction) * 2.5) * 255);
            floating.node.setPosition(floating.x, Math.min(221, floating.y + (1 - (1 - fraction) ** 2) * 44));
        }
        if (!this.bursts.length) return;
        this.fx.clear();
        for (let index = this.bursts.length - 1; index >= 0; index--) {
            const burst = this.bursts[index];
            burst.elapsed += dt;
            const fraction = burst.elapsed / burst.duration;
            if (fraction >= 1) { this.bursts.splice(index, 1); continue; }
            const alpha = Math.round((1 - fraction) * 240);
            this.ring(burst, fraction, alpha);
            for (const spark of burst.sparks) {
                const t = burst.elapsed;
                const sx = spark.x + spark.dx * t;
                const sy = spark.y + spark.dy * t - 62 * t * t;
                const radius = spark.r * (1 - fraction * .4);
                if (spark.star) star(this.fx, sx, sy, radius * 1.6, spark.color, alpha);
                else circle(this.fx, sx, sy, radius, spark.color, alpha);
            }
        }
    }

    private evolutionX(rank: number): number { return (rank - 4.5) * 40.4; }

    private showHint(): void {
        this.toast.string = this.saveMessage;
        this.toast.color = paint(ORANGE_INK);
    }

    private drawCelebration(remaining: number): void {
        const g = this.celebration;
        g.clear();
        const laugh = this.doubleCelebration && remaining > .28;
        this.laughLeft.node.active = laugh;
        this.laughRight.node.active = laugh;
        if (remaining === 0) return;
        const time = (this.doubleCelebration ? this.doubleFrogPerformance.durationSeconds : .94) - remaining;
        const alpha = Math.round(Math.min(1, remaining * 2.1) * 210);
        if (laugh) {
            const shake = Math.sin(time * 19) * 8;
            this.laughLeft.node.angle = -13 + shake;
            this.laughRight.node.angle = 13 - shake;
        }
        const count = this.doubleCelebration ? 23 : 15;
        for (let index = 0; index < count; index++) {
            const side = index % 2 === 0 ? -1 : 1;
            const x = side * (155 - index % 4 * 5 + Math.sin(time * 4 + index) * 8);
            const y = 230 - index * 449 / count + time * 46 - time * time * 38;
            const color = index % 4 === 0 ? FROG : SPARK[index % SPARK.length];
            if (index % 3 === 0) star(g, x, y, 5.5, color, alpha);
            else circle(g, x, y, 2.7, color, alpha);
        }
    }

    private modalArt(parent: Node, width: number, height: number): Graphics {
        const art = parent.addComponent(Graphics);
        this.drawModal(art, width, height);
        return art;
    }

    private drawModal(art: Graphics, width: number, height: number, y = 0): void {
        art.clear();
        art.fillColor = paint('#422918', 148);
        art.rect(-700, -900, 1400, 1800);
        art.fill();
        fillBox(art, 0, y - 6, width, height, 28, '#bc8757');
        fillBox(art, 0, y, width, height, 28, CREAM);
        fillBox(art, 0, y + height / 2 - 18, 46, 4, 2, '#edac66');
    }

    private floatScore(x: number, y: number, points: string, celebrate: boolean): void {
        const view = this.floaters.find(item => !item.active) ?? this.floaters.reduce((oldest, item) => item.elapsed > oldest.elapsed ? item : oldest);
        const origin = Math.max(-118, Math.min(118, x));
        const baseline = Math.min(213, y);
        const lanes = [0, 57, -57, 114, -114].map(offset => Math.max(-118, Math.min(118, origin + offset)));
        const free = lanes.find(lane => !this.floaters.some(other =>
            other !== view && other.active && Math.abs(other.x - lane) < 53
            && Math.abs(other.node.position.y - baseline) < 26));
        view.x = free ?? origin;
        view.y = free === undefined ? Math.min(213, baseline + 29) : baseline;
        view.elapsed = 0;
        view.active = true;
        view.label.string = '+' + formatScore(points);
        view.label.color = paint(celebrate ? '#923814' : ORANGE_INK);
        view.opacity.opacity = 255;
        view.node.setPosition(view.x, view.y);
        view.node.active = true;
    }

    private ring(burst: Burst, fraction: number, alpha: number): void {
        const g = this.fx;
        g.strokeColor = paint(burst.color, alpha);
        g.lineWidth = 1.5 + (1 - fraction) * 4;
        g.circle(burst.x, burst.y, burst.radius * (.66 + fraction * 1.08));
        g.stroke();
        if (!burst.special) return;
        g.strokeColor = paint('#f8b953', Math.round(alpha * .8));
        g.lineWidth = 2.3;
        g.circle(burst.x, burst.y, burst.radius * (.85 + fraction * 1.32));
        g.stroke();
    }

    private drawBackdrop(parent: Node): void {
        const g = graphics(parent, 'Background');
        fillBox(g, 0, 0, 1500, 2000, 0, PAGE_CREAM);
        star(g, -183, 278, 6, '#D59752', 178);
        circle(g, -185, 262, 2.4, '#D59752', 121);
        star(g, 183, 209, 5, '#D59752', 162);
        circle(g, 186, 224, 2.2, '#D59752', 121);
        circle(g, -183, -261, 2, '#D59752', 121);
        star(g, 182, -282, 4.4, '#D59752', 153);
    }

    private settingRowY(y: number): number { return this.showPalettePanel ? y + 151 : 68 + y * 69 / 57; }

    private get showRulesBox(): Box { return this.showPalettePanel ? SHOW_REVIEW_RULES : SHOW_RULES; }

    private get closeSettingsBox(): Box { return this.showPalettePanel ? CLOSE_REVIEW_SETTINGS : CLOSE_SETTINGS; }

    private get restartSettingsBox(): Box { return this.showPalettePanel ? RESTART_REVIEW_SETTINGS : RESTART_SETTINGS; }

    private drawPalettePanel(): void {
        labelAt(this.settingsMain, 'ArenaPaletteTitle', '开发调试 · 容器配色', 0, -103, 260, 13, MUTED, true);
        for (const { id, name, box } of PALETTE_BUTTONS) {
            const option = uiNode(this.settingsMain, name);
            option.setPosition(box.x, box.y);
            option.getComponent(UITransform)!.setContentSize(box.w, box.h);
            const colors = ARENA_PALETTES[id];
            const art = option.addComponent(Graphics);
            fillBox(art, 0, -.75, box.w, box.h, 12, colors.outline);
            fillBox(art, 0, 0, box.w - 2, box.h - 2, 11, colors.background);
            this.paletteLabels.set(id, labelAt(option, 'Text', colors.label, 0, 0, box.w - 8, 13, INK, true));
        }
        this.updatePaletteLabels();
    }

    private updatePaletteLabels(): void {
        for (const [id, label] of this.paletteLabels) {
            const selected = id === this.arenaPalette;
            label.string = selected ? '✓ ' + ARENA_PALETTES[id].label : ARENA_PALETTES[id].label;
            label.color = paint(selected ? FROG_DARK : INK);
        }
    }

    private drawDropZone(parent: Node): void {
        const zone = graphics(parent, 'DropZone');
        const { left, right, dangerY, wallTop } = ARENA;
        zone.fillColor = paint(PAGE_CREAM);
        zone.rect(left, dangerY, right - left, wallTop - dangerY);
        zone.fill();
    }

    private drawDropTrack(parent: Node): void {
        const track = graphics(parent, 'DropTrack');
        const { left, right, waitingY } = ARENA;
        const width = right - left - 26;
        track.node.setPosition((left + right) / 2, waitingY);
        fillBox(track, 0, -1.5, width, 9, 4.5, '#DDB17B');
        fillBox(track, 0, 0, width - 2, 7, 3.5, '#C89259');
        fillBox(track, 0, 2.2, width - 16, 1.4, .7, '#EFC491');
        for (const x of [5 - width / 2, width / 2 - 5]) circle(track, x, 0, 2, '#F6D6AA');
    }

    private drawShakeAccent(parent: Node): Node {
        const art = graphics(parent, 'ShakeAccent');
        const { left, right, floor, dangerY } = ARENA;
        for (const [x, facing] of [[left + 6, 1], [right - 6, -1]]) {
            fillBox(art, x, (floor + dangerY) / 2, 4.5, (dangerY - floor) * .68, 2.25, '#E7A854');
            for (const y of [-30, -102, -174]) {
                art.strokeColor = paint('#D5923E');
                art.lineWidth = 2.3;
                art.lineCap = Graphics.LineCap.ROUND;
                art.moveTo(x + facing * 12, y + 5);
                art.lineTo(x + facing * 7, y);
                art.lineTo(x + facing * 12, y - 5);
                art.stroke();
            }
        }
        return art.node;
    }

    private drawArena(): void {
        const g = this.arena;
        g.clear();
        const { left, right, floor: bottom, dangerY: top } = ARENA;
        g.fillColor = paint(ARENA_PALETTES[this.arenaPalette].background);
        this.arenaEdge(g, left, right, top, bottom);
        g.close();
        g.fill();
        g.strokeColor = paint(ARENA_EDGE);
        g.lineWidth = 4.6;
        g.lineCap = Graphics.LineCap.BUTT;
        this.arenaEdge(g, left, right, top, bottom);
        g.stroke();
        g.strokeColor = paint(ARENA_EDGE_LIGHT);
        g.lineWidth = 1.1;
        this.arenaEdge(g, left, right, top, bottom);
        g.stroke();
    }

    private arenaEdge(g: Graphics, left: number, right: number, top: number, bottom: number): void {
        const corner = 10;
        g.moveTo(left, top);
        g.lineTo(left, bottom + corner);
        g.quadraticCurveTo(left, bottom, left + corner, bottom);
        g.lineTo(right - corner, bottom);
        g.quadraticCurveTo(right, bottom, right, bottom + corner);
        g.lineTo(right, top);
    }

    private redrawGuide(x: number, radius: number): void {
        const g = this.guide;
        g.clear();
        const color = ARENA_PALETTES[this.arenaPalette].aim;
        for (let y = ARENA.waitingY - radius - 7; y >= ARENA.floor + 10; y -= 15) {
            fillBox(g, x, y, 1.5, 6, .75, color);
        }
        circle(g, x, ARENA.floor + 11, 2.5, color);
    }

    private drawDangerLine(): void {
        const g = this.danger;
        g.clear();
        const y = ARENA.dangerY;
        const color = ARENA_PALETTES[this.arenaPalette].danger;
        for (let x = ARENA.left + 13; x < ARENA.right - 8; x += 14) {
            fillBox(g, x, y, 8, 2.2, 1.1, color);
        }
        this.dangerLabel.color = paint(color);
    }

    private redrawDanger(progress: number, warningActive = progress > 0, force = false): void {
        this.dangerProgress = Math.min(1, Math.max(0, progress));
        const step = Math.ceil(this.dangerProgress * DANGER_METER_STEPS);
        const remaining = Math.max(0, Math.ceil((1 - this.dangerProgress) * DANGER_SECONDS * 10 - 1e-9));
        const changed = warningActive !== this.dangerActive;
        this.dangerActive = warningActive;
        if (step !== this.dangerStep || changed || force) {
            this.dangerStep = step;
            const g = this.dangerMeter;
            g.clear();
            const { left, right, dangerY: y } = ARENA;
            const color = ARENA_PALETTES[this.arenaPalette].danger;
            if (warningActive) {
                const width = right - left - 24;
                fillBox(g, (left + right) / 2, y - 6, width, 4, 2, '#ffdbc2');
                if (step > 0) {
                    const fill = width * step / DANGER_METER_STEPS;
                    fillBox(g, left + 12 + fill / 2, y - 6, fill, 4, 2, color);
                }
            }
            if (warningActive) fillBox(g, 118, y + 13, 78, 17, 8.5, '#ffdbc2');
        }
        if (remaining !== this.dangerTenths || changed || force) {
            this.dangerTenths = remaining;
            this.dangerLabel.string = warningActive ? `剩余 ${(remaining / 10).toFixed(1)} 秒` : '危险线';
        }
        if (changed) this.refreshTutorial();
    }
}
