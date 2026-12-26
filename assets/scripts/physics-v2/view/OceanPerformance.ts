import { Graphics, Node } from 'cc';
import { paint, uiNode } from '../../render/UIPrimitives';
import type { FruitRank } from '../model/FruitRules';
import type { NaiwaTheme } from './NaiwaTheme';

const TAU = 2 * Math.PI;
const BLUE = paint('#3583B1'), MINT = paint('#70DFEB'), WHITE = paint('#F5FFFF');
const GOLD = paint('#FFA834'), RED = paint('#EF6845'), INK = paint('#8654B6');
const LIGHT = paint('#D8F9FF', 166);

// All drawings use a 100-unit radius so the small album portrait and the in-game
// celebration share one layout and keep the spray below the danger line.
function bead(g: Graphics, x: number, y: number, r: number, color = MINT): void {
    if (r < .5) return;
    g.fillColor = color;
    g.circle(x, y, r);
    g.fill();
}

function bubble(g: Graphics, x: number, y: number, r: number): void {
    if (r < 1) return;
    bead(g, x, y, r, LIGHT);
    g.strokeColor = BLUE;
    g.lineWidth = 2.3;
    g.circle(x, y, r);
    g.stroke();
    bead(g, x - r * .32, y + r * .32, r * .29, WHITE);
}

function glint(g: Graphics, x: number, y: number, r: number, color = GOLD): void {
    if (r < 1) return;
    g.fillColor = color;
    g.moveTo(x, y + r);
    g.lineTo(x + r * .24, y + r * .24);
    g.lineTo(x + r * .86, y);
    g.lineTo(x + r * .24, y - r * .24);
    g.lineTo(x, y - r);
    g.lineTo(x - r * .24, y - r * .24);
    g.lineTo(x - r * .86, y);
    g.lineTo(x - r * .24, y + r * .24);
    g.close();
    g.fill();
}

function wave(g: Graphics, x: number, y: number, width: number, bend: number, color = BLUE): void {
    g.lineWidth = 3;
    g.strokeColor = color;
    g.moveTo(x - width, y);
    g.quadraticCurveTo(x, y + bend, x + width, y);
    g.stroke();
}

function spray(g: Graphics, x: number, y: number, t: number): void {
    if (t <= 0 || t >= 1) return;
    for (let i = 0; i < 8; i++) {
        const u = (t - (i % 2) * .17) / .83;
        if (u <= 0 || u >= 1) continue;
        const side = i < 4 ? -1 : 1;
        const px = x + side * (5 + (66 + (i % 4) * 14) * u);
        const py = y + (112 + (i % 3) * 22) * u * (1 - u) - 34 * u * u;
        const r = (i % 2 ? 4.6 : 6.4) * Math.sin(Math.PI * u);
        bead(g, px, py, r, i % 2 ? BLUE : MINT);
        bead(g, px - 1, py + 1, r * .45, WHITE);
    }
}

/** One overlay per host. No tick, timer, physics, reward or audio ownership here. */
export class OceanPerformance {
    private readonly actor: Node;
    private readonly effects: Graphics;
    private readonly portraits = new Map<FruitRank, Node>();
    private portrait: Node | null = null;
    private laugh: Node | null = null;

    constructor(host: Node, private readonly theme: NaiwaTheme, private readonly radius: number) {
        this.actor = uiNode(host, 'OceanActor');
        this.effects = uiNode(host, 'OceanEffects').addComponent(Graphics);
        this.effects.node.setScale(radius / 100, radius / 100, 1);
        this.effects.lineCap = Graphics.LineCap.ROUND;
        this.effects.node.active = false;
    }

    select(rank: FruitRank | null): void {
        if (this.portrait) this.portrait.active = false;
        this.actor.active = rank !== null;
        this.portrait = null;
        if (rank === null) return;
        let node = this.portraits.get(rank);
        if (!node) {
            node = this.theme.mountPortrait(this.actor, rank, this.radius, false, true).node;
            this.portraits.set(rank, node);
            if (rank === 8) {
                this.laugh = this.theme.mountPortrait(this.actor, 8, this.radius, false, true, true).node;
                this.laugh.active = false;
            }
        }
        this.portrait = node;
        node.active = true;
    }

    stop(): void {
        this.effects.clear();
        this.effects.node.active = false;
        this.actor.setPosition(0, 0);
        this.actor.angle = 0;
        if (this.laugh) this.laugh.active = false;
        if (this.portrait) this.portrait.active = true;
    }

    draw(rank: FruitRank, t: number): void {
        const g = this.effects;
        g.node.active = true;
        g.clear();
        const envelope = Math.sin(t * Math.PI);
        const cycle = t * TAU;
        let x = 0, y = 0, tilt = 0;
        switch (rank) {
            case 1: { // A swimming loop leaves a trail of ascending bubbles.
                x = -21 * Math.sin(cycle);
                y = 11 * Math.sin(2 * cycle);
                tilt = -10 * Math.cos(2 * cycle) * envelope;
                for (let i = 0; i < 3; i++) {
                    const u = (t - .16 * i) / .66;
                    if (u > 0 && u < 1) bubble(g, -80 - i * 10 - 9 * Math.sin(u * Math.PI), 106 * u - 14,
                        (11 - 2 * i) * Math.sin(u * Math.PI));
                }
                break;
            }
            case 2: { // Side-step, then snap each claw on its own beat.
                x = 19 * Math.sin(cycle);
                const tap = Math.sin(2 * cycle);
                y = Math.abs(tap) * 8;
                tilt = 6 * tap;
                for (let i = 0; i < 2; i++) {
                    const side = i ? 1 : -1;
                    const size = Math.max(0, tap * side);
                    glint(g, x + side * 91, 75, 15 * size);
                    glint(g, x + side * 73, 94, 9 * size, RED);
                }
                break;
            }
            case 3: { // Two low glides across a spreading wake.
                x = -16 * Math.sin(cycle);
                y = 7 * envelope - 6 * Math.sin(2 * cycle);
                tilt = 8 * Math.sin(2 * cycle);
                for (let i = 0; i < 3; i++) {
                    const u = (t - i * .17) / .64;
                    if (u <= 0 || u >= 1) continue;
                    const w = 40 * Math.sin(Math.PI * u);
                    wave(g, 10 + 58 * u, -65 - 27 * u, w, -18, i % 2 ? BLUE : MINT);
                }
                break;
            }
            case 4: { // Pulse upwards, leaving little purple jets.
                const u = (2 * t) % 1;
                y = 28 * 4 * u * (1 - u);
                tilt = 13 * Math.sin(cycle);
                for (let i = -2; i <= 2; i++) {
                    const px = i * (17 + u * 20);
                    bead(g, px, -69 - 32 * u + Math.abs(i) * 8, 7 * Math.sin(Math.PI * u), INK);
                    bead(g, px + 6, -59 - 32 * u + Math.abs(i) * 8, 3 * Math.sin(Math.PI * u), MINT);
                }
                break;
            }
            case 5: { // Left-right waddle, then a two-foot hop onto ice.
                const a = Math.min(t / .56, 1) * TAU;
                const hop = Math.max(0, (t - .56) / .44);
                x = 13 * Math.sin(a);
                tilt = -15 * Math.sin(a);
                y = 7 * Math.abs(Math.sin(a)) + 31 * 4 * hop * (1 - hop);
                glint(g, -54, -75, Math.max(0, Math.sin(a)) * 13, BLUE);
                glint(g, 54, -75, Math.max(0, -Math.sin(a)) * 13, BLUE);
                if (hop) wave(g, 0, -88, 77 * Math.sin(hop * Math.PI), 0, MINT);
                break;
            }
            case 6: { // A striped beach ball rebounds twice above the seal.
                const u = (2 * t) % 1;
                tilt = -8 * Math.sin(cycle * 2);
                y = 7 * Math.sin(cycle * 2);
                const bx = -48 + 14 * Math.sin(cycle), by = 74 + 35 * 4 * u * (1 - u);
                const size = 16 * Math.min(1, 12 * t, 12 * (1 - t));
                bead(g, bx, by, size, RED);
                bead(g, bx, by, size * .71, WHITE);
                bead(g, bx + 3 * Math.sin(cycle * 2), by, size * .45, GOLD);
                break;
            }
            case 7: { // Sharp dive through the swell with trailing foam.
                const dash = Math.tanh(3 * Math.sin(cycle));
                x = -25 * dash;
                y = 19 * Math.sin(cycle * 2);
                tilt = -18 * Math.sin(cycle * 2);
                for (let i = 0; i < 3; i++) {
                    const u = (t - .08 * i) / .81;
                    if (u > 0 && u < 1) wave(g, 78 - i * 17, -39 - 18 * i, 47 * Math.sin(Math.PI * u),
                        -18, i % 2 ? BLUE : MINT);
                }
                break;
            }
            case 8: {
                // The original 2.8 s laugh takes a breath at 1.835–2.04 s.
                // Switch whole authored poses. Never place the daytime frog's parts on the whale.
                const laughing = (t < .655 || t >= .73) && t < .974;
                this.portrait!.active = !laughing;
                this.laugh!.active = laughing;
                const beat = laughing ? Math.sin(7 * cycle) * envelope : 0;
                y = 7 * beat;
                tilt = 4 * beat;
                spray(g, 0, 78 + y, t / .43);
                spray(g, 0, 78 + y, (t - .69) / .31);
                break;
            }
        }
        this.actor.setPosition(x * this.radius / 100, y * this.radius / 100);
        this.actor.angle = tilt;
    }
}
