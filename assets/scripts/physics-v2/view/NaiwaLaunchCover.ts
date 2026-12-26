import { BlockInputEvents, Button, Graphics, isValid, Node, resources, Sprite, SpriteFrame, UITransform } from 'cc';
import type { Label } from 'cc';
import { fillBox, paint, title, uiNode } from '../../render/UIPrimitives';

export type NaiwaLaunchPhase = 'characters' | 'restoring' | 'ready';

const PHASE_LABEL: Readonly<Record<NaiwaLaunchPhase, string>> = {
    characters: '正在加载角色素材…',
    restoring: '正在读取本地存档…',
    ready: '准备进入游戏…',
};
const CREAM = '#FFF3DC';
const DARK = '#234A36';
const MUTED = '#6C533C';
const GREEN = '#3F704A';

export class NaiwaLaunchCover {
    private readonly root: Node;
    private readonly sprite: Sprite;
    private readonly status: Label;
    private readonly retryButton: Node;
    private readonly dots: Node[] = [];
    private artwork: SpriteFrame | null = null;
    private failed = false;
    private disposed = false;
    private elapsed = 0;
    private pulse = 0;

    constructor(stage: Node, private readonly retry: () => void) {
        this.root = uiNode(stage, 'NaiwaLaunchCover');
        this.root.setPosition(0, 54);
        this.root.getComponent(UITransform)!.setContentSize(1600, 1800);
        this.root.addComponent(BlockInputEvents);
        const art = this.root.addComponent(Graphics);
        fillBox(art, 0, 0, 1600, 1800, 0, CREAM);
        fillBox(art, 0, -6, 320, 469, 30, '#EEDABA');
        fillBox(art, 0, 0, 320, 469, 30, '#FBE8C8');
        fillBox(art, 0, 0, 315, 464, 29, '#FFF9EC');
        art.fillColor = paint('#EAF0D1');
        art.circle(0, 51, 100);
        art.fill();
        art.fillColor = paint('#F5DC9A');
        art.circle(-124, 96, 4);
        art.circle(121, 103, 5);
        art.circle(129, 13, 3);
        art.circle(-172, 174, 3.2);
        art.circle(172, -169, 2.8);
        art.fill();
        art.fillColor = paint('#E5D2A8', 125);
        art.ellipse(0, -66, 128, 14);
        art.fill();

        const heading = title(this.root, 'NaiwaLaunchTitle', '合成奶家军', 288, 36, DARK);
        heading.isBold = true;
        heading.node.setPosition(0, 169);

        const picture = uiNode(this.root, 'NaiwaLaunchCharacters');
        picture.setPosition(0, 30);
        picture.getComponent(UITransform)!.setContentSize(296, 196.7);
        this.sprite = picture.addComponent(Sprite);
        this.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.sprite.trim = false;
        resources.load('naiwa-launch/spriteFrame', SpriteFrame, (error, frame) => {
            if (error || !frame || this.disposed || !isValid(picture, true)) return;
            frame.addRef();
            this.artwork = frame;
            this.sprite.spriteFrame = frame;
        });

        const subtitle = title(this.root, 'NaiwaLaunchSubtitle', '合成到最后，一起笑出声', 282, 16, GREEN);
        subtitle.node.setPosition(0, -98);
        this.status = title(this.root, 'NaiwaLaunchStatus', PHASE_LABEL.characters, 278, 17, MUTED);
        this.status.node.setPosition(0, -132);
        for (let index = 0; index < 3; index++) {
            const dot = uiNode(this.root, `NaiwaLaunchDot${index}`);
            dot.setPosition((index - 1) * 16, -162);
            const graphic = dot.addComponent(Graphics);
            graphic.fillColor = paint(GREEN);
            graphic.circle(0, 0, 3.4);
            graphic.fill();
            this.dots.push(dot);
        }
        this.paintPulse();

        this.retryButton = uiNode(this.root, 'NaiwaLaunchRetry');
        this.retryButton.setPosition(0, -181);
        this.retryButton.getComponent(UITransform)!.setContentSize(159, 68);
        fillBox(this.retryButton.addComponent(Graphics), 0, 0, 159, 54, 17, GREEN);
        const retryTitle = title(this.retryButton, 'Text', '重新加载', 130, 17, '#FFFFFF');
        retryTitle.isBold = true;
        this.retryButton.addComponent(Button);
        this.retryButton.on(Button.EventType.CLICK, this.tryAgain, this);
        this.retryButton.active = false;
    }

    setPhase(phase: NaiwaLaunchPhase): void {
        if (this.disposed) return;
        this.failed = false;
        this.status.string = PHASE_LABEL[phase];
        this.status.color = paint(MUTED);
        this.retryButton.active = false;
        for (const dot of this.dots) dot.active = true;
    }

    fail(): void {
        if (this.disposed) return;
        this.failed = true;
        this.status.string = '加载失败，请重试';
        this.status.color = paint('#9B3E30');
        for (const dot of this.dots) dot.active = false;
        this.retryButton.active = true;
    }

    update(delta: number): void {
        if (this.failed || this.disposed || !Number.isFinite(delta) || delta <= 0) return;
        this.elapsed += Math.min(delta, 0.05);
        if (this.elapsed < 0.22) return;
        this.elapsed -= 0.22;
        this.pulse = (this.pulse + 1) % this.dots.length;
        this.paintPulse();
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        this.retryButton.off(Button.EventType.CLICK, this.tryAgain, this);
        this.sprite.spriteFrame = null;
        this.artwork?.decRef();
        this.root.destroy();
    }

    private tryAgain(): void {
        if (this.disposed || !this.failed) return;
        this.setPhase('characters');
        this.retry();
    }

    private paintPulse(): void {
        for (const [index, dot] of this.dots.entries()) {
            const scale = index === this.pulse ? 1.22 : 0.77;
            dot.setScale(scale, scale, 1);
        }
    }
}
