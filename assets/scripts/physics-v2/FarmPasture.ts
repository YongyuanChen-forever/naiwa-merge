import {Graphics,Node,Rect,Size,Sprite,SpriteFrame,Texture2D,UITransform,isValid} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {penOf,type Farm} from './FarmCore';
import {orchardTexture} from './FarmAssets';

// Feet in the two paddocks. Every pose uses the same ground line.
export const pens=[{x:-70,y:98,w:94},{x:67,y:-132,w:130}];
const poses=['idle','eat','happy'] as const;
type Asset='back-meadow'|'barn-friends';

function slice(texture:Texture2D,x:number,y:number,w:number,h:number){
    const frame=new SpriteFrame();
    frame.texture=texture;frame.packable=false;
    frame.rect=new Rect(x,y,w,h);frame.originalSize=new Size(w,h);
    return frame;
}
function picture(parent:Node,name:string){
    const sp=uiNode(parent,name).addComponent(Sprite);
    sp.sizeMode=Sprite.SizeMode.CUSTOM;
    return sp;
}
function place(sp:Sprite,frame:SpriteFrame,x:number,y:number,w:number,h:number){
    sp.spriteFrame=frame;
    sp.node.getComponent(UITransform)!.setContentSize(w,h);
    sp.node.setPosition(x,y);
    sp.node.active=true;
}

// The painterly background and transparent animal atlas live in the orchard
// subpackage. Hold one reference per texture, not one per frame or visit.
export class Pasture {
    private readonly root:Node;
    private readonly badges:Sprite[]=[];
    private used=0;
    private readonly sprites:Sprite[]=[];
    private readonly frames:SpriteFrame[]=[];
    private readonly atlas:SpriteFrame[]=[];
    private readonly textures=new Map<Asset,Texture2D>();
    private loading=false;
    private failed=false;
    private disposed=false;
    private warmup=0;
    private readonly poses=[-1,-1];
    private time=0;
    private bounce=[0,0];
    private readonly flights:Node[]=[];
    private readonly age=[1,1];

    constructor(parent:Node,private readonly overlay:Node,private readonly redraw:()=>void){
        this.root=uiNode(parent,'BackMeadow');
        this.root.setSiblingIndex(overlay.getSiblingIndex());
        this.root.active=false;
    }
    get ready(){return this.textures.size===2;}
    get error(){return this.failed;}
    clearBadges(){
        for(const sp of this.badges)sp.node.active=false;
        this.used=0;
    }
    shadeBadges(y:number,h:number){
        for(let i=0;i<this.used;i++){
            const sp=this.badges[i];
            const top=sp.node.getComponent(UITransform)!.height/2;
            if(Math.abs(sp.node.position.y-y)<h/2+top-5)sp.node.active=false;
            else sp.color=paint('#A6B397');
        }
    }
    portrait(x:number,y:number,i:number,height:number){
        if(!this.ready)return;
        const index=this.used++;
        const sp=this.badges[index]??(this.badges[index]=picture(this.overlay,'FarmPortrait'));
        sp.color=paint('#FFFFFF');
        place(sp,this.atlas[3*i],x,y,height*8/9,height);
    }
    load(){
        if(this.disposed||this.ready||this.loading)return;
        this.failed=false;this.loading=true;
        const need=(['back-meadow','barn-friends'] as const).filter(id=>!this.textures.has(id));
        let pending=need.length;
        for(const id of need)orchardTexture(id,tex=>{
            if(this.disposed||!isValid(this.root))return;
            if(tex){tex.addRef();this.textures.set(id,tex);}
            if(--pending)return;
            this.loading=false;this.failed=!this.ready;
            if(this.ready)this.install(this.textures.get('back-meadow')!,this.textures.get('barn-friends')!);
            this.redraw();
        });
    }
    private install(bg:Texture2D,sheet:Texture2D){
        // Center the doorway and both lawns within the safe region, extending
        // only the outer bands of sky + foreground beyond the controls.
        const w=516,k=w/bg.width,top=368;
        const layer=(name:string,y:number,height:number,row:number,rows:number)=>{
            const frame=slice(bg,0,row,bg.width,rows);
            this.frames.push(frame);
            place(picture(this.root,name),frame,0,y,w,height);
        };
        // Preserve native proportions between the mountains and both pens.
        // Use the full foreground painting under the tabs, never a repeated scanline.
        const edge=top-(bg.height-202)*k;
        const sky=slice(bg,350,1,160,14);
        this.frames.push(sky);
        place(picture(this.root,'Sky'),sky,0,top+115,w,231);
        layer('Meadow',(top+edge)/2,top-edge+1,1,bg.height-203);
        layer('Path',edge-135,271,bg.height-202,201);
        const sw=sheet.width/3,sh=sheet.height/2;
        for(let i=0;i<pens.length;i++){
            for(let j=0;j<poses.length;j++)this.atlas.push(slice(sheet,j*sw,i*sh,sw,sh));
            const actor=uiNode(this.root,i?'DairyCow':'Hen');
            const shade=actor.addComponent(Graphics);
            oval(shade,1,0,pens[i].w*.42,i?8:5,'#395120',86);
            oval(shade,0,1,pens[i].w*.30,i?6:4,'#433214',65);
            this.sprites.push(picture(actor,'Pose'));
        }
    }
    dispose(){
        this.disposed=true;
        for(const f of [...this.frames,...this.atlas])f.destroy();
        for(const tex of this.textures.values())tex.decRef();
        this.textures.clear();
    }
    stopFlights(){
        this.age.fill(1);
        for(const n of this.flights)if(n)n.active=false;
    }
    hide(){
        if(!this.root.active)return;
        this.root.active=false;
        this.bounce.fill(0);
        this.stopFlights();
    }
    show(f:Farm,now:number){
        this.root.active=true;
        this.sprites.forEach((sp,i)=>{
            const p=penOf(f,i),v=p.readyAt;
            sp.node.parent!.active=p.owned;
            const pose=v>now?1:v?2:0;
            if(p.owned&&this.poses[i]!==pose){
                const w=pens[i].w;
                place(sp,this.atlas[i*3+pose],0,0,w,w*9/8);
                this.poses[i]=pose;
            }
        });
        this.tick(0);
    }
    react(i:number){this.bounce[i]=.54;}
    collect(i:number){
        if(!this.flights[i]){
            const n=this.flights[i]=uiNode(this.overlay,'ToBasket');
            const g=n.addComponent(Graphics);
            dot(g,0,0,24,'#FFF1B9');dot(g,0,0,21,'#FFFDEA');productArt(g,0,0,i,40);
        }
        this.react(i);
        this.age[i]=0;
        this.flights[i].active=true;
        this.tick(0);
    }
    tick(dt:number){
        if(!this.ready){
            if(!this.failed&&!this.loading&&(this.warmup+=dt)>.38)this.load();
            return;
        }
        if(!this.root.active)return;
        dt=Math.min(dt,.05);
        this.time+=dt;
        this.flights.forEach((n,i)=>{
            if(!n.active)return;
            const t=this.age[i]=Math.min(1,this.age[i]+dt/.48);
            const {x,y}=pens[i],start=y+64;
            const arc=Math.sin(t*Math.PI);
            n.setPosition(x+((i?33:-139)-x)*t+(i?28:-26)*arc,start+(-239-start)*t+38*arc);
            const scale=1+.17*arc-.32*t;
            n.setScale(scale,scale,1);
            if(t===1)n.active=false;
        });
        this.sprites.forEach((sp,i)=>{
            const actor=sp.node.parent!;
            if(!actor.active)return;
            const {x,y,w}=pens[i],a=this.time*(i?1.6:2.6)+i;
            const eating=this.poses[i]===1,ready=this.poses[i]===2;
            const left=this.bounce[i]=Math.max(0,this.bounce[i]-dt);
            const jump=Math.abs(Math.sin(left*10.6))*left*25;
            actor.setPosition(x+(eating?0:4*Math.sin(a)),y);
            sp.node.angle=(eating?2.6:1.1)*Math.sin(eating?a*2:a);
            sp.node.setPosition(0,w*(i ? .44 : .47)+jump+(ready?3:1)*Math.abs(Math.sin(a)));
        });
    }
}
