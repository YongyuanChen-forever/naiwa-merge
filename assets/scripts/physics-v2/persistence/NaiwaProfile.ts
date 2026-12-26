import { compareScore, isScore } from '../../core/Score';
import type { FruitRank } from '../model/FruitRules';
import type { RoundPropLedger } from '../model/RoundProps';
import type { P2Round } from '../model/P2Round';
import { readP2Progress, readP2Round } from './P2Progress';
import type { P2Progress } from './P2Progress';
import { count, isRank, record, unlocks, validateRound } from './RoundCheckpoint';
import type { RoundCheckpoint } from './RoundCheckpoint';

export interface SavedRound {
    readonly physics: RoundCheckpoint;
    readonly highestRank: FruitRank | 0;
    readonly maxCombo: number;
    readonly bestCelebrated: boolean;
    readonly props?: RoundPropLedger;
    readonly p2?: P2Round;
}

export interface NaiwaPreferences {
    readonly music: boolean;
    readonly effects: boolean;
    readonly vibration: boolean;
}

export interface FamilyRecord {
    readonly firstDiscoveredAt: number | null;
    readonly mergeCount: number;
}

export interface TutorialProgress {
    readonly drop: boolean;
    readonly merge: boolean;
    readonly danger: boolean;
}

export const NEW_TUTORIAL: TutorialProgress = Object.freeze({ drop: false, merge: false, danger: false });
const FINISHED_TUTORIAL: TutorialProgress = Object.freeze({ drop: true, merge: true, danger: true });

export function tutorialFor(profile: NaiwaProfile): TutorialProgress {
    if (profile.tutorial) return profile.tutorial;
    const physics = profile.round?.physics;
    const established = profile.best !== '0' || profile.discovered.length > 0
        || profile.family.some(role => role.firstDiscoveredAt !== null || role.mergeCount > 0)
        || (physics && (physics.drops > 0 || physics.bodies.length > 0 || physics.ended));
    return established ? FINISHED_TUTORIAL : NEW_TUTORIAL;
}

export interface NaiwaProfile {
    readonly rulesVersion: '2.3-normal';
    readonly best: string;
    readonly discovered: readonly FruitRank[];
    readonly family: readonly FamilyRecord[];
    readonly preferences: NaiwaPreferences;
    readonly round: SavedRound | null;
    readonly progress?: P2Progress;
    readonly tutorial?: TutorialProgress;
}

export const DEFAULT_PREFERENCES: NaiwaPreferences = Object.freeze({ music: true, effects: true, vibration: true });
export const MAX_FAMILY_DATE = 8_640_000_000_000_000;

export function newProfile(): NaiwaProfile {
    return {
        rulesVersion: '2.3-normal', best: '0', discovered: [],
        family: Array.from({ length: 8 }, () => ({ firstDiscoveredAt: null, mergeCount: 0 })),
        preferences: DEFAULT_PREFERENCES, round: null,
    };
}

function readPropBalance(value: unknown): RoundPropLedger['hammer'] {
    const data = record(value);
    const granted = count(data.granted);
    return { granted, used: count(data.used, 0, granted) };
}

export function validateProfile(raw: unknown): NaiwaProfile {
    const data = record(raw);
    if (data.rulesVersion !== '2.3-normal' || !isScore(data.best)) throw new Error('Invalid Naiwa profile');
    const discovered = unlocks(data.discovered);
    const controls = record(data.preferences);
    if (typeof controls.music !== 'boolean' || typeof controls.effects !== 'boolean' || typeof controls.vibration !== 'boolean') {
        throw new Error('Invalid Naiwa controls');
    }
    if (!Array.isArray(data.family) || data.family.length !== 8) throw new Error('Invalid family records');
    const family = data.family.map((item: unknown) => {
        const entry = record(item);
        return {
            firstDiscoveredAt: entry.firstDiscoveredAt === null ? null : count(entry.firstDiscoveredAt, 1, MAX_FAMILY_DATE),
            mergeCount: count(entry.mergeCount, 0, Number.MAX_SAFE_INTEGER),
        };
    });
    let round: SavedRound | null = null;
    if (data.round !== null) {
        const saved = record(data.round);
        const physics = validateRound(saved.physics);
        if ((saved.highestRank !== 0 && !isRank(saved.highestRank)) || typeof saved.bestCelebrated !== 'boolean'
            || compareScore(physics.score, data.best) > 0 || physics.unlocked.some(rank => !discovered.includes(rank))) {
            throw new Error('Invalid Naiwa round profile');
        }
        const props = saved.props === undefined ? undefined : record(saved.props);
        round = {
            physics, highestRank: saved.highestRank, maxCombo: count(saved.maxCombo, 0, physics.mergeCount),
            bestCelebrated: saved.bestCelebrated,
            ...(props === undefined ? {} : { props: { hammer: readPropBalance(props.hammer), swap: readPropBalance(props.swap),
                ...(props.shake === undefined ? {} : { shake: readPropBalance(props.shake) }) } }),
            ...(saved.p2 === undefined ? {} : { p2: readP2Round(saved.p2, physics) }),
        };
    }
    const tutorial = data.tutorial === undefined ? undefined : record(data.tutorial);
    return {
        rulesVersion: data.rulesVersion, best: data.best, discovered, family,
        preferences: { music: controls.music, effects: controls.effects, vibration: controls.vibration }, round,
        ...(data.progress === undefined ? {} : { progress: readP2Progress(data.progress) }),
        ...(tutorial === undefined ? {} : { tutorial: { drop: tutorial.drop === true, merge: tutorial.merge === true, danger: tutorial.danger === true } }),
    };
}

export function readV34Profile(raw: unknown): NaiwaProfile {
    const data = record(raw);
    if (typeof data.muted !== 'boolean') throw new Error('Invalid Naiwa V3.4 preference');
    return validateProfile({ ...data, family: newProfile().family,
        preferences: { music: !data.muted, effects: !data.muted, vibration: true } });
}
