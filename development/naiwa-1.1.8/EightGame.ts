import {CueDial,playfield,onFelt,onCloth,turned} from './CueDial';
import {Graphics, Label, Node} from 'cc';
import {fillBox, paint, uiNode} from '../render/UIPrimitives';
import type {V2Audio} from './V2Audio';
import {EightCore,HEAD,X,Y} from './EightCore';
import type {Plan,Spot,Strike,Player,EightEvent} from './EightCore';
import {GOLD,MINT,FOAM,MILK,INK,keycap,layer,ring,disc,line,spark} from './CueArt';
import {ball,drawGuide,matchTable,words,rules,red} from './EightArt';

type Act='exit'|'button'|'again'|'close'|'place'|'shot'|'reset'|'confirm';
type Flare={x:number;y:number;t:number;c:string};
const hit=(p:Spot,x:number,y:number,w:number,h:number)=>Math.abs(p.x-x)<=w/2&&Math.abs(p.y-y)<=h/2;
export class EightGame {
    readonly root:Node;
    state!:EightCore;
    private readonly guide:Graphics;
    private readonly powerBar:Graphics;
    private readonly dial:CueDial;
    private locked:Strike|null=null;
    private readonly wins:[number,number]=[0,0];
    private readonly fx:Graphics;
    private readonly heads:Graphics;
    private readonly figures:Node[]=[];
    private readonly names:Label[]=[];
    private readonly totals:Label[]=[];
    private readonly prompt:Label;
    private readonly hint:Label;
    private readonly meter:Label;
    private readonly action:Label;
    private readonly help:Node;
    private readonly restart:Node;
    private readonly result:Node;
    private readonly heading:Label;
    private readonly sub:Label;
    private readonly stats:Label;
    private press:Act|null=null;
    private start:Spot|null=null;
    private shot:Strike|null=null;
    private aiming:Strike[]=[];
    private placing=false;
    private delay=0;
    private plan:Plan|null=null;
    private flares:Flare[]=[];
    private seed=0;
    constructor(parent:Node,private readonly audio:V2Audio,readonly cpu:boolean,private readonly leave:()=>void){
        const n=this.root=uiNode(parent,cpu?'ComputerMatch':'LocalMatch');
        const board=playfield(n);
        matchTable(n,board);
        this.powerBar=layer(n,'StrengthBar');
        this.heads=layer(n,'TurnPanel');
        for(const x of [-87,87]){
            this.names.push(words(n,'Player','',x,303,154,16));
            this.totals.push(words(n,'Targets','',x,281,158,13));
        }
        this.guide=layer(board,'Aiming');
        const field=uiNode(board,'NumberedBalls');
        for(let i=0;i<=15;i++)this.figures.push(ball(field,i,0,0,11));
        this.fx=layer(board,'PocketEffects');
        this.prompt=words(n,'Prompt','',0,-278,356,18);
        this.hint=words(n,'Explanation','',0,-304,354,14,FOAM);
        this.meter=words(n,'Percent','0%',31,-345,54,16,GOLD);
        this.action=words(n,'Action','',126,-345,98,17,INK);
        this.dial=new CueDial(n,p=>this.preview(p),p=>{
            if(this.locked)this.fire({...this.locked,power:p,spin:this.dial.spin});
            else this.preview(0);
        },(degrees,commit)=>{
            if(!this.locked)return;
            const adjusted=turned(this.locked,degrees);
            this.shot=commit?null:adjusted;
            if(commit)this.locked=adjusted;
            this.preview(0);
        });
        const g=layer(n,'RackSummary');this.result=g.node;
        g.fillColor=paint('#031716',183);g.rect(-950,-1200,1900,2400);g.fill();
        fillBox(g,0,0,331,320,27,'#D9AF67');fillBox(g,0,0,326,315,25,'#163D34');
        for(const sign of [-1,1])spark(g,sign*56,102,9,GOLD);
        ball(g.node,8,0,102,34);
        this.heading=words(g.node,'Winner','',0,43,293,26,GOLD);
        this.sub=words(g.node,'Decision','',0,3,300,17);
        this.stats=words(g.node,'Shots','',0,-35,304,15,FOAM);
        for(const k of [-1,1]){
            keycap(g,k*76,-96,134,52,k>0);
            words(g.node,'Option',k>0?'加赛一局':'回球房',k*76,-96,125,17,k>0?INK:MILK);
        }
        this.help=rules(n);
        const k=layer(n,'RestartMatch');this.restart=k.node;
        k.fillColor=paint('#031714',195);k.rect(-900,-1200,1800,2400);k.fill();
        fillBox(k,0,0,336,214,23,'#CBA666');fillBox(k,0,0,331,209,21,'#123D35');
        words(k.node,'Ask','重新开球？',0,56,306,23,GOLD);
        words(k.node,'Notice','这一局将结束，双方重新分组',0,12,315,16);
        for(const sign of [-1,1]){
            keycap(k,sign*77,-49,134,49,sign>0);
            words(k.node,'Option',sign>0?'重新开球':'继续本局',sign*77,-49,125,17,sign>0?INK:MILK);
        }
        this.reset();
    }
    private reset(){
        this.seed++;this.locked=null;this.dial.reset();
        this.state=new EightCore(e=>this.event(e),this.seed);
        this.placing=false;this.flares=[];this.fx.clear();this.plan=null;this.delay=0;
        this.result.active=false;this.help.active=false;this.restart.active=false;this.clear();this.sync();
    }
    private event(e:EightEvent){
        if(e.kind==='hit'){this.audio.billiards(e.b?'ball':'rail',Math.min(1,e.speed/930));return;}
        const b=e.ball;
        this.audio.billiards('pocket',1);
        this.flares.push({x:e.pocket.x,y:e.pocket.y,c:b.id?GOLD:red,t:0});
    }
    private player(i:Player){return this.cpu?(i?'奶蛙电脑':'你'):(i?'玩家二':'玩家一');}
    private get thinking(){return this.cpu&&this.state.turn===1&&this.state.winner===null;}
    private sync(){
        this.state.balls.forEach((b,i)=>{
            const n=this.figures[i];n.active=!b.potted;
            if(!b.potted)n.setPosition(b.x,b.y);
        });
    }
    private header(){
        const g=this.heads,s=this.state;
        g.clear();
        for(const i of [0,1] as const){
            const x=i?87:-87,group=s.groups[i],active=(s.winner??s.turn)===i;
            const color=active?MINT:FOAM;
            if(active)fillBox(g,x,292,168,49,13,'#21644F');
            this.names[i].string=(active?'▶  ':'')+this.player(i)+'  '+this.wins[i];
            this.names[i].color=paint(active?GOLD:MILK);
            // Legal targets are empty after a win. Count balls still on the cloth separately.
            const left=s.balls.filter(b=>!b.potted&&(group==='solid'?b.id>0&&b.id<8:b.id>8)).length;
            this.totals[i].string=group==='open'?'未分组':left===0&&s.winner===null?'目标  ·  黑八':(group==='solid'?'全色':'花色')+'  ·  剩 '+left+' 颗';
            this.totals[i].color=paint(color);
        }
        line(g,0,275,0,309,1,'#608D71');
    }
    private power(v=0){
        const g=this.powerBar;g.clear();
        for(let i=0;i<10;i++)fillBox(g,-94+9.1*i,-345,6.8,10,2.1,i<Math.round(10*v)?i>=9?red:i>=6?GOLD:MINT:'#2D4948');
        this.meter.string=Math.round(100*v)+'%';
    }
    private defaultAim():Strike{
        const s=this.state,w=s.balls[0];
        if(s.isBreak)return s.guides()[0];
        // Aim at a visible legal ball. The cut, power and spin remain the
        // player's choice. When snookered, show a direction towards the group.
        const targets=s.targets().map(i=>s.balls[i])
            .filter(b=>s.hand!=='head'||b.y>=HEAD)
            .map(b=>({x:b.x-w.x,y:b.y-w.y,d:Math.hypot(b.x-w.x,b.y-w.y)}))
            .filter(b=>b.d>0).sort((a,b)=>a.d-b.d)
            .map(b=>({dx:b.x/b.d,dy:b.y/b.d,power:1}));
        return targets.find(d=>s.aim(d).legal)??targets[0]??{dx:0,dy:1,power:1};
    }
    private rest(){
        const g=this.guide,s=this.state,w=s.balls[0];
        g.clear();this.header();this.power();
        const ready=!s.moving&&s.winner===null&&!this.placing&&!this.thinking;
        this.dial.setReady(ready);
        if(!ready)this.locked=null;
        const explain=s.last.foul?s.last.foul+' · '+s.last.reason:s.last.reason;
        this.action.string=s.hand==='none'||this.thinking?'规则':this.placing?'去瞄准':'摆白球';
        if(s.winner!==null){
            this.prompt.string='本局结束';
            this.hint.string=s.last.reason;
            this.action.string='已结束';return;
        }
        if(s.moving){this.prompt.string='球在滚动';this.hint.string='停稳后结算这一杆';return;}
        const name=this.player(s.turn);
        const black=s.targets()[0]===8;
        this.prompt.color=paint(s.last.foul?GOLD:MILK);
        this.prompt.string=this.placing?(s.hand==='head'?'在线后区域摆白球':'在空位摆白球'):
            this.thinking?'奶蛙电脑正在瞄准':name+(s.isBreak?'开球  ·  已对准球阵':black?'出杆  ·  收黑八':s.hand==='none'?'出杆':'获得自由球');
        this.hint.string=this.placing?'点选位置，避开彩球和袋口':explain||'台面滑动瞄准，下拉右侧旋钮出杆';
        if(this.placing){
            const top=s.hand==='head'?HEAD:Y;
            g.fillColor=paint(MINT,42);g.rect(-X,-Y,X*2,Y+top);g.fill();
            line(g,-X,top,X,top,2,GOLD);
        }
        if(ready){
            if(!this.locked)this.locked=this.defaultAim();
            drawGuide(g,s,{...this.locked,spin:this.dial.spin},0);
        }
        ring(g,w.x,w.y,15,1.4,GOLD);
    }
    private actionAt(p:Spot):Act|null{
        if(this.restart.active)return hit(p,77,-49,137,52)?'confirm':hit(p,-77,-49,137,52)?'close':null;
        if(this.help.active)return hit(p,0,-276,180,54)?'close':null;
        if(this.result.active)return hit(p,76,-96,140,57)?'again':hit(p,-76,-96,140,57)?'exit':null;
        if(hit(p,144,351,82,51))return 'exit';
        if(hit(p,-141,-345,69,50)&&!this.state.moving)return 'reset';
        if(hit(p,126,-345,112,53)&&!this.state.moving)return 'button';
        if(this.thinking||this.state.moving||!onCloth(p))return null;
        return this.placing?'place':'shot';
    }
    begin(p:Spot){
        if(this.press!==null||this.dial.active)return false;
        if(!this.placing&&!this.thinking&&!this.state.moving&&!this.restart.active&&!this.help.active&&!this.result.active&&this.dial.begin(p))return true;
        this.press=this.actionAt(p);
        if(this.press==='shot'){
            this.start=p;this.aiming=this.state.guides();this.shot=null;
        }
        return this.press!==null;
    }
    move(p:Spot){
        if(this.dial.active){this.dial.move(p);return;}
        if(this.press!=='shot'||!this.start)return;
        // Quantize in design units so that different DPRs give identical pull distances.
        const dx=Math.round(p.x-this.start.x),dy=Math.round(p.y-this.start.y),d=Math.hypot(dx,dy);
        if(!Number.isFinite(d)||d<12){this.shot=null;this.rest();return;}
        this.dial.coarse();
        const shot={dx:dx/d,dy:dy/d,power:1};
        let closest=Math.cos(.024);
        let lineUp:Strike|null=null;
        for(const a of this.aiming){
            const dot=a.dx*shot.dx+a.dy*shot.dy;
            if(dot>closest){lineUp=a;closest=dot;}
        }
        if(lineUp){shot.dx=lineUp.dx;shot.dy=lineUp.dy;}
        this.shot=shot;
        this.preview(0);
    }
    private preview(power:number){
        const shot=this.shot??this.locked;
        if(!shot){this.rest();this.hint.string='请先在球台滑动瞄准，松开后再下拉旋钮';return;}
        const g=this.guide;g.clear();this.power(power);
        const a=drawGuide(g,this.state,{...shot,power:power||1,spin:this.dial.spin},power);
        this.prompt.color=paint(a.legal?MILK:GOLD);
        this.prompt.string=a.short?'力度不足，继续拖远':a.first?(a.legal?'先碰 '+a.first+' 号球':'先碰 '+a.first+' 号将犯规'):a.pocket?'白球可能落袋':'瞄准库边';
        this.hint.string=power?'放手击球  ·  推回顶端取消':this.start?'松开锁定方向，右侧白球可调加塞':'方向已锁定  ·  下拉右侧旋钮松手击球';
    }
    release(p:Spot){
        if(this.dial.active){this.dial.release(p);return;}
        const act=this.press;
        if(act==='shot')this.move(p);
        const shot=this.shot;this.press=null;this.shot=null;this.start=null;
        if(act==='shot'){
            if(shot)this.locked=shot;
            if(this.locked)this.preview(0);else this.rest();
            return;
        }
        if(!act||this.actionAt(p)!==act)return;
        if(act==='exit')this.leave();
        else if(act==='again'||act==='confirm')this.reset();
        else if(act==='reset')this.restart.active=true;
        else if(act==='place'){
            if(!this.state.place(onFelt(p))){this.hint.string='这里放不下，请换一个空位';return;}
            this.locked=null;this.placing=false;this.sync();this.rest();
        }else if(act==='button'){
            if(this.state.hand!=='none'&&!this.thinking){this.locked=null;this.dial.coarse();this.placing=!this.placing;this.rest();}
            else this.help.active=true;
        }else if(act==='close'){this.help.active=false;this.restart.active=false;}
    }
    clear(){
        this.start=null;this.press=null;this.shot=null;this.dial.clear();
        if(!this.state.moving){
            this.rest();
            if(this.locked)this.preview(0);
            if(this.plan&&this.thinking){
                this.delay=.62;this.guide.clear();this.power(this.plan.power);
                drawGuide(this.guide,this.state,this.plan);
            }
        }
    }
    private fire(s:Strike){
        if(!this.state.strike(s))return;
        this.audio.unlock();this.audio.billiards('cue',s.power);this.locked=null;this.dial.reset();this.placing=false;this.plan=null;
        this.dial.setReady(false);
        this.guide.clear();this.power(s.power);
        this.prompt.string=this.player(this.state.turn)+'已出杆';
        this.hint.string='击球中  ·  第 '+this.state.shots+' 杆';
    }
    tick(dt:number){
        if(this.help.active||this.result.active||this.restart.active)return;
        const s=this.state;
        if(s.moving){
            s.update(dt);this.sync();
            if(!s.moving){
                this.rest();this.delay=0;this.plan=null;
                if(s.winner!==null){
                    this.result.active=true;this.wins[s.winner]++;this.header();
                    this.heading.string=this.player(s.winner)+'获胜';
                    this.sub.string=s.last.reason;
                    this.stats.string='共 '+s.shots+' 杆  ·  总比分  '+this.wins[0]+' ∶ '+this.wins[1];
                    this.audio.record();
                }
            }
        }else if(this.thinking&&this.press===null){
            this.delay+=dt;
            if(!this.plan&&this.delay>=.62){
                this.plan=s.plan();
                if(this.plan.place)s.place(this.plan.place);
                this.sync();this.guide.clear();this.power(this.plan.power);
                drawGuide(this.guide,s,this.plan);
            }
            if(this.plan&&this.delay>=1.53)this.fire(this.plan);
        }
        if(this.flares.length){
            const g=this.fx;g.clear();
            for(const f of this.flares){
                f.t+=dt;const k=f.t/.38;
                if(k>=1)continue;
                ring(g,f.x,f.y,10+15*k,2.8*(1-k),f.c);
                for(let i=0;i<6;i++)spark(g,f.x+24*k*Math.cos(i*1.047),f.y+24*k*Math.sin(i*1.047),5*(1-k),f.c);
            }
            this.flares=this.flares.filter(f=>f.t<.38);
        }
    }
}
