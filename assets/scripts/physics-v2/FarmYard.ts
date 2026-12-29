import type {FarmPicnic} from './FarmPicnic';
import {lightMotion} from './FarmMotion';
import {toolArt} from './FarmTools';
import {Graphics,Node} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {decorOpen,STYLE_COSTS,yardOf} from './FarmCore';
import {dot,oval} from './FarmArt';
import {paintSample} from './FarmDecor';
import {PICNIC_SITE,yardBase,yardView,YARD_X} from './FarmLens';
import type {FarmUI} from './FarmUI';

const milk='#FFFBEB',brown='#754320',green='#287554',honey='#FFD364';
const spots=['桌布','花架','路灯'];
const styles=[['红格','海浪','星夜'],['雏菊','蔷薇','向日葵'],['暖铜','萤火','星月']];
const spacing=112;

// Paint light on the ground below RiverPicnic. The lamp, table, guests and
// touch targets all stay in their existing order above it.
class YardLight {
    private readonly tint:Graphics;
    private readonly pool:Graphics;
    private readonly motes:Node[]=[];
    private readonly ripples:Node[]=[];
    private lamp=-1;
    private night=-1;
    private now=0;
    private elapsed=0;
    constructor(world:Node){
        this.tint=uiNode(world,'YardLight').addComponent(Graphics);
        const root=this.tint.node;
        root.active=false;
        this.pool=uiNode(root,'LampPool').addComponent(Graphics);
        this.pool.node.setPosition(PICNIC_SITE.x+YARD_X[2],yardBase);
        for(let i=0;i<5;i++){
            const g=uiNode(root,'Firefly').addComponent(Graphics);
            oval(g,0,0,6,6,'#E4FF78',45);
            oval(g,0,0,3.3,3.3,'#FFF468',120);
            dot(g,0,0,1.55,'#FFFFE7');
            this.motes.push(g.node);
        }
        // Two open stretches of water between the lily, near bank and bridge.
        for(const [x,y] of [[-111,-286],[-29,-297]]){
            const g=uiNode(root,'RiverGleam').addComponent(Graphics);
            g.node.setPosition(x,y);
            oval(g,0,0,12,1.6,'#FFF1AF',88);
            oval(g,0,0,7,.9,'#FFFFE8',216);
            oval(g,4,-3,3,.7,'#FFFFEB',187);
            this.ripples.push(g.node);
        }
    }
    set(active:boolean,lamp:number,now:number){
        this.tint.node.active=active;
        if(!active)return;
        this.now=now;
        if(this.lamp!==lamp){this.lamp=lamp;this.night=-1;}
        this.tick(0);
    }
    private paintLight(night:number){
        this.night=night;
        const g=this.tint;
        g.clear();
        // Amber at sunset and sunrise, soft blue at night. Keep portraits
        // and labels out of this tint, even when the camera has been dragged.
        g.fillColor=paint('#FFB24A',Math.round(9+18*Math.sin(night*Math.PI)));
        g.rect(-1200,-1400,2400,2800);g.fill();
        if(night){
            g.fillColor=paint('#1A2358',Math.round(night*74));
            g.rect(-1200,-1400,2400,2800);g.fill();
        }
        const pool=this.pool;
        pool.node.active=this.lamp>=0;
        if(!pool.node.active)return;
        pool.clear();
        const color=['#FFCA55','#B0FFAC','#FFE8A1'][this.lamp];
        // Light falls on the ground around the foot and behind the glass.
        for(let i=6;i>0;i--){
            const a=Math.round((8-i)*(2+night*4));
            oval(pool,-4,-2,13+i*6,5+i*2.6,color,a);
            oval(pool,0,43,13+i*6,13+i*6,color,a);
        }
    }
    tick(dt:number){
        if(!this.tint.node.active)return;
        const step=Math.min(.08,Math.max(0,dt));
        this.now+=step*1000;
        const t=this.elapsed+=step;
        // Use the same UTC+8 clock as the farm day. Quantise the tint so
        // the ground and lamp meshes stay cached for minutes at a time.
        const h=(this.now/3600000+8)%24;
        const night=Math.round(40*Math.min(1,Math.max(0,(Math.abs(h-12)-5)/2)))/40;
        if(night!==this.night)this.paintLight(night);
        if(lightMotion()){
            for(const n of this.motes)n.active=false;
            return;
        }
        if(this.pool.node.active){
            const pulse=1+.035*Math.sin(t*2.4);
            this.pool.node.setScale(pulse,pulse,1);
        }
        for(let i=0;i<this.motes.length;i++){
            const n=this.motes[i],a=t*.76+i*2.4;
            const fade=Math.max(0,Math.sin(t*1.35+i*4.1));
            const scale=fade*(i<2?.62+.55*night:night);
            n.active=scale>.08;
            if(!n.active)continue;
            const side=i%2?1:-1;
            n.setPosition(PICNIC_SITE.x+side*(79+16*(i%3))+12*Math.sin(a),
                yardBase+56+7*i+8*Math.cos(a*1.43));
            n.setScale(scale,scale,1);
        }
        for(let i=0;i<this.ripples.length;i++){
            const s=.56+.44*Math.sin(t*1.9+i*3.1);
            this.ripples[i].setScale(s,.55+.55*s,1);
        }
    }
}

interface Selection {
    spot:number;sample:number;confirm:string;album:FarmPicnic;
    choose(slot:number,style?:number):void;
    ask(key:string):void;
}

function lock(g:Graphics,x:number,y:number){
    dot(g,x,y+4,7,brown);dot(g,x,y+4,4,milk);
    g.fillColor=paint(brown);g.roundRect(x-10,y-10,20,16,4);g.fill();
    g.fillColor=paint(honey);g.roundRect(x-8,y-8,16,12,3);g.fill();
    dot(g,x,y-2,2.5,brown);
}

// The world furniture stays in place. Only these three thumbnail nodes belong
// to the tray. Neither browsing nor switching trays issues a farm action.
export class FarmYard {
    private readonly lighting:YardLight;
    private readonly root:Node;
    private readonly models:Graphics[]=[];
    private shown=-1;
    constructor(parent:Node,world:Node){
        this.lighting=new YardLight(world);
        this.root=uiNode(parent,'YardSamples');
        for(let i=0;i<3;i++)this.models.push(uiNode(this.root,'Sample'+i).addComponent(Graphics));
        this.hide();
    }
    hide(){this.root.active=false;}
    light(active:boolean,lamp:number,now:number){this.lighting.set(active,lamp,now);}
    tick(dt:number){this.lighting.tick(dt);}
    private show(k:number){
        this.root.active=true;
        if(k===this.shown)return;
        this.shown=k;
        this.models.forEach((g,i)=>{
            g.clear();paintSample(g,k,i);
            const scale=k===0?.347:.70;
            g.node.setPosition((i-1)*spacing,k===0?-215:-254);
            g.node.setScale(scale,scale,1);
        });
    }
    draw(ui:FarmUI,s:Selection){
        const {me,g,area,button,word,box}=ui;
        const {spot:k,sample:j,album}=s,f=yardOf(me),stage=me.picnic??0;
        const close=()=>s.choose(-1);
        const key='buy-'+k+'-'+j;
        const locked=k>=0&&!decorOpen(me,k);
        const cost=k>=0?STYLE_COSTS[k][j]:0;
        const name=k<0?'':styles[k][j]+spots[k];
        const owned=k>=0&&!!(f.owned[k]&(1<<j));
        if(k>=0&&!locked&&!owned&&s.confirm===key&&me.coins>=cost){
            const cancel=()=>s.ask('');
            g.fillColor=paint('#103B34',86);g.rect(-1200,-1200,2400,2400);g.fill();
            box(0,-143,358,235,'#92582B',23);box(0,-138,356,235,honey,22);
            box(0,-137,348,225,milk,21);
            word('换上'+name+'？',0,-61,326,24);
            toolArt(g,'coin',-60,-103,25);
            word('花费 '+cost+' 金币',19,-103,215,20,brown);
            word('余额  '+me.coins+'  →  '+(me.coins-cost),0,-147,319,18);
            button('取消',-98,-206,119,cancel,'#F4DEBE',55,18,'','cancel-style');
            button('确认购买',68,-206,174,()=>{cancel();ui.play({type:'buyStyle',slot:k,crop:j});},green,55,19,'','buy-style-'+k+'-'+j);
            area('modal-body',0,-143,360,235,()=>{});
            area('modal-out',0,0,1800,2200,cancel);
            return;
        }
        button('田地',-51,351,91,()=>ui.change('land'),milk,46,17,'back','yard-back');
        button('餐单',137,351,95,()=>ui.change('meals'),milk,46,17,'order','yard-meals');
        album.touches(ui);
        const y=yardView.y-46,z=yardView.zoom;
        area('yard-basket',stage||album.hasDish?53:0,y,52,50,()=>ui.change('picnic'));
        if(!stage)button('邀奶兔野餐',0,y+62,148,()=>ui.change('picnic'),green,51,18,'','yard-invite');
        if(stage||album.hasDish)area('yard-plate',0,y,50,50,album.hasDish?ui.cheer:()=>ui.change('picnic'));
        for(let i=0;i<3;i++){
            const x=i?YARD_X[i]*z:-54,t=i?yardView.y+9:y;
            if(!decorOpen(me,i)&&k!==i){
                dot(g,x,t-2,21,brown);dot(g,x,t,21,milk);lock(g,x,t);
                box(x,t-32,59,24,brown,10);word(spots[i],x,t-32,55,15,milk);
            }
            area('yard-object-'+i,x,t,i?67:55,i?96:53,()=>s.choose(i));
        }
        if(decorOpen(me,0)||k===0)area('yard-fringe',0,y-26,204,30,()=>s.choose(0));
        if(k>=0){
            this.show(k);
            box(0,-279,362,174,'#8D5228',21);box(0,-275,362,174,'#E6AE57',21);
            box(0,-273,354,169,milk,19);
            styles[k].forEach((_,i)=>{
                const x=(i-1)*spacing,on=j===i;
                box(x,-245,104,94,on?green:'#E4CB91',15);
                box(x,-245,on?96:101,on?86:91,on?'#ECF9D7':'#FFF1CE',11);
                if(locked)lock(g,x,-272);
                else if(f.styles[k]===i)toolArt(g,'check',x,-272,24);
                else if(!(f.owned[k]&(1<<i))){
                    toolArt(g,'coin',x-18,-272,19);word(String(STYLE_COSTS[k][i]),x+11,-272,43,17,brown);
                }
                area('sample'+k+i,x,-245,104,95,()=>s.choose(k,i));
            });
            const next=k+1-stage-f.made;
            if(locked){
                word('再做 '+next+' 道菜',-74,-325,180,18,brown);
                button('去餐单',93,-325,132,()=>ui.change('meals'),green,52,18,'','yard-today');
            }else if(f.styles[k]===j){
                word(name,-73,-325,180,19);
                button('收起',93,-325,132,close,'#F4DEBE',52,18,'','yard-close');
            }else if(owned){
                button('换上'+name,0,-325,233,()=>ui.play({type:'wearStyle',slot:k,crop:j}),green,52,18,'','wear-'+k+'-'+j);
            }else if(me.coins<cost)word('还差 '+(cost-me.coins)+' 金币',0,-325,280,18,brown);
            else button('购买并换上 '+name,0,-325,250,()=>s.ask(key),honey,52,18,'','preview-style-'+k+'-'+j);
            area('modal-body',0,-275,362,174,()=>{});
        }
        area('modal-out',0,0,1800,2200,()=>{if(k>=0)close();else album.stopCheers();});
    }
}
