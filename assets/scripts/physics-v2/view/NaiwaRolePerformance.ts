import { Graphics, Node, Sprite, UITransform, Vec3 } from 'cc';
import { uiNode } from '../../render/UIPrimitives';
import type { FruitRank } from '../model/FruitRules';
import { drawEarlyRole, EARLY_ROLE_SECONDS } from './NaiwaRolePerformanceEarly';
import { drawLateRole, LATE_ROLE_SECONDS } from './NaiwaRolePerformanceLate';
import type { NaiwaTheme } from './NaiwaTheme';
import { OceanPerformance } from './OceanPerformance';

export interface RolePerformanceRig {
    readonly art: Node;
    readonly sprite: Sprite;
    readonly parts: Node;
    readonly face: Graphics;
    readonly radius: number;
}

const PERFORMANCE_SECONDS = { ...EARLY_ROLE_SECONDS, ...LATE_ROLE_SECONDS };
const FRAME_RATE = 30;

/** One active portrait per slot. All cached nodes are purely decorative Cocos UI. */
export class NaiwaRolePerformance {
    private readonly rigs = new Map<FruitRank, { rig: RolePerformanceRig; spriteOrigin: Vec3; sourceFrames: Sprite | null }>();
    private selected: FruitRank | null = null;
    private elapsed = 0;
    private drawnFrame = -1;
    private active = false;
    private ocean: OceanPerformance | null = null;
    private atSea = false;

    constructor(private readonly host: Node, private readonly theme: NaiwaTheme, private readonly radius: number) {}

    get playing(): boolean { return this.active; }
    get rank(): FruitRank | null { return this.selected; }
    get elapsedSeconds(): number { return this.elapsed; }
    get durationSeconds(): number {
        if (this.selected === null) return 0;
        return this.selected === 8 ? this.theme.frogLaugh.durationSeconds : PERFORMANCE_SECONDS[this.selected];
    }

    select(rank: FruitRank | null): void {
        // Both maps share the same ranks. The double-elimination host can keep rank 8
        // selected even while hidden, so comparing only the rank would reuse the old actor.
        const atSea = rank !== null && this.theme.isOcean;
        if (rank === this.selected && atSea === this.atSea) return;
        this.stop();
        if (this.atSea) this.ocean!.select(null);
        else if (this.selected !== null) this.rigs.get(this.selected)!.rig.art.active = false;
        this.selected = rank;
        this.atSea = atSea;
        if (rank === null) return;
        if (atSea) {
            if (!this.ocean) this.ocean = new OceanPerformance(this.host, this.theme, this.radius);
            this.ocean.select(rank);
            return;
        }
        let pose = this.rigs.get(rank);
        if (!pose) {
            const art = uiNode(this.host, `RolePerformanceArt${rank}`);
            const sprite = this.theme.mountPortrait(art, rank, this.radius, false, false);
            const parts = uiNode(art, 'RolePerformanceParts');
            const face = uiNode(art, 'RolePerformanceFace').addComponent(Graphics);
            pose = {
                rig: { art, sprite, parts, face, radius: this.radius },
                spriteOrigin: sprite.node.position.clone(),
                sourceFrames: rank === 8 ? this.mountFrogFrames(parts) : null,
            };
            parts.active = false;
            this.rigs.set(rank, pose);
        }
        pose.rig.art.active = true;
    }

    play(): boolean {
        if (this.selected !== null && this.atSea !== this.theme.isOcean) this.select(this.selected);
        if (this.active || this.selected === null) return false;
        this.active = true;
        this.elapsed = 0;
        this.drawnFrame = -1;
        if (this.atSea) {
            this.update(0);
            return true;
        }
        const { rig, sourceFrames } = this.rigs.get(this.selected)!;
        if (sourceFrames) rig.sprite.node.active = false;
        this.update(0);
        rig.parts.active = true;
        return true;
    }

    update(dt: number): void {
        if (!this.active || this.selected === null) return;
        if (this.atSea !== this.theme.isOcean) {
            this.select(this.selected);
            return;
        }
        const rank = this.selected;
        const duration = this.durationSeconds;
        this.elapsed += dt;
        if (this.elapsed >= duration) {
            this.stop();
            return;
        }
        const frame = Math.floor(this.elapsed * (rank === 8 ? this.theme.frogLaugh.fps : FRAME_RATE));
        if (frame === this.drawnFrame) return;
        this.drawnFrame = frame;
        if (this.atSea) {
            this.ocean!.draw(rank, this.elapsed / duration);
            return;
        }
        const { rig, sourceFrames } = this.rigs.get(rank)!;
        if (sourceFrames) {
            sourceFrames.spriteFrame = this.theme.frogLaugh.frames[frame];
            return;
        }
        rig.face.clear();
        const progress = frame / (duration * FRAME_RATE);
        if (rank <= 4) drawEarlyRole(rank as 1 | 2 | 3 | 4, rig, progress);
        else drawLateRole(rank as 5 | 6 | 7, rig, progress);
    }

    private mountFrogFrames(parent: Node): Sprite {
        const node = uiNode(parent, 'FrogLaughSourceFrames');
        const actor = node.addComponent(Sprite);
        actor.sizeMode = Sprite.SizeMode.CUSTOM;
        const height = this.radius * 2.25;
        node.getComponent(UITransform)!.setContentSize(height * this.theme.frogLaugh.aspectRatio, height);
        return actor;
    }

    stop(): void {
        if (!this.active || this.selected === null) return;
        this.active = false;
        this.elapsed = 0;
        if (this.atSea) {
            this.ocean!.stop();
            return;
        }
        const { rig, spriteOrigin } = this.rigs.get(this.selected)!;
        rig.face.clear();
        rig.parts.active = false;
        rig.art.setPosition(0, 0, 0);
        rig.art.setScale(1, 1, 1);
        rig.art.angle = 0;
        rig.sprite.node.active = true;
        rig.sprite.node.setPosition(spriteOrigin);
        rig.sprite.node.setScale(1, 1, 1);
        rig.sprite.node.angle = 0;
    }
}
