import { Graphics, Label, Node } from 'cc';
import { fillBox,paint,title,uiNode } from '../render/UIPrimitives';
import { Festival } from './view/MarketArt';
import type { NaiwaTheme } from './view/NaiwaTheme';
import type { Event,PoolCore } from './PoolCore';
import { X,Y } from './PoolCore';
import { GATE_R } from './Evolution';

const GOLD='#FFE46A', LIGHT='#FFFADD';
function ring(g:Graphics,x:number,y:number,r:number,w:number,c:string,alpha=255) {
    g.lineWidth=w;g.strokeColor=paint(c,alpha);g.circle(x,y,r);g.stroke();
}
function sparkle(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);g.moveTo(x,y+r);
    for(let i=1;i<10;i++){
        const a=Math.PI*.2*i,d=i%2?r*.48:r;
        g.lineTo(x+d*Math.sin(a),y+d*Math.cos(a));
    }
    g.close();g.fill();
}

export class FestivalView {
    private readonly floor:Graphics;
    private readonly sparks:Graphics;
    private readonly marker:Node;
    private readonly fireworks:Festival;
    private stage=-1;
    private readonly pulses:{x:number;y:number;t:number;radius:number;ink:string}[]=[];
    constructor(parent:Node) {
        this.floor=uiNode(parent,'PoolRules').addComponent(Graphics);
        this.marker=uiNode(parent,'Spotlight');
        this.marker.active=false;
        const star=this.marker.addComponent(Graphics);
        sparkle(star,0,0,14,'#9A472C');sparkle(star,0,0,11,GOLD);
        this.sparks=uiNode(parent,'SkillFX').addComponent(Graphics);
        this.fireworks=new Festival(parent);
    }
    aboveSwimmers() {
        this.marker.setSiblingIndex(-1);
        this.sparks.node.setSiblingIndex(-1);
    }
    private paintStage(pool:PoolCore){
        const e=pool.evo,g=this.floor;
        g.clear();
        if(e.triple){
            for(const [w,c] of [[8,'#DF7930'],[5,GOLD]] as const){
                g.lineWidth=w;g.strokeColor=paint(c);g.roundRect(-X-3,-Y-3,2*X+6,2*Y+6,12);g.stroke();
            }
            for(const sign of [-1,1]){
                for(let i=-2;i<=2;i++)sparkle(g,sign*170,i*82,5,LIGHT);
                for(let i=-1;i<=1;i++)sparkle(g,sign*100*i,sign*235,5,LIGHT);
            }
        }
        for(const {x,y} of e.gates){
            g.fillColor=paint('#185F9B',132);g.circle(x,y,GATE_R);g.fill();
            ring(g,x,y,GATE_R,6,'#166899');ring(g,x,y,GATE_R,3,'#B6FFFF');
            ring(g,x,y,GATE_R-5,1.2,LIGHT,200);
            for(const u of [-8,5]){
                g.lineWidth=5;g.strokeColor=paint(GOLD);g.moveTo(x+u-4,y+10);
                g.lineTo(x+u+5,y);g.lineTo(x+u-4,y-10);g.stroke();
            }
        }
    }
    sync(pool:PoolCore){
        if(this.stage!==pool.evo.stage){
            this.stage=pool.evo.stage;
            this.paintStage(pool);
            if(this.stage===5)this.fireworks.start();
        }
        const b=pool.starId&&pool.balls.find(ball=>ball.id===pool.starId);
        this.marker.active=!!b;
        if(b)this.marker.setPosition(b.x+Math.min(b.r*.65,X-11-b.x),b.y+Math.min(b.r*.7,Y-11-b.y));
    }
    notice(e:Event){
        if(e.kind==='skill'||e.kind==='merge'&&(e.star||e.blast)){
            const radius=e.kind==='merge'&&e.blast?130:40;
            const ink=e.kind==='skill'&&e.effect==='magnet'?'#F687C7':radius===130?'#FF8858':GOLD;
            if(this.pulses.length>=8)this.pulses.shift();
            this.pulses.push({x:e.x,y:e.y,t:0,radius,ink});
        }
    }
    update(dt:number){
        this.fireworks.update(dt);
        if(!this.pulses.length)return;
        const g=this.sparks;g.clear();
        for(let i=this.pulses.length-1;i>=0;i--){
            const f=this.pulses[i],t=f.t+=dt/.42;
            if(t>=1){this.pulses.splice(i,1);continue;}
            const r=10+(f.radius-10)*(1-(1-t)**2);
            ring(g,f.x,f.y,r,3.4,f.ink,Math.round(255*(1-t)));
            ring(g,f.x,f.y,r*.77,1.5,LIGHT,Math.round(210*(1-t)));
        }
    }
    clear(){this.fireworks.stop();this.pulses.length=0;this.sparks.clear();}
}

// A keepsake of the first five laughs of this round. Uses the team's own poses,
// no screenshots, permissions, storage or player data.
export class PoolPhoto {
    private readonly node:Node;
    private readonly line:Label;
    private readonly actors:Node;
    private readonly fx:Festival;
    private readonly heading:Label;
    earned=false;
    constructor(root:Node,private readonly theme:NaiwaTheme) {
        this.node=uiNode(root,'FiveLaughs');
        const g=this.node.addComponent(Graphics);
        g.fillColor=paint('#09333B',183);g.rect(-1000,-1300,2000,2600);g.fill();
        fillBox(g,0,-2,326,432,24,'#AB7C44');
        fillBox(g,0,2,326,432,24,LIGHT);
        fillBox(g,0,52,301,210,15,'#24608C');
        fillBox(g,0,-30,300,44,13,'#42BFB3');
        for(let i=0;i<32;i++)sparkle(g,(i*67%280)-140,65+(i*31%81),i%4+1.6,GOLD);
        this.fx=new Festival(this.node);
        this.actors=uiNode(this.node,'TeamPhoto');
        this.heading=title(this.node,'Keepsake','',300,22,'#165846');this.heading.node.setPosition(0,186);
        this.heading.isBold=true;
        this.line=title(this.node,'ShotStats','',302,16,'#B25929');this.line.node.setPosition(0,-82);
        const hint=title(this.node,'PhotoHint','本局点顶部「捧腹」可回看',290,14,'#486559');
        hint.node.setPosition(0,-114);
        fillBox(g,0,-165,236,49,14,'#167766');
        title(this.node,'Back','回到泳池',220,19,LIGHT).node.setPosition(0,-164);
        this.node.active=false;
    }
    get visible(){return this.node.active;}
    earn(pool:PoolCore){
        if(this.earned||pool.laughs<5)return;
        this.earned=true;
        const ocean=this.theme.isOcean;
        this.heading.string=(ocean?'海洋队':'奶家军')+' · 五次捧腹纪念';
        this.line.string='第 '+pool.shots+' 手   ·   '+pool.score+' 分   ·   捧腹 ×'+pool.laughs;
        for(const [rank,x,y,r] of [[8,0,61,87],[6,90,18,53],[5,-92,14,49]] as const){
            const holder=uiNode(this.actors,'Guest'+rank);holder.setPosition(x,y);
            this.theme.mountPortrait(holder,rank,r,false,ocean,ocean&&rank===8);
        }
    }
    show(){if(this.earned){this.node.active=true;this.fx.start();}}
    update(dt:number){if(this.visible)this.fx.update(dt);}
    close(){this.node.active=false;this.fx.stop();}
    reset(){this.earned=false;this.close();this.actors.destroyAllChildren();}
}
