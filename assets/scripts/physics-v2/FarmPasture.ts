import {Graphics,Node,Rect,Size,Sprite,SpriteFrame,Texture2D,UITransform,isValid} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {LIVESTOCK,penOf,type Farm} from './FarmCore';
import {orchardTexture} from './FarmAssets';

// Ground coordinates on the valley painting. Each route stays inside its own
// fence. For the duck the anchor is the waterline, not the bottom of the feet.
const valley=[
    {x:-101,y:125,w:68,left:-136,right:-66,low:117,high:140,speed:23,signX:-105,signY:76},
    {x:102,y:124,w:86,left:67,right:133,low:117,high:137,speed:15,signX:105,signY:76},
    {x:-98,y:-40,w:72,left:-122,right:-77,low:-46,high:-36,speed:17,signX:-105,signY:-119},
    {x:99,y:-59,w:85,left:69,right:132,low:-69,high:-48,speed:19,signX:105,signY:-119}
];
// The grass nest is downhill. The bell barn is on the higher terrace.
const hillside=[
    {x:-85,y:-24,w:91,left:-121,right:-45,low:-36,high:-13,speed:24,signX:-82,signY:-93},
    {x:91,y:145,w:96,left:58,right:126,low:134,high:148,speed:18,signX:95,signY:86}
];
const hillZone=LIVESTOCK.find(a=>a.id==='angora-rabbit')?.zone;
const layout=(zone:number)=>zone===hillZone?hillside:valley;
// Catalog slots identify permanent animals and products. Only local enclosure
// indices determine geometry. A new zone reuses the valley until its own art
// is registered, and a full area never squeezes a fifth pen into four fences.
function partition(){
    const result:{zone:number;slots:number[]}[]=[];
    for(const {zone,slot} of LIVESTOCK){
        let group=result.find(g=>g.zone===zone&&g.slots.length<layout(zone).length);
        if(!group){group={zone,slots:[]};result.push(group);}
        group.slots.push(slot);
    }
    return result;
}
export const pastures=partition();
export const regionOf=(i:number)=>pastures.findIndex(p=>p.slots.includes(i));
export const pastureName=(page:number)=>pastures[page].zone===hillZone?'花语山坡':page===0?'后山牧场':'牧区 '+(page+1);
export const berth=(i:number)=>pastures[regionOf(i)].slots.indexOf(i);
export const pens=LIVESTOCK.map(a=>layout(a.zone)[berth(a.slot)]);
export const productSpot=(i:number)=>{
    const count=pastures[regionOf(i)].slots.length;
    const wide=count===2;
    const x=(berth(i)-(count-1)/2)*(wide?174:87);
    return {x:wide?x-51:x,y:wide?-236:-214,center:x,wide};
};
const poses=['idle','eat','happy'] as const;
type Asset=Parameters<typeof orchardTexture>[0];
const atlasSpecs=[
    {sheet:'barn-friends',row:0,name:'Hen',swims:false},
    {sheet:'barn-friends',row:1,name:'DairyCow',swims:false},
    {sheet:'hill-friends',row:0,name:'Duck',swims:true},
    {sheet:'hill-friends',row:1,name:'Sheep',swims:false},
    {sheet:'bloom-friends',row:0,name:'AngoraRabbit',swims:false},
    {sheet:'bloom-friends',row:1,name:'Goat',swims:false}
] as const;
const art=LIVESTOCK.map(a=>atlasSpecs[a.art]);
const areas:Asset[]=pastures.map(p=>p.zone===hillZone?'flower-hills':'valley-ranch');
const paintings=Array.from(new Set<Asset>([...areas,...art.map(a=>a.sheet)]));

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
    private readonly swimming:SpriteFrame[]=[];
    private readonly landscapes=new Map<Asset,Node>();
    private readonly textures=new Map<Asset,Texture2D>();
    private loading=false;
    private failed=false;
    private disposed=false;
    private warmup=0;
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
                for(const id of new Set(areas)){
                    const view=uiNode(this.root,'Landscape-'+id);
                    this.landscapes.set(id,view);
                    this.landscape(view,this.textures.get(id)!,id);
                }
                this.install();
            }
            this.redraw();
        });
    }
    private landscape(view:Node,bg:Texture2D,id:Asset){
        // Keep the buildings at their painted aspect ratio and fit all four
        // inside a 390-unit view. Only extend the outer bits of foliage.
        const k=460/bg.width,top=313;
        const tile=(name:string,x:number,y:number,w:number,h:number,col:number,row:number,cols:number,rows:number)=>{
            const frame=slice(bg,col,row,cols,rows);
            this.frames.push(frame);
            const sprite=picture(view,name);
            place(sprite,frame,x,y,w,h);
            return sprite.node;
        };
        if(id==='flower-hills'){
            // Keep both fences at the source aspect ratio. Mirror only the
            // edges behind the HUD and navigation so the blossoms stay round.
            const width=518,scale=width/bg.width,height=bg.height*scale,roof=350;
            tile('Hills',0,roof-height/2,width,height,0,0,bg.width,bg.height);
            const bottom=roof-height;
            // Only the left edge contains a treetop. Extending the entire
            // skyline would reflect the barn roof and the mountain peak.
            const cut=Math.round(bg.width*.414),span=cut*scale;
            tile('Sky',0,roof+125,width,251,cut,0,bg.width-cut,9);
            tile('Blossoms',(span-width)/2,roof+48,span,97,0,0,cut,Math.round(96/scale)).setScale(1,-1,1);
            tile('Flowers',0,bottom-132,width,265,0,bg.height*.79,bg.width,bg.height*.21).setScale(1,-1,1);
            return;
        }
        const margin=Math.round(bg.width*.076),mid=230-margin*k,side=258-mid;
        const layer=(name:string,upper:number,lower:number,row:number,rows:number)=>{
            const y=(upper+lower)/2,h=upper-lower+1;
            tile(name,0,y,mid*2+1,h,margin,row,bg.width-margin*2,rows);
            tile(name+'Left',-mid-side/2,y,side+1,h,0,row,margin,rows);
            tile(name+'Right',mid+side/2,y,side+1,h,bg.width-margin,row,margin,rows);
        };
        const sky=Math.round(bg.height*.048),path=Math.round(bg.height*.79);
        const horizon=top-sky*k,edge=top-path*k;
        // Sample the clear gradient to the left of the high cloud, so cloud
        // silhouettes stay on the horizon instead of stretching up the screen.
        const clear=Math.round(bg.width*.64);
        tile('Sunlight',-97,472,323,258,0,0,clear,7);
        tile('BlueSky',161,472,195,258,clear-144,0,144,7);
        layer('Sky',344,horizon,0,sky);
        layer('Meadow',horizon,edge,sky,path-sky);
        layer('Path',edge,-600,path,bg.height-path);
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
                for(let j=0;j<poses.length;j++)this.swimming[i*poses.length+j]=slice(sheet,j*sw,row*sh,sw,Math.round(sh*(j===1 ? .68 : .77)));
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
        this.bounce.fill(0);
        this.stopFlights();
    }
    show(f:Farm,now:number,region:number){
        this.root.active=true;
        for(const [id,view] of this.landscapes)view.active=id===areas[region];
        const slots=pastures[region].slots;
        this.sprites.forEach((sp,i)=>{
            const p=penOf(f,i),v=p.readyAt;
            sp.node.parent!.active=p.owned&&slots.includes(i);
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
            const {x,y}=this.ramblers[i],start=y+pens[i].w*.72,end=productSpot(i);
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
            const chewing=art[i].sheet==='bloom-friends'&&this.states[i]===1;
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
                p.w*(art[i].sheet==='bloom-friends' ? .55 : i%2 ? .44 : .47);
            sp.node.setPosition(0,height+(swim?Math.sin(a)*.9:jump+lift));
        });
    }
}
