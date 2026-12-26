export type ArenaPaletteId = 'cream-green' | 'sky-blue' | 'dream-purple';

interface ArenaPalette {
    readonly label: string;
    readonly background: string;
    readonly outline: string;
    readonly aim: string;
    readonly danger: string;
}

export const DEFAULT_ARENA_PALETTE: ArenaPaletteId = 'sky-blue';

export const ARENA_PALETTES: Readonly<Record<ArenaPaletteId, ArenaPalette>> = Object.freeze({
    'cream-green': { label: '奶油绿', background: '#DCECE3', outline: '#71876B', aim: '#657B6C', danger: '#B94C3F' },
    'sky-blue': { label: '雾蓝', background: '#DDEDF8', outline: '#60839D', aim: '#617A70', danger: '#B94C3F' },
    'dream-purple': { label: '梦幻紫', background: '#E8E0F2', outline: '#8977A1', aim: '#697E73', danger: '#B94C3F' },
});
