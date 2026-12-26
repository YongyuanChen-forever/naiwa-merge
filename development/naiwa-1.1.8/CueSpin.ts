// Cue-tip offset on the visible face. The center is neutral. The two
// components live for one shot only and are reduced on each impact.
export type Spin={side:number;top:number};
export function spinAt(side=0,top=0):Spin{
    const n=Math.max(1,Math.hypot(side,top));
    return Number.isFinite(n)?{side:side/n,top:top/n}:{side:0,top:0};
}
export function follow(v:{vx:number;vy:number},spin:Spin,nx:number,ny:number,speed:number){
    if(!spin.side&&!spin.top)return;
    // Approximate cloth transfer after impact. Keep normal velocity below
    // that of the departing object ball, even at full follow.
    const longitudinal=.31*spin.top*speed,lateral=.083*spin.side*speed;
    v.vx+=nx*longitudinal+ny*lateral;v.vy+=ny*longitudinal-nx*lateral;
    spin.top=0;spin.side*=.65;
}
export function cushion(v:{vx:number;vy:number},spin:Spin,vertical:boolean){
    if(!spin.side&&!spin.top)return;
    // The normal velocity is already reflected. Side spin changes the
    // tangential component; bound speed and spend the spin on rebound.
    const limit=Math.hypot(v.vx,v.vy)*1.08;
    if(vertical)v.vy+=v.vx*.39*spin.side;
    else v.vx-=v.vy*.39*spin.side;
    const after=Math.hypot(v.vx,v.vy);
    if(after>limit){v.vx*=limit/after;v.vy*=limit/after;}
    spin.side*=.42;spin.top*=.32;
}