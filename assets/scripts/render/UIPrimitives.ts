import { Color, Graphics, Label, Layers, Node, UITransform } from 'cc';

export interface Box { x: number; y: number; w: number; h: number }

export function uiNode(parent: Node, name: string): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    node.setParent(parent);
    node.addComponent(UITransform);
    return node;
}

export function paint(hex: string, alpha = 255): Color {
    const value = Color.fromHEX(new Color(), hex);
    value.a = alpha;
    return value;
}

export function fillBox(g: Graphics, x: number, y: number, w: number, h: number, radius: number, color: string): void {
    g.fillColor = paint(color);
    g.roundRect(x - w * 0.5, y - h * 0.5, w, h, radius);
    g.fill();
}

export function title(parent: Node, name: string, value: string, width: number, size: number, hex: string): Label {
    const node = uiNode(parent, name);
    const label = node.addComponent(Label);
    label.string = value;
    label.fontFamily = 'sans-serif';
    label.fontSize = size;
    label.lineHeight = Math.ceil(size * 1.14);
    label.color = paint(hex);
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.overflow = Label.Overflow.SHRINK;
    node.getComponent(UITransform)!.setContentSize(width, Math.ceil(size * 1.32));
    return label;
}

export function hit(box: Box, x: number, y: number): boolean {
    return Math.abs(x - box.x) <= box.w / 2 && Math.abs(y - box.y) <= box.h / 2;
}
