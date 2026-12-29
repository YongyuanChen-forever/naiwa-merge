import {LIVESTOCK} from './FarmCatalog';

// Foot positions in the shared meadow. A slot identifies a resident, never a
// fence. The initial distribution also keeps returning players' herds apart.
type Point=readonly [number,number];
const coop:Point=[-101,121],stable:Point=[88,125],water:Point=[119,83],clover:Point=[25,-27];
export const lawn:Point=[115,-177];
const trails:Record<string,readonly [Point,number,number,...Point[]]>={
    hen:[[-96,89],58,37,[-21,54],clover,[-86,-44],coop,[-38,46]],
    cow:[[130,56],82,26,water,[136,1],[66,-110],clover,stable],
    duck:[[-113,-25],60,33,[-94,-117],[-144,-119],[-84,-92],[-45,11],coop],
    sheep:[[12,-94],74,34,clover,[-42,41],[38,75],water,[61,-37],[16,-127]],
    'angora-rabbit':[[-146,16],56,42,[-51,6],[-150,-40],[-78,24],coop,[-79,14]],
    goat:[[137,-44],73,39,[108,38],[53,87],stable,[42,7],[117,-92]],
    bee:[[-151,76],58,0],
    alpaca:[[-74,-230],70,29,[2,-198],[18,-102],[144,38],stable,[41,-52],[3,-184],[-74,-230]],
};
export const pens=LIVESTOCK.map(a=>{
    const route=trails[a.id];
    const [[x,y],w,speed,...stops]=route??trails.hen;
    const home=stops.includes(coop)?coop:stable;
    return {x,y,w,speed,stops,home,placed:!!route};
});

// Pure display time. No farm state, wall clock, RNG or storage is consulted.
export class Walker {
    x:number;y:number;
    owned=false;
    facing=1;
    phase=0;
    walking=false;
    grazing=false;
    onGrass=false;
    bite=0;
    hold=0;
    private rest:number;
    private visit=0;
    private target:Point;
    constructor(readonly slot:number){
        const p=pens[slot];
        this.x=p.x;this.y=p.y;this.target=[p.x,p.y];
        this.rest=.35+(slot*7%11)*.116;
    }
    enter(){
        const p=pens[this.slot];
        if(!p.speed)return;
        [this.x,this.y]=p.home;
        if(LIVESTOCK[this.slot].id==='goat')this.x-=24;
        this.target=[p.x,p.y];this.rest=this.visit=this.hold=0;
    }
    graze(){
        this.hold=this.rest=0;
        this.grazing=true;
        const side=this.slot===1||this.slot===5?1:-1;
        this.target=[lawn[0]+side*27,lawn[1]+(this.slot<4?9:-13)];
    }
    get swimming(){
        return LIVESTOCK[this.slot].id==='duck'&&Math.abs(this.y+117)<19&&Math.abs(this.x+122)<57;
    }
    get scale(){return 1-this.y*.0007;}
    tick(dt:number,others:Walker[]){
        const p=pens[this.slot];
        this.walking=false;
        if(!p.speed||!dt)return;
        if(this.hold>0){this.hold-=dt;return;}
        this.bite=Math.max(0,this.bite-dt);
        if(this.rest>0){
            if((this.rest-=dt)>0)return;
            this.onGrass=false;
            this.target=p.stops[this.visit++%p.stops.length];
        }
        let [tx,ty]=this.target;
        let dx=tx-this.x,dy=ty-this.y;
        const gap=Math.hypot(dx,dy);
        if(gap<1.5){
            this.x=tx;this.y=ty;
            this.rest=1.55+.73*Math.sin(this.slot+this.visit*4.1);
            if(this.grazing){
                this.facing=tx>lawn[0]?1:-1;this.rest=2.35;this.bite=2;
                this.onGrass=true;
                this.grazing=false;
            }else if(this.target!==p.home&&this.slot<=3)this.bite=.72;
            return;
        }
        dx/=gap;dy/=gap;
        // Steer aside in the ground plane, leaving an arriving animal a clear
        // path to the door or bite point. Fade out near a reserved endpoint.
        if(gap>15)for(const other of others){
            if(!other.owned||other===this)continue;
            const a=this.x-other.x,b=(this.y-other.y)*.97,d=Math.hypot(a,b);
            if(d<1||d>68)continue;
            const push=(1-d/68)*2.35/d;
            // Tangential steering avoids a standstill on head-on paths.
            if(dx*a+dy*b<0){dx+=(a-b*.43)*push;dy+=(b+a*.43)*push;}
        }
        const speed=this.grazing?91:p.speed;
        const step=Math.min(gap,dt*speed*(this.slot===4?1+.65*Math.sin(this.phase):1));
        const norm=Math.max(.57,Math.hypot(dx,dy));
        let x=Math.min(154,Math.max(-154,this.x+step*dx/norm));
        let y=Math.min(125,Math.max(-247,this.y+step*dy/norm));
        if(this.slot!==2&&x< -41&&y< -61&&y> -168){
            if(this.y>= -61)y=-61;
            else if(this.y<= -168)y=-168;
            else x=-41;
        }
        if(Math.abs(dx)>.18)this.facing=dx<0?1:-1;
        this.phase+=Math.hypot(x-this.x,y-this.y)*Math.PI/(p.w*.21);
        this.x=x;this.y=y;this.walking=true;
    }
}
