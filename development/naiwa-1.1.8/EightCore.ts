import {spinAt,follow,cushion} from './CueSpin';
import type {Spin} from './CueSpin';
// Chinese eight-ball in table-local coordinates. No dependencies on Creator,
// platform APIs, frame rate or wall clock. Ball indices are their numbers.
export interface Spot { x:number; y:number }
export interface Direction { dx:number; dy:number }
export interface Strike extends Direction { power:number; spin?:Spin }
export interface Plan extends Strike { place?:Spot }
export interface EightBall extends Spot { id:number; vx:number; vy:number; potted:boolean }
export type Player=0|1;
export type Group='open'|'solid'|'stripe';
export type Hand='head'|'any'|'none';
export type EightEvent =
    | {kind:'hit';a:EightBall;b:EightBall|null;speed:number}
    | {kind:'pot';ball:EightBall;pocket:Spot};
type Emit=(event:EightEvent)=>void;
export interface Aim {
    contact:Spot;
    first:number|null;
    objectEnd:Spot|null;
    cueEnd:Spot|null;
    pocket:Spot|null;
    legal:boolean;
    short:boolean;
}
export interface Result {
    shooter:Player;
    isBreak:boolean;
    first:number|null;
    pots:number[];
    rails:number[];
    afterRail:boolean;
    foul:string;
    reason:string;
    continued:boolean;
}

export const X=153, Y=225, R=11, HEAD=-Y/2, FOOT=Y/2;
export const POCKETS:Spot[]=[-1,1].reduce<Spot[]>((all,s)=>all.concat(
    {x:(X-4)*s,y:Y-4},{x:(X-2)*s,y:0},{x:(X-4)*s,y:4-Y}
),[]);
const L=X-R, H=Y-R, D=R*2, STEP=1/120;
const FRICTION=350, CONTACT=.965, RAIL=.865;
const LOW=80, MAX=1320, BREAK_MAX=2270;
const speedFor=(power:number,breakShot:boolean)=>LOW+((breakShot?BREAK_MAX:MAX)-LOW)*power;
const home={x:0,y:HEAD-26};
const capture=(p:Spot)=>p.y===0?15.5:16.5;
const distance=(a:Spot,b:Spot)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(a:Spot)=>({x:a.x,y:a.y});
const other=(turn:Player):Player=>turn===0?1:0;
const groupOf=(id:number):Group=>!id||id===8?'open':id<8?'solid':'stripe';
function unit(dx:number,dy:number):Direction|null{
    const d=Math.hypot(dx,dy);
    return Number.isFinite(d)&&d>1e-7?{dx:dx/d,dy:dy/d}:null;
}
function freshResult(shooter:Player,isBreak:boolean):Result{
    return {shooter,isBreak,first:null,pots:[],rails:[],afterRail:false,foul:'',reason:'',continued:false};
}

// Separate the seeded number draw from shot planning. Repeated queries for
// the same turn produce exactly the same plan and never advance the match.
function draw(seed:number){
    let value=seed>>>0;
    return ()=>{
        value=(Math.imul(value,1664525)+1013904223)>>>0;
        return value/4294967296;
    };
}
function rack(seed:number):EightBall[]{
    const random=draw(seed);
    const numbers=[2,3,4,5,6,7,9,10,11,12,13,14,15];
    for(let i=numbers.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [numbers[i],numbers[j]]=[numbers[j],numbers[i]];
    }
    const left=numbers.pop()!;
    const right=numbers.splice(numbers.findIndex(id=>groupOf(id)!==groupOf(left)),1)[0];
    const balls:EightBall[]=[{id:0,...home,vx:0,vy:0,potted:false}];
    // A little clearance on the horizontal axis avoids zero-time contacts
    // while keeping the rows tightly packed in the direction of the break.
    const pitch=D+1.6;
    for(let row=0;row<5;row++){
        for(let col=0;col<=row;col++){
            const id=row===0?1:row===2&&col===1?8:
                row===4&&col===0?left:row===4&&col===4?right:numbers.pop()!;
            balls[id]={id,x:(col-row*.5)*pitch,y:FOOT+row*(D+.1)*Math.sqrt(3)/2,
                vx:0,vy:0,potted:false};
        }
    }
    return balls;
}

// Earliest entering root for moving circles in relative coordinates. Ignore
// an existing contact when the two bodies are moving apart.
function arrival(x:number,y:number,vx:number,vy:number,r:number):number{
    const dot=x*vx+y*vy;
    if(dot>=-1e-8)return Infinity;
    const speed2=vx*vx+vy*vy;
    const disc=dot*dot-speed2*(x*x+y*y-r*r);
    return disc<=0?Infinity:Math.max(0,(-dot-Math.sqrt(disc))/speed2);
}
interface Hit {
    t:number;
    side:boolean;
    pocket:Spot|null;
    ball:EightBall|null;
}
function railTime(p:number,v:number,limit:number){
    return v?(Math.sign(v)*limit-p)/v:Infinity;
}
// Shared by the guide, computer player and live simulation. For guides,
// a unit ray measures distance. For the simulation the result is in seconds.
function intercept(from:Spot,vx:number,vy:number,balls:EightBall[],skip:number,live:boolean):Hit{
    const tx=railTime(from.x,vx,L),ty=railTime(from.y,vy,H);
    let t=Math.max(0,Math.min(tx,ty)),pocket:Spot|null=null,ball:EightBall|null=null;
    for(const p of POCKETS){
        const time=arrival(from.x-p.x,from.y-p.y,vx,vy,capture(p));
        if(time<=t){pocket=p;t=time;}
    }
    for(const b of balls){
        if(b.potted||b.id===skip)continue;
        // A ray always ignores the (possibly relocated) cue ball. During
        // play, each pair of moving balls only needs to be visited once.
        if(live?b.id<skip&&(b.vx||b.vy):!b.id)continue;
        const time=arrival(from.x-b.x,from.y-b.y,
            live?vx-b.vx:vx,live?vy-b.vy:vy,D);
        if(time<t){ball=b;pocket=null;t=time;}
    }
    return {t,side:tx<ty,pocket,ball};
}
function advance(p:Spot,d:Direction,length:number):Spot{
    return {x:p.x+d.dx*length,y:p.y+d.dy*length};
}
function ray(balls:EightBall[],p:Spot,d:Direction,skip=0){
    return intercept(p,d.dx,d.dy,balls,skip,false);
}
function cueGuide(balls:EightBall[],origin:Spot,d:Direction,limit:number,skip:number):Spot{
    return advance(origin,d,Math.min(limit,ray(balls,origin,d,skip).t));
}

// Match the fixed-step velocity loss exactly, including the unfinished
// fraction of the impact tick. This is a first-impact guide, not a claim
// that another ball cannot later carom into the projected path.
const loss=FRICTION*STEP;
function travel(speed:number,ticks=Math.ceil(speed/loss)){
    return speed<=0?0:STEP*ticks*(speed-(ticks-1)*loss/2);
}
function afterImpact(speed:number,length:number,ratio:number){
    if(speed===Infinity)return Infinity;
    const peak=speed+loss/2;
    const root=(peak-Math.sqrt(Math.max(0,peak*peak-2*FRICTION*length)))/loss;
    const ticks=Math.max(0,Math.ceil(root)-1);
    const incoming=speed-ticks*loss;
    if(incoming<=0)return 0;
    const rest=Math.max(0,STEP-(length-travel(speed,ticks))/incoming);
    const outgoing=incoming*ratio;
    return rest*outgoing+travel(outgoing-loss);
}

interface Stroke {
    spin:Spin;
    hand:Hand;
    targets:number[];
    crossed:boolean;
    behind:boolean;
}
// Fixed-size ticks, subdivided at the exact time of each impact. All balls
// advance together so a fast break can transmit an impulse through the rack
// within one tick. Friction applies once per tick, never once per collision.
function step(balls:EightBall[],stroke:Stroke,out:Result,emit?:Emit):boolean{
    let remaining=STEP;
    for(let pass=0;remaining>1e-10&&pass<96;pass++){
        let dt=remaining,a:EightBall|null=null,hit:Hit|null=null;
        for(const b of balls){
            if(!b.vx&&!b.vy)continue;
            const h=intercept(b,b.vx,b.vy,balls,b.id,true);
            if(h.t<=dt){dt=h.t;hit=h;a=b;}
        }
        for(const b of balls){b.x+=b.vx*dt;b.y+=b.vy*dt;}
        remaining-=dt;
        if(balls[0].y>=HEAD)stroke.crossed=true;
        if(!hit||!a)break;
        const {ball:b,pocket,side}=hit;
        if(pocket){
            a.vx=a.vy=0;a.potted=true;
            out.pots.push(a.id);
            emit?.({kind:'pot',ball:a,pocket});
        }else if(b){
            const nx=(b.x-a.x)/D,ny=(b.y-a.y)/D;
            const speed=nx*(a.vx-b.vx)+ny*(a.vy-b.vy);
            const impulse=(1+CONTACT)*speed/2;
            a.vx-=nx*impulse;a.vy-=ny*impulse;
            b.vx+=nx*impulse;b.vy+=ny*impulse;
            if(out.first===null&&(a.id===0||b.id===0)){
                const first=a.id===0?b:a;
                out.first=first.id;
                if(a.id===0)follow(a,stroke.spin,nx,ny,speed);
                stroke.behind=stroke.hand==='head'&&!stroke.crossed&&first.y<HEAD;
            }
            emit?.({kind:'hit',a,b,speed});
        }else{
            const speed=Math.abs(side?a.vx:a.vy);
            a.vx*=side?-RAIL:RAIL;a.vy*=side?RAIL:-RAIL;
            if(!a.id)cushion(a,stroke.spin,side);
            if(out.first!==null)out.afterRail=true;
            if(a.id&&!out.rails.includes(a.id))out.rails.push(a.id);
            emit?.({kind:'hit',a,b:null,speed});
        }
    }
    let moving=false;
    for(const b of balls){
        if(!b.vx&&!b.vy)continue;
        const k=Math.max(0,1-FRICTION*STEP/Math.hypot(b.vx,b.vy));
        b.vx*=k;b.vy*=k;
        if(k>0)moving=true;
    }
    return moving;
}

// Decide from the targets at the start of the shot. Pocketing the last
// group ball and the eight together cannot make the eight a legal target.
function rule(stroke:Stroke,out:Result){
    const {first,pots,isBreak}=out;
    const scratch=pots.includes(0),eight=pots.includes(8),scored=pots.some(id=>id!==0);
    let hand:Hand='none',assign:Group='open',winner:Player|null=null,rerack=false;
    if(isBreak){
        if(scratch){
            out.foul='白球入袋';
            hand='head';
        }else if(!scored&&out.rails.length<4){
            out.foul=first===null?'开球未碰球':'开球不足四球碰库';
            hand='head';rerack=true;
        }else out.continued=scored;
        out.reason=rerack?'对方重新开球':scratch?'线后自由球':
            eight?'黑八复位，继续击球':scored?'开球进袋，继续击球':'开球未进，换手';
    }else{
        const onEight=stroke.targets.length===1&&stroke.targets[0]===8;
        if(scratch)out.foul='白球入袋';
        else if(first===null)out.foul='未碰到目标球';
        else if(stroke.behind)out.foul='直接碰线后球';
        else if(!stroke.targets.includes(first))out.foul=first===8?'先碰黑八':onEight?'未先碰黑八':'先碰对方球';
        else if(!scored&&!out.afterRail)out.foul='碰球后未碰库';
        if(eight){
            const won=onEight&&!out.foul;
            winner=won?out.shooter:other(out.shooter);
            out.reason=won?'黑八入袋':scratch?'黑白同落':!onEight?'提前打进黑八':'犯规打进黑八';
        }else if(out.foul){
            hand='any';
            out.reason='全台自由球';
        }else if(first!==null){
            const group=groupOf(first);
            out.continued=group!=='open'&&pots.some(id=>groupOf(id)===group);
            if(out.continued)assign=group;
            out.reason=out.continued?'进球，继续击球':scored?'只进异组球，换手':'未进球，换手';
        }
    }
    return {hand,assign,winner,rerack};
}

function clear(balls:EightBall[],p:Spot,ignore:number):boolean{
    return Math.abs(p.x)<=L&&Math.abs(p.y)<=H&&
        POCKETS.every(hole=>distance(hole,p)>capture(hole)+.1)&&
        balls.every(b=>b.id===ignore||b.potted||distance(b,p)>=D+.01);
}
// The head area contains more candidate spots than the remaining balls can
// cover, even if all of them happen to have stopped behind the head string.
function freeSpot(balls:EightBall[],ignore:number):Spot{
    if(clear(balls,home,ignore))return point(home);
    for(let y=HEAD-1;y>=-H;y-=D+1){
        for(let x=-L;x<=L;x+=D+1)if(clear(balls,{x,y},ignore))return {x,y};
    }
    throw new Error('No space to place the ball');
}
function respot(balls:EightBall[],id:number):void{
    // Each obstructing ball excludes an interval of the long axis. Its
    // endpoints are the nearest possible new stations on either side.
    const choices=[FOOT];
    for(const b of balls){
        if(b.id===id||b.potted||Math.abs(b.x)>D+.03)continue;
        const h=Math.sqrt((D+.03)**2-b.x*b.x);
        choices.push(b.y+h,b.y-h);
    }
    const rank=(y:number)=>y>=FOOT?y-FOOT:2*H+FOOT-y;
    choices.sort((a,b)=>rank(a)-rank(b));
    const y=choices.find(y=>clear(balls,{x:0,y},id));
    const p=y===undefined?freeSpot(balls,id):{x:0,y};
    Object.assign(balls[id],p,{potted:false,vx:0,vy:0});
}

export class EightCore {
    balls:EightBall[];
    turn:Player=0;
    winner:Player|null=null;
    groups:[Group,Group]=['open','open'];
    hand:Hand='head';
    isBreak=true;
    moving=false;
    shots=0;
    last=freshResult(0,true);
    private readonly seed:number;
    private readonly emit?:Emit;
    private stroke:Stroke={spin:spinAt(),hand:'head',targets:[],crossed:false,behind:false};
    private fraction=0;
    private pause=0;

    constructor(emit?:Emit,seed=1){
        this.emit=emit;this.seed=seed;
        this.balls=rack(seed);
    }
    targets(player:Player=this.turn):number[]{
        if(this.winner!==null)return [];
        const group=this.groups[player];
        const eligible=this.balls.filter(b=>b.id&&!b.potted&&b.id!==8&&
            (group==='open'||groupOf(b.id)===group)).map(b=>b.id);
        if((this.isBreak||!eligible.length)&&!this.balls[8].potted)eligible.push(8);
        return eligible;
    }
    canPlace(p:Spot):boolean{
        return !this.moving&&this.winner===null&&this.hand!=='none'&&
            (this.hand==='any'||p.y<HEAD)&&clear(this.balls,p,0);
    }
    place(p:Spot):boolean{
        if(!this.canPlace(p))return false;
        this.balls[0].x=p.x;this.balls[0].y=p.y;
        return true;
    }
    aim(dir:Direction&{power?:number;spin?:Spin}):Aim{
        const w=this.balls[0],d=unit(dir.dx,dir.dy);
        const aim:Aim={first:null,contact:point(w),cueEnd:null,objectEnd:null,pocket:null,legal:false,short:false};
        if(!d||this.moving||this.winner!==null)return aim;
        const hit=ray(this.balls,w,d);
        const speed=dir.power===undefined?Infinity:speedFor(dir.power,this.isBreak);
        const reach=speed===Infinity?Infinity:travel(speed);
        if(reach<hit.t){
            aim.contact=advance(w,d,reach);
            aim.short=true;
            return aim;
        }
        const contact=aim.contact=advance(w,d,hit.t);
        const b=hit.ball;
        if(!b){
            aim.pocket=hit.pocket;
            if(!hit.pocket){
                const v={vx:hit.side?-d.dx:d.dx,vy:hit.side?d.dy:-d.dy};
                cushion(v,spinAt(dir.spin?.side,dir.spin?.top),hit.side);
                const bounce=unit(v.vx,v.vy)!;
                aim.cueEnd=cueGuide(this.balls,contact,bounce,Math.min(55,afterImpact(speed,hit.t,RAIL)),0);
            }
            return aim;
        }
        aim.first=b.id;
        aim.legal=this.targets().includes(b.id)&&(this.hand!=='head'||b.y>=HEAD);
        const normal={dx:(b.x-contact.x)/D,dy:(b.y-contact.y)/D};
        const next=ray(this.balls,b,normal,b.id);
        const impulse=(normal.dx*d.dx+normal.dy*d.dy)*(1+CONTACT)/2;
        const forward=afterImpact(speed,hit.t,impulse);
        if(forward>=next.t)aim.pocket=next.pocket;
        aim.objectEnd=advance(b,normal,Math.min(forward,next.t));
        const v={vx:d.dx-normal.dx*impulse,vy:d.dy-normal.dy*impulse};
        follow(v,spinAt(dir.spin?.side,dir.spin?.top),normal.dx,normal.dy,normal.dx*d.dx+normal.dy*d.dy);
        const {vx:ux,vy:uy}=v;
        const deflection=unit(ux,uy);
        const ratio=Math.hypot(ux,uy);
        if(deflection&&ratio>.06){
            aim.cueEnd=cueGuide(this.balls,contact,deflection,Math.min(52,afterImpact(speed,hit.t,ratio)),b.id);
        }
        return aim;
    }
    strike(shot:Strike):boolean{
        if(this.moving||this.winner!==null||!(shot.power>0&&shot.power<=1))return false;
        const d=unit(shot.dx,shot.dy);
        if(!d)return false;
        this.last=freshResult(this.turn,this.isBreak);
        this.stroke={spin:spinAt(shot.spin?.side,shot.spin?.top),hand:this.hand,targets:this.targets(),crossed:false,behind:false};
        this.hand='none';
        const speed=speedFor(shot.power,this.isBreak);
        const w=this.balls[0];
        w.vx=d.dx*speed;w.vy=d.dy*speed;
        this.pause=this.fraction=0;this.shots++;this.moving=true;
        return true;
    }
    update(dt:number):void{
        if(!this.moving||!(dt>0)||!Number.isFinite(dt))return;
        this.fraction+=Math.min(.1,dt);
        while(this.moving&&this.fraction+1e-9>=STEP){
            this.fraction-=STEP;
            if(this.pause){
                if(--this.pause===0)this.settle();
            }else if(!step(this.balls,this.stroke,this.last,this.emit)){
                this.pause=this.last.pots.length?27:7;
            }
        }
    }
    private settle(){
        const out=this.last;
        const {hand,assign,winner,rerack}=rule(this.stroke,out);
        this.moving=false;this.winner=winner;this.hand=hand;
        if(winner!==null)return;
        if(assign!=='open'&&this.groups[this.turn]==='open'){
            this.groups[this.turn]=assign;
            this.groups[other(this.turn)]=assign==='stripe'?'solid':'stripe';
            out.reason=assign==='solid'?'定全色，继续击球':'定花色，继续击球';
        }
        if(!out.continued)this.turn=other(this.turn);
        this.isBreak=rerack;
        if(rerack){this.balls=rack(this.seed);return;}
        if(out.isBreak&&out.pots.includes(8))respot(this.balls,8);
        if(hand==='head'){
            const legal=this.targets().map(id=>this.balls[id]).sort((a,b)=>b.y-a.y);
            if(legal.length&&legal[0].y<HEAD)respot(this.balls,legal[0].id);
        }
        if(hand!=='none'){
            const w=this.balls[0];
            if(w.potted||!this.canPlace(w))this.place(freeSpot(this.balls,0));
            w.potted=false;
        }
    }
    guides():Strike[]{
        if(this.moving||this.winner!==null)return [];
        if(this.isBreak)return [breaker(this)];
        return lines(this,false).map(({dx,dy,power})=>({dx,dy,power}));
    }
    plan(precise=false):Plan{
        return choosePlan(this,this.seed,precise);
    }
}

function breaker(core:EightCore):Strike{
    const w=core.balls[0],b=core.balls[1];
    return {...unit(b.x-w.x,b.y-w.y)!,power:1};
}
interface Line extends Plan { cost:number }
// For every legal target and pocket, find the center the cue ball must
// occupy at first contact. Reject blocked shots on either leg. No trajectory
// changes are applied after launch, for the player or the computer.
function lines(core:EightCore,place:boolean):Line[]{
    const balls=core.balls,white=balls[0],available:Line[]=[];
    for(const id of core.targets()){
        const b=balls[id];
        if(core.hand==='head'&&b.y<HEAD)continue;
        for(const hole of POCKETS){
            const normal=unit(hole.x-b.x,hole.y-b.y)!;
            const object=ray(balls,b,normal,id);
            if(object.pocket!==hole)continue;
            const ghost=advance(b,normal,-D);
            if(Math.abs(ghost.x)>L||Math.abs(ghost.y)>H)continue;
            const check=(cue:Spot)=>{
                const d=unit(ghost.x-cue.x,ghost.y-cue.y);
                if(!d)return;
                const cosine=d.dx*normal.dx+d.dy*normal.dy;
                if(cosine<.33)return;
                const direct=ray(balls,cue,d);
                if(direct.ball!==b)return;
                const transfer=cosine*(1+CONTACT)/2;
                const equivalent=direct.t+(object.t+42)/(transfer*transfer);
                const power=(Math.sqrt(2*FRICTION*equivalent)-LOW)/(MAX-LOW);
                if(power>1)return;
                const cost=object.t+.6*direct.t+(1-cosine)*380;
                const line:Line={...d,power:Math.min(1,power+.034),cost};
                if(cue!==white)line.place=cue;
                available.push(line);
            };
            check(white);
            if(place&&core.hand!=='none'){
                for(const length of [56,28,104,175,270,350]){
                    const cue=advance(ghost,normal,-length);
                    if(!core.canPlace(cue))continue;
                    check(cue);
                    break;
                }
            }
        }
    }
    return available.sort((a,b)=>a.cost-b.cost);
}
// If a pot is unavailable, try to free a ball. Reflect the target in
// each cushion to find a one-cushion escape when straight paths are blocked.
function escapeShot(core:EightCore,random:()=>number):Plan{
    const balls=core.balls,w=balls[0];
    let best:Plan|null=null,least=Infinity;
    for(const id of core.targets()){
        const b=balls[id];
        const consider=(p:Spot,bank:boolean)=>{
            const d=unit(p.x-w.x,p.y-w.y);
            if(!d)return;
            const first=ray(balls,w,d);
            if(bank){
                if(first.ball||first.pocket)return;
                const c=advance(w,d,first.t);
                const rebound={dx:first.side?-d.dx:d.dx,dy:first.side?d.dy:-d.dy};
                if(ray(balls,c,rebound).ball!==b)return;
                if(core.hand==='head'&&b.y<HEAD&&c.y<HEAD)return;
            }else if(first.ball!==b||core.hand==='head'&&b.y<HEAD)return;
            const cost=distance(w,p)+(bank?380:0)+random()*50;
            if(cost>=least)return;
            least=cost;
            best={...d,power:bank?.73:.51+random()*.18};
        };
        for(const off of [0,-.55,.55]){
            const d=unit(b.x-w.x,b.y-w.y)!;
            consider({x:b.x-d.dy*D*off,y:b.y+d.dx*D*off},false);
        }
        for(const side of [-1,1]){
            consider({x:side*2*L-b.x,y:b.y},true);
            consider({x:b.x,y:side*2*H-b.y},true);
        }
    }
    if(best)return best;
    const target=balls[core.targets()[0]];
    return {...(target&&unit(target.x-w.x,target.y-w.y)||{dx:0,dy:1}),power:.6};
}
function choosePlan(core:EightCore,seed:number,precise:boolean):Plan{
    if(core.isBreak)return breaker(core);
    const random=draw(seed^Math.imul(core.shots+1,0x9e3779b9));
    const direct=lines(core,true);
    if(!direct.length)return escapeShot(core,random);
    const pick=direct[precise?0:Math.floor(random()*Math.min(3,direct.length))];
    const {dx,dy,power,place}=pick;
    // Small reproducible angle error. Longer shots and thin cuts are
    // less forgiving. The opponent receives the same physics as the player.
    const error=precise?0:(random()-.5)*.046;
    const c=Math.cos(error),s=Math.sin(error);
    const plan:Plan={dx:dx*c-dy*s,dy:dy*c+dx*s,power};
    if(place)plan.place=place;
    return plan;
}
