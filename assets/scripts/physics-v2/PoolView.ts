import { Graphics, Label, Node, UIOpacity } from 'cc';
import { fillBox, paint, title, uiNode } from '../render/UIPrimitives';
import { poolArt } from './PoolArt';
import { X, Y, PATH, shot, near } from './PoolCore';
import { FLOW_COST, SKILLS } from './Evolution';
import { drawSkill } from './EvolutionPanel';
import { FestivalView } from './FestivalView';
import type { Ball, Event, Mode, PoolCore, Pt, Stroke } from './PoolCore';
import type { NaiwaTheme } from './view/NaiwaTheme';
import { NaiwaRolePerformance } from './view/NaiwaRolePerformance';

const MILK='#FFFBE9', GREEN='#195348', TEAL='#107565', GOLD='#FFE773', GREY='#536D64', RED='#DD6742';
const layer=(n:Node,key:string)=>uiNode(n,key).addComponent(Graphics);
function label(n:Node,key:string,value:string,x:number,y:number,w:number,size:number,color=GREEN){
    const l=title(n,key,value,w,size,color);l.node.setPosition(x,y);l.isBold=true;return l;
}
function disk(g:Graphics,x:number,y:number,r:number,color:string,a=255){
    g.fillColor=paint(color,a);g.circle(x,y,r);g.fill();
}
function hoop(g:Graphics,x:number,y:number,r:number,w:number,color:string,a=255){
    g.strokeColor=paint(color,a);g.lineWidth=w;g.circle(x,y,r);g.stroke();
}
function line(g:Graphics,x:number,y:number,u:number,v:number,w:number,color:string,a=255){
    g.lineWidth=w;g.strokeColor=paint(color,a);g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
function card(g:Graphics,x:number,y:number,w:number,h:number,r:number,color:string,shadow:string){
    fillBox(g,x,y-3,w,h,r,shadow);fillBox(g,x,y,w,h,r,color);
}
function heart(g:Graphics,x:number,y:number,alive:boolean) {
    const c=alive?'#F36B58':'#E3D6C2';
    g.fillColor=paint(c);
    g.moveTo(x,y-9);
    g.bezierCurveTo(x-22,y+6,x-5,y+14,x,y+6);
    g.bezierCurveTo(x+5,y+14,x+22,y+6,x,y-9);
    g.fill();
    if(alive)disk(g,x-4,y+5,1.7,MILK,216);
}
function arrow(g:Graphics,x:number,y:number,u:number,v:number,size:number,c:string){
    g.fillColor=paint(c);g.moveTo(x,y);
    g.lineTo(x-u*size-v*size*.6,y-v*size+u*size*.6);
    g.lineTo(x-u*size+v*size*.6,y-v*size-u*size*.6);g.close();g.fill();
}
type Ripple={x:number;y:number;age:number;large:boolean};
type Prize={l:Label;a:UIOpacity;x:number;y:number;age:number};
type Swimmer={node:Node;fade:UIOpacity;birth:number};

export type Control='sound'|'roster'|'retry'|'again'|'back'|'book'|'photo'|Mode;
export class PoolView {
    private readonly festival:FestivalView;
    private readonly skills:Graphics;
    private readonly book:Label;
    private readonly progress:Label;
    private readonly energy:Label;
    private readonly counter:Label;
    private evoStamp='';
    private pool:PoolCore|null=null;
    private readonly bg: Graphics;
    private readonly stats:Graphics;
    private readonly toggle:Graphics;
    private readonly hints:Graphics;
    private readonly wakes:Graphics;
    private readonly glints:Graphics;
    private readonly field:Node;
    private readonly swimmers=new Map<number,Swimmer>();
    private readonly bubbles:Ripple[]=[];
    private readonly pop:Prize[]=[];
    private readonly labels:Label[];
    private readonly score:Label;
    private readonly laughs:Label;
    private readonly combo:Label;
    private readonly status:Label;
    private readonly speaker:Graphics;
    private readonly modal:Node;
    private readonly modalTitle:Label;
    private readonly modalStats:Label;
    private readonly modalHint:Label;
    private readonly yes:Label;
    private readonly no:Label;
    private readonly performance:NaiwaRolePerformance;
    private readonly actor:Node;
    private elapsed=0;
    private popIndex=0;
    private mode:Mode=0;
    private hearts=-1;
    private message=0;
    private asking=false;
    private celebrate=false;
    private guide=true;
    private aiming=false;
    private clock=0;
    constructor(private readonly root:Node,private readonly theme:NaiwaTheme) {
        poolArt(root);
        this.bg=layer(root,'TopArt');
        const g=this.bg;
        fillBox(g,-49,345,93,6,3,'#FFD173');
        label(root,'Title','碰碰池',-49,357,95,25);
        card(g,36,356,61,39,14,MILK,'#E5C38F');
        label(root,'Team','换队',36,356,56,16);
        card(g,92,356,41,39,14,MILK,'#E5C38F');
        this.speaker=layer(root,'Audio');this.sound(false);
        card(g,149,356,63,39,14,MILK,'#E5C38F');
        label(root,'Restart','换阵',149,356,58,16);

        card(g,0,292,352,64,17,MILK,'#E3C085');
        for(const x of [-75,4,83])line(g,x,273,x,311,1.3,'#EED9B6');
        for(const [x,s] of [[-126,'得分'],[-36,'本手合成'],[43,'捧腹'],[129,'爱心']] as const)
            label(root,'Caption',s,x,306,82,13,GREY);
        this.score=label(root,'Score','0',-126,282,92,24);
        this.combo=label(root,'Chain','×0',-36,282,70,23,RED);
        this.laughs=label(root,'Laughs','×0',43,282,70,23);
        this.stats=layer(root,'Hearts');
        this.festival=new FestivalView(root);
        this.wakes=layer(root,'Water');
        this.field=uiNode(root,'Swimmers');
        this.festival.aboveSwimmers();
        this.glints=layer(root,'Sparkle');
        this.hints=layer(root,'Trace');
        for(let i=0;i<6;i++){
            const l=label(root,'Points','',0,0,166,21,'#FFFADC');
            l.enableOutline=true;l.outlineWidth=2;l.outlineColor=paint('#205B59');
            l.node.active=false;
            this.pop.push({l,a:l.node.addComponent(UIOpacity),x:0,y:0,age:1});
        }
        this.actor=uiNode(root,'BigLaugh');
        const halo=layer(this.actor,'Sunburst');
        halo.fillColor=paint('#0B6364',112);
        halo.roundRect(-X,-Y,2*X,2*Y,9);halo.fill();
        for(let n=0;n<18;n++){
            const a=n*Math.PI/9,u=Math.cos(a),v=Math.sin(a);
            line(halo,u*96,v*96,u*(n%2?105:118),v*(n%2?105:118),4,n%2?MILK:GOLD);
        }
        disk(halo,0,-3,90,GREEN,105);disk(halo,0,0,88,GOLD);disk(halo,0,0,83,MILK);
        const cheer=label(this.actor,'LaughTitle','捧腹大笑！',0,153,278,30,MILK);
        cheer.enableOutline=true;cheer.outlineColor=paint(GREEN);cheer.outlineWidth=3;
        this.performance=new NaiwaRolePerformance(this.actor,theme,68);
        this.actor.active=false;
        this.status=label(root,'AimTip','',0,-266,354,15);
        this.toggle=layer(root,'Selectors');
        this.labels=[label(root,'Strike','指尖弹射',-70,-308,112,19),
            label(root,'Currents','一笔水流',88,-301,86,17)];
        this.energy=label(root,'Charge','0/3',147,-301,44,14,TEAL);
        this.skills=layer(root,'Loadout');
        this.book=label(root,'Book','技能',-139,-361,68,14);
        this.progress=label(root,'Progress','',98,-361,126,14);
        this.counter=label(root,'PhotoIndicator','',43,292,72,12,RED);
        this.choose(0);

        this.modal=uiNode(root,'RestartOrEnd');
        const cover=this.modal.addComponent(Graphics);
        cover.fillColor=paint('#123237',114);cover.rect(-900,-950,1800,1900);cover.fill();
        card(cover,0,0,300,218,24,MILK,'#C08556');
        this.modalTitle=label(this.modal,'Outcome','',0,64,278,27);
        this.modalStats=label(this.modal,'ScoreLine','',0,23,280,18);
        this.modalHint=label(this.modal,'Info','',0,-9,275,14,GREY);
        card(cover,-69,-61,123,48,14,'#F8DFB5','#D7B37D');
        card(cover,69,-61,123,48,14,TEAL,'#104C48');
        this.yes=label(this.modal,'Yes','',69,-61,115,18,MILK);
        this.no=label(this.modal,'No','',-69,-61,115,18);
        this.modal.active=false;
    }
    get playing(){return this.performance.playing;}
    panelShown(on:boolean){this.status.node.active=!on;}
    kick(id:number){this.theme.react(this.swimmers.get(id)?.node,'drop');}
    get dialog(){return this.modal.active;}
    private tip(){
        this.message=0;
        const p=this.pool;
        this.status.string=this.mode?'画线带动伙伴，松手释放水流':
            p?.evo.readyTwin?'双弹就绪！下一弹会带上分身':
            p?.evo.stage?p.evo.description:
            p&&p.shots>0?'没合成扣一心，一手合成两次回一心':'按住伙伴向下拉，松手向上弹';
    }
    hint(t:string,time=1.65){
        this.status.string=t;this.message=time;
    }
    sound(muted:boolean){
        const g=this.speaker;
        g.clear();
        fillBox(g,84,356,6,9,1,GREEN);
        g.fillColor=paint(GREEN);g.moveTo(85,360);g.lineTo(92,365);g.lineTo(92,347);g.lineTo(85,352);g.fill();
        if(muted){
            line(g,96,360,104,352,2,GREEN);line(g,104,360,96,352,2,GREEN);
        }else{
            for(const s of [5,9]){
                g.strokeColor=paint(GREEN);g.lineWidth=2;g.moveTo(92+s*.72,356+s*.75);
                g.quadraticCurveTo(92+s*1.48,356,92+s*.72,356-s*.75);g.stroke();
            }
        }
    }
    choose(m:Mode){
        this.mode=m;this.drawButtons();this.tip();
    }
    private drawButtons(){
        const m=this.mode,energy=this.pool?.evo.charge??0,ready=energy===FLOW_COST;
        const g=this.toggle;g.clear();
        this.labels.forEach((l,i)=>{
            const x=i?90:-90, active=m===i,c=active?MILK:i&&ready?'#74420E':GREEN;
            card(g,x,-308,169,51,16,active?i?'#116CA3':TEAL:i&&ready?'#FFE07E':MILK,active?'#124E44':'#DBB578');
            l.color=paint(c);
            if(!i){
                disk(g,x-55,-314,7,c);disk(g,x-57,-312,2,active?TEAL:MILK);
                line(g,x-49,-309,x-39,-299,2.6,c);
                arrow(g,x-37,-297,.707,.707,8,c);
                line(g,x-47,-315,x-40,-308,1.6,c);line(g,x-58,-305,x-51,-298,1.6,c);
            }else{
                for(const y of [-306,-300,-294]){
                    g.strokeColor=paint(c);g.lineWidth=2.2;
                    g.moveTo(x-68,y-3);g.bezierCurveTo(x-61,y+5,x-56,y-9,x-46,y-2);g.stroke();
                }
                this.energy.string=ready?active?'取消':'可用':energy+'/'+FLOW_COST;
                this.energy.color=paint(c);
                for(let k=0;k<FLOW_COST;k++)fillBox(g,42+48*k,-321,44,6,3,k<energy?active?GOLD:'#108DAD':'#E3DBC7');
            }
        });
    }
    private refreshSkills(pool:PoolCore){
        const e=pool.evo;
        const stamp=[e.charge,e.stage,e.owned.length,e.guardLeft,e.twinIn,pool.shots,pool.laughs].join('/');
        if(this.evoStamp===stamp)return;
        this.evoStamp=stamp;
        this.drawButtons();
        const g=this.skills;g.clear();
        fillBox(g,0,-362,348,38,14,'#FFFBEC');
        this.book.string=e.label;
        for(let i=0;i<4;i++){
            const x=-91+i*32,id=e.owned[i];
            if(id){
                drawSkill(g,id,x,-362,14);
                if(id==='guard'&&!e.guardLeft)line(g,x-10,-372,x+10,-352,3,RED);
            }else{
                disk(g,x,-362,12,'#F2E5C9');hoop(g,x,-362,11,1.2,'#CBBD96');
            }
        }
        this.progress.string=e.complete?'技能已集齐':(Math.max(0,e.nextPick-pool.shots)+' 手后选技能');
        line(g,155,-357,160,-362,2,GREEN);line(g,160,-362,155,-367,2,GREEN);
        this.counter.string=pool.laughs>=5?'★':'';
        this.counter.node.setPosition(67,305);
    }
    action(p:Pt):Control|null {
        if(this.dialog){
            if(Math.abs(p.y+61)>29||Math.abs(p.x)>136||Math.abs(p.x)<3)return null;
            return p.x>0?'again':this.asking?'back':'roster';
        }
        if(Math.abs(p.y-356)<28){
            if(Math.abs(p.x-36)<32)return 'roster';
            if(Math.abs(p.x-92)<23)return 'sound';
            if(Math.abs(p.x-149)<33)return 'retry';
        }
        if(Math.abs(p.y-292)<30&&Math.abs(p.x-43)<38)return 'photo';
        if(Math.abs(p.y+362)<23&&Math.abs(p.x)<178)return 'book';
        if(Math.abs(p.y+308)<28&&Math.abs(p.x)<179&&Math.abs(p.x)>2)return p.x<0?0:1;
        return null;
    }
    result(pool:PoolCore,confirm:boolean){
        this.asking=confirm;this.modal.active=true;
        this.modalTitle.string=confirm?'换个新阵型？':'本池得分  '+pool.score;
        this.modalStats.string=pool.shots+' 手    ·    最多合成 '+pool.best+' 次    ·    捧腹 '+pool.laughs;
        this.modalHint.string=confirm?'换阵会清空本局分数、技能和充能':pool.evo.label+'  ·  收集了 '+pool.evo.owned.length+' 个技能';
        this.yes.string=confirm?'重新开始':'再来一池';
        this.no.string=confirm?'继续玩':'换队再玩';
    }
    close(){this.modal.active=false;}
    reset(){
        this.evoStamp='';this.festival.clear();this.mode=0;
        this.close();this.cancel();this.tip();
        this.guide=false;this.bubbles.length=0;this.glints.clear();this.wakes.clear();
        for(const p of this.pop)p.l.node.active=false;
        this.performance.stop();this.actor.active=false;this.celebrate=false;
    }
    cancel(){this.hints.clear();this.aiming=false;this.clock=0;}
    released(){this.cancel();this.guide=false;this.hint('出手！',.6);}
    preview(pool:PoolCore,b:Ball|null,start:Pt,tip:Pt,stroke:Stroke|null){
        const g=this.hints;
        this.aiming=true;g.clear();
        if(stroke){
            const marks=stroke.path;
            // Two continuous strokes keep the direction legible under the discs.
            for(const [width,col,alpha] of [[19,'#147298',125],[10,'#CEFFFC',225],[5,'#FFFFFF',252]] as const){
                g.lineWidth=width;g.lineCap=Graphics.LineCap.ROUND;g.lineJoin=Graphics.LineJoin.ROUND;
                g.strokeColor=paint(col,alpha);g.moveTo(start.x,start.y);
                for(let i=1;i<marks.length;i++)g.lineTo(marks[i].x,marks[i].y);
                if(marks.length>1)g.stroke();
            }
            const a={x:0,y:0},z={x:0,y:0};
            for(let d=25;d<stroke.last.d;d+=38){
                stroke.sample(d,a);stroke.sample(d+3,z);
                const dl=Math.max(.01,near(a,z));
                arrow(g,a.x,a.y,(z.x-a.x)/dl,(z.y-a.y)/dl,8,TEAL);
            }
            let count=0;
            for(const q of pool.balls)if(stroke.entry(q)>=0){
                hoop(g,q.x,q.y,q.r+3,3,GOLD);count++;
            }
            const end=stroke.last;
            disk(g,end.x,end.y,7,GOLD);hoop(g,end.x,end.y,8,2,GREEN);
            this.status.string=near(start,tip)<9&&end.d>=20?'已回到起点，松手取消':end.d<20?'沿着伙伴画线，松手让它们一起游':
                !count?'水流还没碰到伙伴':count+' 只入流  ·  '+(end.d>=PATH?'水流已画满，松手出发':'松手冲向终点');
        }else if(b){
            hoop(g,b.x,b.y,b.r+4,3,GOLD);
            const s=shot(start,tip);
            if(!s){this.status.string='向下拉蓄力，松手向上弹  ·  滑回取消';return;}
            const {points,target,echoes}=pool.predict(b,s);
            const twin=echoes[0];
            if(twin){
                for(let i=1;i<echoes.length;i++)disk(g,echoes[i].x,echoes[i].y,2.5,'#C4FFFB');
                hoop(g,twin.x,twin.y,Math.min(25,b.r),2.5,MILK);
                arrow(g,twin.x+6*s.dx,twin.y+6*s.dy,s.dx,s.dy,11,GOLD);
            }
            if(target)hoop(g,target.x,target.y,target.r+3.5,3,b.rank===target.rank?GOLD:MILK);
            for(let i=1;i<points.length;i++){
                const a=points[i-1],z=points[i],len=near(a,z);
                if(len<.1)continue;
                const u=(z.x-a.x)/len,v=(z.y-a.y)/len;
                for(let k=i===1?b.r+9:6;k<len-3;k+=11){
                    const x=a.x+u*k,y=a.y+v*k;
                    disk(g,x,y,3,'#136678',155);disk(g,x,y,2,MILK);
                }
                if(i<points.length-1)disk(g,z.x,z.y,5,GOLD);
                else if(len>6)arrow(g,z.x,z.y,u,v,10,GOLD);
            }
            const bank=points.length>2;
            this.status.string=(twin?'双发预览至首次碰撞':bank?pool.evo.triple?'反弹合成三倍分':'反弹合成双倍分':'向下拉得越远，向上弹得越快')+'  ·  力度 '+Math.round(s.power*100)+'%';
        }
    }
    notice(e:Event){
        this.festival.notice(e);
        if(e.kind==='skill'){
            this.hint(e.effect==='magnet'?'磁力吸引！':e.effect==='boost'?'加速冲刺！':'分身齐发！',.8);
            return;
        }
        if(e.kind==='stop'){
            if(e.saved)this.hint('幸运护盾挡下了这次失误！');
            else if(e.change<0)this.hint('没碰成，失去一颗心');
            else if(e.star)this.hint('明星合成 +300 分'+(e.change?'，恢复 '+e.change+' 颗心':''));
            else if(e.change>0)this.hint('一手合成 '+e.chain+' 次，回了一颗心！');
            else if(e.chain>=2)this.hint('一手合成 '+e.chain+' 次！');
            else this.hint('好球！试试借墙反弹加分');
            return;
        }
        if(this.bubbles.length===12)this.bubbles.shift();
        this.bubbles.push({x:e.x,y:e.y,age:0,large:e.kind==='merge'});
        if(e.kind==='impact'){
            this.theme.react(this.swimmers.get(e.a)?.node,'impact',.85);
            if(e.b)this.theme.react(this.swimmers.get(e.b)?.node,'impact',.85);
            return;
        }
        const p=this.pop[this.popIndex++%this.pop.length];
        p.x=Math.max(-91,Math.min(91,e.x));p.y=Math.min(157,e.y+20);p.age=0;
        const bonus=e.star?'明星 ':e.bank?(this.pool?.evo.triple?'反弹三倍 ':'反弹双倍 '):e.bonus?'连锁 ':e.blast?'冲击 ':'';
        p.l.node.active=true;p.l.string=bonus+'+'+e.points;
        if(e.result===null)this.celebrate=true;
        this.hint(e.result===null?'捧腹大笑！':e.chain>1?'一手合成 '+e.chain+' 次！':e.bank?'漂亮的反弹！':'合成成功！');
    }
    sync(pool:PoolCore){
        this.pool=pool;this.festival.sync(pool);
        if(!pool.moving)this.refreshSkills(pool);
        for(const [id,s] of this.swimmers){
            if(!pool.balls.some(b=>b.id===id)){
                s.node.active=false;s.node.destroy();this.swimmers.delete(id);
            }
        }
        for(const b of pool.balls){
            let s=this.swimmers.get(b.id);
            if(!s){
                const node=uiNode(this.field,'Swimmer'+b.id);
                const pad=layer(node,'Float');
                disk(pad,0,-2.6,b.r+1,'#056C80',99);
                disk(pad,0,0,b.r+.8,MILK,248);
                this.theme.mount(node,b.rank,b.r,pool.moving,true);
                s={node,fade:node.addComponent(UIOpacity),birth:0};
                this.swimmers.set(b.id,s);
            }
            s.node.setPosition(b.x,b.y);
        }
        if(this.hearts!==pool.hearts){
            this.stats.clear();this.hearts=pool.hearts;
            for(let i=0;i<3;i++)heart(this.stats,105+i*24,282,i<this.hearts);
        }
        this.score.string=String(pool.score);this.laughs.string='×'+pool.laughs;
        this.combo.string='×'+pool.chain;
        if(!pool.moving&&this.celebrate){
            this.celebrate=false;this.actor.active=true;
            this.performance.select(8);this.performance.play();
            this.hint('捧腹 ×'+pool.laughs+'   ·   点一下继续',this.performance.durationSeconds);
            return true;
        }
        return false;
    }
    skipLaugh(){
        this.performance.stop();this.actor.active=false;this.tip();
    }
    update(pool:PoolCore,dt:number){
        this.festival.update(dt);
        this.elapsed+=dt;
        if(!this.aiming&&this.message>0&&(this.message-=dt)<=0)this.tip();
        if(this.playing){
            this.performance.update(dt);
            if(!this.playing)this.actor.active=false;
        }
        for(const s of this.swimmers.values()){
            if(s.birth>=.18)continue;
            s.birth+=dt;s.fade.opacity=Math.min(255,Math.round(255*s.birth/.18));
        }
        const g=this.wakes;
        if(pool.moving||this.clock>0){
            g.clear();
            this.clock=pool.moving?1:0;
            if(pool.wake){
                const path=pool.wake.path;
                const alpha=Math.round(195*Math.max(0,1-pool.elapsed/.75));
                g.lineCap=Graphics.LineCap.ROUND;g.lineWidth=12;g.strokeColor=paint('#CCFFF6',alpha);
                g.moveTo(path[0].x,path[0].y);
                for(let i=1;i<path.length;i++)g.lineTo(path[i].x,path[i].y);
                g.stroke();
            }
            for(const b of pool.balls){
                const speed=Math.hypot(b.vx,b.vy);
                if(speed<80)continue;
                for(let i=1;i<=5;i++){
                    const x=b.x-b.vx*i*.012,y=b.y-b.vy*i*.012;
                    if(Math.abs(x)+b.r>X||Math.abs(y)+b.r>Y)break;
                    disk(g,x,y,b.r*(1-i*.14),'#DBFFFB',140-i*20);
                }
            }
        }
        if(this.bubbles.length){
            this.glints.clear();
            for(let i=this.bubbles.length-1;i>=0;i--){
                const f=this.bubbles[i];f.age+=dt;
                const t=f.age/(f.large?.40:.19);
                if(t>=1){this.bubbles.splice(i,1);continue;}
                const r=(f.large?58:28)*(1-(1-t)*(1-t));
                hoop(this.glints,f.x,f.y,6+r,2,MILK,Math.round(202*(1-t)));
                if(f.large)for(let k=0;k<9;k++){
                    const angle=k*Math.PI*2/9,x=f.x+r*Math.cos(angle),y=f.y+r*Math.sin(angle);
                    disk(this.glints,x,y,4*(1-t),k%2?MILK:GOLD);
                }
            }
        }
        for(const p of this.pop){
            if(!p.l.node.active)continue;
            p.age+=dt;
            p.l.node.setPosition(p.x,p.y+Math.min(44,p.age*73));
            p.a.opacity=Math.max(0,Math.min(255,Math.round((.84-p.age)*740)));
            if(p.age>.84)p.l.node.active=false;
        }
        if(this.guide&&!this.aiming&&!pool.moving&&!this.dialog){
            const g=this.hints,t=this.elapsed*3.6;
            g.clear();
            hoop(g,-114,110,22+Math.sin(t)*2,2.8,GOLD);
            if(!this.mode){
                for(let i=0;i<2;i++)arrow(g,-81+i*9+Math.sin(t)*3,110,1,0,8,i?MILK:GOLD);
            }else{
                g.lineWidth=3;g.strokeColor=paint(MILK,212);
                g.moveTo(-94,120);g.quadraticCurveTo(-51,157,7,120);g.stroke();
                arrow(g,10,119,.87,-.5,10,GOLD);
            }
        }
    }
}
