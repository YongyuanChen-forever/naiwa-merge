import { Graphics, Label, Node } from 'cc';
import { StarAtlas } from './StarAtlas';
import type { StarBook } from './StarBook';
import { fillBox, paint, title, uiNode } from '../render/UIPrimitives';
import type { Point } from '../ui/TouchInput';
import type { NaiwaTheme } from './view/NaiwaTheme';
import type { V2Audio } from './V2Audio';
import type { FruitRank } from './model/FruitRules';
import { COLS, ROWS, SKIES, forecast, link, openStar, starHint, starStep } from './StarCore';
import type { StarState, StarStep } from './StarCore';

const INK='#101736',MILK='#FFF8DF',GOLD='#FFDB67',MINT='#84F9D6',ICE='#C7D9FF',SEA='#153849';
const PLATES=['','#FF5570','#338EF5','#35D697','#B675F8','#FF9D33','#47D5F0','#E44C9D','#FFE175'];
const EDGES=['','#FFB5BD','#A7DAFF','#A2FFD1','#E6C4FF','#FFE3A3','#AFFFFF','#FFACDA','#FFEEA9'];
const TINT=['','#FF838D','#FFFDFE','#90FFEF','#FFC6FA','#FFFFFF','#FEFFEE','#FFE2E5','#FFFFFF'];
function plate(g:Graphics,x:number,y:number,r:number,rank:number,c:string){
    if(rank===1||rank===8){disc(g,x,y,r,c);return;}
    if(rank===2||rank===7){fillBox(g,x,y,r*1.92,r*1.92,r*(rank===2?.46:.21),c);return;}
    const sides=rank===3?6:rank===4?4:rank===5?5:8;
    const rad=r*(rank===4?1.17:1.06);
    g.fillColor=paint(c);
    for(let i=0;i<sides;i++){
        const a=Math.PI*2*i/sides;
        const u=x+rad*Math.sin(a),v=y+rad*Math.cos(a);
        if(i)g.lineTo(u,v);else g.moveTo(u,v);
    }
    g.close();g.fill();
}
const X=(i:number)=>(i%COLS-2)*68, Y=(i:number)=>159-Math.floor(i/COLS)*68;
const layer=(root:Node,name:string)=>uiNode(root,name).addComponent(Graphics);
const FADE=.15, SETTLE=.47;
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const inBoard=(p:Point)=>Math.abs(p.x)<=179&&Math.abs(p.y+11)<=212;
function cell(p:Point,r:number){
    const x=Math.round(p.x/68)+2,y=Math.round((159-p.y)/68),i=y*COLS+x;
    return x>=0&&x<COLS&&y>=0&&y<ROWS&&Math.hypot(p.x-X(i),p.y-Y(i))<=r?i:-1;
}
function text(n:Node,k:string,s:string,x:number,y:number,w:number,size:number,c=MILK){
    const l=title(n,k,s,w,size,c);l.node.setPosition(x,y);l.isBold=true;return l;
}
function disc(g:Graphics,x:number,y:number,r:number,c:string,a=255){
    g.fillColor=paint(c,a);g.circle(x,y,r);g.fill();
}
function ring(g:Graphics,x:number,y:number,r:number,w:number,c:string,a=255){
    g.strokeColor=paint(c,a);g.lineWidth=w;g.circle(x,y,r);g.stroke();
}
function line(g:Graphics,x:number,y:number,u:number,v:number,w:number,c:string,a=255){
    g.strokeColor=paint(c,a);g.lineWidth=w;g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
function star(g:Graphics,x:number,y:number,r:number,c:string,n=4){
    g.fillColor=paint(c);
    g.moveTo(x,y+r);
    for(let i=1;i<2*n;i++){
        const a=i*Math.PI/n,b=i%2?r*(n===4?.29:.53):r;
        g.lineTo(x+Math.sin(a)*b,y+Math.cos(a)*b);
    }
    g.close();g.fill();
}
function button(g:Graphics,x:number,y:number,w:number,h:number,on:boolean){
    fillBox(g,x,y-3,w,h,h*.42,on?'#288C89':'#111735');
    fillBox(g,x,y,w,h,h*.42,on?'#DFFFF4':'#6171AF');
    fillBox(g,x,y-1,w-3,h-4,h*.38,on?MINT:'#304374');
}

// One static layer holds the sky, forest, sockets and controls.
function night(g:Graphics){
    g.fillColor=paint(INK);g.rect(-900,-1100,1800,2200);g.fill();
    for(const [x,y,r,c] of [[-276,66,456,'#454795'],[274,-70,429,'#3A7097'],[50,-523,320,'#5271AF']] as const)
        for(let i=0;i<12;i++)disc(g,x,y,r-i*22,c,14);
    for(let i=0;i<170;i++){
        const x=(i*79)%441-220,y=(i*163)%929-464;
        if(i%11===0)star(g,x,y,3+i%5,i%2?GOLD:ICE);
        else disc(g,x,y,.6+(i%4)*.35,i%3?ICE:GOLD,108+i%123);
    }
    for(const [x,y] of [[-137,397],[143,404],[147,-263],[-175,-291]]){
        for(let i=0;i<6;i++)line(g,x+i*7,y+i*3,x+i*7+7.2,y+i*3+3,2.1-i*.29,ICE,177-i*25);
        star(g,x,y,5,MILK);
    }
    // Distant hills with uneven pine silhouettes.
    for(let j=0;j<2;j++){
        const c=j?INK:'#242C60',base=j?-410:-367;
        g.fillColor=paint(c);g.moveTo(-520,-900);
        for(let x=-520;x<=520;x+=20)g.lineTo(x,base+22*Math.cos(x*.019+j));
        g.lineTo(520,-900);g.close();g.fill();
        for(let x=-260;x<263;x+=17){
            const y=base+22*Math.cos(x*.019+j)-7,h=16+(x+269)*19%29;
            for(let i=0;i<3;i++){
                const v=y+.22*h*i,w=(.36-.07*i)*h;
                g.moveTo(x-w,v);g.lineTo(x,v+h*.56);g.lineTo(x+w,v);g.close();g.fill();
            }
        }
    }
    g.fillColor=paint(GOLD);g.moveTo(-66,367);
    g.bezierCurveTo(-96,366,-85,322,-58,343);
    g.bezierCurveTo(-74,339,-82,357,-66,367);g.fill();
    star(g,-62,355,4,MILK);star(g,74,356,7,GOLD);star(g,83,346,3.7,ICE);
    button(g,144,351,70,39,false);
    fillBox(g,0,264,356,96,24,'#495A93');fillBox(g,0,264,353,93,23,'#222F60');
    for(const s of [-1,1]){
        line(g,80*s,242,80*s,286,1.4,'#4B629A');
        star(g,80*s,264,4,'#8FACDB');
    }
    for(const [w,h,c] of [[358,424,'#7A9DC8'],[354,420,'#4E6199'],[348,414,INK],[344,410,'#1B2850']] as const)
        fillBox(g,0,-11,w,h,24-(358-w)*.5,c);
    for(let i=0;i<ROWS*COLS;i++){
        disc(g,X(i),Y(i),30,'#111C42');
        if(i%COLS&&i>=COLS)star(g,X(i)-34,Y(i)+34,3,'#465C8B');
    }
    for(const x of [-166,166])for(const y of [-210,188])star(g,x,y,4.5,'#B7E7E9');
    button(g,117,-339,118,49,true);
    // A tiny lamp beside the hint, and four beads that glow as the chain grows.
    ring(g,83,-335,7,2.4,SEA);line(g,79,-343,87,-343,2.4,SEA);line(g,81,-347,85,-347,2.1,SEA);
    button(g,-125,-339,92,49,false);
}

type Press='retry'|'hint'|'primary'|'secondary'|'atlas'|'write'|'latest'|number|null;
type Actor={holder:Node;portrait:Node;rank:FruitRank};
type Flight={step:StarStep;path:readonly number[];lit:readonly number[];time:number;
    thawed:readonly number[];swept:readonly number[]};

export class StarGame {
    private readonly root:Node;
    private readonly round:Node;
    private readonly pads:Graphics;
    private readonly fx:Graphics;
    private readonly stage:Label;
    private readonly score:Label;
    private readonly moves:Label;
    private readonly tip:Label;
    private readonly detail:Label;
    private readonly award:Label;
    private readonly modal:Graphics;
    private readonly heading:Label;
    private readonly info:Label;
    private readonly sub:Label;
    private readonly left:Label;
    private readonly right:Label;
    private readonly atlas:StarAtlas;
    private readonly other:Label;
    private actors:Actor[]=[];
    private current:StarState;
    private waitingForLevels=false;
    private chain:readonly number[]=[];
    private guide:number[]=[];
    private finger:Point|null=null;
    private press:Press=null;
    private flight:Flight|null=null;
    private elapsed=0;
    private idle=0;
    private disposed=false;
    get state():StarState{return this.current;}
    get path():readonly number[]{return this.chain;}
    get busy():boolean{return !!this.flight;}

    constructor(root:Node,private readonly theme:NaiwaTheme,private readonly audio:V2Audio,private readonly book:StarBook){
        this.current=book.board();
        this.root=uiNode(root,'StarNight');
        const n=this.round=uiNode(this.root,'StarRound');
        night(layer(n,'Observatory'));
        text(n,'Title','星夜连线',3,351,129,28);
        text(n,'Restart','重开',144,351,64,16);
        text(n,'Turns','剩余步数',-126,283,86,14,ICE);
        this.moves=text(n,'Moves','',-126,250,86,31,MINT);
        text(n,'Points','本关得分',126,283,86,14,ICE);
        this.score=text(n,'Score','',126,250,88,26);
        this.stage=text(n,'Stage','',0,235,152,14,GOLD);
        this.pads=layer(n,'Discs');
        const field=uiNode(n,'Partners');
        for(const rank of this.state.board){
            const holder=uiNode(field,'StarBody');
            this.actors.push({holder,rank,portrait:this.portrait(holder,rank)});
        }
        this.fx=layer(n,'Starlight');
        this.fx.lineCap=Graphics.LineCap.ROUND;
        this.fx.lineJoin=Graphics.LineJoin.ROUND;
        this.tip=text(n,'Tip','',0,-252,358,18);
        this.detail=text(n,'Detail','',0,-281,350,15,ICE);
        text(n,'Atlas','选关',-125,-339,78,18);
        text(n,'Bonus','四连助攻一星',-10,-339,115,15,GOLD);
        text(n,'Hint','看提示',131,-339,80,18,SEA);
        this.award=text(n,'Award','',0,0,146,21,GOLD);
        this.award.enableOutline=true;this.award.outlineColor=paint(INK);this.award.outlineWidth=3;
        this.modal=layer(n,'StarResult');
        const m=this.modal.node;
        this.heading=text(m,'Heading','',0,101,284,25,GOLD);
        this.info=text(m,'Stats','',0,0,284,18);
        this.sub=text(m,'Subtitle','',0,-35,284,15,ICE);
        this.left=text(m,'Secondary','',-69,-90,116,17);
        this.right=text(m,'Primary','',69,-90,116,17,SEA);
        this.other=text(m,'OtherLevels','返回选关',0,-168,150,16);
        this.atlas=new StarAtlas(this.root,SKIES,true);
        this.showLevels();
    }
    public showLevels():void{
        if(this.disposed)return;
        // A legal stroke was checkpointed on release. Discard only transient
        // input and its animation, even on a quick trip through the map.
        this.finger=null;this.press=null;this.chain=[];this.guide=[];this.flight=null;
        this.modal.node.active=false;this.award.node.active=false;
        this.current=this.book.board();
        this.waitingForLevels=!!this.book.notice;
        if(this.waitingForLevels){this.resume(this.current);return;}
        this.round.active=false;
        const done=SKIES.map((_,i)=>this.book.best(i+1)>0);
        const level=this.book.recommended;
        const saved=this.book.board(level);
        this.atlas.show(level,done,saved.status==='play'&&saved.history.length>0);
    }
    private selectLevel(level:number){
        const saved=this.book.board(level);
        if(level===this.book.focus&&saved.status==='play'&&saved.history.length){
            this.resume(saved);
        }else this.load(saved.status==='play'?saved:openStar(level));
    }
    private get returnToLevels(){
        return this.state.level===SKIES.length||this.book.count===SKIES.length;
    }
    private portrait(holder:Node,rank:FruitRank){
        const art=this.theme.mountPortrait(holder,rank,rank===4?21:rank===6?22:19,false);
        art.color=paint(TINT[rank]);
        return art.node;
    }
    private bind(){
        this.actors.forEach((a,i)=>{
            const rank=this.state.board[i];
            if(a.rank===rank)return;
            a.portrait.active=false;a.portrait.destroy();a.rank=rank;
            a.portrait=this.portrait(a.holder,rank);
        });
    }
    private resume(state:StarState){
        this.atlas.close();this.round.active=true;
        this.elapsed=0;this.idle=0;
        this.current=state;this.guide=state.level===1&&state.moves===SKIES[0].moves?starHint(state):[];
        this.chain=[];this.flight=null;this.finger=null;this.press=null;
        this.modal.node.active=false;this.award.node.active=false;
        this.bind();this.drawBodies();this.refresh();
        if(this.book.notice||state.status!=='play')this.dialog();
    }
    private load(state:StarState){
        this.book.commit(state);
        this.resume(state);
    }
    private refresh(){
        const s=this.state,sky=SKIES[s.level-1],n=this.chain.length;
        this.moves.string=String(s.moves);
        this.moves.color=paint(s.moves<3?'#FFAA88':MINT);
        this.score.string=String(s.score);
        this.stage.string=s.level+' · '+sky.name+'   '+(sky.stars.length-s.stars.length)+'/'+sky.stars.length;
        if(n>=2){
            const f=forecast(s,this.chain);
            this.tip.string=n+' 连   +'+f.points+' 分'+(f.lit?'   点亮 '+f.lit+' 星':'');
            this.detail.string=f.swept.length?'流星扫过整排'+(f.thawed.length?'，冰星解冻':''):f.thawed.length?'解冻 '+f.thawed.length+' 颗冰星，下一手可点亮':'松手合到末端  ·  沿原路滑回可撤销';
        }else{
            this.tip.string=n?'滑向相邻的同色伙伴':'拖连 2 个以上同色伙伴，松手合成';
            this.detail.string=s.comets.length?(s.ice.length?'粉色流星扫整行  ·  蓝冰星先解冻':'经过粉色流星，点亮同排所有星星')
                :s.ice.length?'蓝色冰星先解冻，再连一次点亮':'横竖斜都能连  ·  经过金星点亮星座';
        }
        this.drawLight();
    }
    private action(p:Point):Press{
        if(this.atlas.visible)return this.atlas.at(p);
        if(this.modal.node.active){
            if(this.book.conflict&&Math.abs(p.y+90)<27&&Math.abs(p.x)<110)return 'latest';
            if(this.book.notice)return Math.abs(p.y+90)<27&&Math.abs(p.x)<96?'write':null;
            if(this.other.node.active&&Math.abs(p.x)<85&&Math.abs(p.y+168)<25)return 'atlas';
            if(Math.abs(p.y+90)>28)return null;
            if(this.state.status==='lost')return Math.abs(p.x)<=94?'primary':null;
            return Math.abs(Math.abs(p.x)-69)<=63?(p.x>0?'primary':'secondary'):null;
        }
        if(Math.abs(p.x-144)<=37&&Math.abs(p.y-351)<=25)return 'retry';
        if(Math.abs(p.x-117)<=62&&Math.abs(p.y+339)<=28)return 'hint';
        if(Math.abs(p.x+125)<=49&&Math.abs(p.y+339)<=28)return 'atlas';
        return null;
    }
    begin(p:Point):boolean{
        if(this.disposed||this.busy||this.finger||this.press!==null)return false;
        this.press=this.action(p);
        if(this.press!==null)return true;
        if(this.atlas.visible||this.modal.node.active||this.state.status!=='play')return false;
        const i=cell(p,33);
        if(i<0)return false;
        this.finger=p;this.chain=[i];this.guide=[];this.audio.unlock();this.refresh();
        return true;
    }
    move(p:Point):void{
        const prev=this.finger;
        if(!prev)return;
        const dx=p.x-prev.x,dy=p.y-prev.y;
        const parts=Math.min(60,Math.max(1,Math.ceil(Math.hypot(dx,dy)/14)));
        const old=this.chain;
        for(let k=1;k<=parts;k++){
            const i=cell({x:prev.x+dx*k/parts,y:prev.y+dy*k/parts},29);
            if(i>=0)this.chain=link(this.state.board,this.chain,i);
        }
        this.finger=p;
        if(this.chain!==old){
            if(this.chain.length>old.length)this.audio.impact(3);
            this.refresh();
        }else this.drawLight();
    }
    release(p:Point):void{
        const press=this.press;
        if(press!==null){
            this.press=null;
            if(press!==this.action(p))return;
            const s=this.state;
            if(press==='latest'||press==='write'){
                if(press==='latest')this.book.reloadLatest();else this.book.retry();
                if(this.waitingForLevels)this.showLevels();else this.resume(this.book.board());
            }else if(press==='atlas')this.showLevels();
            else if(typeof press==='number')this.selectLevel(press);
            else if(press==='hint'){
                this.guide=starHint(s);this.elapsed=0;this.refresh();
                this.tip.string='沿着闪光的路线拖动';
            }else if(press==='retry')this.dialog();
            else if(press==='secondary'&&s.status==='play')this.modal.node.active=false;
            else if(press==='primary'&&s.status==='won'){
                if(this.returnToLevels)this.showLevels();
                else this.selectLevel(s.level+1);
            }else this.load(openStar(s.level));
            return;
        }
        if(!this.finger)return;
        if(!inBoard(p)){this.clear();return;}
        this.move(p);
        const path=this.chain,step=starStep(this.state,path);
        this.chain=[];this.finger=null;
        if(!step){
            this.refresh();this.tip.string='按住伙伴，滑到相同伙伴再松手';
            return;
        }
        const lit=this.state.stars.filter(i=>!step.state.stars.includes(i));
        const {thawed,swept}=forecast(this.state,path);
        this.audio.merge(step.state.board[step.merged],path.length-1,false,this.state.board[path[0]]);
        this.book.commit(step.state);
        this.current=step.state;this.flight={step,path,lit,time:0,thawed,swept};this.refresh();
        this.tip.string=(swept.length?'流星横扫！':path.length+' 连合成！')+(lit.length?'   点亮 '+lit.length+' 星':'')+
            (thawed.length?'   解冻 '+thawed.length+' 星':'');
        this.award.string='+'+step.points;
    }
    clear():void{
        this.press=null;
        if(!this.finger)return;
        this.chain=[];this.finger=null;this.refresh();
    }

    private drawBodies(){
        const g=this.pads,f=this.flight;
        g.clear();
        this.actors.forEach(({holder,rank},i)=>{
            let x=X(i),y=Y(i),scale=1;
            if(f&&f.time<FADE){
                const end=f.path[f.path.length-1];
                if(f.path.includes(i)&&i!==end){
                    const t=(f.time/FADE)**2;
                    x+=(X(end)-x)*t;y+=(Y(end)-y)*t;scale-=t*.86;
                }
            }else if(f){
                const t=clamp((f.time-FADE)/(SETTLE-FADE)),src=f.step.from[i];
                if(src!==i){
                    const fall=Math.min(1,t*1.25);
                    y+=(Y(src)-y)*(1-fall*fall)+Math.max(0,Math.sin((t-.8)*Math.PI*5))*3*(t>.8?1:0);
                    if(src<0)scale=clamp((194-y)/34);
                }
                if(i===f.step.merged)scale+=Math.sin(Math.PI*t)*.16;
            }
            holder.active=scale>.01;
            if(!holder.active)return;
            holder.setPosition(x,y);holder.setScale(scale,scale,1);
            plate(g,x,y-2*scale,26.5*scale,rank,'#080F2D');
            plate(g,x,y,26.5*scale,rank,EDGES[rank]);
            plate(g,x,y,24.3*scale,rank,PLATES[rank]);
        });
    }
    private chart(g:Graphics,y:number){
        const sky=SKIES[this.state.level-1],idx:readonly number[]=sky.stars;
        const mid=(Math.max(...idx.map(Y))+Math.min(...idx.map(Y)))/2;
        const u=(i:number)=>X(i)*.34,v=(i:number)=>y+(Y(i)-mid)*.15;
        const lit=(i:number)=>!this.state.stars.includes(i);
        for(let j=1;j<sky.lines.length;j++){
            const a=sky.lines[j-1],b=sky.lines[j];
            line(g,u(a),v(a),u(b),v(b),2,lit(a)&&lit(b)?GOLD:'#7E9ECE');
        }
        for(const i of idx){
            disc(g,u(i),v(i),6,lit(i)?GOLD:'#9AAEDA',lit(i)?58:255);
            if(lit(i))star(g,u(i),v(i),7,GOLD,5);
            else disc(g,u(i),v(i),3.8,'#293768');
        }
    }
    private drawLight(){
        const g=this.fx,f=this.flight;
        g.clear();this.chart(g,276);
        if(this.chain.length&&!f){
            const rank=this.state.board[this.chain[0]];
            for(let i=0;i<this.state.board.length;i++){
                if(this.state.board[i]!==rank){
                    g.fillColor=paint('#101736',156);g.roundRect(X(i)-32,Y(i)-32,64,64,11);g.fill();
                }else if(!this.chain.includes(i)){
                    ring(g,X(i),Y(i),29.8,2.1,MILK);
                }
            }
        }
        if(!f)this.trail(g);
        // Badges always sit above the stroke, even on a diagonal crossing.
        for(const i of this.state.stars){
            const x=X(i),y=Y(i);
            const icy=this.state.ice.includes(i),comet=this.state.comets.includes(i);
            const u=x+20,v=y+20;
            if(icy){
                disc(g,u,v,12.4,'#88F6FF');disc(g,u,v,10.8,'#105BA8');
                for(let j=0;j<6;j++){
                    const a=j*Math.PI/3,cs=Math.cos(a),sn=Math.sin(a);
                    line(g,u,v,u+9*cs,v+9*sn,2,'#EAFCFF');
                    for(const sign of [-1,1])line(g,u+5*cs,v+5*sn,u+7*cs+sign*2*sn,v+7*sn-sign*2*cs,1.4,'#EAFCFF');
                }
            }else if(comet){
                disc(g,u,v,12,'#B3266E');
                for(let j=-1;j<=1;j++)line(g,u-6+j*2,v-2+j*3,u-16+j*2,v+3+j*3,2.2,'#FF92DE');
                star(g,u,v,10,'#FFB9EE',5);star(g,u,v,5,MILK);
            }else{
                disc(g,u,v,11.6,'#663C39');
                star(g,u,v,10.6,GOLD,5);star(g,u-2,v+2,3,MILK);
            }
        }
        if(f){
            const k=f.time/SETTLE;
            // The stroke is committed already. Run light trails and ice shards on the existing FX mesh.
            for(const i of f.swept){
                const x=X(i),y=Y(i)+14,d=clamp(k*1.55);
                for(const dir of [-1,1]){
                    const head=x+(dir*163-x)*d;
                    for(let j=0;j<5;j++){
                        const u=head+(x-head)*j*.17;
                        line(g,u,y,u+(x-head)*.18,y,7-j,'#FF87DC',Math.round((1-k)*(228-j*37)));
                    }
                    star(g,head,y,14*(1-k),'#FFF1CF',5);
                }
            }
            for(const i of f.thawed){
                for(let a=0;a<6;a++){
                    const d=8+22*k,r=a*Math.PI/3;
                    star(g,X(i)+20+d*Math.cos(r),Y(i)+20+d*Math.sin(r)-25*k*k,8*(1-k),'#ACF6FF');
                }
            }
            for(const i of f.lit){
                const d=clamp(k*1.35);
                const x=X(i)*(1-d),y=Y(i)+(276-Y(i))*d;
                for(let j=0;j<5;j++)disc(g,x+Math.sin(i+j)*j,y-j*5,3-j*.45,GOLD,200-j*35);
                star(g,x,y,11-k*4,GOLD,5);
            }
            if(f.time>=FADE){
                const r=(f.time-FADE)/(SETTLE-FADE),i=f.step.merged;
                const x=X(i),y=Y(i);
                this.award.node.active=true;
                this.award.node.setPosition(Math.min(123,Math.max(-123,x)),Math.min(189,y+20+26*r));
                for(let j=0;j<9;j++){
                    const a=j*Math.PI*2/9,d=24+27*r;
                    star(g,x+d*Math.cos(a),y+d*Math.sin(a),(1-r)*6,j%2?GOLD:MINT);
                }
            }
        }
    }
    private trail(g:Graphics){
        const preview=this.guide.length>0,path=preview?this.guide:this.chain,t=this.elapsed;
        if(!path.length)return;
        const k=(t*1.75)%(path.length-.25);
        for(const i of path)ring(g,X(i),Y(i),31+(preview?Math.sin(t*4.2):0),preview?2.8:4,MINT);
        // Join the rims. Leave the middle of each portrait clear for its face.
        for(let j=1;j<path.length;j++){
            const a=path[j-1],b=path[j],dx=X(b)-X(a),dy=Y(b)-Y(a);
            const d=Math.hypot(dx,dy),u=dx/d,v=dy/d;
            const x=X(a)+dx/2,y=Y(a)+dy/2,half=d/2-23,hot=preview&&j-1===Math.floor(k);
            for(const [w,c] of [[9,SEA],[4,hot?MILK:MINT]] as const){
                line(g,x-u*half,y-v*half,x+u*half,y+v*half,w,c);
                g.moveTo(x-u*4+v*5,y-v*4-u*5);
                g.lineTo(x+u*3,y+v*3);
                g.lineTo(x-u*4-v*5,y-v*4+u*5);
                g.stroke();
            }
            if(hot)ring(g,X(b),Y(b),28.5,2.5,MILK);
        }
        const last=path[path.length-1],x=X(last),y=Y(last);
        if(path.length>1){
            const a=path[0],u=X(a)+(X(path[1])<X(a)?25:-25);
            disc(g,u,Y(a),6.4,SEA);disc(g,u,Y(a),4,MINT);
        }
        const dx=(this.finger?.x??x)-x,dy=(this.finger?.y??y)-y,d=Math.hypot(dx,dy);
        let u=0,v=-1;
        if(d>16){u=dx/d;v=dy/d;}
        else if(path.length>1&&Y(path[path.length-2])<y){u=1;v=0;}
        const r=Math.min(Math.abs(x)===136||last<COLS||last>=COLS*(ROWS-1)?32:51,Math.max(25,d));
        if(r>28){
            line(g,x+u*25,y+v*25,x+u*r,y+v*r,7,SEA);
            line(g,x+u*25,y+v*25,x+u*r,y+v*r,3,MINT);
        }
        disc(g,x+u*r,y+v*r,8,SEA);star(g,x+u*r,y+v*r,7.5,MINT);
    }
    private dialog(){
        const s=this.state,sky=SKIES[s.level-1],win=s.status==='won',lost=s.status==='lost';
        const g=this.modal;
        g.node.active=true;g.clear();
        g.fillColor=paint('#080E28',177);g.rect(-950,-1000,1900,2000);g.fill();
        fillBox(g,0,0,312,282,30,'#859BCB');fillBox(g,0,0,308,278,28,'#202D59');
        this.other.node.active=!this.book.notice&&s.status!=='play'&&!(win&&this.returnToLevels);
        if(this.other.node.active)button(g,0,-168,157,42,false);
        if(this.book.notice){
            this.heading.string='星图存档';
            this.info.string=this.book.notice;
            this.sub.string=this.book.conflict?'载入最新存档会放弃本次变动':'可点重试，或返回地图玩其他模式';
            this.left.node.active=false;
            button(g,0,-90,184,46,true);
            this.right.node.setPosition(0,-90);this.right.string=this.book.conflict?'载入最新进度':'重试';
            return;
        }
        this.chart(g,53);
        this.heading.string=win?(this.book.count===SKIES.length?'全部星图都点亮了！':sky.name+'已点亮！'):lost?'步数用完了':'重开本关？';
        this.info.string='点亮 '+(sky.stars.length-s.stars.length)+' / '+sky.stars.length+' 星   ·   '+s.score+' 分';
        this.sub.string=win?'用了 '+(sky.moves-s.moves)+' 步   ·   剩余 '+s.moves+' 步':lost?'试试四连，额外命中一颗星':'重开将清空本关的分数和进度';
        this.left.node.active=!lost;
        if(!lost)button(g,-69,-90,122,46,false);
        button(g,lost?0:69,-90,lost?184:122,46,true);
        this.left.string=win?'重玩本关':'继续玩';
        this.right.node.setPosition(lost?0:69,-90);
        this.right.string=win?(this.returnToLevels?'返回选关':'下一关'):lost?'再试一次':'重开本关';
    }
    tick(dt:number):void{
        if(this.disposed||this.modal.node.active||this.atlas.visible)return;
        const delta=Math.max(0,Math.min(.05,dt));
        this.elapsed+=delta;
        const f=this.flight;
        if(!f){
            if(this.guide.length&&(this.idle+=delta)>=.04){this.drawLight();this.idle=0;}
            return;
        }
        const gather=f.time<FADE;f.time+=delta;
        if(gather&&f.time>=FADE){
            const spare=f.path.slice(0,-1);
            this.actors=f.step.from.map(i=>this.actors[i<0?spare.pop()!:i]);
            this.bind();
        }
        if(f.time<SETTLE){this.drawBodies();this.drawLight();return;}
        this.flight=null;this.award.node.active=false;
        this.drawBodies();this.refresh();
        if(this.book.notice){this.dialog();return;}
        if(this.state.status!=='play'){
            if(this.state.status==='won')this.audio.record();else this.audio.end();
            this.dialog();
        }
    }
    dispose():void{
        if(this.disposed)return;
        this.disposed=true;this.finger=null;this.press=null;this.flight=null;this.root.destroy();
    }
}
