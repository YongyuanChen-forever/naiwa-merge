import {LIVESTOCK} from './FarmCatalog';

// Foot positions in the shared meadow. A slot identifies a resident, never a
// fence. The initial distribution also keeps returning players' herds apart.
type Point=readonly [number,number];
const coop:Point=[-60,99],stable:Point=[71,99],water:Point=[-48,33],clover:Point=[32,-62];
export const lawn:Point=[115,-177];
const trails:Record<string,readonly [Point,number,number,...Point[]]>={
    hen:[[-78,-42],58,37,[-61,-60],[9,-63],[98,-71],[32,-154],[-94,-136],[-126,-65],[-59,-43]],
    cow:[[81,-24],82,26,[67,4],water,[-120,-75],[-52,-143],[75,-76],[68,-12]],
    duck:[[-124,19],60,33,[-113,48],[-142,55],[-99,47],[-80,9],clover,[-96,-82],[-126,14]],
    sheep:[[-78,-159],74,34,[-78,-128],[-90,-98],[-51,-25],[82,-6],[125,-89],[36,-173],[-56,-208]],
    'angora-rabbit':[[-134,-84],56,42,[-87,-24],[32,-40],[72,-128],[-41,-160],[-129,-91]],
    goat:[[138,-103],73,39,[122,-51],[42,19],[-99,-116],[-94,-214],[38,-218],[121,-90]],
    alpaca:[[-134,-235],70,29,[-100,-216],[-54,-205],[-144,-132],[-81,-66],[-25,12],[87,-42],[51,-193]],
};
export const pens=LIVESTOCK.map(a=>{
    const route=trails[a.id];
    if(!route)return {x:0,y:0,w:0,speed:0,stops:[],home:coop,placed:false};
    const [[x,y],w,speed,...stops]=route;
    const home=a.id==='hen'||a.id==='angora-rabbit'||a.id==='duck'?coop:stable;
    return {x,y,w,speed,stops,home,placed:true};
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
    private exiting=false;
    private arrival=0;
    private rest:number;
    private visit=0;
    private target:Point;
    constructor(readonly slot:number){
        const p=pens[slot];
        this.x=p.x;this.y=p.y;this.target=[p.x,p.y];
        this.rest=.35+(slot*7%11)*.116;
    }
    welcome(){
        // This is called behind the bridge transition, never on a camera
        // change, prompt or market visit. No transaction or timer is touched.
        if(this.grazing||this.onGrass)return;
        const p=pens[this.slot];
        this.x=p.x;this.y=p.y;this.hold=this.visit=0;this.arrival=2.5;
        this.rest=.35+(this.slot*7%11)*.116;
        this.walking=this.exiting=false;
    }
    enter(){
        const p=pens[this.slot];
        if(!p.speed)return;
        [this.x,this.y]=p.home;
        // Walk clear of the front posts before heading for the meadow.
        this.exiting=true;this.target=p.home===coop?[-38,4]:[61,3];
        this.rest=this.visit=this.hold=0;
    }
    graze(){
        this.hold=this.rest=0;
        this.grazing=true;this.exiting=false;
        const side=this.slot===1||this.slot===5?1:-1;
        this.target=[lawn[0]+side*27,lawn[1]+(this.slot<4?9:-13)];
    }
    get swimming(){
        return LIVESTOCK[this.slot].id==='duck'&&((this.x+125)/57)**2+((this.y-52)/20)**2<=1;
    }
    get scale(){return 1-this.y*.0007;}
    tick(dt:number,others:Walker[]){
        const p=pens[this.slot];
        this.walking=false;
        if(!p.speed||!dt)return;
        this.arrival=Math.max(0,this.arrival-dt);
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
            if(this.exiting){this.exiting=false;this.target=[p.x,p.y];return;}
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
        if(!this.exiting&&gap>15)for(const other of others){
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
        let y=Math.min(99,Math.max(-247,this.y+step*dy/norm));
        // Pond and hay have simple envelopes in sole coordinates. Only a
        // duck can cross the stones. Keep the approach between them open.
        if(!this.exiting){
            if(this.arrival>0&&!this.grazing)x=this.x<0?Math.min(-62,x):Math.max(62,x);
            const duck=LIVESTOCK[this.slot].id==='duck';
            if(y>(duck?61:37)&&this.y<=(duck?61:37))y=duck?61:37;
            if(x< -61&&!duck&&y>17){
                if(this.y<=17)y=17;
                else x=-61;
            }
            if(x>87&&y>29){
                if(this.y<=29)y=29;
                else x=87;
            }
            if(x>52&&y< -207&&!this.grazing&&!this.onGrass){
                if(this.y>=-207)y=-207;
                else x=52;
            }
        }
        if(Math.abs(dx)>.18)this.facing=dx<0?1:-1;
        this.phase+=Math.hypot(x-this.x,y-this.y)*Math.PI/(p.w*.21);
        this.x=x;this.y=y;this.walking=true;
    }
}
