import { AudioClip, JsonAsset, Rect, Size, SpriteFrame, Texture2D } from 'cc';
import type { AssetManager } from 'cc';

interface FrameLayout {
    readonly frameWidth: number;
    readonly frameHeight: number;
    readonly columns: number;
    readonly gutter: number;
    readonly frameCount: number;
    readonly fps: number;
}

function readLayout(raw: unknown): FrameLayout {
    if (!raw || typeof raw !== 'object') throw new Error('奶蛙动作帧描述无效');
    const layout = raw as Partial<FrameLayout>;
    const { frameWidth, frameHeight, columns, gutter, frameCount, fps } = layout;
    if (!frameWidth || !frameHeight || !columns || !frameCount || !fps || gutter === undefined
        || ![frameWidth, frameHeight, columns, frameCount, fps, gutter].every(Number.isSafeInteger)
        || frameWidth < 1 || frameHeight < 1 || columns < 1 || frameCount < 1 || fps < 1 || gutter < 0) {
        throw new Error('奶蛙动作帧网格无效');
    }
    return { frameWidth, frameHeight, columns, gutter, frameCount, fps };
}

/** The source sequence is loaded once and shared by both celebration and family album. */
export class NaiwaFrogLaugh {
    readonly frames: readonly SpriteFrame[];

    private constructor(private readonly layout: FrameLayout, texture: Texture2D, readonly audio: AudioClip) {
        const { frameWidth, frameHeight, columns, gutter, frameCount } = layout;
        const tileWidth = frameWidth + gutter * 2;
        const tileHeight = frameHeight + gutter * 2;
        if (tileWidth * columns > texture.width || tileHeight * Math.ceil(frameCount / columns) > texture.height) {
            throw new Error('奶蛙动作帧超出图集范围');
        }
        this.frames = Array.from({ length: frameCount }, (_, index) => {
            const frame = new SpriteFrame();
            frame.name = `FrogLaughSourceFrame${index}`;
            frame.packable = false;
            frame.reset({
                texture,
                rect: new Rect(index % columns * tileWidth + gutter, Math.floor(index / columns) * tileHeight + gutter,
                    frameWidth, frameHeight),
                originalSize: new Size(frameWidth, frameHeight),
            });
            return frame;
        });
    }

    static async load(bundle: AssetManager.Bundle): Promise<NaiwaFrogLaugh> {
        const [layout, sheet, audio] = await Promise.all([
            new Promise<JsonAsset>((resolve, reject) => {
                bundle.load('frog-laugh-layout', JsonAsset, (error, asset) => error ? reject(error) : resolve(asset));
            }),
            new Promise<Texture2D>((resolve, reject) => {
                bundle.load('frog-laugh-sheet/texture', Texture2D, (error, asset) => error ? reject(error) : resolve(asset));
            }),
            new Promise<AudioClip>((resolve, reject) => {
                bundle.load('frog-laugh-voice', AudioClip, (error, asset) => error ? reject(error) : resolve(asset));
            }),
        ]);
        return new NaiwaFrogLaugh(readLayout(layout.json), sheet, audio);
    }

    get fps(): number { return this.layout.fps; }
    get durationSeconds(): number { return this.frames.length / this.fps; }
    get aspectRatio(): number { return this.layout.frameWidth / this.layout.frameHeight; }

    dispose(): void {
        for (const frame of this.frames) frame.destroy();
    }
}
