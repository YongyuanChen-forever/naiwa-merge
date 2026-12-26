import { Graphics, Label, Node } from 'cc';
import { title, uiNode } from '../render/UIPrimitives';
import type { Point } from '../ui/TouchInput';
import type { NaiwaTheme } from './view/NaiwaTheme';
import type { V2Audio } from './V2Audio';
import { StarAtlas } from './StarAtlas';
import { COURSES, ORIGIN, SURGE, SlingCore, pull, forecast } from './SlingCore';
import type { Aim, Hit, Preview } from './SlingCore';
import { INK, OCEAN, CREAM, GOLD, SNOW, sky, hud, sling, strings, layer, drawProp,
    badge, dot, line, ring, spark, key } from './SlingArt';

type Action='hint'|'restart'|'primary'|'secondary'|'pulse'|'levels'|{level:number;y:number};
type Burst=Hit & {age:number};
type Guide={to:Point;preview:Preview};
const valid=(p:Point)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=195&&Math.abs(p.y)<=390;
const near=(p:Point,x:number,y:number,w:number,h:number)=>Math.abs(p.x-x)<=w/2&&Math.abs(p.y-y)<=h/2;
function text(n:Node,key:string,s:string,x:number,y:number,w:number,size:number,c=INK){
    const t=title(n,key,s,w,size,c);t.node.setPosition(x,y);t.isBold=true;return t;
}

function route(g:Graphics,f:Preview){
    for(const [a,b] of f.gusts){
        if(!b)continue;
        const d=Math.hypot(b.x-a.x,b.y-a.y);
        // A local chevron leaves the dotted flight path as the only long guide.
        if(d<39)continue;
        const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d,x=a.x+39*dx,y=a.y+39*dy;
        if(Math.abs(x)>187||y>254||y< -288)continue;
        for(const side of [-1,1]){
            line(g,x,y,x-5*dx+side*4*dy,y-5*dy-side*4*dx,2.2,'#D9F6FF',190);
        }
    }
    let last:Point=ORIGIN;
    for(const p of f.path){
        if(Math.hypot(p.x-last.x,p.y-last.y)<11)continue;
        dot(g,p.x,p.y,3.3,OCEAN,160);dot(g,p.x,p.y+.5,2.4,SNOW);
        last=p;
    }
    for(const h of f.hits){
        if(h.kind==='wafer'||h.kind==='gate'||h.kind==='exit')continue;
        const r=h.kind==='drum'?35:29;
        ring(g,h.x,h.y,r,3.2,h.kind==='star'?'#F8872E':OCEAN);
        ring(g,h.x,h.y,r-2.1,2,SNOW);
        if(h.kind==='star')spark(g,h.x+r*.7,h.y+r*.7,7,SNOW);
    }
}

export class SlingGame {
    private readonly root:Node;
    private readonly board:Node;
    private readonly backdrop:Graphics;
    private readonly charge:Graphics;
    private readonly chargeText:Label;
    private readonly guide:Graphics;
    private readonly bands:Graphics;
    private readonly fx:Graphics;
    private readonly actor:Node;
    private readonly modal:Node;
    private readonly atlas:StarAtlas;
    private readonly stage:Label;
    private readonly turns:Label;
    private readonly score:Label;
    private readonly tip:Label;
    private readonly detail:Label;
    private readonly heading:Label;
    private readonly info:Label;
    private readonly sub:Label;
    private readonly left:Label;
    private readonly right:Label;
    private current!:SlingCore;
    private props:Node[]=[];
    private bursts:Burst[]=[];
    private trail:Point[]=[];
    private origin:Point|null=null;
    private press:Action|null=null;
    private aim:Aim|null=null;
    private hint:Guide|null=null;
    private elapsed=0;
    private snap=0;
    private settle=0;
    private combo=0;
    private ripple:{x:number;y:number;age:number}|null=null;
    private sunset=false;
    private disposed=false;
    get state(){return this.current;}
    get busy(){return this.state.moving||this.settle>0;}
    get aiming(){return this.origin!==null;}
    get dialog(){return this.modal.active;}
    get actionLabel(){return '第 '+this.progress().next+' 关';}
    private get complete(){return this.progress().won.filter(Boolean).length===COURSES.length;}
    private get returnToAtlas(){return this.state.level===COURSES.length||this.complete;}

    constructor(root:Node,theme:NaiwaTheme,private readonly audio:V2Audio,
        startLevel:number,private readonly changed:(level:number,won:boolean)=>void,
        private readonly progress:()=>{next:number;won:boolean[]}){
        const n=this.root=uiNode(root,'CloudSlingshot');
        this.backdrop=layer(n,'CloudSea');
        sky(this.backdrop);
        this.guide=layer(n,'FlightGuide');
        this.board=uiNode(n,'Course');
        sling(layer(n,'MapleFork'));
        this.bands=layer(n,'Elastic');
        this.actor=uiNode(n,'Flyer');
        theme.mountPortrait(this.actor,3,20,false,false);
        this.fx=layer(n,'Wind');
        hud(layer(n,'Ribbon'));
        text(n,'Shadow','云朵弹弓',0,349,146,29,'#25679C');
        text(n,'Title','云朵弹弓',0,352,146,29,CREAM);
        text(n,'Restart','重开',144,351,64,16);
        this.stage=text(n,'Level','',0,303,158,15);
        text(n,'ChooseLevel','选关  ›',0,285,146,13,OCEAN);
        this.turns=text(n,'Shots','',-128,295,87,17,'#A04B26');
        this.score=text(n,'Stars','',141,295,54,18);
        this.tip=text(n,'Tip','',-49,-331,257,17);
        this.detail=text(n,'Detail','',-49,-354,255,14,OCEAN);
        this.charge=layer(n,'SurgeButton');
        this.chargeText=text(n,'Hint','提示',136,-342,77,18,'#81411E');
        const result=layer(n,'SlingResult');
        badge(result);
        const m=this.modal=result.node;
        theme.mountPortrait(m,8,30,true,false).node.setPosition(0,55);
        this.heading=text(m,'Heading','',0,108,297,24);
        this.info=text(m,'Stats','',0,-4,297,18);
        this.sub=text(m,'Subtitle','',0,-36,297,15,OCEAN);
        this.left=text(m,'Secondary','',-69,-90,118,17);
        this.right=text(m,'Primary','',69,-90,118,17,'#81411E');
        this.atlas=new StarAtlas(n,COURSES,false);
        this.reset(startLevel);
    }

    showLevels(){
        if(this.disposed)return;
        this.clear();
        this.modal.active=false;
        const {next,won}=this.progress(),s=this.state;
        const resume=s.status==='play'&&s.shots>0;
        this.atlas.show(resume?s.level:next,won,resume);
    }

    private reset(level:number){
        this.current=new SlingCore(level);
        const s=this.state;
        this.modal.active=false;
        this.bursts=[];this.trail=[];this.snap=this.settle=this.combo=0;
        this.ripple=null;
        if((s.level>=7)!==this.sunset){
            this.backdrop.clear();
            this.sunset=s.level>=7;
            sky(this.backdrop,this.sunset);
        }
        this.hint=this.aim=this.origin=null;
        for(const a of this.props){a.active=false;a.destroy();}
        this.props=s.pieces.map(p=>{
            const g=layer(this.board,p.kind);
            g.node.setPosition(p.x,p.y);drawProp(g,p);
            return g.node;
        });
        this.stage.string=s.level+'/'+COURSES.length+'  '+s.course.name;
        this.scores();
        this.ready();
        this.effects();
    }
    private scores(){
        const s=this.state;
        this.turns.string='剩 '+s.remaining+' 发';
        this.score.string=s.count+' / '+s.goal;
        this.props.forEach((a,i)=>a.active=!s.pieces[i].gone);
    }
    private ready(){
        const s=this.state;
        this.charge.clear();this.chargeText.string='提示';
        this.aim=null;
        this.actor.active=true;
        this.tip.string=s.course.tip;
        this.detail.string=s.level>1?'飞行中按住慢放，松手放星浪':'向下拉得越远，奶蛙飞得越高';
        if(!s.shots&&s.level===1&&!this.hint)this.showHint();
        else if(this.hint)this.showHint();
        else if(s.shots){
            if(this.combo>0)this.tip.string='摘到 '+this.combo+' 颗！还差 '+(s.goal-s.count)+' 颗星';
            else if(s.last.some(h=>h.kind==='wafer'))this.tip.string='威化碎了，再来一发！';
            else this.tip.string='差一点，调整一下角度吧';
            this.detail.string=s.course.tip;
        }
        this.paintGuide();
        this.drawFrog();
    }
    private showHint(){
        const to=this.state.hint(),shot=to&&pull(ORIGIN,to);
        this.hint=to&&shot?{to,preview:forecast(this.state.pieces,shot)}:null;
        if(!this.hint){this.tip.string='试试换个角度，瞄准金星';return;}
        this.tip.string='把奶蛙拉到橙圈，松手发射';
        this.detail.string=this.state.level===1?'摘齐两颗星就过关':this.state.course.tip;
    }
    private paintGuide(preview?:Preview){
        const g=this.guide,h=this.hint;
        g.clear();
        if(this.busy)return;
        if(preview)route(g,preview);
        else if(h)route(g,h.preview);
    }

    private action(p:Point):Action|null{
        if(this.dialog){
            if(near(p,-69,-90,124,54))return 'secondary';
            if(near(p,69,-90,124,54))return 'primary';
        }else{
            if(near(p,0,295,164,47))return 'levels';
            if(near(p,144,351,80,51))return 'restart';
            if(near(p,136,-342,96,60))return 'hint';
        }
        return null;
    }
    private pulseZone(p:Point){
        return valid(p)&&((Math.abs(p.x)<=185&&p.y<=260&&p.y>=-300)||near(p,136,-342,96,60));
    }
    begin(p:Point):boolean{
        if(this.disposed||!valid(p)||this.aiming||this.press)return false;
        if(this.atlas.visible){
            const level=this.atlas.at(p);
            if(level===null)return false;
            this.press={level,y:p.y};
            return true;
        }
        if(this.busy){
            if(!this.state.charged||!this.pulseZone(p))return false;
            this.press='pulse';
            this.chargeText.string='松手放';
            this.detail.string=this.state.focus>0?'松手摘圈内星星，也能转风车、碎威化':'松手摘下圈内的星星';
            return true;
        }
        this.press=this.action(p);
        if(this.press)return true;
        if(this.dialog||Math.abs(p.x)>185||p.y>251||p.y< -285)return false;
        this.origin=p;
        this.move(p);
        return true;
    }
    move(p:Point){
        if(!this.origin||this.disposed)return;
        const s=this.state;
        const a=this.aim=valid(p)?pull(this.origin,p):null;
        const f=a?forecast(s.pieces,a):undefined;
        if(a&&f){
            this.tip.string=f.stars?'已瞄准 '+f.stars+' 颗星，松手发射':
                f.hits.some(h=>h.kind==='wafer')?'先撞碎威化，再摘星':'调整方向和力度，瞄准星星';
            this.detail.string='力度 '+Math.round(a.power*100)+'%   ·   滑回起点取消';
        }else{
            this.tip.string='按住往下拉，松手发射';
            this.detail.string='左右移动调整方向';
        }
        this.paintGuide(f);
        this.drawFrog();
        this.effects();
    }
    release(p:Point){
        if(this.disposed)return;
        const s=this.state,press=this.press;
        this.press=null;
        if(this.atlas.visible){
            // The continue button and the current tile both resolve to the same level.
            if(!press||typeof press!=='object'||!valid(p)||Math.abs(press.y-p.y)>65
                ||this.atlas.at(p)!==press.level)return;
            this.atlas.close();
            if(press.level!==s.level||s.status!=='play')this.reset(press.level);
            this.changed(press.level,false);
            return;
        }
        if(press){
            if(press==='pulse'){
                if(this.pulseZone(p)&&this.snap<=0)this.pulse();
                else this.clearFocus();
                return;
            }
            if(!valid(p)||this.action(p)!==press)return;
            if(press==='hint'){this.showHint();this.paintGuide();this.effects();}
            else if(press==='levels'||(press==='primary'&&s.status==='won'&&this.returnToAtlas))this.showLevels();
            else if(press==='restart')this.result();
            else if(press==='secondary'&&s.status==='play')this.modal.active=false;
            else{
                const level=press==='primary'&&s.status==='won'?s.level+1:s.level;
                this.reset(level);
                if(press==='secondary'&&s.status==='lost'){this.showHint();this.paintGuide();}
                this.changed(level,false);
            }
            return;
        }
        const from=this.origin;
        if(!from)return;
        if(!valid(p)||!s.strike(from,p)){this.clear();return;}
        this.aim=pull(from,p);
        this.origin=null;this.hint=null;
        this.bursts=[];this.trail=[];this.snap=.09;this.combo=0;
        this.audio.unlock();this.audio.drop();
        this.scores();this.paintGuide();this.drawFrog();this.effects();
        if(s.charged){
            this.tip.string='轻点放星浪，每发一次';
            this.detail.string='按住短暂慢放，松手摘下圈内星星';
            key(this.charge,136,-342,89,53,true);
            this.chargeText.string='放星浪';
        }else{
            this.tip.string='起飞！';
            this.detail.string='飞行结束后可以继续发射';
            this.chargeText.string='飞行中';
        }
    }
    private pulse(){
        const s=this.state,f=s.frog;
        if(!s.charged||!f||this.snap>0)return;
        const n=s.last.length;
        if(!s.surge())return;
        this.ripple={x:f.x,y:f.y,age:0};
        this.tip.string='星浪绽放！';
        this.detail.string='下一发可以再用星浪';
        this.afterFlightStep(n);
        this.effects();
    }
    private clearFocus(){
        if(this.state.charged){
            this.chargeText.string='放星浪';
            this.detail.string=this.state.focus>0?'按住短暂慢放，松手摘下圈内星星':'点屏幕放星浪';
        }
    }
    clear(){
        if(!this.disposed&&this.press==='pulse')this.clearFocus();
        this.press=null;
        if(this.disposed||!this.origin)return;
        this.origin=null;
        this.ready();this.effects();
    }

    private drawFrog(){
        const g=this.bands,aim=this.aim,s=this.state,f=s.frog;
        const k=this.aiming?1:Math.max(0,this.snap/.09);
        const x=aim?aim.x*k:0,y=ORIGIN.y+(aim?aim.y-ORIGIN.y:0)*k;
        g.clear();strings(g,x,y);
        const flying=!!f&&this.snap<=0;
        const a=this.actor;
        a.active=flying?!!f?.alive:!this.settle;
        if(flying&&f){
            a.setPosition(f.x,f.y);
            a.angle=-Math.min(38,Math.max(-38,f.vx*.08));
            a.setScale(.97,1.05,1);
        }else{
            a.setPosition(x,y);
            a.angle=k*x*.14;
            a.setScale(1+k*.09,1-k*.06,1);
        }
    }
    private notice(h:Hit){
        if(h.kind==='exit')this.trail=[];
        this.bursts.push({...h,age:0});
        if(h.kind==='star'){
            this.combo++;
            this.audio.merge(3,this.combo);
            this.tip.string=this.combo===1?'摘到星星了！':this.combo+' 颗连中！';
        }else{
            this.audio.impact(7);
            this.tip.string=h.kind==='fan'?'风车接力！':h.kind==='wafer'?'威化碎了！':
                h.kind==='drum'?'云鼓反弹！':'穿过星门！';
        }
    }
    private effects(){
        const g=this.fx,s=this.state;
        g.clear();
        if(s.charged&&s.frog&&this.snap<=0){
            const {x,y}=s.frog;
            const wave=this.elapsed*1.2;
            for(let i=0;i<16;i++){
                const a=wave+i*Math.PI/8;
                const c=Math.cos(a),v=Math.sin(a);
                line(g,x+SURGE*c,y+SURGE*v,x+SURGE*c-v*9,y+SURGE*v+c*9,2.3,SNOW,167);
            }
            ring(g,x,y,23+Math.sin(wave*7)*2,2.2,GOLD);
            if(this.press==='pulse'&&s.focus>0){
                const ratio=s.focus;
                ring(g,x,y,SURGE,2.4,OCEAN,192);
                for(let i=0;i<24*ratio;i++){
                    const a=i*Math.PI/12;
                    dot(g,x+29*Math.sin(a),y+29*Math.cos(a),2.8,i%2?GOLD:CREAM);
                }
            }
            for(const p of s.pieces)if(!p.gone&&(p.kind==='star'||p.kind==='fan')&&Math.hypot(p.x-x,p.y-y)<=SURGE){
                ring(g,p.x,p.y,28,2.4,CREAM,232);
                spark(g,p.x+19,p.y+19,7,GOLD);
            }
        }
        if(this.ripple){
            const {x,y,age}=this.ripple,z=age/.36,r=Math.max(1,SURGE*(1-(1-z)**3));
            ring(g,x,y,r,7*(1-z),'#FC9C34',188);
            ring(g,x,y,r+4,4*(1-z),CREAM,239);
            for(let i=0;i<10;i++){
                const a=i*Math.PI/5+z*.46;
                spark(g,x+r*Math.cos(a),y+r*Math.sin(a),10*(1-z),i%2?GOLD:SNOW);
            }
        }
        if(!this.busy){
            if(this.hint){
                const {to}=this.hint,o=this.origin??ORIGIN;
                const x=o.x+to.x,y=o.y+to.y-ORIGIN.y;
                // Keep the target visible behind a finger and over the wooden fork.
                ring(g,x,y,23,6,CREAM);ring(g,x,y,23,3.5,'#F37925');
                if(!this.aim){
                    const dx=x-o.x,dy=y-o.y,d=Math.hypot(dx,dy),u=dx/d,v=dy/d;
                    for(let i=0;i<3;i++){
                        const t=27+((this.elapsed*48+i*18)%(d-50));
                        const ax=o.x+t*u,ay=o.y+t*v;
                        for(const sign of [-1,1]){
                            const p=ax-5*u+sign*6*v,q=ay-5*v-sign*6*u;
                            line(g,ax,ay,p,q,5,CREAM);line(g,ax,ay,p,q,2.8,'#F37822');
                        }
                    }
                }
            }
        }
        for(const [i,p] of this.trail.entries()){
            const r=(i+1)/this.trail.length;
            dot(g,p.x,p.y,3+r*7,i%2?GOLD:CREAM,Math.round(195*r));
        }
        for(const w of s.wind??[])if(w.alive){
            line(g,w.x,w.y,w.x-w.vx*.05,w.y-w.vy*.05,8,OCEAN,99);
            line(g,w.x,w.y,w.x-w.vx*.05,w.y-w.vy*.05,5,SNOW);
            spark(g,w.x,w.y,10,CREAM);
        }
        for(const e of this.bursts){
            const t=e.age/.4,r=19+t*26;
            const c=e.kind==='wafer'?'#C87635':e.kind==='drum'?'#9174ED':e.kind==='fan'?'#F76650':
                e.kind==='gate'?'#44E9F2':e.kind==='exit'?'#FF65A8':GOLD;
            ring(g,e.x,e.y,r,3*(1-t),SNOW,Math.round(235*(1-t)));
            for(let i=0;i<10;i++){
                const a=i*Math.PI/5,b=r*(i%2?1:1.43);
                const x=e.x+b*Math.cos(a),y=e.y+b*Math.sin(a)-16*t*t;
                if(e.kind==='wafer')line(g,x,y,x+7*(1-t),y+6*(1-t),5*(1-t),i%2?c:CREAM);
                else spark(g,x,y,(1-t)*8,i%2?c:SNOW);
            }
        }
    }
    private result(){
        const s=this.state,win=s.status==='won',ask=s.status==='play';
        this.heading.string=ask?'重开本关？':win?this.complete?'晴空大满贯！':s.shots===1?'一发全收！':'星星摘齐啦！':'还差 '+(s.goal-s.count)+' 颗星';
        this.info.string='发射 '+s.shots+' 次    ·    摘星 '+s.count+' / '+s.goal;
        this.sub.string=ask?'本关星星和发射次数会重置':win?'单次最多摘到 '+s.best+' 颗星':'次数用完了，试试提示路线';
        this.left.string=ask?'继续玩':win?'重玩本关':'带提示重试';
        this.right.string=ask?'确认重开':win?this.returnToAtlas?'返回选关':'下一关':'再试一次';
        this.modal.active=true;
    }
    private afterFlightStep(n:number){
        const s=this.state;
        for(let i=n;i<s.last.length;i++)this.notice(s.last[i]);
        if(s.last.length>n)this.scores();
        if(!s.charged&&(this.chargeText.string==='放星浪'||this.chargeText.string==='松手放')){
            this.charge.clear();
            key(this.charge,136,-342,89,53,false);
            this.chargeText.string='飞行中';
            this.detail.string='飞行结束后可以继续发射';
        }
        if(!s.moving){
            this.trail=[];
            if(s.status==='play')this.ready();
            else{
                this.settle=.35;
                this.actor.active=false;
                if(s.status==='won'){this.audio.record();this.changed(s.level,true);}
                else this.audio.end();
            }
        }else this.drawFrog();
    }
    tick(dt:number){
        if(this.disposed||this.atlas.visible||this.dialog||!(dt>0)||!Number.isFinite(dt))return;
        const delta=Math.min(.1,dt),s=this.state;
        this.elapsed+=delta;
        if(this.ripple&&(this.ripple.age+=delta)>=.36)this.ripple=null;
        s.pieces.forEach((p,i)=>{
            if(p.gone)return;
            const a=this.props[i];
            if(p.kind==='fan')a.angle=-this.elapsed*60;
            if(p.kind==='star')a.angle=5*Math.sin(i+this.elapsed*2.5);
            if(p.kind==='gate'||p.kind==='exit'){
                const z=1+.047*Math.sin(this.elapsed*4+(p.kind==='gate'?0:Math.PI));
                a.setScale(z,z,1);
            }
        });
        for(const b of this.bursts)b.age+=delta;
        this.bursts=this.bursts.filter(b=>b.age<.4);
        if(this.settle>0){
            this.settle=Math.max(0,this.settle-delta);
            if(!this.settle)this.result();
        }else if(this.snap>0){
            this.snap=Math.max(0,this.snap-delta);
            this.drawFrog();
        }else if(s.moving){
            const n=s.last.length;
            if(s.frog?.alive){
                this.trail.push({x:s.frog.x,y:s.frog.y});
                if(this.trail.length>6)this.trail.shift();
            }else this.trail.shift();
            s.update(delta,this.press==='pulse');
            this.afterFlightStep(n);
        }
        this.effects();
    }
    dispose(){
        if(this.disposed)return;
        this.disposed=true;
        this.press=this.origin=null;
        this.root.destroy();
    }
}
