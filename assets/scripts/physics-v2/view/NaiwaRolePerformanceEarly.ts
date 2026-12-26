import { Graphics } from 'cc';
import { paint } from '../../render/UIPrimitives';
import type { RolePerformanceRig } from './NaiwaRolePerformance';
import { NAIWA_CHARACTERS } from './NaiwaTheme';

type EarlyRank = 1 | 2 | 3 | 4;

export const EARLY_ROLE_SECONDS: Readonly<Record<EarlyRank, number>> = { 1: 1.05, 2: 1.12, 3: 1.10, 4: 1.22 };

interface PortraitSpace {
    readonly graphics: Graphics;
    readonly unit: number;
    x(px: number): number;
    y(px: number): number;
}

interface Eye {
    readonly x: number;
    readonly y: number;
    readonly rx: number;
    readonly ry: number;
    readonly top: string;
    readonly bottom: string;
    readonly crease: string;
}

const BEAN_EYES: readonly Eye[] = [
    { x: 146, y: 200, rx: 46, ry: 51, top: '#F7DC46', bottom: '#F2D33E', crease: '#9D651F' },
    { x: 356, y: 200, rx: 47, ry: 51, top: '#F6DA46', bottom: '#F0CD39', crease: '#9D651F' },
];
const FROG_WINK: Eye = { x: 145, y: 209, rx: 51, ry: 57, top: '#F8D85A', bottom: '#F8D252', crease: '#A96624' };

function sourceSpace(rank: EarlyRank, rig: RolePerformanceRig): PortraitSpace {
    // These landmarks are measured in the unchanged 512 px portrait, before the theme transform.
    const style = NAIWA_CHARACTERS[rank];
    const unit = rig.radius * style.visualScale / 256;
    const centerX = rig.radius * style.visualOffsetX;
    const centerY = rig.radius * style.visualOffsetY;
    return { graphics: rig.face, unit, x: px => centerX + (px - 256) * unit, y: px => centerY + (256 - px) * unit };
}

function ease(value: number): number {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
}

function gesture(t: number, start: number, fullyOpen: number, holdUntil: number, end: number): number {
    return ease((t - start) / (fullyOpen - start)) * ease((end - t) / (end - holdUntil));
}

function move(s: PortraitSpace, x: number, y: number): void { s.graphics.moveTo(s.x(x), s.y(y)); }

function curve(s: PortraitSpace, x1: number, y1: number, x2: number, y2: number, x: number, y: number): void {
    s.graphics.bezierCurveTo(s.x(x1), s.y(y1), s.x(x2), s.y(y2), s.x(x), s.y(y));
}

function ellipse(s: PortraitSpace, x: number, y: number, rx: number, ry: number, color: string, alpha = 255): void {
    s.graphics.fillColor = paint(color, alpha);
    s.graphics.ellipse(s.x(x), s.y(y), rx * s.unit, ry * s.unit);
    s.graphics.fill();
}

/** Two moving skin-colored lids preserve the visible original pupil until they meet. */
function blink(s: PortraitSpace, eye: Eye, amount: number): void {
    if (amount <= .005) return;
    const g = s.graphics;
    const start = Math.PI - Math.asin(amount - 1);
    const end = Math.PI * 2 + Math.asin(amount - 1);
    for (const side of [1, -1]) {
        g.fillColor = paint(side === 1 ? eye.top : eye.bottom);
        for (let i = 0; i <= 10; i++) {
            const theta = start + (end - start) * i / 10;
            const px = eye.x + Math.cos(theta) * eye.rx;
            const py = eye.y + side * Math.sin(theta) * eye.ry;
            if (i === 0) move(s, px, py);
            else g.lineTo(s.x(px), s.y(py));
        }
        g.close();
        g.fill();
    }
    const crease = ease((amount - .72) / .28);
    if (!crease) return;
    g.strokeColor = paint(eye.crease, Math.round(255 * crease));
    g.lineWidth = 5 * s.unit;
    g.lineCap = Graphics.LineCap.ROUND;
    move(s, eye.x - eye.rx * .70, eye.y - 1);
    g.quadraticCurveTo(s.x(eye.x), s.y(eye.y + 12), s.x(eye.x + eye.rx * .70), s.y(eye.y - 1));
    g.stroke();
}

function softMouth(s: PortraitSpace, x: number, y: number, width: number, depth: number, color: string): void {
    const g = s.graphics;
    const half = width / 2;
    g.fillColor = paint(color);
    move(s, x - half, y);
    curve(s, x - half * .50, y + 9, x + half * .50, y + 9, x + half, y);
    curve(s, x + half * .54, y + depth, x - half * .54, y + depth, x - half, y);
    g.close();
    g.fill();
}

function drawBean(rig: RolePerformanceRig, s: PortraitSpace, t: number): void {
    const blinkAmount = Math.max(gesture(t, .04, .15, .21, .32), gesture(t, .73, .80, .84, .94));
    for (const eye of BEAN_EYES) blink(s, eye, blinkAmount);
    const smiling = gesture(t, .19, .39, .62, .78);
    if (smiling > .04) {
        softMouth(s, 250, 268, 135 + smiling * 12, 14 + smiling * 29, '#874319');
        if (smiling > .55) ellipse(s, 250, 288, 25, 4.5, '#D67B4F', Math.round(220 * smiling));
    }
    const nod = gesture(t, .26, .40, .44, .61);
    rig.art.setPosition(0, -rig.radius * .085 * nod, 0);
    rig.art.setScale(1 + nod * .045, 1 - nod * .065, 1);
    rig.art.angle = -3.2 * nod;
}

function eggArm(s: PortraitSpace, side: -1 | 1, lift: number, reveal: number): void {
    const g = s.graphics;
    const x = 256 + side * 168;
    const tipY = 323 - 53 * lift;
    const alpha = Math.round(255 * reveal);
    g.fillColor = paint('#AD7C30', alpha);
    move(s, x - side * 12, 302);
    curve(s, x + side * 16, 303, x + side * 31, tipY + 18, x + side * 47, tipY + 6);
    curve(s, x + side * 63, tipY - 7, x + side * 70, tipY + 16, x + side * 55, tipY + 29);
    curve(s, x + side * 28, 347, x + side * 8, 349, x - side * 7, 337);
    curve(s, x - side * 23, 326, x - side * 20, 311, x - side * 12, 302);
    g.close();
    g.fill();
    g.fillColor = paint('#D7AE51', alpha);
    move(s, x - side * 11, 306);
    curve(s, x + side * 12, 306, x + side * 33, tipY + 16, x + side * 47, tipY + 7);
    curve(s, x + side * 62, tipY - 3, x + side * 62, tipY + 12, x + side * 48, tipY + 24);
    curve(s, x + side * 27, 338, x + side * 7, 342, x - side * 7, 333);
    curve(s, x - side * 17, 324, x - side * 16, 313, x - side * 11, 306);
    g.close();
    g.fill();
}

function drawEgg(rig: RolePerformanceRig, s: PortraitSpace, t: number): void {
    const reveal = gesture(t, .11, .29, .71, .93);
    const twist = Math.sin(t * Math.PI * 5.5) * reveal;
    rig.art.setPosition(twist * rig.radius * .10, Math.abs(twist) * rig.radius * .025, 0);
    rig.art.setScale(1 - .065 * Math.abs(twist), 1 + .03 * Math.abs(twist), 1);
    rig.art.angle = twist * 8;
    if (reveal <= .02) return;
    eggArm(s, -1, .62 + .38 * twist, reveal);
    eggArm(s, 1, .62 - .38 * twist, reveal);
}

function drawFrog(rig: RolePerformanceRig, s: PortraitSpace, t: number): void {
    blink(s, FROG_WINK, gesture(t, .11, .26, .56, .74));
    const tongue = gesture(t, .24, .43, .67, .87);
    if (tongue > .02) {
        const g = s.graphics;
        const tip = 314 + 31 * tongue;
        const reach = 11 + 15 * tongue;
        const lean = Math.sin(t * Math.PI * 6) * 5 * tongue;
        softMouth(s, 253, 291, 132, 28 + tongue * 13, '#6B281C');
        g.fillColor = paint('#BD4446');
        move(s, 250 - reach, 307);
        curve(s, 248 - reach, 300, 250 + reach, 300, 253 + reach, 309);
        curve(s, 262 + reach + lean, tip + 11, 237 - reach + lean, tip + 13, 250 - reach, 307);
        g.close();
        g.fill();
        g.fillColor = paint('#F28183');
        move(s, 252 - reach, 307);
        curve(s, 249 - reach, 303, 250 + reach, 302, 251 + reach, 309);
        curve(s, 255 + reach + lean, tip + 7, 245 - reach + lean, tip + 8, 252 - reach, 307);
        g.close();
        g.fill();
        g.strokeColor = paint('#CD585D');
        g.lineWidth = 2.5 * s.unit;
        g.lineCap = Graphics.LineCap.ROUND;
        move(s, 254, 310);
        g.lineTo(s.x(254 + lean * .70), s.y(312 + 20 * tongue));
        g.stroke();
    }
    const tilt = gesture(t, .08, .31, .67, .95);
    rig.art.setPosition(0, rig.radius * .07 * tilt, 0);
    rig.art.angle = 5.5 * tilt;
}

function mousePaw(s: PortraitSpace, sweep: number, amount: number): void {
    // The supplied left forearm runs from (118, 266) to (76, 218). Keep the root fixed and animate the wrist.
    const g = s.graphics;
    const dx = sweep * 13;
    const dy = sweep * 12 - amount * 7;
    const alpha = Math.round(255 * amount);
    g.fillColor = paint('#C7A13F', alpha);
    move(s, 117, 280);
    curve(s, 82, 273, 49 + dx, 243 + dy, 51 + dx, 214 + dy);
    curve(s, 49 + dx, 192 + dy, 73 + dx, 182 + dy, 84 + dx, 200 + dy);
    curve(s, 98 + dx, 190 + dy, 109 + dx, 195 + dy, 111 + dx, 213 + dy);
    curve(s, 113 + dx, 236 + dy, 125, 244, 129, 258);
    curve(s, 134, 268, 129, 280, 117, 280);
    g.close();
    g.fill();
    g.fillColor = paint('#E6C657', alpha);
    move(s, 117, 272);
    curve(s, 85, 264, 55 + dx, 232 + dy, 57 + dx, 213 + dy);
    curve(s, 57 + dx, 198 + dy, 71 + dx, 188 + dy, 83 + dx, 205 + dy);
    curve(s, 91 + dx, 195 + dy, 103 + dx, 199 + dy, 105 + dx, 215 + dy);
    curve(s, 109 + dx, 236 + dy, 120, 249, 122, 258);
    curve(s, 129, 265, 123, 275, 117, 272);
    g.close();
    g.fill();
}

function drawMouse(rig: RolePerformanceRig, s: PortraitSpace, t: number): void {
    const waving = gesture(t, .08, .25, .73, .94);
    const sweep = -Math.sin(t * Math.PI * 7) * waving;
    const laughing = gesture(t, .14, .33, .71, .88);
    if (waving > .02) mousePaw(s, sweep, waving);
    if (laughing > .04) {
        softMouth(s, 231, 176, 68 + laughing * 12, 15 + laughing * 30, '#784525');
        if (laughing > .45) ellipse(s, 230, 194 + laughing * 4, 17, 4.5, '#ED9867', Math.round(245 * laughing));
    }
    rig.art.angle = 2.5 * sweep;
}

const DRAW: Readonly<Record<EarlyRank, (rig: RolePerformanceRig, space: PortraitSpace, progress: number) => void>> = {
    1: drawBean, 2: drawEgg, 3: drawFrog, 4: drawMouse,
};

export function drawEarlyRole(rank: EarlyRank, rig: RolePerformanceRig, progress: number): void {
    DRAW[rank](rig, sourceSpace(rank, rig), progress);
}
