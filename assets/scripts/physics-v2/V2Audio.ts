import { assetManager, AudioClip, AudioSource, Node, resources } from 'cc';
import type { FruitRank } from './model/FruitRules';

import { orchard } from './FarmAssets';
const TRACKS = {classic:'bgm',pool:'pool',star:'star',cue:'cue',sling:'sling',farm:'farm'} as const;
type Track = keyof typeof TRACKS;
const SFX_PATH = 'naiwa-sfx/';
const MUSIC_GAIN = .22;
const COLLISION_INTERVAL = 0.18;
const COMBO_INTERVAL = 0.42;
const FARM_CUES = ['farm_seed','farm_water','farm_harvest','farm_feed','farm_weed','farm_bug','farm_nav','farm_trade','farm_stamp'] as const;

const CUES = {
    drop: { volume: .37, priority: 1 },
    farm_seed: { volume: .22, priority: 1 },
    farm_water: { volume: .22, priority: 1 },
    farm_harvest: { volume: .22, priority: 1 },
    farm_feed: { volume: .22, priority: 1 },
    farm_weed: { volume: .22, priority: 1 },
    farm_bug: { volume: .22, priority: 1 },
    farm_nav: { volume: .145, priority: 0 },
    farm_trade: { volume: .22, priority: 1 },
    farm_stamp: { volume: .22, priority: 2 },
    collision: { volume: .31, priority: 0 },
    merge_lv01: { volume: .48, priority: 2 },
    merge_lv02: { volume: .48, priority: 2 },
    merge_lv03: { volume: .49, priority: 2 },
    merge_lv04: { volume: .50, priority: 3 },
    merge_lv05: { volume: .51, priority: 4 },
    merge_lv06: { volume: .53, priority: 4 },
    merge_lv07: { volume: .54, priority: 5 },
    merge_lv08: { volume: .55, priority: 5 },
    combo: { volume: .49, priority: 3 },
    new_member: { volume: .54, priority: 6 },
    hold_laugh: { volume: .54, priority: 7 },
    burst_laugh: { volume: .56, priority: 8 },
    frog_laugh_source: { volume: .53, priority: 9 },
    game_over: { volume: .48, priority: 10 },
    record: { volume: .42, priority: 1 },
} as const;

type Cue = keyof typeof CUES;
type FarmVoice = { source: AudioSource; hold: number };

const RANK_CUES = [
    'merge_lv01', 'merge_lv02', 'merge_lv03', 'merge_lv04',
    'merge_lv05', 'merge_lv06', 'merge_lv07', 'merge_lv08',
] as const;

// A loop has its own transport and switch. Keep the farm audible until the
// platform player actually starts, including on a slow or missing subpackage.
class YardLoop {
    mix = 0;
    private wanted = false;
    private loading = false;
    private clip?: AudioClip;
    constructor(private readonly source: AudioSource, private readonly path: string, private readonly gain: number) {
        source.loop = true;
        source.volume = 0;
    }
    set(active: boolean, enabled: boolean) {
        this.wanted = active && enabled;
        if (!this.wanted) {
            if (!enabled || this.mix === 0) this.stop();
            return;
        }
        if (this.source.clip || this.loading) return;
        if (this.clip) {
            this.source.clip = this.clip;
            this.source.play();
            return;
        }
        this.loading = true;
        void orchard().then(bundle => {
            if (!bundle || !this.wanted) { this.loading = false; return; }
            bundle.load(this.path, AudioClip, (error, clip) => {
                this.loading = false;
                if (error || !clip) return;
                this.clip = clip;
                // A late load may warm the cache, never replay a departed scene.
                if (this.wanted) this.set(true, true);
            });
        }).catch(() => { this.loading = false; });
    }
    tick(dt: number) {
        const level = this.wanted && this.source.playing ? 1 : 0;
        if (level === this.mix) return;
        this.mix = level ? Math.min(1, this.mix + dt / .95) : Math.max(0, this.mix - dt / .68);
        this.source.volume = this.gain * this.mix;
        if (!this.mix && !this.wanted) this.stop();
    }
    private stop() {
        this.mix = 0;
        if (!this.source.clip) return;
        this.source.volume = 0;
        this.source.stop();
        this.source.clip = null;
    }
}

export class V2Audio {
    private readonly source: AudioSource;
    private readonly dropSource: AudioSource;
    private readonly collisionSource: AudioSource;
    private activeSource: AudioSource | null = null;
    private readonly music: AudioSource;
    private inYard = false;
    private yardTheme?: YardLoop;
    private yardWater?: YardLoop;
    private readonly clips: Partial<Record<Cue, AudioClip>> = {};
    private readonly farmLoading = new Set<Cue>();
    private readonly farmVoices: FarmVoice[] = [];
    private farmCooldown = 0;
    private impactCooldown = 0;
    private billiardCooldown = 0;
    private comboCooldown = 0;
    private currentCue: Cue | null = null;
    private audition = false;
    private priority = -1;
    private remaining = 0;
    private recordDelay: number | null = null;
    private suspended = false;
    private disposed = false;
    private unlocked = false;
    private allowMusic = true;
    private allowEffects = true;
    private musicRequested = false;
    private musicKey: Track | null = null;
    private request = 0;
    private missed = false;
    private readonly tracks = new Map<Track,AudioClip>();

    constructor(node: Node, frogLaugh: AudioClip) {
        const effectsNode = new Node('NaiwaSfx');
        effectsNode.setParent(node);
        this.source = effectsNode.addComponent(AudioSource);
        this.source.playOnAwake = false;
        this.dropSource = this.createHotSource(node, 'NaiwaDrop');
        this.collisionSource = this.createHotSource(node, 'NaiwaCollision');
        const musicNode = new Node('BackgroundMusic');
        musicNode.setParent(node);
        this.music = musicNode.addComponent(AudioSource);
        this.music.playOnAwake = false;
        this.music.loop = true;
        this.music.volume = MUSIC_GAIN;
        for (const cue of Object.keys(CUES) as Cue[]) {
            if (cue.startsWith('farm_')) continue;
            if (cue === 'frog_laugh_source') {
                this.clips[cue] = frogLaugh;
                continue;
            }
            resources.load(SFX_PATH + cue, AudioClip, (error, clip) => {
                if (error || this.disposed) return;
                this.clips[cue] = clip;
                // Binding a clip can create a native audio context. Prime only these
                // two short sounds outside contact handling. No play before unlock.
                if (this.allowEffects && !this.suspended) {
                    if (cue === 'drop') this.dropSource.clip = clip;
                    if (cue === 'collision') this.collisionSource.clip = clip;
                }
            });
        }
    }

    selectTrack(key: Track | null):void {
        if (this.disposed) return;
        const id=++this.request;
        this.missed=false;
        this.musicKey=key;
        this.musicRequested=false;
        this.music.stop();
        this.music.clip=null;
        if (key !== 'farm') this.inYard = false;
        this.syncYard();
        if (!key) return;
        const ready=(clip:AudioClip)=>{
            if(this.disposed)return;
            this.tracks.set(key,clip);
            if(id!==this.request)return;
            this.music.clip=clip;
            this.syncMusic();
        };
        const old=this.tracks.get(key);
        if(old){ready(old);return;}
        const playFrom=(bundle:ReturnType<typeof assetManager.getBundle>)=>{
            if(this.disposed||id!==this.request)return;
            if(!bundle){this.missed=true;return;}
            bundle.load(TRACKS[key],AudioClip,(error,clip)=>{
            if(!error&&clip)ready(clip);
            else if(!this.disposed&&id===this.request)this.missed=true;
            });
        };
        if(key==='farm')void orchard().then(playFrom);
        else playFrom(assetManager.getBundle('naiwa-characters'));
    }

    private createHotSource(parent: Node, name: string): AudioSource {
        const node = new Node(name);
        node.setParent(parent);
        const source = node.addComponent(AudioSource);
        source.playOnAwake = false;
        node.on(AudioSource.EventType.ENDED, () => {
            if (this.activeSource === source) this.activeSource = null;
        });
        return source;
    }

    private interruptEffect(next: AudioSource | null): void {
        const active = this.activeSource;
        this.activeSource = null;
        if (!active) return;
        // Cocos may queue play() until its platform player loads. Detach an
        // interrupted, not-yet-playing clip so the deferred play cannot escape.
        const keep = next && active.playing && (active !== this.source || active === next);
        active.stop();
        if (!keep) active.clip = null;
    }

    get musicEnabled(): boolean { return this.allowMusic; }
    set musicEnabled(value: boolean) {
        this.allowMusic = value;
        this.syncYard();
        this.syncMusic();
    }

    get effectsEnabled(): boolean { return this.allowEffects; }
    set effectsEnabled(value: boolean) {
        this.allowEffects = value;
        if (!value) this.reset();
        this.syncYard();
    }

    unlock(): void {
        if (this.unlocked) return;
        this.unlocked = true;
        this.syncYard();
        this.syncMusic();
    }

    setYard(active: boolean): void {
        if (this.disposed || this.musicKey !== 'farm' || this.inYard === active) return;
        this.inYard = active;
        if (active) {
            this.yardTheme ??= new YardLoop(this.createHotSource(this.source.node, 'YardMusic'), 'yard-evening', MUSIC_GAIN);
            this.yardWater ??= new YardLoop(this.createHotSource(this.source.node, 'YardWater'), 'yard-river', .17);
        }
        this.syncYard();
    }

    private syncYard(): void {
        const available = this.musicKey === 'farm' && !this.disposed && this.unlocked && !this.suspended;
        this.yardTheme?.set(this.inYard, available && this.allowMusic);
        this.yardWater?.set(this.inYard, available && this.allowEffects);
    }

    tick(dt: number, sourceDelta = dt): void {
        if (this.yardTheme && this.musicKey === 'farm') {
            const previous = this.yardTheme.mix;
            this.yardTheme.tick(dt);
            this.yardWater?.tick(dt);
            const current = this.yardTheme.mix;
            if (previous !== current) {
                this.music.volume = MUSIC_GAIN * (1 - current);
                if (current === 1 || previous === 1) this.syncMusic();
            }
        }
        if (this.farmCooldown > 0) this.farmCooldown = Math.max(0, this.farmCooldown - dt);
        for (const voice of this.farmVoices) if (voice.hold > 0) voice.hold -= dt;
        this.impactCooldown = Math.max(0, this.impactCooldown - dt);
        this.billiardCooldown = Math.max(0, this.billiardCooldown - dt);
        this.comboCooldown = Math.max(0, this.comboCooldown - dt);
        this.remaining = Math.max(0, this.remaining - (this.currentCue === 'frog_laugh_source' ? sourceDelta : dt));
        if (this.recordDelay === null) return;
        this.recordDelay -= dt;
        if (this.recordDelay <= 0) {
            this.recordDelay = null;
            this.play('record');
        }
    }

    drop(): void { this.play('drop'); }

    prepareFarmFx(): void {
        if (this.disposed || this.suspended) return;
        for (const cue of FARM_CUES) {
            if (this.clips[cue] || this.farmLoading.has(cue)) continue;
            this.farmLoading.add(cue);
            resources.load(SFX_PATH + cue, AudioClip, (error, clip) => {
                // Loading can finish on a different map. Never replay the previous action.
                this.farmLoading.delete(cue);
                if (!error && !this.disposed) this.clips[cue] = clip;
            });
        }
    }

    farmFx(action: string): void {
        if (this.disposed || this.suspended || !this.unlocked || !this.allowEffects) return;
        let cue: Cue;
        switch (action) {
            case 'buyPlant': case 'plant': case 'sow': cue = 'farm_seed'; break;
            case 'water': case 'irrigate': cue = 'farm_water'; break;
            case 'collectAnimal': case 'harvest': case 'steal': case 'reap': cue = 'farm_harvest'; break;
            case 'feedAnimal':case 'feed':cue='farm_feed';break;
            case 'weed':cue='farm_weed';break;
            case 'bug':cue='farm_bug';break;
            case 'adopt':case 'sellProduct':case 'buy':case 'bag':case 'dog':case 'buyStyle':case 'sell':case 'sellAll':case 'sellExtra':cue='farm_trade';break;
            case 'tea':case 'gift':case 'picnic':case 'order':case 'daily':case 'serveMeal':case 'expand':cue='farm_stamp';break;
            default:cue='farm_nav';
        }
        // Let a decaying tail finish instead of cutting it at the next tap.
        // Navigation never competes with actions and a batch makes one sound.
        const clip = this.clips[cue];
        if (!clip || this.farmCooldown > 0) return;
        let free: FarmVoice | undefined;
        let busy = false;
        for (const voice of this.farmVoices) {
            if (voice.hold > 0 || voice.source.playing) busy = true;
            else if (!free || voice.source.clip === clip) free = voice;
        }
        if (busy && cue === 'farm_nav') return;
        if (!free) {
            if (this.farmVoices.length >= 2) return;
            free = { source: this.createHotSource(this.source.node, 'FarmCue' + this.farmVoices.length), hold: 0 };
            this.farmVoices.push(free);
        }
        const source = free.source;
        if (source.clip !== clip) source.clip = clip;
        source.volume = CUES[cue].volume * (busy ? .8 : 1);
        free.hold = Math.max(.11, clip.getDuration());
        if (cue !== 'farm_nav') this.farmCooldown = .135;
        source.play();
    }

    billiards(kind: 'cue' | 'ball' | 'rail' | 'pocket', strength = 1): void {
        if (this.disposed || !this.unlocked || !this.allowEffects || this.suspended) return;
        if (kind === 'ball' || kind === 'rail') {
            if (this.billiardCooldown > 0) return;
            this.billiardCooldown = kind === 'ball' ? .055 : .085;
        }
        const clip = kind === 'pocket' ? this.clips.drop : this.clips.collision;
        if (!clip) return;
        const base = kind === 'pocket' ? .72 : kind === 'cue' ? .58 : kind === 'rail' ? .46 : .54;
        this.source.playOneShot(clip, base * Math.max(0, Math.min(1, strength)));
    }

    impact(speed: number): void {
        if (speed < 2 || this.impactCooldown > 0) return;
        if (this.play('collision', Math.min(1, .45 + speed * .07))) {
            this.impactCooldown = COLLISION_INTERVAL;
        }
    }

    merge(resultRank: FruitRank | null, combo: number, newMember = false, sourceRank?: FruitRank): void {
        if (resultRank === null) {
            this.play('frog_laugh_source');
            return;
        }
        if (newMember) {
            this.play(resultRank === 8 ? 'burst_laugh' : resultRank === 7 ? 'hold_laugh' : 'new_member');
            return;
        }
        const rankCue = RANK_CUES[(sourceRank ?? resultRank) - 1];
        if (combo > 1 && resultRank < 6 && this.comboCooldown === 0 && this.play('combo')) {
            this.comboCooldown = COMBO_INTERVAL;
            return;
        }
        this.play(rankCue);
    }

    preview(rank: FruitRank): void {
        if (rank === 8) this.stopCue();
        else this.stopPreview();
        if (this.play(rank === 8 ? 'frog_laugh_source' : RANK_CUES[rank - 1], .9, 5)) this.audition = true;
    }

    stopPreview(): void {
        if (this.audition) this.stopCue();
    }

    stopPerformance(): void {
        if (this.audition || this.currentCue === 'frog_laugh_source') this.stopCue();
    }

    record(): void {
        if (this.allowEffects) this.recordDelay = Math.max(.13, this.remaining + .025);
    }

    end(): void {
        this.recordDelay = null;
        this.play('game_over');
    }

    reset(): void {
        this.recordDelay = null;
        this.farmCooldown = 0;
        for (const voice of this.farmVoices) {
            voice.hold = 0;
            voice.source.stop();
            voice.source.clip = null;
        }
        this.impactCooldown = 0;
        this.billiardCooldown = 0;
        this.comboCooldown = 0;
        this.stopCue();
        this.dropSource.clip = null;
        this.collisionSource.clip = null;
    }

    private stopCue(): void {
        this.currentCue = null;
        this.audition = false;
        this.priority = -1;
        this.remaining = 0;
        this.interruptEffect(null);
    }

    setSuspended(suspended: boolean): void {
        if (this.suspended === suspended) return;
        this.suspended = suspended;
        if (suspended) this.reset();
        this.syncYard();
        this.syncMusic();
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.syncYard();
        this.tracks.clear();
        this.reset();
        this.music.stop();
        this.music.clip = null;
        this.source.node.destroy();
        this.dropSource.node.destroy();
        this.collisionSource.node.destroy();
        this.music.node.destroy();
    }

    private syncMusic(): void {
        if(this.missed&&this.musicKey&&this.allowMusic&&this.unlocked&&!this.suspended&&!this.disposed){
            this.selectTrack(this.musicKey);
            return;
        }
        const mix = this.yardTheme?.mix ?? 0;
        const shouldPlay = !this.disposed && !this.suspended && this.unlocked && this.allowMusic && this.music.clip !== null && mix < 1;
        this.music.volume = shouldPlay ? MUSIC_GAIN * (1 - mix) : 0;
        if (shouldPlay === this.musicRequested) return;
        this.musicRequested = shouldPlay;
        if (shouldPlay) this.music.play();
        else this.music.pause();
    }

    private play(cue: Cue, scale = 1, auditionPriority?: number): boolean {
        const clip = this.clips[cue];
        if (!clip || this.disposed || !this.unlocked || !this.allowEffects || this.suspended) return false;
        const { priority, volume } = CUES[cue];
        const requestedPriority = auditionPriority ?? priority;
        if (this.remaining > 0 && requestedPriority <= this.priority) return false;
        const source = cue === 'drop' ? this.dropSource : cue === 'collision' ? this.collisionSource : this.source;
        this.interruptEffect(source);
        if (source.clip !== clip) source.clip = clip;
        source.volume = volume * scale;
        this.activeSource = source;
        source.play();
        this.currentCue = cue;
        this.audition = false;
        this.priority = requestedPriority;
        this.remaining = Math.max(.08, clip.getDuration());
        return true;
    }
}
