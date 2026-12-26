import { EventTouch, input, Input, Node, screen, sys, Touch, UITransform, Vec3 } from 'cc';

export type Point = Readonly<{ x: number; y: number }>;

interface Listener {
    begin(point: Point): boolean;
    update(point: Point): void;
    end(point: Point): void;
    cancel(): void;
}

export class TouchInput {
    private finger: Touch | null = null;
    private readonly down = new Set<Touch>();
    private readonly blur = (): void => this.interrupt();

    constructor(private readonly space: Node, private readonly listener: Listener) {
        // The board and its UI share this router. Node touch listeners would let the
        // UI dispatcher swallow a native end or replace it with a node-local cancel.
        input.on(Input.EventType.TOUCH_START, this.onStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onMove, this);
        input.on(Input.EventType.TOUCH_END, this.onEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
        if (sys.isBrowser && typeof window !== 'undefined') window.addEventListener('blur', this.blur);
    }

    interrupt(): void {
        this.finger = null;
        this.down.clear();
        this.listener.cancel();
    }

    dispose(): void {
        this.interrupt();
        input.off(Input.EventType.TOUCH_START, this.onStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onMove, this);
        input.off(Input.EventType.TOUCH_END, this.onEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onCancel, this);
        if (sys.isBrowser && typeof window !== 'undefined') window.removeEventListener('blur', this.blur);
    }

    private local(event: EventTouch): Point {
        const point = event.getUILocation();
        return this.space.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(point.x, point.y, 0));
    }

    private onStart(event: EventTouch): void {
        const finger = event.touch;
        if (!finger || this.down.has(finger)) return;
        this.down.add(finger);
        if (this.finger === null && this.down.size === 1 && event.getTouches().length === 1
            && this.listener.begin(this.local(event))) this.finger = finger;
    }

    private onMove(event: EventTouch): void {
        if (this.finger !== null && this.finger === event.touch) this.listener.update(this.local(event));
    }

    private onEnd(event: EventTouch): void {
        if (event.touch) this.down.delete(event.touch);
        if (this.finger === null || this.finger !== event.touch) return;
        this.finger = null;
        const { x, y } = event.getLocation();
        const { width, height } = screen.windowSize;
        if (x >= 0 && x <= width && y >= 0 && y <= height) this.listener.end(this.local(event));
        else this.listener.cancel();
    }

    private onCancel(event: EventTouch): void {
        if (event.touch) this.down.delete(event.touch);
        if (this.finger === null || this.finger !== event.touch) return;
        this.finger = null;
        this.listener.cancel();
    }
}
