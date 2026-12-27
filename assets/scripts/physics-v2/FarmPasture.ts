import {Graphics,Node,Rect,Size,Sprite,SpriteFrame,Texture2D,UITransform,isValid} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {LIVESTOCK,penOf,type Farm} from './FarmCore';
import {orchardTexture} from './FarmAssets';

// A single continuous building. World coordinates denote foot positions.
// Slot IDs survive upgrades. Zones in legacy catalogs no longer pick a map.
const bays=[
    [-96,103,69,23],[96,103,86,15],[-112,19,66,17],[100,9,80,19],
    [-90,-110,73,21],[103,-110,79,18],[-101,-241,76,0],[101,-241,83,16]
];
export const pens=LIVESTOCK.map(({slot})=>{
    const [x,y,w,speed]=bays[slot]??[0,-245,75,18];
    const span=speed?(slot<4?16:13):0;
    return {x,y,w,placed:!!bays[slot],left:x-span,right:x+span,low:y-4,high:y+4,speed};
});
export class BarnCamera{
    zoom=1;x=0;y=0;
    project(x:number,y:number){return {x:x*this.zoom+this.x,y:y*this.zoom+this.y};}
    pan(x:number,y:number){
        const a=218*this.zoom-195,b=290*this.zoom-238;
        this.x=Math.min(a,Math.max(-a,x));this.y=Math.min(b,Math.max(-b,y));
    }
    focus(i:number){
        const p=pens[i];if(!p)return;
        this.zoom=1.74;
        this.pan(-p.x*this.zoom,-(p.y+32)*this.zoom-12);
    }
    home(){this.x=this.y=0;this.zoom=1;}
}
const poses=['idle','eat','happy'] as const;
type Asset=Parameters<typeof orchardTexture>[0];
const atlasSpecs=[
    {sheet:'barn-friends',row:0,name:'Hen',swims:false},
    {sheet:'barn-friends',row:1,name:'DairyCow',swims:false},
    {sheet:'hill-friends',row:0,name:'Duck',swims:true},
    {sheet:'hill-friends',row:1,name:'Sheep',swims:false},
    {sheet:'bloom-friends',row:0,name:'AngoraRabbit',swims:false},
    {sheet:'bloom-friends',row:1,name:'Goat',swims:false},
    {sheet:'meadow-friends',row:0,name:'BeeHouse',swims:false},
    {sheet:'meadow-friends',row:1,name:'Alpaca',swims:false},
] as const;
const art=LIVESTOCK.map(a=>atlasSpecs[a.art]);
const paintings=Array.from(new Set<Asset>(['big-barn','barn-wings',...art.map(a=>a.sheet)]));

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
        if(!p.speed)return false;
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
    private readonly swimming:SpriteFrame[]=[];
    private readonly extensions:Node[]=[];
    private readonly previewFrames:SpriteFrame[]=[];
    private built=0;
    private growth=0;
    readonly camera=new BarnCamera();
    private readonly textures=new Map<Asset,Texture2D>();
    private loading=false;
    private failed=false;
    private disposed=false;

    private readonly poses=pens.map(()=>-1);
    private time=0;
    private readonly ramblers=pens.map((_,i)=>new Ramble(i));
    private readonly states=pens.map(()=>0);
    private readonly bounce=pens.map(()=>0);
    private readonly flights:Node[]=[];
    private readonly age=pens.map(()=>1);

    constructor(parent:Node,private readonly overlay:Node,private readonly redraw:()=>void){
        this.root=uiNode(parent,'ValleyRanch');
        this.root.setSiblingIndex(overlay.getSiblingIndex());
        this.root.active=false;
    }
    get ready(){return this.textures.size===paintings.length;}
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
        place(sp,this.atlas[poses.length*i],x,y,height*8/9,height);
    }
    load(){
        if(this.disposed||this.ready||this.loading)return;
        this.failed=false;this.loading=true;
        const need=paintings.filter(id=>!this.textures.has(id));
        let pending=need.length;
        for(const id of need)orchardTexture(id,tex=>{
            if(this.disposed||!isValid(this.root))return;
            if(tex){tex.addRef();this.textures.set(id,tex);}
            if(--pending)return;
            this.loading=false;this.failed=!this.ready;
            if(this.ready){
                this.landscape(this.root,this.textures.get('big-barn')!,this.textures.get('barn-wings')!);
                this.install();
            }
            this.redraw();
        });
    }
    private landscape(view:Node,bg:Texture2D,wings:Texture2D){
        const width=438,h=width*bg.height/bg.width,top=258;
        const tile=(name:string,x:number,y:number,w:number,h:number,row:number,rows:number)=>{
            const frame=slice(bg,0,row,bg.width,rows);
            this.frames.push(frame);
            place(picture(view,name),frame,x,y,w,h);
        };
        // Do not stretch the flower border across tall screens. Continue
        // the skyline behind the header and the lawn below the navigation.
        const sky=uiNode(view,'Morning').addComponent(Graphics);
        sky.fillColor=paint('#89D8F6');sky.rect(-1120,top-158,2240,680);sky.fill();
        for(const x of [-730,710,-467,459]){
            oval(sky,x,92,287,216,'#72B095');
            oval(sky,x+48,top+56,88,13,'#F0FFFF',182);
            oval(sky,x+69,top+72,31,26,'#F0FFFF',182);
        }
        // Non-interactive field edges for tablets. Reuse a flowered corner
        // of the existing ground texture. Keep the playable lane unscaled.
        for(const side of [-1,1]){
            const w=Math.round(bg.width*.39),h=Math.round(bg.height*.46);
            const frame=slice(bg,side<0?0:bg.width-w,bg.height-h,w,h);
            this.frames.push(frame);
            const edge=picture(view,'Hedgerow');
            place(edge,frame,side*574,-302,716,921);
            edge.node.setScale(-1,1,1);
            edge.color=paint('#AECBA2');
        }
        for(const x of [-173,98]){
            oval(sky,x,top+111,80,13,'#F4FFFF',200);
            oval(sky,x+19,top+122,35,24,'#F4FFFF',200);
        }
        for(const x of [-172,174,0])oval(sky,x,top-89,192,141,x?'#83BE9C':'#95D2AB');
        tile('Meadow',0,top-h-150,width,302,Math.round(bg.height*.54),Math.round(bg.height*.46));
        tile('CentralAisle',0,top-h/2,width,h,0,bg.height);
        const sw=wings.width/2,sh=wings.height/2;
        for(let j=0;j<4;j++){
            const p=pens[j+4];if(!p)break;
            const width=188,height=width*sh/sw;
            const frame=slice(wings,(j%2)*sw,Math.floor(j/2)*sh,sw,sh);
            this.frames.push(frame);this.previewFrames.push(frame);
            const n=uiNode(view,'BarnExtension-'+j),x=j%2?103:-103;
            n.setPosition(x,p.y+5);
            oval(n.addComponent(Graphics),2,4,88,13,'#62401F',100);
            place(picture(n,'Timber'),frame,0,height/2,width,height);
            this.extensions.push(n);
        }
    }
    preview(stage:number,x:number,y:number,width:number){
        for(let k=0;k<2;k++){
            const frame=this.previewFrames[(stage-2)*2+k];
            if(!frame)return;
            const idx=this.used++,sp=this.badges[idx]??(this.badges[idx]=picture(this.overlay,'Model'));
            sp.color=paint('#FFFFFF');
            place(sp,frame,x+(k?1:-1)*width*.25,y,width*.5,width*.5*frame.rect.height/frame.rect.width);
        }
    }
    private install(){
        for(let i=0;i<pens.length;i++){
            const {sheet:id,row,name,swims}=art[i],sheet=this.textures.get(id)!;
            const sw=sheet.width/poses.length,sh=sheet.height/2;
            for(let j=0;j<poses.length;j++)this.atlas.push(slice(sheet,j*sw,row*sh,sw,sh));
            const actor=uiNode(this.root,name);
            const shade=actor.addComponent(Graphics);
            if(swims){
                // Leave the shop portrait intact. Only the swimming frames
                // have their feet submerged, with a ripple at the crop edge.
                for(let j=0;j<poses.length;j++)this.swimming[i*poses.length+j]=slice(sheet,j*sw,row*sh,sw,Math.round(sh*.94));
                oval(shade,0,0,31,6,'#F3FFF2',164);
                oval(shade,0,0,28,5,'#237987',215);
            }else{
                oval(shade,1,0,pens[i].w*.42,row?7:5,'#395120',86);
                oval(shade,0,1,pens[i].w*.30,row?5:4,'#433214',65);
            }
            this.sprites.push(picture(actor,'Pose'));
        }
    }
    dispose(){
        this.disposed=true;
        for(const f of [...this.frames,...this.atlas,...this.swimming])f?.destroy();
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
        this.growth=0;for(const n of this.extensions)n.setScale(1,1,1);
        this.bounce.fill(0);
        this.stopFlights();
    }
    show(f:Farm,now:number){
        this.root.active=true;
        const {x,y,zoom}=this.camera;
        this.root.setScale(zoom,zoom,1);this.root.setPosition(x,y);
        const level=f.barn??1;
        if(this.built&&level>this.built)this.growth=.48;
        this.built=level;
        this.extensions.forEach((n,j)=>{n.active=level>1+Math.floor(j/2);});
        this.sprites.forEach((sp,i)=>{
            const p=penOf(f,i),v=p.readyAt;
            const anchor=this.camera.project(pens[i].x,pens[i].y+35);
            sp.node.parent!.active=p.owned&&Math.abs(anchor.x)<202+85*zoom&&Math.abs(anchor.y)<349+79*zoom;
            this.states[i]=v>now?1:v?2:0;
        });
        this.tick(0);
    }
    react(slot:number){this.bounce[slot]=.54;}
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
    // Keeps the hit box attached to the actual actor between UI redraws.
    hitCenter(i:number){
        return this.sprites[i]?.node.parent?.active?this.ramblers[i]:pens[i];
    }
    tick(dt:number){
        if(!this.ready||!this.root.active)return;
        dt=Math.min(dt,.05);
        if(this.growth>0){
            this.growth=Math.max(0,this.growth-dt);
            const t=1-this.growth/.48;
            this.extensions.forEach((n,j)=>{
                if(n.active&&1+Math.floor(j/2)===this.built-1)n.setScale(1,1-Math.pow(1-t,3)+Math.sin(t*Math.PI)*.09,1);
            });
        }
        this.time+=dt;
        this.flights.forEach((n,i)=>{
            if(!n.active)return;
            const t=this.age[i]=Math.min(1,this.age[i]+dt/.48);
            const at=this.ramblers[i],{x,y}=this.camera.project(at.x,at.y+pens[i].w*.72),start=y,end={x:0,y:-329};
            const arc=Math.sin(t*Math.PI);
            n.setPosition(x+(end.x-x)*t+(i%2?23:-23)*arc,start+(end.y-start)*t+38*arc);
            const scale=1+.17*arc-.32*t;
            n.setScale(scale,scale,1);
            if(t===1)n.active=false;
        });
        this.sprites.forEach((sp,i)=>{
            const actor=sp.node.parent!;
            if(!actor.active)return;
            const p=pens[i],walker=this.ramblers[i],swim=art[i].swims;
            const left=this.bounce[i]=Math.max(0,this.bounce[i]-dt);
            const walking=left<=0&&walker.tick(dt);
            // The hillside feeding frames show the actual crop. Let the first
            // bite interrupt a walk, and reserve the hop for a happy reaction.
            const chewing=this.states[i]===1;
            const pose=left>0?(chewing?1:2):walking?0:this.states[i];
            if(this.poses[i]!==pose){
                const frame=(swim?this.swimming:this.atlas)[i*poses.length+pose];
                place(sp,frame,0,0,p.w,p.w*frame.rect.height/frame.rect.width);
                this.poses[i]=pose;
            }
            const a=this.time*(i%2?1.6:2.6)+i;
            const scale=1+(p.y-walker.y)*.00155;
            const lift=walking?Math.abs(Math.sin(walker.stride))*(i%2?1.7:2.7):Math.abs(Math.sin(a));
            const jump=chewing?0:Math.abs(Math.sin(left*10.6))*left*25;
            actor.setPosition(walker.x,walker.y);
            actor.setScale(scale,scale,1);
            sp.node.setScale(walker.facing,1,1);
            sp.node.angle=walker.facing*(walking?2.3*Math.sin(walker.stride):pose===1?2.6*Math.sin(a*2):Math.sin(a));
            const height=swim?sp.node.getComponent(UITransform)!.height*.5-1:
                p.w*(i>=4 ? .55 : i%2 ? .44 : .47);
            sp.node.setPosition(0,height+(swim?Math.sin(a)*.9:jump+lift));
        });
    }
}
