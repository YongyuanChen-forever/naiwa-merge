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
    spot:number;sample:number;confirm:string;
    choose(slot:number,style?:number):void;
    ask(key:string):void;
    visit():void;
}

// Samples reuse the exact world artwork. All uncommitted changes stay in the
// caller's view state. Only the final explicit action can touch the farm book.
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
            const scale=k===0?.295:.53;
            g.node.setPosition((i-1)*spacing,k===0?-66:-100);
            g.node.setScale(scale,scale,1);
        });
    }
    draw(ui:FarmUI,s:Selection){
        const {me,g,area,button,word,box}=ui;
        const {spot:k,sample:j}=s,f=yardOf(me),total=(me.picnic??0)+f.made;
        const unlocked=decorOpen(me,k),owned=!!(f.owned[k]&(1<<j)),equipped=unlocked&&j===f.styles[k];
        const cost=STYLE_COSTS[k][j],key='buy-'+k+'-'+j,name=styles[k][j]+spots[k];
        const paying=unlocked&&!owned&&me.coins>=cost&&s.confirm===key;

        button('回田地',-135,276,99,()=>ui.change('land'),milk,45,17,'','yard-back');
        button('今日餐单',135,276,99,()=>ui.change('meals'),milk,45,16,'','yard-meals');
        box(0,273,150,49,'#784123',15);box(0,277,150,48,'#27674C',15);
        for(const side of [-1,1])dot(g,side*64,277,2.3,'#FFDA7D');
        word('河畔小院',0,277,125,23,milk);
        // The left flower rack, centre cloth and right lamp can be selected
        // in the scene itself. Use the same camera as FarmLens.showYard.
        for(let i=0;i<3;i++){
            const x=YARD_X[i]*yardView.zoom,y=yardView.y;
            if(i!==k&&!decorOpen(me,i))continue;
            area('yard-object-'+i,x,i?y+3:y-39,i?78:204,i?111:92,()=>s.choose(i));
            if(i!==k)continue;
            const t=i?y+60:y-81,sign=i?1:-1;
            for(const size of [12,8]){
                g.fillColor=paint(size===12?brown:honey);
                const a=t+sign*(size===12?0:3);
                g.moveTo(x,a);g.lineTo(x-size,a+sign*size*1.14);g.lineTo(x+size,a+sign*size*1.14);
                g.close();g.fill();
            }
        }
        box(0,-145,368,288,'#94592E',24);box(0,-142,368,288,'#E9B768',24);
        box(0,-139,364,284,milk,23);
        if(paying){
            word('换上'+name+'？',0,-48,308,25);
            word('花费 '+cost+' 金币，购买后永久拥有',0,-92,320,18,brown);
            word('余额  '+me.coins+'  →  '+(me.coins-cost),0,-128,300,17);
            // Deliberately above the first Buy button, outside a double tap.
            button('取消',-111,-182,102,()=>s.ask(''),milk,52,17,'','cancel-style');
            button('确认花 '+cost+' 金币',56,-182,204,()=>{
                s.ask('');ui.play({type:'buyStyle',slot:k,crop:j});
            },green,52,18,'','buy-style-'+k+'-'+j);
            return;
        }
        this.show(k);
        spots.forEach((title,i)=>{
            button(title,(i-1)*spacing,-29,104,()=>s.choose(i),i===k?green:'#F7E8C8',44,17,'','spot-'+i);
        });
        styles[k].forEach((title,i)=>{
            const x=(i-1)*spacing,on=j===i;
            box(x,-110,104,97,on?green:'#E3CC99',14);
            box(x,-109,on?98:101,on?90:93,on?'#E6F5D5':'#FFF3D7',11);
            word(title,x,-114,96,16);
            word(!unlocked?'可试摆':f.styles[k]===i?'使用中':f.owned[k]&(1<<i)?'已拥有':STYLE_COSTS[k][i]+' 金币',x,-137,94,14,brown,false);
            area('sample'+k+i,x,-109,104,96,()=>s.choose(k,i));
        });
        word(!unlocked?'试摆中 · 再做 '+(k+1-total)+' 道菜解锁'+spots[k]:
            equipped?name+'使用中 · 已解锁 '+Math.min(3,total)+'/3 处':
            owned?'试摆中 · 已拥有'+name:'试摆中 · '+name,0,-184,335,16,brown);
        if(!unlocked)button('去做菜',0,-237,238,()=>ui.change('meals'),green,51,18,'','yard-today');
        else if(equipped)button('去河边看看',0,-237,238,s.visit,green,51,18,'','yard-view');
        else if(owned)button('免费换上'+name,0,-237,246,()=>{
            ui.play({type:'wearStyle',slot:k,crop:j});
        },green,51,18,'','wear-'+k+'-'+j);
        else if(me.coins<cost)word('还差 '+(cost-me.coins)+' 金币，可交单或卖菜',0,-237,328,17);
        else button(cost+' 金币购买并换上',0,-237,248,()=>s.ask(key),honey,51,18,'','preview-style-'+k+'-'+j);
    }
}
