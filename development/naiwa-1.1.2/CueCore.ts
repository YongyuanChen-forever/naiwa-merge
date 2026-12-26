import {spinAt,follow,cushion} from './CueSpin';
import type {Spin} from './CueSpin';
import type { FruitRank } from './model/FruitRules';

export interface Spot { x:number; y:number }
export interface CueBall extends Spot {
    id:number; rank:FruitRank; vx:number; vy:number;
    potted:boolean; bank:boolean;
}
export const X=156, Y=228, R=18;
const STEP=1/120, FRICTION=490, RAIL=.87, CONTACT=.973;
const LIMIT_X=X-R, LIMIT_Y=Y-R, DIAMETER=R*2;
export const POCKETS=[-1,1].reduce<Spot[]>((all,s)=>all.concat(
    {x:149*s,y:222},{x:153*s,y:0},{x:149*s,y:-222}
),[]);
const capture=(p:Spot)=>p.y===0?26:27;
const distance=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(b:Spot)=>({x:b.x,y:b.y});

export const RACKS=[
    {name:'初试球杆',goal:'打进 1 颗彩球',par:1,white:[-44,-126],colors:[[6,79,96]]},
    {name:'左右开弓',goal:'打进两颗彩球',par:2,white:[-10,-132],colors:[[4,-96,-53],[1,83,75]]},
    {name:'借墙入袋',goal:'白球或彩球先碰边',par:1,white:[42,-160],colors:[[5,-42,115]]},
    {name:'一杆双响',goal:'一杆打进两颗球',par:1,white:[0,-116],colors:[[6,-22,58],[2,22,58]]},
    {name:'满桌派对',goal:'清空全部彩球',par:5,white:[0,-115],
        colors:[[6,-92,-46],[2,92,-46],[1,-97,110],[5,97,110],[4,17,91]]},
] as const;

function rack(level:number):CueBall[]{
    const {white,colors}=RACKS[level-1];
    function ball(id:number,rank:FruitRank,x:number,y:number):CueBall {
        return {id,rank,x,y,vx:0,vy:0,potted:false,bank:false};
    }
    return [ball(0,8,white[0],white[1]),...colors.map(([rank,x,y],i)=>ball(i+1,rank,x,y))];
}

export interface Direction { dx:number; dy:number }
export interface Strike extends Direction { power:number; speed:number; spin?:Spin }
export const powerShot=(v:Direction,power:number):Strike=>({...v,power,speed:190+900*power});
export function cueShot(from:Spot,to:Spot,guides:readonly Direction[]=[]):Strike|null{
    const d=distance(from,to);
    if(!Number.isFinite(d)||d<12)return null;
    const dx=(to.x-from.x)/d,dy=(to.y-from.y)/d;
    // A small angular detent lets a finger hold a cut while adjusting power.
    // No changes to body velocities or pocket eligibility during play.
    let dir={dx,dy},closest=Math.cos(3.8*Math.PI/180);
    for(const guide of guides){
        const dot=dx*guide.dx+dy*guide.dy;
        if(dot>closest){closest=dot;dir=guide;}
    }
    return powerShot(dir,Math.min(1,(d-10)/100));
}
export type CueEvent =
    | {kind:'hit';a:CueBall;b:CueBall|null;speed:number}
    | {kind:'pot';ball:CueBall;pocket:Spot};

interface Outcome { pots:number; banks:number; scratch:boolean; hit:boolean }
const empty=():Outcome=>({pots:0,banks:0,scratch:false,hit:false});
type Emit=(event:CueEvent)=>void;

// Relative ray vs. circle. Return only the entering root so two separating
// balls touching at a shared point cannot receive the same impulse twice.
function arrival(x:number,y:number,vx:number,vy:number,r:number){
    const projection=x*vx+y*vy;
    if(projection>=-1e-7)return Infinity;
    const v2=vx*vx+vy*vy;
    const determinant=projection*projection-v2*(x*x+y*y-r*r);
    if(determinant<=0)return Infinity;
    return Math.max(0,(-projection-Math.sqrt(determinant))/v2);
}

// Resolve in time-of-impact order, including cushion -> ball and ball -> ball
// within the same tick. All balls advance by the same interval at each event.
function step(balls:CueBall[],out:Outcome,spin:Spin,emit?:Emit){
    let remaining=STEP;
    for(let pass=0;remaining>1e-10&&pass<24;pass++){
        let dt=remaining,first:CueBall|null=null,other:CueBall|null=null,pocket:Spot|null=null,side=false;
        for(let i=0;i<balls.length;i++){
            const a=balls[i];
            if(a.potted)continue;
            if(a.vx||a.vy){
                const tx=a.vx?(Math.sign(a.vx)*LIMIT_X-a.x)/a.vx:Infinity;
                const ty=a.vy?(Math.sign(a.vy)*LIMIT_Y-a.y)/a.vy:Infinity;
                if(Math.min(tx,ty)<=dt){
                    dt=Math.max(0,Math.min(tx,ty));first=a;other=pocket=null;side=tx<ty;
                }
                for(const p of POCKETS){
                    const t=arrival(a.x-p.x,a.y-p.y,a.vx,a.vy,capture(p));
                    if(t<=dt){dt=t;first=a;pocket=p;other=null;}
                }
            }
            for(let j=i+1;j<balls.length;j++){
                const b=balls[j];
                if(b.potted)continue;
                const t=arrival(a.x-b.x,a.y-b.y,a.vx-b.vx,a.vy-b.vy,DIAMETER);
                if(t<=dt){dt=t;first=a;other=b;pocket=null;}
            }
        }
        for(const a of balls){a.x+=a.vx*dt;a.y+=a.vy*dt;}
        remaining-=dt;
        if(!first)break;
        const a=first,b=other;
        if(pocket){
            a.vx=a.vy=0;a.potted=true;
            if(a.id===0)out.scratch=true;
            else {out.pots++;if(a.bank)out.banks++;}
            emit?.({kind:'pot',ball:a,pocket});
        }else if(b){
            const nx=(b.x-a.x)/DIAMETER,ny=(b.y-a.y)/DIAMETER;
            const speed=nx*(a.vx-b.vx)+ny*(a.vy-b.vy);
            const impulse=speed*(1+CONTACT)*.5;
            a.vx-=nx*impulse;a.vy-=ny*impulse;
            b.vx+=nx*impulse;b.vy+=ny*impulse;
            if(a.id===0&&!out.hit){follow(a,spin,nx,ny,speed);out.hit=true;}
            // Credit follows an incoming rebounded ball transferring momentum,
            // never an unrelated wall contact after the target has left.
            if(a.bank&&a.vx*nx+a.vy*ny+impulse>0)b.bank=true;
            if(b.bank&&b.vx*nx+b.vy*ny-impulse<0)a.bank=true;
            emit?.({kind:'hit',a,b,speed});
        }else{
            const speed=Math.abs(side?a.vx:a.vy);
            a.vx*=side?-RAIL:RAIL;a.vy*=side?RAIL:-RAIL;
            if(!a.id)cushion(a,spin,side);
            a.bank=true;
            emit?.({kind:'hit',a,b:null,speed});
        }
    }
    let moving=false;
    for(const a of balls){
        const speed=Math.hypot(a.vx,a.vy);
        if(!speed)continue;
        const k=Math.max(0,1-FRICTION*STEP/speed);
        a.vx*=k;a.vy*=k;
        if(k>0)moving=true;
    }
    return moving;
}

function launch(balls:CueBall[],s:Strike){
    for(const b of balls)b.bank=false;
    balls[0].vx=s.dx*s.speed;balls[0].vy=s.dy*s.speed;
}

export interface Forecast extends Outcome {
    paths:Spot[][];
    holes:Spot[];
    contact:Spot|null;
}
export function predict(balls:readonly CueBall[],shot:Strike):Forecast{
    const copy=balls.map(b=>({...b})),paths=copy.map(b=>[point(b)]);
    const forecast:Forecast={...empty(),paths,holes:[],contact:null};
    const notice=(e:CueEvent)=>{
        if(e.kind==='pot'){
            paths[e.ball.id].push(point(e.pocket));
            if(e.ball.id)forecast.holes.push(e.pocket);
            return;
        }
        paths[e.a.id].push(point(e.a));
        if(e.b){
            if(e.a.id===0&&!forecast.contact)forecast.contact=point(e.a);
            paths[e.b.id].push(point(e.b));
        }
    };
    launch(copy,shot);
    const spin=spinAt(shot.spin?.side,shot.spin?.top);
    while(step(copy,forecast,spin,notice)){ /* Same integrator as live play. */ }
    for(const b of copy){
        const path=paths[b.id];
        if(!b.potted&&distance(path[path.length-1],b)>.5)path.push(point(b));
    }
    return forecast;
}

// Candidate directions come from the geometric contact point behind a target.
// Verify the full shot before offering a guide. A missed cut creates a new table.
export function cueGuides(level:number,balls:readonly CueBall[]):Direction[]{
    const white=balls[0],guides:Direction[]=[],fallback:Direction[]=[];
    const add=(x:number,y:number)=>{
        const d=Math.hypot(x,y);
        if(d<.01)return;
        const dir={dx:x/d,dy:y/d};
        const f=predict(balls,powerShot(dir,1));
        if(!f.pots||level===3&&!f.banks||level===4&&f.pots<2)return;
        // Scratching the white is allowed. Prefer a clean line when available.
        if(f.scratch)fallback.push(dir);
        else guides.push(dir);
    };
    if(level===4){add(0,1);return guides;}
    for(const b of balls){
        if(!b.id||b.potted)continue;
        for(const p of POCKETS){
            const d=distance(b,p),u=(p.x-b.x)/d,v=(p.y-b.y)/d;
            const x=b.x-u*DIAMETER,y=b.y-v*DIAMETER;
            if(Math.abs(x)>LIMIT_X||Math.abs(y)>LIMIT_Y)continue;
            if(level===3){
                for(const side of [1,-1])add(2*side*LIMIT_X-x-white.x,y-white.y);
            }else if((x-white.x)*u+(y-white.y)*v>0)add(x-white.x,y-white.y);
        }
    }
    return guides.length?guides:fallback;
}

export class CueCore {
    readonly level:number;
    balls:CueBall[];
    guides:Direction[];
    shots=0;
    score=0;
    moving=false;
    status:'play'|'won'='play';
    last=empty();
    best=0;
    banks=0;
    private fraction=0;
    private pause=0;
    private spin=spinAt();
    private readonly emit?:Emit;

    constructor(level=1,emit?:Emit){
        this.level=level;this.emit=emit;
        this.balls=rack(level);
        this.guides=cueGuides(level,this.balls);
    }
    get count(){return this.balls.filter(b=>b.id&&b.potted).length;}
    strike(from:Spot,to:Spot):boolean{
        if(this.moving||this.status!=='play')return false;
        const s=cueShot(from,to,this.guides);
        return !!s&&this.fire(s);
    }
    fire(s:Strike):boolean{
        if(this.moving||this.status!=='play'||!(s.power>0&&s.power<=1)||Math.abs(Math.hypot(s.dx,s.dy)-1)>1e-6||!Number.isFinite(s.dx+s.dy))return false;
        this.spin=spinAt(s.spin?.side,s.spin?.top);
        this.fraction=this.pause=0;
        this.last=empty();this.shots++;this.moving=true;
        launch(this.balls,powerShot(s,s.power));
        return true;
    }
    update(dt:number):void{
        if(!this.moving||!(dt>0)||!Number.isFinite(dt))return;
        this.fraction+=Math.min(.1,dt);
        while(this.moving&&this.fraction+1e-9>=STEP){
            this.fraction-=STEP;
            if(this.pause){
                if(--this.pause===0)this.settle();
            }else if(!step(this.balls,this.last,this.spin,this.emit)){
                // Leave time for the last pocket animation before a respot.
                this.pause=this.last.pots||this.last.scratch?33:8;
            }
        }
    }
    private settle(){
        this.moving=false;
        const {pots,banks,scratch}=this.last;
        if(this.level===3&&!banks||this.level===4&&pots<2){
            this.balls=rack(this.level);
            return;
        }
        this.score+=100*pots+50*banks+100*Math.max(0,pots-1);
        this.best=Math.max(this.best,pots);this.banks+=banks;
        if(this.count===this.balls.length-1){
            this.status='won';this.guides=[];return;
        }
        if(scratch){
            const [x,y]=RACKS[this.level-1].white,b=this.balls[0];
            for(const p of [{x,y},{x:0,y:0},{x:-80,y:0},{x:80,y:0},{x:0,y:90},{x:0,y:-20},{x:0,y:-180}]){
                if(this.balls.some(c=>!c.potted&&distance(p,c)<DIAMETER+2))continue;
                b.x=p.x;b.y=p.y;b.potted=false;
                break;
            }
        }
        this.guides=cueGuides(this.level,this.balls);
    }
}
