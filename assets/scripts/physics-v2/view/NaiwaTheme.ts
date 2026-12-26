import { assetManager, Graphics, isValid, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import type { AssetManager } from 'cc';
import { paint, uiNode } from '../../render/UIPrimitives';
import type { FruitRank } from '../model/FruitRules';
import { ARENA_PALETTES, DEFAULT_ARENA_PALETTE } from './NaiwaPalette';
import type { ArenaPaletteId } from './NaiwaPalette';
import { NaiwaFrogLaugh } from './NaiwaFrogLaugh';
import { OceanFamily, OCEAN } from './OceanFamily';
import { DiscSprites } from './DiscSprites';
import { DISCS } from './DiscLayout';

export const NAIWA_RANKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const NAIWA_BUNDLE = 'naiwa-characters';

type CharacterArt = Readonly<{
    name: string;
    description: string;
    frame: string;
    visualScale: number;
    visualOffsetX: number;
    visualOffsetY: number;
    rim?: Readonly<{ color: string; fillAlpha: number; lineAlpha: number }>;
}>;

// Offsets are signed fractions of the collision radius. Only the art node uses these values.
export const NAIWA_CHARACTERS: Readonly<Record<FruitRank, CharacterArt>> = Object.freeze({
    1: { name: '奶豆', description: '个小弹得高', frame: 'lv01/spriteFrame', visualScale: 1.14, visualOffsetX: .015, visualOffsetY: .026, rim: { color: '#d85d28', fillAlpha: 10, lineAlpha: 155 } },
    2: { name: '奶蛋', description: '站稳滚得快', frame: 'lv02/spriteFrame', visualScale: .96, visualOffsetX: .002, visualOffsetY: 0, rim: { color: '#8b5e35', fillAlpha: 9, lineAlpha: 132 } },
    3: { name: '小奶蛙', description: '笑完接着蹦', frame: 'lv03/spriteFrame', visualScale: 1.13, visualOffsetX: .022, visualOffsetY: .033, rim: { color: '#37744b', fillAlpha: 14, lineAlpha: 172 } },
    4: { name: '奶鼠', description: '耳朵先到场', frame: 'lv04/spriteFrame', visualScale: .98, visualOffsetX: .004, visualOffsetY: .002, rim: { color: '#b68148', fillAlpha: 12, lineAlpha: 88 } },
    5: { name: '奶狗', description: '开心翘尾', frame: 'lv05/spriteFrame', visualScale: .828, visualOffsetX: .03, visualOffsetY: .014 },
    6: { name: '奶兔', description: '天线收笑声', frame: 'lv06/spriteFrame', visualScale: 1, visualOffsetX: 0, visualOffsetY: 0, rim: { color: '#bf8a4c', fillAlpha: 12, lineAlpha: 105 } },
    7: { name: '憋笑奶', description: '抿嘴说没笑', frame: 'lv07/spriteFrame', visualScale: 1.07, visualOffsetX: .023, visualOffsetY: 0 },
    8: { name: '奶蛙', description: '奶家军大统领', frame: 'lv08/spriteFrame', visualScale: 1.18, visualOffsetX: 0, visualOffsetY: .014, rim: { color: '#598758', fillAlpha: 18, lineAlpha: 132 } },
});

type FrameMap = ReadonlyMap<FruitRank, SpriteFrame>;
type Motion = 'drop' | 'impact' | 'merge' | 'laugh';
const DURATION: Readonly<Record<Motion, number>> = { drop: .22, impact: .18, merge: .26, laugh: .44 };
const STARTER_PLATE_COLORS = ['#FFF1D7', '#FFF8E9', '#F5F8E4'] as const;
const CREAM_PLATE = '#FFF6E2';
const PLATE_ALPHA = 220;

interface CollisionOutline {
    readonly stroke: Graphics | Sprite;
    readonly radius: number;
    readonly width: number;
}

export class NaiwaTheme {
    private ocean=false;
    private readonly live=new Set<{sprite:Sprite; rank:FruitRank; radius:number; thumbnail:boolean}>();
    get isOcean():boolean {return this.ocean;}
    character(rank:FruitRank,ocean=this.ocean) {
        return ocean?OCEAN[rank]:NAIWA_CHARACTERS[rank];
    }
    setOcean(on:boolean):void {
        if(this.ocean===on)return;
        this.ocean=on;
        // Rebind artwork only. The physics root and the animated pose never change parent or scale.
        for(const item of this.live){
            if(!isValid(item.sprite,true)||!isValid(item.sprite.node,true)){this.live.delete(item);continue;}
            this.paintPortrait(item.sprite,item.rank,item.radius,item.thumbnail,on,false);
        }
    }

    private readonly poses = new WeakMap<Node, Node>();
    private readonly motion = new Map<Node, { kind: Motion; elapsed: number; strength: number }>();
    private readonly outlines = new Map<Node, CollisionOutline>();
    private readonly warned = new Set<Node>();
    private palette: ArenaPaletteId = DEFAULT_ARENA_PALETTE;

    private constructor(private readonly frames: FrameMap, private readonly rabbitIcon: SpriteFrame,
        readonly frogLaugh: NaiwaFrogLaugh, private readonly discs: DiscSprites | null,
        private readonly animals:OceanFamily) {}

    forMap(): NaiwaTheme {
        return new NaiwaTheme(this.frames, this.rabbitIcon, this.frogLaugh, this.discs, this.animals);
    }
    static async load(): Promise<NaiwaTheme> {
        const bundle = await new Promise<AssetManager.Bundle>((resolve, reject) => {
            assetManager.loadBundle(NAIWA_BUNDLE, (error, selected) => {
                if (error || !selected) reject(error ?? new Error('无法载入角色资源包'));
                else resolve(selected);
            });
        });
        const loadFrame = (path: string, title: string): Promise<SpriteFrame> => new Promise((resolve, reject) => {
            bundle.load(path, SpriteFrame, (error, frame) => {
                if (error || !frame) {
                    const detail = error ? `（${error.message}）` : '';
                    reject(new Error(`无法加载 ${title}${detail}`));
                    return;
                }
                resolve(frame);
            });
        });
        const portraits = Promise.all(NAIWA_RANKS.map(async rank => [
            rank, await loadFrame(NAIWA_CHARACTERS[rank].frame, `Lv.${rank} ${NAIWA_CHARACTERS[rank].name}`),
        ] as const));
        const [entries, rabbitIcon, frogLaugh, discs, animals] = await Promise.all([
            portraits, loadFrame('lv06-icon/spriteFrame', '奶兔缩略图'), NaiwaFrogLaugh.load(bundle), DiscSprites.load(),
            OceanFamily.load(bundle),
        ]);
        return new NaiwaTheme(new Map(entries), rabbitIcon, frogLaugh, discs, animals);
    }

    setArenaPalette(id: ArenaPaletteId): void {
        if (this.palette === id) return;
        this.palette = id;
        for (const [body, outline] of this.outlines) {
            this.drawOutline(body, outline);
        }
    }

    setDangerBodies(bodies: ReadonlySet<Node>): void {
        for (const body of this.warned) {
            if (bodies.has(body)) continue;
            this.warned.delete(body);
            const outline = this.outlines.get(body);
            if (outline) this.drawOutline(body, outline);
        }
        for (const body of bodies) {
            if (this.warned.has(body)) continue;
            const outline = this.outlines.get(body);
            if (!outline || !isValid(outline.stroke, true)) continue;
            this.warned.add(body);
            this.drawOutline(body, outline);
        }
    }

    mountThumbnail(parent: Node, rank: FruitRank, radius: number): Node {
        return this.mount(parent, rank, radius, false, false, true);
    }

    mount(parent: Node, rank: FruitRank, radius: number, fused = false, showCollider = false, thumbnail = false): Node {
        const style = NAIWA_CHARACTERS[rank];
        const plate = showCollider ? this.drawCollisionFill(parent, rank, radius) : null;
        const pose = uiNode(parent, `NaiwaArt${rank}`);
        this.poses.set(parent, pose);
        if (!showCollider && style.rim && thumbnail && radius === 12 && this.discs) {
            const {outer, line} = DISCS.slots[0];
            this.discs.mount(pose, 'fill', outer - line / 2, 'PortraitFill' + rank).color = paint(style.rim.color, style.rim.fillAlpha);
            this.discs.mount(pose, 0, outer, 'PortraitRim' + rank).color = paint(style.rim.color, style.rim.lineAlpha);
        } else if (!showCollider && style.rim) {
            const rim = uiNode(pose, `PortraitRim${rank}`).addComponent(Graphics);
            rim.fillColor = paint(style.rim.color, style.rim.fillAlpha);
            rim.circle(0, 0, radius * .979);
            rim.fill();
            rim.strokeColor = paint(style.rim.color, style.rim.lineAlpha);
            rim.lineWidth = Math.min(1.25, Math.max(.75, radius * .032));
            rim.circle(0, 0, radius * .979);
            rim.stroke();
        }
        this.mountPortrait(pose, rank, radius, thumbnail);
        if (plate) {
            const stroke = this.discs
                ? this.discs.mount(parent, rank, radius, 'CollisionRim' + rank)
                : uiNode(parent, 'CollisionRim' + rank).addComponent(Graphics);
            const rim = stroke.node;
            if (!this.discs) rim.getComponent(UITransform)!.setContentSize(radius * 2, radius * 2);
            const outline = { stroke, radius, width: DISCS.slots[rank].line };
            this.outlines.set(parent, outline);
            this.drawOutline(parent, outline);
            pose.once(Node.EventType.NODE_DESTROYED, () => {
                if (this.outlines.get(parent) === outline) {
                    this.outlines.delete(parent);
                    this.warned.delete(parent);
                }
                // A waiting sprite can be replaced before its parent goes away.
                if (isValid(parent, true)) {
                    if (isValid(plate, true)) plate.destroy();
                    if (isValid(rim, true)) rim.destroy();
                }
            });
        }
        if (fused) {
            pose.setScale(.92, .92, 1);
            this.motion.set(pose, { kind: rank === 7 ? 'laugh' : 'merge', elapsed: 0, strength: 1 });
        }
        return pose;
    }

    /** Paint-free portrait for the performance layer. Uses the same ranked artwork and anchor as the game. */
    mountPortrait(parent: Node, rank: FruitRank, radius: number, thumbnail = false, ocean?:boolean, laughing=false): Sprite {
        const node = uiNode(parent, `NaiwaSprite${rank}`);
        const sprite = node.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
        this.paintPortrait(sprite,rank,radius,thumbnail,ocean??this.ocean,laughing);
        // Fixed-map photos and performance rigs opt out of automatic changes.
        if(ocean===undefined){
            const record={sprite,rank,radius,thumbnail};
            this.live.add(record);
            node.once(Node.EventType.NODE_DESTROYED,()=>this.live.delete(record));
        }
        return sprite;
    }

    private paintPortrait(sprite:Sprite,rank:FruitRank,radius:number,thumbnail:boolean,ocean:boolean,laughing:boolean):void {
        const frame=ocean?this.animals.portrait(rank,laughing):thumbnail&&rank===6?this.rabbitIcon:this.frames.get(rank);
        if(!frame)throw new RangeError(`没有 Lv.${rank} 的角色图`);
        const node=sprite.node, style=NAIWA_CHARACTERS[rank];
        sprite.spriteFrame = frame;
        const edge = radius * 2 * (ocean?(thumbnail?1.04:1):style.visualScale);
        node.getComponent(UITransform)!.setContentSize(edge, edge);
        if(ocean)node.setPosition(0,0,0);
        else node.setPosition(radius * style.visualOffsetX, radius * style.visualOffsetY, 0);
    }

    private drawCollisionFill(parent: Node, rank: FruitRank, radius: number): Node {
        const cream = STARTER_PLATE_COLORS[rank - 1] ?? CREAM_PLATE;
        if (this.discs) {
            const disc = this.discs.mount(parent, 'fill', radius, 'CollisionFill' + rank);
            disc.color = paint(cream, PLATE_ALPHA);
            return disc.node;
        }
        const plate = uiNode(parent, `CollisionFill${rank}`);
        plate.getComponent(UITransform)!.setContentSize(radius * 2, radius * 2);
        const fill = plate.addComponent(Graphics);
        fill.fillColor = paint(cream, PLATE_ALPHA);
        fill.circle(0, 0, radius);
        fill.fill();
        return plate;
    }

    private drawOutline(body: Node, { stroke, radius, width }: CollisionOutline): void {
        if (!isValid(stroke, true)) return;
        const palette = ARENA_PALETTES[this.palette];
        if (stroke instanceof Sprite) {
            stroke.color = paint(this.warned.has(body) ? palette.danger : palette.outline);
            return;
        }
        stroke.clear();
        stroke.strokeColor = paint(this.warned.has(body) ? palette.danger : palette.outline);
        stroke.lineWidth = width;
        // Graphics centers the line on its path. The visible outer edge matches the collider.
        stroke.circle(0, 0, radius - width / 2);
        stroke.stroke();
    }

    react(body: Node | undefined, kind: 'drop' | 'impact', strength = 1): void {
        if (!body) return;
        const pose = this.poses.get(body);
        if (!pose || !isValid(pose, true) || this.motion.has(pose)) return;
        this.motion.set(pose, { kind, elapsed: 0, strength });
    }

    update(dt: number): void {
        for (const [pose, motion] of this.motion) {
            if (!isValid(pose, true)) {
                this.motion.delete(pose);
                continue;
            }
            motion.elapsed += dt;
            const t = Math.min(1, motion.elapsed / DURATION[motion.kind]);
            const rest = 1 - t;
            const peak = Math.sin(Math.PI * t);
            if (motion.kind === 'impact') {
                const bend = .10 * Math.sin(t * Math.PI * 2) * rest * motion.strength;
                pose.setScale(1 + bend * .67, 1 - bend, 1);
            } else if (motion.kind === 'laugh') {
                const shake = Math.sin(t * Math.PI * 6) * rest;
                pose.setScale(1 + .08 * peak + .05 * shake, 1 + .08 * peak - .05 * shake, 1);
                pose.setRotationFromEuler(0, 0, shake * 8);
                pose.setPosition(0, peak * 3, 0);
            } else {
                const drop = motion.kind === 'drop';
                const scale = 1 + (drop ? .08 : .16) * peak - (drop ? 0 : .08) * rest;
                pose.setScale(scale, scale, 1);
                pose.setPosition(0, peak * (drop ? 2 : 3.5), 0);
            }
            if (t === 1) {
                pose.setScale(1, 1, 1);
                pose.setPosition(0, 0, 0);
                pose.setRotationFromEuler(0, 0, 0);
                this.motion.delete(pose);
            }
        }
    }

    dispose(): void {
        this.live.clear();
        this.animals.dispose();
        this.discs?.dispose();
        this.frogLaugh.dispose();
        this.motion.clear();
        this.outlines.clear();
        this.warned.clear();
    }
}
