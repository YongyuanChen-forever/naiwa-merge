import { Rect, Size, Sprite, SpriteFrame, Texture2D, UITransform, resources } from 'cc';
import type { Node } from 'cc';
import type { FruitRank } from '../model/FruitRules';
import { uiNode } from '../../render/UIPrimitives';
import { DISCS } from './DiscLayout';

type DiscKey = 'fill' | 0 | FruitRank;

// White masks shared by the entire scene. Scale the transparent margin along
// with the visible diameter; never resize or reparent a rigid body.
export class DiscSprites {
    private readonly frames = new Map<DiscKey, SpriteFrame>();

    static load(): Promise<DiscSprites | null> {
        return new Promise(resolve => {
            resources.load('naiwa-discs/texture', Texture2D, (error, texture) => {
                if (error || !texture || texture.width !== DISCS.width || texture.height !== DISCS.height) {
                    console.warn('[D2] 使用原生绘制圆圈');
                    resolve(null);
                } else resolve(new DiscSprites(texture));
            });
        });
    }

    private constructor(private readonly texture: Texture2D) {}

    mount(parent: Node, key: DiscKey, radius: number, name: string): Sprite {
        const { x, y, size, outer } = DISCS.slots[key];
        let frame = this.frames.get(key);
        if (!frame) {
            frame = new SpriteFrame();
            frame.packable = false;
            frame.reset({ texture: this.texture, rect: new Rect(x, y, size, size), originalSize: new Size(size, size) });
            this.frames.set(key, frame);
        }
        const node = uiNode(parent, name);
        const sprite = node.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
        sprite.spriteFrame = frame;
        const edge = size * radius / (outer * DISCS.scale);
        node.getComponent(UITransform)!.setContentSize(edge, edge);
        return sprite;
    }

    dispose(): void {
        for (const frame of this.frames.values()) frame.destroy();
        this.frames.clear();
    }
}
