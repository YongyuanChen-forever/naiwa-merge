import { CueDial,playfield,onCloth,onFelt,turned } from './CueDial';
import { Graphics, Label, Node } from 'cc';
import { fillBox, paint, title, uiNode } from '../render/UIPrimitives';
import type { Point } from '../ui/TouchInput';
import type { NaiwaTheme } from './view/NaiwaTheme';
import type { V2Audio } from './V2Audio';
import { CueCore, powerShot, cueShot, predict, RACKS, X, Y, R } from './CueCore';
import type { CueEvent, Direction, Forecast, Strike } from './CueCore';
import { INK, MILK, GOLD, MINT, FOAM, layer, table, line, ring, disc, shell, cueColor, spark, keycap } from './CueArt';

type Action='restart'|'hint'|'primary'|'secondary';
type Burst={pos:Point;time:number;pot:boolean;color:string};
type Sink={to:Point;time:number};
const valid=(p:Point)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
const onTable=(p:Point)=>valid(p)&&onCloth(p);
const center=(p:Point,x:number,y:number,w:number,h:number)=>Math.abs(p.x-x)<=w/2&&Math.abs(p.y-y)<=h/2;
function text(n:Node,k:string,s:string,x:number,y:number,w:number,size:number,c=MILK){
    const l=title(n,k,s,w,size,c);l.node.setPosition(x,y);l.isBold=true;return l;
}

function stick(g:Graphics,b:Point,dir:Direction,power:number){
    const u=-dir.dx,v=-dir.dy;
    const reach=Math.min(155,u?(Math.sign(u)*181-b.x)/u:Infinity,v?(Math.sign(v)*250-b.y)/v:Infinity);
    const start=Math.min(R+4+power*17,reach-15);
    const segment=(a:number,z:number,w:number,c:string,h=0)=>{
        if(a>=reach)return;
        const t=Math.min(reach,z);
        line(g,b.x+a*u,b.y+a*v+h,b.x+t*u,b.y+t*v+h,w,c);
    };
    segment(start,reach,7,'#0B4738',-1.8);
    segment(start,reach,6,'#5B301F');
    segment(start+3,reach,4.5,'#FFDC9E');
    segment(start+4,reach,1.6,MILK,.7);
    segment(start,start+1,4,'#65D8E0');
    segment(start+4,start+10,4.6,'#FFFFFF');
    segment(start+61,reach,7,'#5B301F');
    segment(start+62,reach,5.4,'#A14C2A');
    for(const t of [61,66,90,94])segment(start+t,start+t+1,6,GOLD);
}
function route(g:Graphics,points:Point[],color:string,contact:Point|null){
    let breaks=0;
    for(let i=1;i<points.length&&breaks<3;i++){
        const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
        if(d<1)continue;
        const u=dx/d,v=dy/d;
        line(g,a.x,a.y,b.x,b.y,1.1,color,101);
        for(let t=0;t<d;t+=11){
            const end=Math.min(t+4,d);
            line(g,a.x+t*u,a.y+t*v,a.x+end*u,a.y+end*v,2.3,color);
        }
        if(d>58){
            const t=d*.55,x=a.x+u*t,y=a.y+v*t;
            for(const s of [-1,1])line(g,x-u*4+s*v*5,y-v*4-s*u*5,x+u*3,y+v*3,2.4,color);
        }
        if(contact&&Math.hypot(contact.x-b.x,contact.y-b.y)<.01)break;
        if(i<points.length-1)disc(g,b.x,b.y,3.8,color);
        breaks++;
    }
}

export class CueGame {
    private readonly root:Node;
    private readonly guides:Graphics;
    private readonly dial:CueDial;
    private readonly bar:Graphics;
    private locked:Strike|null=null;
    private amount=0;
    private readonly disks:Graphics;
    private readonly field:Node;
    private readonly fx:Graphics;
    private readonly turns:Label;
    private readonly score:Label;
    private readonly stage:Label;
    private readonly goal:Label;
    private readonly tip:Label;
    private readonly detail:Label;
    private readonly strength:Label;
    private readonly modal:Graphics;
    private readonly heading:Label;
    private readonly info:Label;
    private readonly sub:Label;
    private readonly left:Label;
    private readonly right:Label;
    private current!:CueCore;
    private actors:Node[]=[];
    private sinks:(Sink|null)[]=[];
    private bursts:Burst[]=[];
    private origin:Point|null=null;
    private press:Action|null=null;
    private aimingShot:Strike|null=null;
    private preview:Forecast|null=null;
    private elapsed=0;
    private idle=0;
    private disposed=false;
    get state(){return this.current;}
    get busy(){return this.state.moving;}
    get aiming(){return !!this.origin;}
    get dialog(){return this.modal.node.active;}
    get actionLabel(){return this.state.status==='won'?'查看战绩':'第 '+this.state.level+' 局';}

    constructor(root:Node,private readonly theme:NaiwaTheme,private readonly audio:V2Audio,
        startLevel=1,private readonly changed?:(level:number,won:boolean)=>void){
        const n=this.root=uiNode(root,'CueClub');
        const board=playfield(n);
        table(layer(board,'WalnutTable'));
        this.bar=layer(n,'PracticePower');
        text(n,'Title','奶蛙台球',0,351,125,28);
        text(n,'Restart','重开',144,351,66,16);
        text(n,'Turns','已用杆数',-133,305,77,13,FOAM);
        this.turns=text(n,'Count','',-133,282,77,22,MINT);
        this.stage=text(n,'Round','',0,304,166,19);
        this.goal=text(n,'Goal','',0,281,166,14,GOLD);
        text(n,'Points','本局得分',133,305,77,13,FOAM);
        this.score=text(n,'Score','',133,282,76,22,GOLD);
        this.tip=text(n,'Tip','',0,-281,362,18);
        this.detail=text(n,'Detail','',0,-306,361,14,FOAM);
        text(n,'Power','力度',-141,-345,60,16,FOAM);
        this.strength=text(n,'Strength','0%',31,-345,51,16,GOLD);
        text(n,'Hint','提示',141,-345,59,18,INK);
        this.guides=layer(board,'CueGuide');
        this.disks=layer(board,'Shells');
        this.field=uiNode(board,'Partners');
        this.fx=layer(board,'Sparkles');
        this.dial=new CueDial(n,p=>this.inspect(this.locked,p),p=>this.fire(p),(degrees,commit)=>{
            if(!this.locked)return;
            const adjusted=turned(this.locked,degrees);
            if(commit)this.locked=adjusted;
            this.inspect(adjusted,0);
        });
        this.modal=layer(n,'CueResult');
        const m=this.modal.node;
        this.heading=text(m,'Heading','',0,106,298,24,GOLD);
        this.info=text(m,'Stats','',0,0,285,19);
        this.sub=text(m,'Subtitle','',0,-34,292,15,FOAM);
        this.left=text(m,'Secondary','',-69,-90,118,17);
        this.right=text(m,'Primary','',69,-90,118,17,INK);
        this.theme.mountPortrait(m,8,28,true,false).node.setPosition(0,55);
        this.reset(Number.isInteger(startLevel)&&startLevel>0&&startLevel<=RACKS.length?startLevel:1);
    }

    private reset(level:number){
        this.modal.node.active=false;this.bursts=[];this.sinks=[];
        this.current=new CueCore(level,e=>this.notice(e));
        for(const a of this.actors){a.active=false;a.destroy();}
        this.actors=this.current.balls.map(b=>{
            const holder=uiNode(this.field,'Ball'+b.id);
            this.theme.mountPortrait(holder,b.rank,b.id?11.9:14.4,false,false);
            return holder;
        });
        this.refresh();
        if(level===1)this.showHint();
        this.drawBalls();this.drawGuide();this.drawFx();
    }
    private refresh(){
        const s=this.state,rack=RACKS[s.level-1];
        this.turns.string=String(s.shots);this.score.string=String(s.score);
        this.stage.string=s.level+' / '+RACKS.length+'  '+rack.name;
        this.goal.string=rack.goal;
        this.preview=this.aimingShot=this.locked=null;this.dial.reset();this.amount=0;
        this.strength.string='0%';
        this.tip.string=['白球撞彩球，把彩球送进袋','左右两颗彩球，先打哪颗都行',
            '借球台边反弹，再把彩球送进袋','瞄准两球中间的空隙，一杆进两袋','彩球全部入袋就过关'][s.level-1];
        this.detail.string='台面滑动瞄准，下拉右侧旋钮出杆';
        this.dial.setReady(s.status==='play');
        if(s.status==='play'){
            const b=s.balls[0],target=s.balls.find(ball=>ball.id!==0&&!ball.potted);
            const dir=(target&&cueShot(b,target))??{dx:0,dy:1};
            this.locked=this.aimingShot=powerShot(dir,1);
            this.preview=predict(s.balls,this.locked);
        }
        if(!s.shots)return;
        if(s.level===3&&s.status==='play')this.tip.string=s.last.pots?'直进不算，试试先撞右边':'已摆回原位，试试右边反弹';
        else if(s.level===4&&s.status==='play')this.tip.string=s.last.pots?'还差一颗！再试一次':'已摆回原位，试试直线大力击球';
        else if(s.last.scratch)this.tip.string='白球已归位，继续出杆';
        else if(s.last.pots)this.tip.string=(s.last.banks?'借墙进袋！':'漂亮！')+'   还剩 '+(s.balls.length-1-s.count)+' 颗彩球';
        else this.tip.string='瞄准彩球，亮起金圈就能进袋';
    }
    private showHint(){
        const s=this.state,d=s.guides[0],b=s.balls[0];
        if(!d){
            this.tip.string='暂时没有好角度，轻推彩球换位置';
            this.detail.string='白球掉袋会自动归位，可以接着打';
            return;
        }
        const shot={...powerShot(d,1),spin:this.dial.spin};
        this.dial.coarse();
        this.locked=this.aimingShot=shot;
        this.preview=predict(s.balls,shot);
        this.tip.string=s.level===1&&!s.shots?'已对准彩球，下拉右侧旋钮':'已对准提示路线，下拉至满力';
        this.detail.string=s.level===1?'下拉右侧旋钮出杆，点右侧白球调加塞':'白线是白球路线，金线是彩球路线';
    }
    private action(p:Point):Action|null{
        if(this.dialog){
            if(center(p,-69,-90,124,54))return 'secondary';
            if(center(p,69,-90,124,54))return 'primary';
        }else{
            if(center(p,144,351,78,47))return 'restart';
            if(center(p,126,-345,111,51))return 'hint';
        }
        return null;
    }
    begin(p:Point):boolean{
        if(this.disposed||this.aiming||this.busy||this.press||this.dial.active)return false;
        if(this.dial.modal)return this.dial.begin(p);
        this.press=this.action(p);
        if(this.press)return true;
        if(this.dialog||this.dial.active)return false;
        if(this.dial.begin(p))return true;
        if(!onTable(p))return false;
        this.origin=p;this.move(p);
        return true;
    }
    move(p:Point):void{
        if(this.dial.active){this.dial.move(p);return;}
        if(!this.origin)return;
        const shot=cueShot(this.origin,p,this.state.guides);
        if(shot)this.dial.coarse();
        this.inspect(shot??this.locked,0);
    }
    private inspect(dir:Direction|null,power:number){
        this.amount=power;
        const s=this.state,shot=this.aimingShot=dir?{...powerShot(dir,power||1),spin:this.dial.spin}:null;
        const f=this.preview=shot?predict(s.balls,shot):null;
        this.strength.string=Math.round(power*100)+'%';
        this.detail.string=power?'松手击球  ·  推回顶端取消':this.origin?'松开锁定方向，右侧白球可调加塞':'下拉右侧旋钮，松手击球';
        this.tip.string=!f?'向想打的方向拖动':s.level===3&&f.pots&&!f.banks?'还需要碰边反弹':
            s.level===4&&f.pots===1?'还差一颗，试试对准中间':
            f.pots>1?'一杆双响！':f.banks?'借墙进袋！':f.pots?'已瞄准，彩球能进袋':
            f.scratch?'小心，白球会掉袋':f.hit?'瞄准袋口，试着调整力度':'白线预告走向，金线预告彩球';
        this.drawGuide();
    }
    release(p:Point):void{
        if(this.disposed)return;
        if(this.dial.active){this.dial.release(p);return;}
        const press=this.press,s=this.state;
        if(press){
            this.press=null;
            if(press!==this.action(p))return;
            if(press==='hint'){this.showHint();this.drawGuide();}
            else if(press==='restart')this.result();
            else if(press==='secondary'&&s.status==='play')this.modal.node.active=false;
            else{
                const level=press==='primary'&&s.status==='won'?s.level%RACKS.length+1:s.level;
                this.reset(level);
                if(level!==s.level)this.changed?.(level,false);
            }
            return;
        }
        if(!this.origin)return;
        this.move(p);
        if(this.aimingShot)this.locked=this.aimingShot;
        this.origin=null;
        this.inspect(this.locked,0);
    }
    private fire(power:number){
        const s=this.state;
        if(!this.locked){this.inspect(null,0);this.tip.string='先在桌上拖动锁定方向';return;}
        const shot={...powerShot(this.locked,power),spin:this.dial.spin};
        if(!s.fire(shot))return;
        this.amount=power;this.locked=null;this.dial.reset();this.aimingShot=null;
        this.dial.setReady(false);
        this.strength.string=Math.round(power*100)+'%';
        this.origin=null;this.preview=null;
        this.sinks=[];this.audio.unlock();this.audio.billiards('cue',power);
        this.turns.string=String(s.shots);
        this.tip.string='白球出发！';
        this.detail.string='等球停稳后再出杆';
        this.drawGuide();
    }
    clear():void{
        this.press=null;this.dial.clear();
        if(this.busy||this.dialog)return;
        this.origin=null;
        this.inspect(this.locked,0);
    }

    private notice(e:CueEvent){
        if(e.kind==='hit'){
            if(e.speed<70)return;
            const b=e.b??e.a;
            const pos=e.b?{x:(e.a.x+b.x)/2,y:(e.a.y+b.y)/2}:
                Math.abs(b.x)>X-R-.01?{x:Math.sign(b.x)*X,y:b.y}:{x:b.x,y:Math.sign(b.y)*Y};
            this.bursts.push({pos,time:0,pot:false,color:e.b?MILK:MINT});
            this.audio.billiards(e.b?'ball':'rail',Math.min(1,e.speed/790));
            return;
        }
        this.sinks[e.ball.id]={to:e.pocket,time:0};
        const good=!!e.ball.id,last=this.state.last;
        this.bursts.push({pos:e.pocket,time:0,pot:true,color:good?GOLD:FOAM});
        this.audio.billiards('pocket',1);
        if(good){
            this.tip.string=last.pots>1?'一杆双响！':last.banks?'借墙进袋！':'进袋！';
        }else this.tip.string='白球入袋，停稳后归位';
    }

    private drawGuide(){
        const g=this.guides,s=this.state,b=s.balls[0],a=this.aimingShot,power=this.amount;
        const f=this.preview;
        g.clear();this.bar.clear();
        for(let i=0;i<10;i++){
            const x=-97+i*10;
            fillBox(this.bar,x,-345,7.6,10,2.4,i<Math.round(power*10)?i<6?MINT:i<9?GOLD:'#FF8857':'#32544C');
        }
        if(this.busy)return;
        if(a)stick(g,b,a,power);
        if(f){
            for(const [i,path] of f.paths.entries())route(g,path,i?GOLD:MILK,i?null:f.contact);
            for(const hole of f.holes){
                ring(g,hole.x,hole.y,20,3.5,GOLD);ring(g,hole.x,hole.y,15,1.5,MILK);
                spark(g,hole.x,hole.y,9,GOLD);
            }
            if(f.contact)ring(g,f.contact.x,f.contact.y,R,1.6,MILK,209);
        }
        if(this.origin){const pt=onFelt(this.origin);ring(g,pt.x,pt.y,12,1.6,FOAM,182);}
    }
    private drawBalls(){
        const g=this.disks;
        g.clear();
        for(const b of this.state.balls){
            const actor=this.actors[b.id],sink=this.sinks[b.id];
            let x=b.x,y=b.y,scale=1;
            actor.active=!b.potted||!!sink&&sink.time<.19;
            if(!actor.active)continue;
            if(b.potted&&sink){
                const t=sink.time/.19;
                x+=(sink.to.x-x)*t;y+=(sink.to.y-y)*t;scale=1-t*t;
            }else{
                const v=Math.hypot(b.vx,b.vy);
                if(v>120){
                    const u=b.vx*.035,w=b.vy*.035,c=cueColor(b.id);
                    for(let k=0;k<4;k++)disc(g,x-u*k*.45,y-w*k*.45,R-k*3,c,80-k*18);
                }
            }
            shell(g,x,y,b.id,scale);
            actor.setPosition(x,y);actor.setScale(scale,scale,1);
            actor.angle=-b.vx*.016;
        }
    }
    private drawFx(){
        const g=this.fx,b=this.state.balls[0];
        g.clear();
        if(!this.busy){
            const wave=Math.sin(this.elapsed*4);
            ring(g,b.x,b.y,R+3.5+1.5*wave,1.7,MILK,196);
        }
        for(const e of this.bursts){
            const {x,y}=e.pos,t=e.time/(e.pot?.47:.21);
            if(t>=1)continue;
            const r=e.pot?14+21*t:3+t*13;
            ring(g,x,y,r,2*(1-t),e.color,Math.round((1-t)*211));
            if(e.pot)for(let i=0;i<8;i++){
                const angle=i*Math.PI/4,d=r*(i%2?1.3:1);
                spark(g,x+Math.cos(angle)*d,y+Math.sin(angle)*d,5*(1-t),e.color);
            }
        }
    }

    private result(){
        const s=this.state,g=this.modal,won=s.status==='won',final=s.level===RACKS.length;
        g.node.active=true;g.clear();
        g.fillColor=paint('#041B19',183);g.rect(-1100,-1100,2200,2200);g.fill();
        fillBox(g,0,0,312,286,31,BRONZE);fillBox(g,0,1,308,282,29,GOLD);
        fillBox(g,0,1,304,278,27,'#164639');
        disc(g,0,55,31,GOLD);disc(g,0,55,28,MILK);
        for(const sign of [-1,1]){
            line(g,sign*39,55,sign*95,55,1.6,BRONZE);
            for(let i=0;i<3;i++)spark(g,sign*(49+15*i),55,7-1.5*i,i===0?GOLD:BRONZE);
        }
        this.heading.string=won?final?'五局全过！':s.best>1?'一杆双响！':s.banks?'借墙好球！':'漂亮清台！':'重开本局？';
        this.info.string=s.shots+' 杆   ·   '+s.count+' 颗进袋   ·   '+s.score+' 分';
        this.sub.string=won?(s.shots<=RACKS[s.level-1].par?'达到目标杆数':'再试试 '+RACKS[s.level-1].par+' 杆清台')+
            '  ·  借墙进袋 '+s.banks+' 次':'本局进球和分数会清空';
        this.left.string=won?'重玩本局':'继续玩';
        this.right.string=won?final?'再打一轮':'下一局':'确认重开';
        keycap(g,-69,-90,122,46,false);keycap(g,69,-90,122,46,true);
    }
    tick(dt:number):void{
        if(this.disposed||this.dialog||!(dt>0)||!Number.isFinite(dt))return;
        const delta=Math.min(.1,dt),s=this.state;
        this.elapsed+=delta;
        if(this.busy){
            for(const sink of this.sinks)if(sink)sink.time+=delta;
            for(const e of this.bursts)e.time+=delta;
            this.bursts=this.bursts.filter(e=>e.time<(e.pot?.47:.21));
            s.update(delta);
            if(!this.busy){
                this.refresh();
                if(s.status==='won'){
                    this.audio.record();this.changed?.(s.level,true);this.result();
                }
                this.drawGuide();
            }
            this.drawBalls();this.drawFx();
        }else if((this.idle+=delta)>.04){
            this.idle=0;this.bursts=[];this.drawFx();
        }
    }
    dispose():void{
        if(this.disposed)return;
        this.disposed=true;this.press=this.origin=null;this.root.destroy();
    }
}
const BRONZE='#BB8544';
