import { Graphics, Node } from 'cc';
import { fillBox, paint, uiNode } from '../render/UIPrimitives';

// One static mesh. The visible waterline follows the inside of the four rails.
const X = 166, Y = 232;

function rect(g: Graphics, x: number, y: number, w: number, h: number, color: string, alpha = 255) {
    g.fillColor = paint(color, alpha);
    g.rect(x, y, w, h);
    g.fill();
}

function dot(g: Graphics, x: number, y: number, r: number, color: string, alpha = 255) {
    g.fillColor = paint(color, alpha);
    g.circle(x, y, r);
    g.fill();
}

function frond(g: Graphics, x: number, y: number, dx: number, dy: number, width: number, shade: string) {
    const scale = width / Math.hypot(dx, dy);
    const cx = x + dx * .61, cy = y + dy * .61;
    const nx = dy * scale, ny = -dx * scale;
    g.fillColor = paint(shade);
    g.moveTo(x, y);
    g.quadraticCurveTo(cx + nx, cy + ny, x + dx, y + dy);
    g.quadraticCurveTo(cx - nx, cy - ny, x, y);
    g.fill();
    g.fillColor = paint('#FFFDA2', 95);
    g.moveTo(x, y);
    g.quadraticCurveTo(cx + nx, cy + ny, x + dx, y + dy);
    g.fill();
}

function beach(g: Graphics) {
    rect(g, -1000, -1350, 2000, 2700, '#FFF2D3');
    for (const s of [-1, 1]) {
        dot(g, -s * 263, s * 458, 163, '#FFE4A9', 103);
        dot(g, s * 318, s * 319, 169, '#FDD893', 62);
        for (let j = 0; j < 60; j++) {
            const x = 172 + (j * 71 % 129);
            const y = 240 + (j * 87 % 211);
            dot(g, s * x, (j % 2 ? -1 : 1) * y, j % 4 === 1 ? 1.85 : 1, '#DC9B48', 91);
        }
        for (const [dx, dy, w, col] of [
            [12, -119, 30, '#5FBC98'], [49, -107, 19, '#75CE98'],
            [78, -64, 27, '#35B497'], [95, -28, 26, '#74CC91'],
            [63, 18, 24, '#42BEAB'],
        ] as const) frond(g, -248 * s, 439 * s, dx * s, dy * s, w, col);

        // Five rounded coral arms peeking out of the sand.
        const x = s * 187, y = s * 292;
        for (const shadow of [true, false]) {
            const base = y - (shadow ? 2 : 0);
            g.strokeColor = paint(shadow ? '#E6A069' : '#FF9576');
            g.lineWidth = 6;
            for (let i = 0; i < 5; i++) {
                const a = i * Math.PI * .4 + s * .36;
                g.moveTo(x, base);
                g.lineTo(x + Math.cos(a) * 10, base + Math.sin(a) * 10);
                g.stroke();
            }
            dot(g, x, base, 6, shadow ? '#E6A069' : '#FF9576');
        }
        for (let i = 0; i < 5; i++) {
            const a = i * Math.PI * .4 + s * .36;
            dot(g, x + Math.cos(a) * 6, y + Math.sin(a) * 6, 1, '#FFD190');
        }
        dot(g, x, y, 2, '#FFE3A9');
    }
}

function rim(g: Graphics) {
    fillBox(g, 0, -4, 366, 494, 25, '#ECC789');
    fillBox(g, 0, -2, 366, 494, 24, '#307F7B');
    fillBox(g, 0, 1, 362, 492, 22, '#79CDBA');
    fillBox(g, 0, 2, 358, 488, 20, '#FFFFF0');
    fillBox(g, 0, 0, 356, 484, 19, '#FFF6D9');
    for (const s of [-1, 1]) {
        // Cream tile joints, rounded gold bank sights every two tiles.
        for (let i = -6; i < 6; i++) {
            const y = 38 * i + 19;
            rect(g, 173 * s - 6, y - .6, 12, 1.2, '#A6D8CB');
        }
        for (let i = -4; i < 4; i++) {
            const x = 40 * i + 20;
            rect(g, x - .6, 239 * s - 6, 1.2, 12, '#A6D8CB');
        }
        for (const k of [-1, 0, 1]) {
            for (const [x, y] of [[174 * s, k * 152], [k * 80, 239.5 * s]]) {
                dot(g, x, y - .5, 4.2, '#E88A45');
                dot(g, x, y + .5, 3.9, '#FFBD48');
                dot(g, x - .8, y + 1.8, 1.55, '#FFF3A6');
            }
        }
    }
    fillBox(g, 0, 0, 342, 474, 13, '#74CABB');
    fillBox(g, 0, 0, 337, 469, 11, '#208C94');
}

function water(g: Graphics) {
    // Shallow turquoise to lagoon blue. Keep seams behind the swimmers faint.
    const rows = 80;
    const h = 2 * Y / rows;
    for (let i = 0; i < rows; i++) {
        const f = i / (rows - 1);
        const color = '#' + [43 + f * 54, 174 + f * 46, 205 + f * 5]
            .map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
        const w = i === 0 || i === rows - 1 ? X - 3 : X;
        rect(g, -w, -Y + i * h, w * 2, h + .12, color);
    }
    for (let i = -4; i <= 4; i++) rect(g, i * 37 - .45, -Y, .9, 2 * Y, '#CBFFF4', 35);
    for (let i = -6; i <= 6; i++) rect(g, -X, i * 37 - .45, 2 * X, .9, '#CBFFF4', 35);
    for (let i = 0; i < 28; i++) {
        const u = (i * 17 % 8) - 4, v = (i * 11 % 12) - 6;
        rect(g, u * 37, v * 37, 37, 37, i % 3 ? '#F0FFE8' : '#0A87A8', 12);
    }
    // Sunlit ribbons on the surface. No moving or collision-like decorations.
    for (const [x, y, w, bend] of [
        [-156,196,67,8], [-117,189,38,-5], [51,217,56,-6], [90,110,59,6],
        [126,102,22,-3], [-143,54,37,5], [-43,85,48,-5], [-8,-16,61,6],
        [-154,-91,65,7], [-114,-98,27,-3], [107,-133,49,-5], [82,-126,43,5],
        [-45,-195,79,-7], [-64,-202,36,6],
    ]) {
        g.fillColor = paint('#E5FFF9', 82);
        g.moveTo(x, y);
        g.bezierCurveTo(x+w*.38, y+bend, x+w*.6, y-bend, x+w, y);
        g.bezierCurveTo(x+w*.6, y-bend-4, x+w*.38, y+bend-3, x, y);
        g.fill();
    }
    for (const [x,y] of [[-122,183],[97,203],[-53,84],[122,98],[-144,-103],[64,-131],[-67,-190]]) {
        frond(g, x, y-5, 0, 10, 1.8, '#CFFFF7');
        frond(g, x-3.4, y, 6.8, 0, 1.5, '#CFFFF7');
        dot(g, x+5, y+6, 1.3, '#E1FFFA', 178);
    }
    for (const s of [-1, 1]) {
        rect(g, s * (X - 3) - 3, -Y + 6, 6, 2 * Y - 12, '#066D91', 43);
        rect(g, s * (X - 1) - 1, -Y + 6, 2, 2 * Y - 12, '#066D91', 63);
        rect(g, -X + 3, s * (Y - 3) - 3, 2 * X - 6, 6, '#066D91', 48);
    }
    rect(g, -X + 8, -Y+2, 2 * X-16, 2, '#B5FFF5', 120);
}

export function poolArt(stage: Node): void {
    const g = uiNode(stage, 'SummerPool').addComponent(Graphics);
    g.lineCap = Graphics.LineCap.ROUND;
    beach(g);
    rim(g);
    water(g);
}
