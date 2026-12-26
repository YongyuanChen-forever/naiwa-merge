import { Graphics, Node, Rect, Size, Sprite, SpriteFrame, UITransform } from 'cc';
import { paint, uiNode } from '../../render/UIPrimitives';
import type { RolePerformanceRig } from './NaiwaRolePerformance';

type LateRank = 5 | 6 | 7;
type LayeredRank = Exclude<LateRank, 5>;
type ImagePoint = readonly [number, number];
type Crop = readonly [left: number, top: number, right: number, bottom: number];

export const LATE_ROLE_SECONDS: Readonly<Record<LateRank, number>> = { 5: 1.25, 6: 1.36, 7: 1.4 };

// Art is registered against the approved 512 px PNGs. Crops use an independent UV rect on the original texture.
interface SpriteSpace {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

interface RolePart {
    readonly node: Node;
}

interface LateParts {
    readonly rank: LayeredRank;
    readonly sprite: Sprite;
    readonly group: Node;
    readonly space: SpriteSpace;
    readonly first?: RolePart;
    readonly second?: RolePart;
}

const IMAGES = 512;
const DETAILS = new WeakMap<Node, LateParts>();

function imageX(space: SpriteSpace, x: number): number { return space.x + (x / IMAGES - .5) * space.width; }
function imageY(space: SpriteSpace, y: number): number { return space.y + (.5 - y / IMAGES) * space.height; }

function oval(g: Graphics, space: SpriteSpace, x: number, y: number, rx: number, ry: number, color: string, alpha = 255): void {
    g.fillColor = paint(color, alpha);
    g.ellipse(imageX(space, x), imageY(space, y), rx * space.width / IMAGES, ry * space.height / IMAGES);
    g.fill();
}

function start(g: Graphics, space: SpriteSpace, x: number, y: number): void {
    g.moveTo(imageX(space, x), imageY(space, y));
}

function curve(g: Graphics, space: SpriteSpace, controlX: number, controlY: number, x: number, y: number): void {
    g.quadraticCurveTo(imageX(space, controlX), imageY(space, controlY), imageX(space, x), imageY(space, y));
}

function limit(value: number): number { return Math.max(0, Math.min(1, value)); }

function ease(value: number): number {
    const t = limit(value);
    return t * t * (3 - 2 * t);
}

function beat(t: number, from: number, to: number): number {
    return Math.sin(Math.PI * limit((t - from) / (to - from)));
}

function pinnedTexture(parent: Node, source: Sprite, space: SpriteSpace, name: string, anchor: ImagePoint, bounds: Crop): RolePart {
    const part = uiNode(parent, name);
    const x = imageX(space, anchor[0]);
    const y = imageY(space, anchor[1]);
    part.setPosition(x, y, 0);
    const original = source.spriteFrame!;
    const trimmed = original.rect;
    const packed = original.original;
    const trimLeft = (original.originalSize.width - trimmed.width) / 2 + original.offset.x;
    const trimTop = (original.originalSize.height - trimmed.height) / 2 - original.offset.y;
    const left = Math.max(bounds[0], trimLeft);
    const top = Math.max(bounds[1], trimTop);
    const right = Math.min(bounds[2], trimLeft + trimmed.width);
    const bottom = Math.min(bounds[3], trimTop + trimmed.height);
    const width = right - left;
    const height = bottom - top;
    const frame = new SpriteFrame();
    frame.packable = false;
    frame.reset({
        texture: packed?._texture ?? original.texture,
        rect: new Rect((packed?._x ?? trimmed.x) + left - trimLeft, (packed?._y ?? trimmed.y) + top - trimTop, width, height),
        originalSize: new Size(width, height),
    });

    const image = uiNode(part, 'OriginalRolePixels');
    const sprite = image.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    sprite.color = source.color;
    image.getComponent(UITransform)!.setContentSize(space.width * width / IMAGES, space.height * height / IMAGES);
    image.setPosition(imageX(space, (left + right) / 2) - x, imageY(space, (top + bottom) / 2) - y, 0);
    part.once(Node.EventType.NODE_DESTROYED, () => frame.destroy());
    return { node: part };
}

function prepareParts(rank: LayeredRank, rig: RolePerformanceRig): LateParts {
    const prior = DETAILS.get(rig.parts);
    if (prior?.rank === rank && prior.sprite === rig.sprite) return prior;
    if (prior) {
        prior.group.active = false;
        prior.group.destroy();
    }

    const { sprite } = rig;
    const rect = sprite.node.getComponent(UITransform)!;
    const position = sprite.node.position;
    const space = { x: position.x, y: position.y, width: rect.width, height: rect.height };
    const group = uiNode(rig.parts, `RolePoseLate${rank}`);
    const part = (name: string, anchor: ImagePoint, bounds: Crop): RolePart => pinnedTexture(group, sprite, space, name, anchor, bounds);
    let parts: LateParts = { rank, sprite, group, space };
    if (rank === 6) {
        // Same full portrait pixels. The forehead is drawn over both ear roots to cover their join.
        // Column 242 stays transparent above the forehead in the registered standing portrait.
        const first = part('RolePoseRabbitEarLeft', [201, 173], [0, 0, 242, 186]);
        const second = part('RolePoseRabbitEarRight', [265, 176], [242, 0, 512, 187]);
        part('RolePoseRabbitBody', [256, 256], [0, 166, 512, 512]);
        parts = { ...parts, first, second };
    }
    DETAILS.set(rig.parts, parts);
    return parts;
}

function dog({ art, radius }: RolePerformanceRig, t: number): void {
    const first = beat(t, .09, .43);
    const second = beat(t, .43, .72);
    const settle = beat(t, .72, .96);
    // Two short laugh hops pivot around the feet of the complete, unmodified portrait.
    art.angle = -5 * first + 3.5 * second - 1.3 * settle;
    const angle = art.angle * Math.PI / 180;
    const foot = radius * .74;
    art.setPosition(-foot * Math.sin(angle), radius * (.12 * first + .078 * second) + foot * (Math.cos(angle) - 1), 0);
}

function rabbit(rig: RolePerformanceRig, parts: LateParts, t: number): void {
    const { sprite, art, radius } = rig;
    const { first, second, group } = parts;
    if (!first || !second) return;
    const press = beat(t, .04, .35) + .35 * beat(t, .64, .88);
    const lift = beat(t, .31, .72);
    const rebound = beat(t, .44, .72) - .35 * beat(t, .73, .97);
    const moving = Math.max(press, lift, Math.abs(rebound)) > .015;
    sprite.node.active = !moving;
    group.active = moving;
    art.setPosition(0, .25 * lift * radius, 0);
    art.angle = 2 * rebound;
    first.node.angle = 9 * press - 5 * rebound;
    second.node.angle = -10 * press + 6 * rebound;
}

function heldLaugh(rig: RolePerformanceRig, space: SpriteSpace, t: number): void {
    const { face, art, radius } = rig;
    const breath = ease(t / .21) * (1 - ease((t - .73) / .24));
    const shiver = Math.sin(t * Math.PI * 18) * breath;
    const escape = beat(t, .49, .76);
    art.setScale(1 + .09 * breath + .018 * shiver, 1 - .065 * breath + .04 * escape, 1);
    art.angle = 3.1 * shiver - 5 * escape;
    art.setPosition(radius * .018 * shiver, radius * .05 * escape, 0);
    if (breath < .035) return;

    oval(face, space, 94 - 6 * breath, 273, 24 + 10 * breath, 15 + 8 * breath, '#FE8255', Math.round(86 * breath));
    oval(face, space, 328 + 9 * breath, 269, 31 + 8 * breath, 17 + 7 * breath, '#FD8056', Math.round(78 * breath));
    oval(face, space, 91 - 6 * breath, 265, 8, 5, '#FFC194', Math.round(85 * breath));
    oval(face, space, 337 + 9 * breath, 262, 10, 6, '#FFC194', Math.round(78 * breath));
    // Follow the existing closed lip contour and move only the visible corner as the smile slips.
    face.lineWidth = Math.max(.75, radius * .022);
    face.lineCap = Graphics.LineCap.ROUND;
    face.strokeColor = paint('#9B3E26', Math.round(128 * breath));
    start(face, space, 117, 239);
    curve(face, space, 140, 217 - 2 * shiver, 172, 218);
    face.stroke();
    if (escape > .04) {
        face.strokeColor = paint('#8F3321', Math.round(164 * escape));
        start(face, space, 280, 232);
        curve(face, space, 292, 243, 306, 233 - 8 * escape);
        face.stroke();
    }
}

export function drawLateRole(rank: LateRank, rig: RolePerformanceRig, progress: number): void {
    const t = limit(progress);
    if (rank === 5) {
        dog(rig, t);
        return;
    }
    const parts = prepareParts(rank, rig);
    if (rank === 6) rabbit(rig, parts, t);
    else heldLaugh(rig, parts.space, t);
}
