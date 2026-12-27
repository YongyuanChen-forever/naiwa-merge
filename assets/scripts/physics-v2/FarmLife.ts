import {Graphics,Node,UIOpacity} from 'cc';
import {fillBox,paint,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {dot,oval} from './FarmArt';
import {type FarmLens, PICNIC_SITE} from './FarmLens';
import {toolArt} from './FarmTools';

type Friend='pup'|'frog';
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function arch(n:number){const u=clamp(n);return 4*u*(1-u);}

// Foot anchors stay on grass outside both diamond layouts. A complete step
// accelerates and settles before the next one, with a rest at each turn.
class Walker {
    readonly root:Node;
    private readonly feet:Node;
    private readonly body:Node;
    private readonly greeting:Node;
    private readonly guard:Node;
    private readonly opacity:UIOpacity;
    private reaction=0;
    constructor(parent:Node,theme:NaiwaTheme,readonly dog:boolean){
        const root=this.root=uiNode(parent,dog?'GardenDog':'BridgeFrog');
        this.opacity=root.addComponent(UIOpacity);
        this.feet=uiNode(root,'FootShadow');
        const g=this.feet.addComponent(Graphics);
        oval(g,2,0,dog?24:14,4.6,'#3E5016',85);oval(g,0,0,dog?17:11,2.6,'#364718',77);
        this.body=uiNode(root,'Stride');
        theme.mountPortrait(this.body,dog?5:8,dog?31:29,false,false);
        this.guard=uiNode(root,'OnDuty');
        if(dog){
            const badge=this.guard.addComponent(Graphics);
            for(const [r,c] of [[10,'#805422'],[8.6,'#FFE479'],[6.6,'#237557']] as const){
                badge.fillColor=paint(c);badge.moveTo(-r,r*.65);badge.lineTo(0,r);badge.lineTo(r,r*.65);
                badge.quadraticCurveTo(r,-r*.55,0,-r);badge.quadraticCurveTo(-r,-r*.55,-r,r*.65);badge.fill();
            }
            badge.strokeColor=paint('#FFFBBD');badge.lineWidth=2;
            badge.moveTo(-3,0);badge.lineTo(-1,-2.7);badge.lineTo(4,3.5);badge.stroke();
        }
        this.greeting=uiNode(root,'Hello');
        const heart=this.greeting.addComponent(Graphics);
        for(const [r,c] of [[1.13,'#FFF9D9'],[1,'#F45156']] as const){
            heart.fillColor=paint(c);heart.moveTo(0,-7*r);
            heart.bezierCurveTo(-17*r,4*r,-5*r,12*r,0,5*r);
            heart.bezierCurveTo(5*r,12*r,17*r,4*r,0,-7*r);heart.fill();
        }
        oval(heart,-4,4,1.8,1.2,'#FFE9CC');this.greeting.active=false;
    }
    wave(){this.reaction=1;}
    clear(){this.reaction=0;this.greeting.active=false;}
    hit(x:number,y:number){
        const p=this.root.position;
        return this.root.activeInHierarchy&&this.opacity.opacity>=180&&Math.abs(p.x-x)<(this.dog?29:23)&&
            y>=p.y-4&&y<=p.y+(this.dog?45:53);
    }
    tick(t:number,dt:number,guard:boolean,fade:number){
        this.root.active=fade>0;
        if(!this.root.active)return;
        this.opacity.opacity=Math.round(fade*255);
        const dog=this.dog;
        const duration=dog?6.4:8.3,travel=dog?3.9:4.2;
        const lap=(t+(dog?.7:3.4))/duration;
        const back=Math.floor(lap)%2===1;
        const beat=(lap%1)*duration;
        const u=clamp(beat/travel),steps=dog?12:8;
        const phase=u*steps%1;
        const p=u-Math.sin(phase*2*Math.PI)/(2*Math.PI*steps);
        const k=back?1-p:p;
        const stride=Math.sin(phase*Math.PI)**2;
        const look=arch((beat-travel-.32)/1.42);
        const side=back?-1:1;
        const x=dog?-78-70*k:142-69*k;
        const y=dog?-194+19*k+3*Math.sin(k*Math.PI):-198-8*k;
        this.root.setPosition(x,y);
        this.reaction=Math.max(0,this.reaction-dt);
        const progress=1-this.reaction;
        const jump=9*arch(progress/.35)+4*arch((progress-.37)/.26);
        const lift=stride*(dog?2.6:1.8)+jump;
        const lean=side*(look*(dog?11:8)+stride*(Math.floor(u*steps)%2?4:-4)+jump*.45);
        const h=dog?22:25;
        this.body.setScale(side,1,1);this.body.angle=lean;
        this.body.setPosition(-h*Math.sin(lean*Math.PI/180),h+lift);
        this.feet.setScale(1-lift*.019,1-lift*.03,1);
        this.guard.active=dog&&guard;
        if(this.guard.active)this.guard.setPosition(17*side,36+lift);
        this.greeting.active=this.reaction>0;
        if(this.greeting.active){
            const s=Math.min(1,progress*6,this.reaction*4);
            this.greeting.setPosition(-8*side,51+progress*21);
            this.greeting.setScale(s,s,1);
        }
    }
}

// A small pot by the cottage, not a field. No crop, wallet or timer access.
class Watering {
    readonly root:Node;
    private readonly can:Node;
    private readonly plant:Node;
    private readonly drops:Node[]=[];
    private t=0;
    constructor(parent:Node){
        const root=this.root=uiNode(parent,'CottageFlowers');
        const pot=uiNode(root,'Pot').addComponent(Graphics);
        oval(pot,38,102,12,3.3,'#77431F',95);
        fillBox(pot,37,107,15,12,4,'#763A1E');fillBox(pot,37,107,13,10,3,'#D86C31');
        fillBox(pot,37,112,20,5,2,'#83391D');fillBox(pot,37,113,18,3,1,'#FFB451');
        this.plant=uiNode(root,'Blossom');this.plant.setPosition(37,114);
        const plant=this.plant.addComponent(Graphics);
        for(const d of [-1,1]){
            oval(plant,4*d,2,5,3,'#247849');oval(plant,4*d,3,4,2,'#8BC543');
        }
        for(let i=0;i<6;i++)dot(plant,3*Math.cos(i*Math.PI/3),7+3*Math.sin(i*Math.PI/3),2.6,'#FFFEEC');
        dot(plant,0,7,2.6,'#FF9F12');
        this.can=uiNode(root,'TealCan');this.can.setScale(-1,1,1);
        toolArt(this.can.addComponent(Graphics),'water',0,0,25);
        for(let i=0;i<4;i++){
            const n=uiNode(root,'RainDrop'),drop=n.addComponent(Graphics);
            oval(drop,0,0,1.8,2.6,'#2C87B8');oval(drop,-.3,.4,1.1,1.8,'#AFFBFF');
            this.drops.push(n);
        }
    }
    hit(x:number,y:number){
        if(!this.root.activeInHierarchy)return false;
        // The can moves across the right edge of the rabbit's silhouette.
        // Keep the centre of her face and body available for the order card.
        const p=this.can.position;
        return (x>=26&&x<47&&y>=99&&y<144)||
            (x>5&&Math.abs(x-p.x)<=15&&Math.abs(y-p.y)<=14);
    }
    start(){this.t=0;}
    tick(dt:number){
        const t=this.t=(this.t+dt)%9.8;
        const pouring=clamp((t-.25)/.55)*clamp((3.15-t)/.55);
        this.can.setPosition(15+6*pouring,116+21*pouring);
        this.can.angle=9-36*pouring;
        this.plant.angle=5*Math.sin(4*t)+pouring*7*Math.sin(14*t);
        for(let i=0;i<this.drops.length;i++){
            const drop=this.drops[i],u=(t*2.3+i*.25)%1;
            drop.active=t>.78&&t<2.75;
            if(drop.active)drop.setPosition(31+5*u+1.6*Math.sin(i*4),134-13*u*u);
        }
    }
}

export class FarmLife {
    private readonly dog:Walker;
    private readonly frog:Walker;
    private readonly flowers:Watering;
    private clock=0;
    private onDuty=false;
    private visible=false;
    constructor(world:Node,guide:Node,theme:NaiwaTheme){
        this.flowers=new Watering(guide);
        this.dog=new Walker(world,theme,true);this.frog=new Walker(world,theme,false);
    }
    set(active:boolean,guard:boolean){
        this.visible=active;this.onDuty=guard;
        this.flowers.root.active=active;
        if(!active){this.dog.root.active=false;this.frog.root.active=false;}
    }
    clear(){
        this.dog.clear();this.frog.clear();this.flowers.start();
    }
    fieldAction(type:string){
        if(!this.visible)return;
        if(type==='water'||type==='irrigate')this.flowers.start();
        if(type==='reap'||type==='harvest')this.frog.wave();
    }
    greet(id:Friend|'pot'){
        if(id==='pot')this.flowers.start();
        else (id==='pup'?this.dog:this.frog).wave();
    }
    at(x:number,y:number):Friend|'pot'|null{
        if(this.flowers.hit(x,y))return 'pot';
        return this.dog.hit(x,y)?'pup':this.frog.hit(x,y)?'frog':null;
    }
    tick(dt:number,l:FarmLens){
        if(!this.visible)return;
        const delta=l.held?0:Math.min(.06,dt);
        this.clock+=delta;
        this.flowers.tick(delta);
        // Walkers leave the field before their seated versions enter view.
        const fade=clamp((-300-l.y-(PICNIC_SITE.y+85*PICNIC_SITE.scale)*l.zoom)/30);
        this.dog.tick(this.clock,delta,this.onDuty,(l.picnicStage??0)>=2?fade:1);
        this.frog.tick(this.clock,delta,false,(l.picnicStage??0)>=3?fade:1);
    }
}
