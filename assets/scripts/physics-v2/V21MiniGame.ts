import { screen, view } from 'cc';

interface MiniGameFeedback {
    getMenuButtonBoundingClientRect?: () => unknown;
    getWindowInfo?: () => unknown;
}

function platform(): MiniGameFeedback | undefined {
    const candidate = (globalThis as { wx?: unknown }).wx;
    if (typeof candidate === 'object' && candidate !== null) return candidate as MiniGameFeedback;
    return undefined;
}

export function capsuleCeiling(): number | null {
    const api = platform();
    if (typeof api?.getMenuButtonBoundingClientRect !== 'function'
        || typeof api.getWindowInfo !== 'function') return null;
    try {
        const rect = api.getMenuButtonBoundingClientRect() as { bottom?: unknown } | null;
        const windowInfo = api.getWindowInfo() as { windowHeight?: unknown } | null;
        const bottom = rect?.bottom, height = windowInfo?.windowHeight;
        if (typeof bottom !== 'number' || typeof height !== 'number' || !Number.isFinite(height)
            || !Number.isFinite(bottom) || bottom <= 0 || bottom >= height * 0.3) return null;
        const bottomWithGap = bottom + 5;
        const availablePixels = (1 - bottomWithGap / height) * screen.windowSize.height;
        return (availablePixels - view.getViewportRect().y) / view.getScaleY();
    } catch {
        return null;
    }
}

