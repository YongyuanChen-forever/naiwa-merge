// Session preference shared by both farm scenes. No player save writes.
// The platform may not expose CSS media queries in the minigame runtime.
let reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export function lightMotion(){return reduced;}
export function toggleMotion(){reduced=!reduced;}
