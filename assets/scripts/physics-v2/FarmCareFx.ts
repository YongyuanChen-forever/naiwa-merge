import {Graphics,Node} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import type {Farm} from './FarmCore';
import {cropIcon} from './FarmCrops';
import {FIELDS} from './FarmLens';
import {toolArt} from './FarmTools';

const clamp=(t:number)=>Math.max(0,Math.min(1,t));
const ease=(t:number)=>t*t*(3-2*t);
const pulse=(t:number)=>Math.sin(Math.PI*clamp(t));
const white='#FFFDE6';

function pose(g:Graphics,x:number,y:number,s:number,angle=0){
    const n=g.node;
    n.active=s>.015;
    if(!n.active)return;
    n.setPosition(x,y);n.setScale(s,s,1);n.angle=angle;
}

function leaves(g:Graphics){
    for(const d of [-1,1]){
        g.fillColor=paint('#236435');g.moveTo(0,-1);
        g.quadraticCurveTo(d,14,16*d,13);g.quadraticCurveTo(15*d,-1,0,-1);g.fill();
        g.fillColor=paint(d>0?'#A9E441':'#7ACA49');g.moveTo(d,1);
        g.quadraticCurveTo(4*d,12,14*d,11);g.quadraticCurveTo(11*d,1,d,1);g.fill();
        g.fillColor=paint('#F3FFAB');g.moveTo(d,1);g.lineTo(10*d,9);g.lineTo(4*d,2);g.fill();
    }
}

function particle(g:Graphics,kind:string){
    if(kind==='water'){
        oval(g,0,0,3.8,6,white);oval(g,0,0,2.8,5,'#29B5F6');dot(g,-1,1,1,white);
        dot(g,0,10,2.3,white);dot(g,0,10,1.4,'#47CBFF');
    }else if(kind==='bug'){
        oval(g,0,0,4,4,'#D2FBFF',205);dot(g,2,6,2.5,white);dot(g,-4,6,1.8,'#ABF4E0');
    }else if(kind==='harvest'){
        g.fillColor=paint('#FFF9C3');g.moveTo(0,9);g.lineTo(2,2);g.lineTo(7,0);g.lineTo(2,-2);
        g.lineTo(0,-9);g.lineTo(-2,-2);g.lineTo(-7,0);g.lineTo(-2,2);g.close();g.fill();
        dot(g,0,0,2.7,'#FFC327');
    }else{
        const seed=kind==='plant',h=seed?5:3.6;
        oval(g,0,0,3.7,h,'#71301D');oval(g,0,0,2.8,h-1,seed?'#FFDA72':'#C58349');
        dot(g,-.6,1,1.2,white);
        if(kind==='feed'){dot(g,1,7,2.5,'#784223');dot(g,1,7,1.6,'#FFD873');}
    }
}

// Local to a single field, so the tool, stream and landing point follow the same camera transform.
// Graphics are rebuilt only on an action change; each frame moves existing nodes.
class Care {
    readonly root:Node;
    private readonly tool:Graphics;
    private readonly impact:Graphics;
    private readonly parts:Graphics[];
    private age=0;
    private kind='';
    private key='';
    private withTool=false;
    private outbound=false;
    constructor(parent:Node,i:number){
        const n=this.root=uiNode(parent,'CropFeedback');
        n.setPosition(FIELDS[i][0],FIELDS[i][1]);
        const part=(name:string)=>uiNode(n,name).addComponent(Graphics);
        this.impact=part('Landing');
        this.parts=[part('Trail'),part('Trail'),part('Trail')];
        this.tool=part('FarmTool');
    }
    play(kind:string,crop:number,order:number,flip:boolean,outbound:boolean){
        this.outbound=outbound;
        this.age=-.032*order;this.kind=kind;
        this.root.active=true;
        this.root.setScale(flip&&kind!=='harvest'?-1:1,1,1);
        const key=kind+crop+(order?'batch':'single');
        if(this.key!==key){
            this.key=key;
            const g=this.impact;
            g.node.active=true;g.clear();
            if(kind==='water'){
                oval(g,0,0,21,7,'#4ACDFE',105);
                g.strokeColor=paint('#DDFFFF');g.lineWidth=1.8;
                g.ellipse(0,0,21,7);g.ellipse(0,0,12,4);g.stroke();
            }else if(kind==='bug'){
                oval(g,-5,3,4,3,white);oval(g,5,3,4,3,white);
                dot(g,0,4,3,'#362335');dot(g,0,-1,6,'#992C23');dot(g,0,-1,5,'#FF5240');
                for(const d of [-1,1])dot(g,2*d,0,1.2,'#362335');
            }else if(kind==='harvest'){
                cropIcon(g,0,0,crop,37);
            }else leaves(g);
            for(const p of this.parts){
                p.node.active=true;p.clear();particle(p,kind);
            }
            this.withTool=order===0&&kind!=='harvest';
            this.tool.node.active=this.withTool;
            if(this.withTool){
                this.tool.clear();toolArt(this.tool,kind,0,0,44);
            }
        }
        this.tick(0);
    }
    tick(dt:number){
        const u=(this.age+=dt)/.78;
        if(u>=1){this.root.active=false;return;}
        const k=this.kind,weed=k==='weed',water=k==='water',bug=k==='bug',harvest=k==='harvest';
        if(this.withTool){
            const bend=ease(clamp((u-.04)*5))-ease(clamp((u-.52)*5));
            const tilt=water?48:bug?55:k==='feed'?114:weed?-18:40;
            pose(this.tool,weed?25-6*bend:25,46-(weed?27:4)*bend,
                 Math.min(clamp(u*8),clamp((.74-u)*6)),tilt*bend);
        }
        for(let j=0;j<3;j++){
            const n=this.parts[j],d=j-1;
            const v=clamp((u-.19-.095*j)/.4),s=pulse(v);
            if(weed)pose(n,5+26*d*v,24*s-7*v,s,200*v);
            else if(harvest)pose(n,26*d,16+38*v+9*(1-d*d),s,38*v);
            else {
                const x=9+(d*17-17)*v;
                pose(n,x,33-(bug?23:41)*v+(bug?1:9)*s,Math.min(1,3*s),-38+28*v+25*d);
            }
        }
        const g=this.impact,t=clamp((u-.49)/.51);
        if(water)pose(g,-7,-7,(.3+.94*t)*clamp(10*t)*clamp(6*(1-t)));
        else if(harvest){
            // Hand the crop over to the warehouse flight. The visitor's crop stays local.
            if(this.outbound&&this.age>=.55)g.node.active=false;
            else pose(g,8*Math.sin(u*5),7+41*ease(clamp(u*1.5)),1.12*clamp(Math.min(u*5,4*(1-u))),18*Math.sin(u*6));
        }
        else if(bug||weed){
            const v=clamp((u-(bug ? .32 : .17))/.57);
            pose(g,5-33*v,7+29*v+13*pulse(v),pulse(v),v*(bug?234:76));
        }else pose(g,-5,6+24*t,1.2*pulse(t),-12+24*t);
    }
}

export class FarmCareFx {
    private readonly pool:Care[]=[];
    constructor(private readonly world:Node){}
    play(ids:number[],type:string,previous:Farm['plots'],inset:number){
        const k=type==='irrigate'?'water':type==='sow'?'plant':type==='steal'||type==='reap'?'harvest':type;
        if(!['plant','harvest','water','feed','bug','weed'].includes(k))return;
        for(let j=0;j<ids.length;j++){
            const i=ids[j];
            if(!FIELDS[i])continue;
            const crop=k==='harvest'?previous[i]?.crop:-1;
            if(crop===undefined)continue;
            const x=this.world.position.x+(FIELDS[i][0]+inset)*this.world.scale.x;
            const effect=this.pool[i]??=new Care(this.world,i);
            effect.root.setPosition(FIELDS[i][0]+inset,FIELDS[i][1]);
            effect.play(k,crop,j,x>75,type==='reap'||type==='harvest');
        }
    }
    clear(){
        for(const e of this.pool)if(e)e.root.active=false;
    }
    tick(dt:number){
        for(const e of this.pool)if(e?.root.active)e.tick(Math.min(.06,dt));
    }
}
