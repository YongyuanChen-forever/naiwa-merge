import type { FruitRank } from './model/FruitRules';
import { FRUITS, nextRankAfterMerge } from './model/FruitRules';
import { Evolution, GATE_R } from './Evolution';
import type { Skill } from './Evolution';

export type Mode=0|1;
export interface Pt {x:number;y:number}
export interface Ball extends Pt {
    id:number; rank:FruitRank; r:number; vx:number; vy:number; bank:boolean;
    boosted?:boolean;
    attracted?:boolean;
}
export type Event =
    | {kind:'impact'; x:number;y:number; a:number; b:number; speed:number}
    | {kind:'merge'; x:number;y:number; rank:FruitRank; result:FruitRank|null; points:number; bank:boolean; chain:number; bonus:number; star:boolean; blast:boolean}
    | {kind:'skill';effect:'boost'|'magnet'|'twin';x:number;y:number}
    | {kind:'stop'; change:number; chain:number; saved:boolean; star:boolean};
export const X=166, Y=232, PATH=355;
const STEP=1/120, DRAG=725, WALL=.92, FLOW_SPEED=560;
const RADII=[0,17,19,22,25,28,32,37,43];
// Past the first celebration keep low ranks available for older pairs, but
// supply enough upper ranks to make the next stage reachable in this game.
const ENCORE:readonly FruitRank[]=[1,2,3,4,5,5,6,6,6,7];
const PARTY:readonly FruitRank[]=[1,2,3,4,5,6,6,6,7,7];
const LAYOUT:readonly [FruitRank,number,number][]=[
    [1,-114,110],[1,-43,110],[2,26,110],[3,103,110],
    [4,-85,181],[5,9,181],[4,104,182],
    [6,-94,4],[5,21,13],[2,116,20],
    [7,-45,-92],[3,63,-74],[8,91,-172],[2,-32,-189],[3,-124,-152],
];
const clip=(n:number,max:number)=>Math.max(-max,Math.min(max,n));
const len=(x:number,y:number)=>Math.sqrt(x*x+y*y);
export const near=(a:Pt,b:Pt)=>len(a.x-b.x,a.y-b.y);
export function inside(p:Pt){return Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=X&&Math.abs(p.y)<=Y;}
type Mark=Pt&{d:number};

export class Stroke {
    readonly path:Mark[]=[];
    readonly origin:Pt;
    constructor(point:Pt){
        this.origin={x:point.x,y:point.y};
        this.path.push({...this.origin,d:0});
    }
    get last(){return this.path[this.path.length-1];}
    add(point:Pt) {
        if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||this.last.d>=PATH)return;
        const a=this.last,x=clip(point.x,X),y=clip(point.y,Y);
        const d=len(x-a.x,y-a.y);
        if(d<4)return;
        const step=Math.min(PATH-a.d,d);
        this.path.push({x:a.x+(x-a.x)*step/d,y:a.y+(y-a.y)*step/d,d:a.d+step});
    }
    // Closest point on each segment, so a rapid swipe cannot skip a swimmer.
    entry(b:Ball):number {
        let dist=b.r+15, along=-1;
        for(let i=1;i<this.path.length;i++){
            const a=this.path[i-1],z=this.path[i],dx=z.x-a.x,dy=z.y-a.y;
            const t=Math.max(0,Math.min(1,((b.x-a.x)*dx+(b.y-a.y)*dy)/(dx*dx+dy*dy)));
            const gap=len(b.x-a.x-t*dx,b.y-a.y-t*dy);
            if(gap<dist){dist=gap;along=a.d+t*(z.d-a.d);}
        }
        return along;
    }
    sample(d:number,out:Pt){
        let i=1;
        while(i<this.path.length&&this.path[i].d<d)i++;
        if(i>=this.path.length){out.x=this.last.x;out.y=this.last.y;return;}
        const a=this.path[i-1],b=this.path[i],t=Math.max(0,(d-a.d)/(b.d-a.d));
        out.x=a.x+(b.x-a.x)*t;out.y=a.y+(b.y-a.y)*t;
    }
}
export interface Shot {dx:number;dy:number;speed:number;power:number}
export function shot(a:Pt,b:Pt):Shot|null {
    const distance=near(a,b);
    if(!Number.isFinite(distance)||distance<9)return null;
    const power=Math.min(1,distance/95);
    // Pulling the finger downward stores tension in the opposite direction.
    // The released body travels away from the pull, like a finger flick.
    return {dx:(a.x-b.x)/distance,dy:(a.y-b.y)/distance,speed:380+power*770,power};
}

// Shared by the first-hit forecast and the live integrator. Return the incident
// speed only for a wall contact. Neither call dispatches gameplay events here.
function glide(b:Ball,rebound:number){
    const speed=len(b.vx,b.vy);
    if(speed===0)return 0;
    const reduced=Math.max(0,speed-DRAG*STEP);
    const scale=STEP*(speed+reduced)*.5/speed;
    b.x+=b.vx*scale;b.y+=b.vy*scale;
    b.vx*=reduced/speed;b.vy*=reduced/speed;
    const x=X-b.r,y=Y-b.r;
    const across=Math.abs(b.x)>x,up=Math.abs(b.y)>y;
    if(!across&&!up)return 0;
    if(across){b.x=Math.sign(b.x)*(2*x-Math.abs(b.x));b.vx=-b.vx;}
    if(up){b.y=Math.sign(b.y)*(2*y-Math.abs(b.y));b.vy=-b.vy;}
    b.vx*=rebound;b.vy*=rebound;
    return reduced;
}

const MAX_SPEED=1450;
function limit(b:Ball){
    const speed=len(b.vx,b.vy);
    if(speed<=MAX_SPEED)return;
    b.vx*=MAX_SPEED/speed;b.vy*=MAX_SPEED/speed;
}

// Only an already moving body can change its course. A resting pair cannot
// come together without a shot. Prediction and play use this same integrator.
function steer(b:Ball,balls:readonly Ball[],evo:Evolution){
    const speed2=b.vx*b.vx+b.vy*b.vy;
    if(speed2<4)return;
    if(!b.boosted&&speed2>60*60){
        for(const gate of evo.gates){
            if((b.x-gate.x)**2+(b.y-gate.y)**2>GATE_R*GATE_R)continue;
            b.boosted=true;b.vx*=1.35;b.vy*=1.35;break;
        }
    }
    if(evo.has('magnet')){
        let target:Ball|undefined,range=2*b.r+20;
        for(const other of balls){
            if(other.id===b.id||other.rank!==b.rank)continue;
            const dx=other.x-b.x,dy=other.y-b.y;
            if(dx*dx+dy*dy>range*range||b.vx*dx+b.vy*dy<0)continue;
            const d=len(dx,dy);
            if(d<.001)continue;
            target=other;range=d;
        }
        if(target){
            const force=2200*STEP/range;
            b.vx+=(target.x-b.x)*force;b.vy+=(target.y-b.y)*force;
            b.attracted=true;
        }
    }
    limit(b);
}

// Ghosts use the very same fixed steps. If the echo hits anything first the
// rest of the scene can now move; stop both predictions at that instant.
function trace(balls:readonly Ball[],b:Ball,s:Shot,evo:Evolution,spot:Pt|null){
    const points:Pt[]=[{x:b.x,y:b.y}];
    const p:Ball={...b,vx:s.dx*s.speed,vy:s.dy*s.speed,boosted:false,attracted:false};
    const echo=spot?makeEcho(spot,b,s,-1):null;
    const echoes:Pt[]=spot?[spot]:[];
    const squad=echo?[...balls.map(c=>b===c?p:c),echo]:balls;
    let u=s.dx,v=s.dy;
    const spring=evo.has('spring');
    for(let i=0;i<240;i++){
        const x=p.x,y=p.y;
        steer(p,squad,evo);
        const speed=len(p.vx,p.vy);
        if(speed>0){u=p.vx/speed;v=p.vy/speed;}
        if(glide(p,spring?1:WALL)>0){
            const tx=u===0?Infinity:(Math.sign(u)*(X-b.r)-x)/u;
            const ty=v===0?Infinity:(Math.sign(v)*(Y-b.r)-y)/v;
            const edge=Math.min(tx,ty);
            points.push({x:x+u*edge,y:y+v*edge});
            if(points.length>=(spring?4:3))return {points,echoes,target:null};
            if(Math.sign(p.vx)!==Math.sign(u))u=-u;
            if(Math.sign(p.vy)!==Math.sign(v))v=-v;
        }
        if(echo){
            steer(echo,squad,evo);
            const bounce=glide(echo,spring?1:WALL);
            const contact=squad.some(q=>q!==echo&&(q.x-echo.x)**2+(q.y-echo.y)**2<=(q.r+echo.r)**2);
            if(contact||bounce||near(echo,echoes[echoes.length-1])>=12)
                echoes.push({x:echo.x,y:echo.y});
            if(contact){
                points.push({x:p.x,y:p.y});
                return {points,echoes,target:null};
            }
        }
        for(const other of balls){
            if(other===b)continue;
            const dx=other.x-p.x,dy=other.y-p.y,r=b.r+other.r;
            if(dx*dx+dy*dy>r*r)continue;
            const proj=dx*u+dy*v;
            if(proj<=0&&other.rank!==b.rank)continue;
            const back=Math.max(0,Math.sqrt(Math.max(0,r*r-(dx*v-dy*u)**2))-proj);
            points.push({x:p.x-u*back,y:p.y-v*back});
            return {target:other,points,echoes};
        }
        if(p.vx*p.vx+p.vy*p.vy<4)break;
    }
    points.push({x:p.x,y:p.y});
    return {target:null,points,echoes};
}

function makeEcho(start:Pt,source:Ball,s:Shot,id:number):Ball{
    const rank=source.rank>4?4:source.rank;
    return {id,x:start.x,y:start.y,rank,r:RADII[rank],vx:s.dx*s.speed*.9,vy:s.dy*s.speed*.9,bank:false};
}

export class PoolCore {
    evo!:Evolution;
    starId=0;
    private starCaught=false;
    private usedFlow=false;
    private echoId=0;
    readonly balls:Ball[]=[];
    score=0;
    hearts=3;
    shots=0;
    chain=0;
    best=0;
    laughs=0;
    moving=false;
    private serial=0;
    private clock=0;
    private bankedTime=0;
    private seed=1;
    private age=0;
    private stream:Stroke|null=null;
    private riders=new Map<number,number>();
    private aim={x:0,y:0};
    constructor(private readonly emit:(e:Event)=>void,seed=317,skillSeed=seed){this.reset(seed,false,skillSeed);}
    reset(seed=317,shuffle=false,skillSeed=seed){
        this.evo=new Evolution(skillSeed);
        this.starCaught=this.usedFlow=false;
        this.starId=this.echoId=0;
        this.balls.length=0;
        this.moving=false;this.hearts=3;
        this.score=this.shots=this.chain=this.best=this.laughs=0;
        this.stream=null;this.riders.clear();
        this.clock=this.bankedTime=this.age=0;
        this.seed=seed>>>0;
        for(const [rank,x,y] of LAYOUT)this.create(rank,x,y);
        if(shuffle)this.shuffle();
    }
    // Permute occupied spots before a new pool is shown, keeping the exact
    // opening rank counts. Reject swaps that would place a disc over an edge
    // or close enough to accidentally merge before the first gesture.
    private shuffle(){
        const fits=(a:Ball,b:Ball)=>Math.abs(b.x)+a.r<X&&Math.abs(b.y)+a.r<Y&&
            this.balls.every(c=>c===a||c===b||near(c,b)>c.r+a.r+4);
        for(let i=0;i<100;i++){
            const a=this.balls[i%this.balls.length];
            const b=this.balls[Math.floor(this.random()*this.balls.length)];
            if(a.rank===b.rank||!fits(a,b)||!fits(b,a))continue;
            const x=a.x,y=a.y;
            a.x=b.x;a.y=b.y;b.x=x;b.y=y;
        }
    }
    private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
    private create(rank:FruitRank,x:number,y:number){
        const r=RADII[rank];
        const ball={id:++this.serial,x:clip(x,X-r),y:clip(y,Y-r),rank,r,vx:0,vy:0,bank:false};
        this.balls.push(ball);return ball;
    }
    pick(point:Pt) {
        let best:Ball|null=null, gap=Infinity;
        for(const b of this.balls){
            const d=near(point,b)-b.r;
            if(d<=10&&d<gap){gap=d;best=b;}
        }
        return best;
    }
    choose(skill:Skill){return !this.moving&&this.hearts>0&&this.evo.choose(skill);}
    predict(b:Ball,s:Shot){return trace(this.balls,b,s,this.evo,this.twinSpot(b,s));}
    // Preview and real twin share the same search. Never spawn in contact.
    twinSpot(b:Ball,s:Shot):Pt|null {
        if(!this.evo.readyTwin)return null;
        const r=Math.min(b.r,RADII[4]);
        const fits=(x:number,y:number)=>Math.abs(x)+r<X&&Math.abs(y)+r<Y&&
            this.balls.every(c=>(x-c.x)**2+(y-c.y)**2>(r+c.r+3)**2);
        for(let k=0;k<20;k++){
            const a=Math.atan2(s.dy,s.dx)+(k%2?1:-1)*(Math.PI/2+.31*(k>>1));
            const x=b.x+Math.cos(a)*(b.r+r+8),y=b.y+Math.sin(a)*(b.r+r+8);
            if(fits(x,y))return {x,y};
        }
        for(let y=-Y+r+2;y<Y-r;y+=9)for(let x=-X+r+2;x<X-r;x+=9)if(fits(x,y))return {x,y};
        return null;
    }
    strike(b:Ball,from:Pt,to:Pt) {
        const s=shot(from,to);
        if(!s||this.moving||!this.hearts||this.evo.options.length||!this.balls.includes(b))return false;
        const spot=this.twinSpot(b,s);
        if(this.evo.readyTwin&&!spot)return false;
        b.vx=s.dx*s.speed;b.vy=s.dy*s.speed;
        this.start(false);
        if(spot){
            const c=makeEcho(spot,b,s,++this.serial);
            this.balls.push(c);
            this.echoId=c.id;
            this.emit({kind:'skill',effect:'twin',x:c.x,y:c.y});
        }
        return true;
    }
    flow(stroke:Stroke) {
        if(this.moving||!this.hearts||!this.evo.full||this.evo.options.length||
            stroke.last.d<20||near(stroke.origin,stroke.last)<9)return false;
        for(const b of this.balls){
            const d=stroke.entry(b);
            if(d>=0)this.riders.set(b.id,d);
        }
        if(!this.riders.size)return false;
        this.stream=stroke;
        this.evo.charge=0;
        this.start(true);
        return true;
    }
    private start(flow:boolean){
        this.usedFlow=flow;this.starCaught=false;
        this.shots++;
        this.chain=0;
        this.age=this.bankedTime=0;
        this.moving=true;
        for(const b of this.balls){b.bank=false;b.boosted=false;b.attracted=false;}
    }
    get wake(){return this.stream;}
    get elapsed(){return this.age;}
    update(dt:number){
        if(!this.moving||!(dt>0)||!Number.isFinite(dt))return;
        this.bankedTime+=Math.min(dt,1/15);
        for(let i=0;i<8&&this.moving&&this.bankedTime+1e-9>=STEP;i++){
            this.bankedTime-=STEP;
            this.step();
        }
    }
    private advance(b:Ball){
        const stream=this.stream,at=this.riders.get(b.id);
        if(stream&&at!==undefined){
            // Steer toward a moving sample, never overwrite position. A rider
            // that reaches the end coasts, leaving room for the next one.
            const d=at+this.age*FLOW_SPEED;
            if(d>stream.last.d+22)this.riders.delete(b.id);
            else {
                stream.sample(d+24,this.aim);
                const x=this.aim.x-b.x,y=this.aim.y-b.y;
                const f=Math.min(20,680/Math.max(1,len(x,y)));
                b.vx+=(x*f-b.vx)*.36;b.vy+=(y*f-b.vy)*.36;
            }
        }
        const boosted=b.boosted,attracted=b.attracted;
        steer(b,this.balls,this.evo);
        if(!boosted&&b.boosted)this.emit({kind:'skill',effect:'boost',x:b.x,y:b.y});
        if(!attracted&&b.attracted)this.emit({kind:'skill',effect:'magnet',x:b.x,y:b.y});
        const speed=glide(b,this.evo.has('spring')?1:WALL);
        if(speed>55){
            b.bank=true;
            this.impact(b,0,speed);
        }
    }
    private impact(a:Ball,id:number,speed:number){
        if(speed<95||this.age<this.clock)return;
        this.clock=this.age+.052;
        this.emit({kind:'impact',a:a.id,b:id,x:a.x,y:a.y,speed});
    }
    private merge(a:Ball,b:Ball,i:number,j:number){
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2,bank=a.bank||b.bank;
        const result=nextRankAfterMerge(a.rank);
        const star=this.starId===a.id||this.starId===b.id;
        if(star){this.starId=0;this.starCaught=true;}
        const base=Number(FRUITS[a.rank-1].mergePoints)*(bank?(this.evo.triple?3:2):1);
        const bonus=this.chain>=1&&this.evo.has('combo')?Math.round(base*.5):0;
        const points=base+bonus+(star?300:0);
        const blast=result!==null&&result>=5&&this.evo.has('blast');
        this.score+=points;this.chain++;this.best=Math.max(this.best,this.chain);
        this.balls.splice(j,1);this.balls.splice(i,1);
        if(result){
            const c=this.create(result,x,y);
            // Carry the approach through the newly formed disc for trick shots.
            const vx=a.vx+b.vx,vy=a.vy+b.vy;
            const k=Math.min(.88,1140/Math.max(1,len(vx,vy)));
            c.vx=vx*k;c.vy=vy*k;
            const entry=Math.max(this.riders.get(a.id)??-1,this.riders.get(b.id)??-1);
            if(entry>=0)this.riders.set(c.id,entry);
            if(blast)for(const q of this.balls){
                const d=near(c,q);
                if(c===q||d<.01||d>=130)continue;
                const impulse=(130-d)*3.1/d;
                q.vx+=(q.x-c.x)*impulse;q.vy+=(q.y-c.y)*impulse;limit(q);
            }
        } else this.laughs++;
        this.riders.delete(a.id);this.riders.delete(b.id);
        this.emit({kind:'merge',x,y,rank:a.rank,result,points,bank,chain:this.chain,star,blast,bonus});
    }
    private contacts() {
        const all=this.balls;
        // After consuming a pair start again. Every such restart shrinks the set.
        outer:for(let i=0;i<all.length;i++){
            const a=all[i];
            for(let j=i+1;j<all.length;j++){
                const b=all[j],dx=b.x-a.x,dy=b.y-a.y,r=a.r+b.r;
                const d2=dx*dx+dy*dy;
                if(d2>r*r)continue;
                if(a.rank===b.rank){this.merge(a,b,i,j);i=-1;continue outer;}
                const d=Math.sqrt(d2),nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0;
                const fraction=b.r*b.r/(a.r*a.r+b.r*b.r);
                const shift=r-d+.015;
                a.x=clip(a.x-nx*fraction*shift,X-a.r);a.y=clip(a.y-ny*fraction*shift,Y-a.r);
                b.x=clip(b.x+nx*(1-fraction)*shift,X-b.r);b.y=clip(b.y+ny*(1-fraction)*shift,Y-b.r);
                const approach=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
                if(approach<=0)continue;
                const impulse=approach*1.87;
                a.vx-=nx*impulse*fraction;a.vy-=ny*impulse*fraction;
                b.vx+=nx*impulse*(1-fraction);b.vy+=ny*impulse*(1-fraction);
                limit(a);limit(b);
                this.impact(a,b.id,approach);
            }
        }
    }
    private step(){
        this.age+=STEP;
        for(const b of this.balls)this.advance(b);
        if(this.stream&&!this.riders.size)this.stream=null;
        this.contacts();this.contacts();
        if(this.age>=1.92||(!this.stream&&this.balls.every(b=>b.vx*b.vx+b.vy*b.vy<4))){
            for(let i=0;i<8;i++)this.contacts();
            if(this.echoId){
                const at=this.balls.findIndex(b=>b.id===this.echoId);
                if(at>=0)this.balls.splice(at,1);
                this.echoId=0;
            }
            for(const b of this.balls)b.vx=b.vy=0;
            this.stream=null;this.riders.clear();
            this.moving=false;this.clock=0;
            const previous=this.hearts;
            const saved=!this.chain&&this.evo.guardLeft;
            if(saved)this.evo.guardLeft=false;
            else if(!this.chain)this.hearts--;
            else this.hearts=Math.min(3,this.hearts+Number(this.chain>=2)+Number(this.starCaught));
            if(this.hearts)this.refill();
            this.evo.finish(this.shots,this.chain,this.laughs,this.usedFlow,this.hearts>0);
            this.starId=0;
            if(this.evo.star&&this.hearts){
                const choices=this.balls.filter(b=>this.balls.some(c=>c.rank===b.rank&&c.id!==b.id));
                if(choices.length)this.starId=choices[this.shots%choices.length].id;
            }
            this.emit({kind:'stop',change:this.hearts-previous,chain:this.chain,saved,star:this.starCaught});
        }
    }
    private refill(){
        // Add only between shots. Limit new ranks and never spawn in contact.
        while(this.balls.length<13){
            const draw=this.random();
            const chosen=this.laughs===0?(1+Math.floor(draw*5)) as FruitRank:
                (this.laughs===1?ENCORE:PARTY)[Math.floor(draw*10)];
            const r=RADII[chosen];
            let fit:Pt|null=null,clearance=3;
            for(let n=0;n<80;n++){
                const x=(this.random()*2-1)*(X-r-3),y=(this.random()*2-1)*(Y-r-3);
                let gap=999;
                for(const b of this.balls)gap=Math.min(gap,len(b.x-x,b.y-y)-b.r-r);
                if(gap>clearance){fit={x,y};clearance=gap;}
            }
            if(!fit)break;
            this.create(chosen,fit.x,fit.y);
        }
    }
}
