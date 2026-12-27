import {Graphics,Node,Rect,Size,Sprite,SpriteFrame,Texture2D,UITransform,isValid} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {penOf,type Farm} from './FarmCore';
import {orchardTexture} from './FarmAssets';

// Authored grass corridors in the two paintings, in local ground coordinates.
// Keep feet out of the pond, fence and gates even when facing the other way.
export const pens=[
    {x:-83,y:105,w:90,left:-134,right:-57,low:99,high:126,speed:23},
    {x:68,y:-122,w:123,left:39,right:123,low:-124,high:-77,speed:15},
    {x:-93,y:99,w:87,left:-136,right:-58,low:72,high:114,speed:26},
    {x:76,y:-85,w:111,left:38,right:125,low:-91,high:-44,speed:19}
];
const poses=['idle','eat','happy'] as const;
const paintings=[['back-meadow','barn-friends'],['duck-hollow','hill-friends']] as const;
type Asset=typeof paintings[number][number];

// Use a separate, purely visual path for each actor. It never advances a
// production timer, writes a save, or draws from the gameplay random stream.
class Ramble {
    x:number;y:number;
    facing=1;
    stride=0;
    private rest:number;
    private trip=0;
    private distance=0;
    private dx=0;
    private dy=0;
    private visit:number;
    constructor(readonly slot:number){
        const p=pens[slot];
        this.x=p.x;this.y=p.y;this.rest=.42+(slot%2)*.84;this.visit=slot*17+1;
    }
    tick(dt:number){
        const p=pens[this.slot];
        if(this.rest>0){
            this.rest-=dt;
            if(this.rest>0)return false;
            const n=++this.visit;
            const towardLeft=this.x>(p.right+p.left)*.5;
            const u=.17+.16*Math.sin(n*2.347);
            const x=p.left+(p.right-p.left)*(towardLeft?u:1-u);
            const y=p.low+(p.high-p.low)*(.5+.48*Math.cos(n*1.94));
            this.distance=this.trip=Math.hypot(x-this.x,y-this.y);
            this.dx=(x-this.x)/this.trip;this.dy=(y-this.y)/this.trip;
            this.facing=towardLeft?1:-1;
        }
        const step=Math.min(this.trip,dt*p.speed*(.6+.53*Math.sin(Math.PI*this.trip/this.distance)));
        this.x+=this.dx*step;this.y+=this.dy*step;this.trip-=step;
        this.stride=Math.PI*(this.distance-this.trip)/(p.w*.105);
        if(this.trip>0)return true;
        this.rest=1.65+.87*Math.sin(this.visit*4.372);
        return false;
    }
}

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
    private readonly ramblers:Ramble[];
    private readonly states=[0,0];
    private bounce=[0,0];
    private readonly flights:Node[]=[];
    private readonly age=[1,1];

    constructor(parent:Node,private readonly overlay:Node,private readonly redraw:()=>void,readonly first:number){
        this.ramblers=[new Ramble(first),new Ramble(first+1)];
        this.root=uiNode(parent,first?'DuckHollow':'BackMeadow');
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
        place(sp,this.atlas[3*(i-this.first)],x,y,height*8/9,height);
    }
    load(){
        if(this.disposed||this.ready||this.loading)return;
        this.failed=false;this.loading=true;
        const pair:readonly Asset[]=paintings[this.first/2];
        const need=pair.filter(id=>!this.textures.has(id));
        let pending=need.length;
        for(const id of need)orchardTexture(id,tex=>{
            if(this.disposed||!isValid(this.root))return;
            if(tex){tex.addRef();this.textures.set(id,tex);}
            if(--pending)return;
            this.loading=false;this.failed=!this.ready;
            if(this.ready)this.install(this.textures.get(pair[0])!,this.textures.get(pair[1])!);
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
        for(let i=0;i<this.ramblers.length;i++){
            for(let j=0;j<poses.length;j++)this.atlas.push(slice(sheet,j*sw,i*sh,sw,sh));
            const slot=this.first+i;
            const actor=uiNode(this.root,['Hen','DairyCow','Duck','Sheep'][slot]);
            const shade=actor.addComponent(Graphics);
            oval(shade,1,0,pens[slot].w*.42,i?8:5,'#395120',86);
            oval(shade,0,1,pens[slot].w*.30,i?6:4,'#433214',65);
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
            const p=penOf(f,this.first+i),v=p.readyAt;
            sp.node.parent!.active=p.owned;
            this.states[i]=v>now?1:v?2:0;
        });
        this.tick(0);
    }
    react(slot:number){this.bounce[slot-this.first]=.54;}
    collect(slot:number){
        const i=slot-this.first;
        if(!this.flights[i]){
            const n=this.flights[i]=uiNode(this.overlay,'ToBasket');
            const g=n.addComponent(Graphics);
            dot(g,0,0,24,'#FFF1B9');dot(g,0,0,21,'#FFFDEA');productArt(g,0,0,slot,40);
        }
        this.react(slot);
        this.age[i]=0;
        this.flights[i].active=true;
        this.tick(0);
    }
    // Keeps the hit box attached to the actual actor between UI redraws.
    hitCenter(slot:number){
        const i=slot-this.first;
        return this.sprites[i]?.node.parent?.active?this.ramblers[i]:pens[slot];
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
            const {x,y}=this.ramblers[i],start=y+64;
            const arc=Math.sin(t*Math.PI);
            n.setPosition(x+((i?33:-139)-x)*t+(i?28:-26)*arc,start+(-239-start)*t+38*arc);
            const scale=1+.17*arc-.32*t;
            n.setScale(scale,scale,1);
            if(t===1)n.active=false;
        });
        this.sprites.forEach((sp,i)=>{
            const actor=sp.node.parent!;
            if(!actor.active)return;
            const slot=i+this.first,p=pens[slot],walker=this.ramblers[i];
            const left=this.bounce[i]=Math.max(0,this.bounce[i]-dt);
            const walking=left<=0&&walker.tick(dt);
            const pose=left>0?2:walking?0:this.states[i];
            if(this.poses[i]!==pose){
                place(sp,this.atlas[i*3+pose],0,0,p.w,p.w*9/8);
                this.poses[i]=pose;
            }
            const a=this.time*(i?1.6:2.6)+slot;
            const scale=1+(p.y-walker.y)*.00155;
            const lift=walking?Math.abs(Math.sin(walker.stride))*(i?1.7:2.7):Math.abs(Math.sin(a));
            const jump=Math.abs(Math.sin(left*10.6))*left*25;
            actor.setPosition(walker.x,walker.y);
            actor.setScale(scale,scale,1);
            sp.node.setScale(walker.facing,1,1);
            sp.node.angle=walker.facing*(walking?2.3*Math.sin(walker.stride):pose===1?2.6*Math.sin(a*2):Math.sin(a));
            sp.node.setPosition(0,p.w*(i ? .44 : .47)+jump+lift);
        });
    }
}
