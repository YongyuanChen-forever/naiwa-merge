import {mountLane} from './FarmLane';
import {_decorator,Graphics,Node,Rect,Size,Sprite,SpriteFrame,Texture2D,UITransform,isValid} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {LIVESTOCK,penOf,grassState,houseOf,type House,type Farm} from './FarmCore';
import {meadowGround,orchardTexture} from './FarmAssets';

import {Walker,pens,lawn} from './FarmGrazing';
import {cropIcon} from './FarmCrops';
import {clearGlyphs,glyph} from './FarmGlyphs';
import type {Familiarity} from './FarmFriendship';
import {lightMotion} from './FarmMotion';
export {pens,lawn};

const clamp=(value:number,min:number,max:number)=>Math.min(max,Math.max(min,value));
export class BarnCamera {
    zoom=1;x=0;y=0;
    project(x:number,y:number){return {x:x*this.zoom+this.x,y:y*this.zoom+this.y};}
    pan(x:number,y:number){
        const a=218*this.zoom-195,b=290*this.zoom-238;
        this.x=clamp(x,-a,a);this.y=clamp(y,251-258*this.zoom,b);
    }
    focus(p:{x:number;y:number}){
        this.zoom=1.64;this.pan(-p.x*this.zoom,-(p.y+32)*this.zoom-12);
    }
    room(h:House){this.zoom=2.42;this.pan(h==='small'?211:-211,-186);}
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
    {sheet:'meadow-friends',row:0,name:'ApiaryPortrait',swims:false},
    {sheet:'meadow-friends',row:1,name:'Alpaca',swims:false},
] as const;
const art=LIVESTOCK.map(a=>atlasSpecs[a.art]);
const paintings=Array.from(new Set<Asset>([...meadowGround,...art.map(a=>a.sheet)]));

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

// Pivot under the jaw, in each species' own atlas cell. During greetings
// articulate the head at the neck while the planted legs stay at their soles.
// Only an actively responding animal needs the extra vertices.
const necks:Record<string,readonly [number,number,number]>={
    hen:[.39,.48,.61],duck:[.36,.45,.58],cow:[.36,.50,.59],
    sheep:[.34,.46,.59],'angora-rabbit':[.41,.61,.68],
    goat:[.34,.47,.59],alpaca:[.38,.51,.60],
};
const divisions=8,stride=divisions+1;
@_decorator.ccclass('FarmSalute')
class Salute extends Sprite {
    private readonly coords=new Float32Array(stride*stride*2);
    turn(id:string,width:number,height:number,angle:number,look:number){
        const [neckX,neckY,ear]=necks[id];
        const s=Math.sin(angle),c=Math.cos(angle)-1;
        for(let row=0,k=0;row<stride;row++)for(let col=0;col<stride;col++){
            const u=col/divisions,v=row/divisions;
            const weight=clamp((ear+.18-u)*5,0,1)*clamp((neckY+.15-v)*5,0,1);
            const dx=(u-neckX)*width,dy=(neckY-v)*height;
            this.coords[k++]=(u-.5)*width+weight*(c*dx-s*dy+look*width);
            this.coords[k++]=(.5-v)*height+weight*(s*dx+c*dy);
        }
    }
    protected _flushAssembler(){
        if(this.renderData)return;
        const data=this.requestRenderData();
        data.dataLength=stride*stride;data.resize(stride*stride,divisions*divisions*6);
        data.material=this.getRenderMaterial(0);
        const uv=()=>{
            if(!this.spriteFrame)return;
            const tex=this.spriteFrame.uv,vb=data.chunk.vb;
            for(let row=0,k=0;row<stride;row++)for(let col=0;col<stride;col++,k+=data.floatStride){
                vb[k+3]=tex[4]+(tex[6]-tex[4])*col/divisions;
                vb[k+4]=tex[5]+(tex[1]-tex[5])*row/divisions;
                vb[k+5]=vb[k+6]=vb[k+7]=vb[k+8]=1;
            }
        };
        this._assembler={
            updateUVs:uv,updateColor:uv,
            updateRenderData:()=>{if(this.spriteFrame)data.updateRenderData(this,this.spriteFrame);},
            fillBuffers:()=>{
                // Cocos can allocate a fresh chunk on reactivating a pose.
                // Restore the atlas cell there before filling world positions.
                uv();
                const {vb,meshBuffer,vertexOffset}=data.chunk,m=this.node.worldMatrix,indices=meshBuffer.iData;
                let j=meshBuffer.indexOffset;
                for(let a=0,k=0;a<stride*stride;a++,k+=data.floatStride){
                    const x=this.coords[a*2],y=this.coords[a*2+1];
                    vb[k]=m.m00*x+m.m04*y+m.m12;vb[k+1]=m.m01*x+m.m05*y+m.m13;vb[k+2]=m.m14;
                    if(!a||a<stride||!(a%stride))continue;
                    const i=vertexOffset+a;
                    indices[j++]=i-stride-1;indices[j++]=i-1;indices[j++]=i-stride;
                    indices[j++]=i-stride;indices[j++]=i-1;indices[j++]=i;
                }
                meshBuffer.indexOffset=j;
            },
        };
        this.markForUpdateRenderData();
    }
}

// The painterly background and transparent animal atlas live in the orchard
// subpackage. Hold one reference per texture, not one per frame or visit.
export class Pasture {
    private readonly root:Node;
    private readonly badges:Sprite[]=[];
    private used=0;
    private readonly frames:SpriteFrame[]=[];
    private readonly atlas:SpriteFrame[]=[];
    private readonly extensions:Node[]=[];
    private readonly samples:Sprite[]=[];
    private readonly grass:Node[]=[];
    private readonly animals:Node[]=[];
    private readonly body:Sprite[]=[];
    private readonly looks:Salute[]=[];
    private readonly sparkle:Node[]=[];
    private readonly feet:Sprite[][]=[];
    private readonly mouthful:Node[]=[];
    private readonly bubbles:Graphics[]=[];
    private readonly pointers:Graphics[]=[];
    private readonly marks:Node[]=[];
    private readonly forms:SpriteFrame[][]=[];
    private readonly kinds=pens.map(()=>-1);
    private readonly grounded=pens.map(()=>0);
    readonly listening=pens.map(()=>({rank:0 as Familiarity,milestone:false,left:0,duration:0}));
    private readonly lifted=pens.map(()=>0);
    private readonly states=pens.map(()=>0);
    private readonly flights:Node[]=[];
    private readonly age=pens.map(()=>1);
    private readonly walkers=pens.map((_,i)=>new Walker(i));
    private readonly depth=pens.map((_,i)=>i).filter(i=>pens[i].placed);
    private readonly nodes=pens.map(()=>({x:0,y:0,w:0,bx:0,by:0,angle:0,visible:false,placed:false}));
    private built=-1;
    private growth=0;
    private time=0;
    private opened=-1;
    private grassCount=0;
    private grassCap=0;
    private readonly tags=pens.map(()=>-1);
    private ripple!:Node;
    private timber!:Node;
    readonly camera=new BarnCamera();
    private readonly textures=new Map<Asset,Texture2D>();
    private loading=false;
    private failed=false;
    private disposed=false;

    constructor(parent:Node,private readonly overlay:Node,private readonly redraw:()=>void){
        this.root=uiNode(parent,'ValleyRanch');
        this.root.setSiblingIndex(overlay.getSiblingIndex());
        this.root.active=false;
    }
    get ready(){return this.textures.size===paintings.length;}
    get error(){return this.failed;}
    clearBadges(){
        for(const sp of this.badges)sp.node.active=false;
        for(const sp of this.samples)sp.node.active=false;
        this.used=0;
    }
    shadeBadges(y:number,h:number){
        for(const sp of this.samples)if(sp.node.active)sp.node.active=false;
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
        // Reuse the river vista all the way across landscape tablets. Match
        // the horizon, then feather only the four non-interactive outer edges.
        const sky=uiNode(view,'Morning').addComponent(Graphics);
        sky.fillColor=paint('#89D8F6');sky.rect(-1250,-10,2500,930);sky.fill();
        sky.fillColor=paint('#779D32');sky.rect(-1250,-910,2500,905);sky.fill();
        const vista=this.textures.get('picnic-grove')!;
        const back=slice(vista,0,0,vista.width,vista.height);
        const lane=slice(bg,0,0,bg.width,bg.height);
        this.frames.push(back,lane);
        // Keep the picnic bunting beyond the ranch sky at the widest safe area.
        place(picture(view,'RiverVista'),back,0,0,1812,1208);
        mountLane(view,lane);
        // Paired upgrades stay below the beam between the original posts.
        // Left and right use independent levels. Projection, preview and
        // construction all use the same six pieces of furniture.
        const floor=this.textures.get('hill-harvest')!;
        const props=slice(wings,0,0,wings.width,wings.height);
        const crop=slice(floor,0,0,floor.width,floor.height);
        this.frames.push(props,crop);
        const fixtures=[
            ['Nest',props,-87,122,39],['Feeder',props,89,119,38],
            ['Grain',crop,-58,108,29],['Straw',lane,114,106,34],
            ['Flowers',props,-117,108,25],['Wheat',crop,59,110,31],
        ] as const;
        for(const [name,frame,x,y,w] of fixtures){
            const n=uiNode(view,'Furnishing-'+name);
            n.setPosition(x,y);
            oval(n.addComponent(Graphics),0,name==='Grain'?3:1,w*.44,4,'#603511',88);
            const piece=mountLane(n,frame,name,w);
            const height=piece.node.getComponent(UITransform)!.height;
            piece.node.setPosition(0,height/2-(name==='Grain'?2.7:1.5));
            const sample=mountLane(this.overlay,frame,name,Math.min(96,80*w/height));
            sample.node.active=false;
            this.extensions.push(n);this.samples.push(sample);
        }
        this.timber=uiNode(view,'Build');
        glyph(this.timber.addComponent(Graphics),30,0,0,56);
        const blade=slice(floor,156,0,156,156);this.frames.push(blade);
        for(let i=0;i<6;i++){
            const n=uiNode(view,'Grass');
            n.setPosition(lawn[0]+(i%3-1)*27+(i<3?6:-5),lawn[1]+(i<3?6:-8)+(i%2)*4);
            oval(n.addComponent(Graphics),0,0,22,4,'#426E20',116);
            place(picture(n,'Blade'),blade,0,17,41,36);
            this.grass.push(n);
        }
    }
    preview(h:House,stage:number,x:number,y:number,width:number){
        const sp=this.samples[(stage-2)*2+(h==='large'?1:0)];
        if(!sp)return;
        const scale=Math.min(1,width/sp.node.getComponent(UITransform)!.width);
        sp.node.setScale(scale,scale,1);sp.node.setPosition(x,y);
        sp.node.active=true;
    }
    private install(){
        const herd=uiNode(this.root,'Herd');
        // Y at the leg joint, sole, then X boundaries between painted limbs
        // in the resting pose. A short overlap under the torso hides the pivot.
        const joints=[[232,268,124],[209,259,101,143,195],[229,264,121],[207,255,106,142,191],
            [199,212,85],[168,212,84,116,151],[0,0],[156,185,67,93,116]];
        // Anchoring at the slice centre rotates transparent padding around
        // the body. Instead use the actual ankle/shoulder in each atlas cell.
        const pivots=[[113,155],[82,127,171,214],[106,166],[85,126,166,215],
            [63,116],[73,102,138,167],[],[57,78,106,127]];
        for(let i=0;i<pens.length;i++){
            const {sheet:id,row,name}=art[i],sheet=this.textures.get(id)!;
            const sw=sheet.width/3,sh=sheet.height/2,unit=pens[i].w/sw;
            // Keep the shop's portrait slot. No pasture node for field residents.
            for(let j=0;j<3;j++)this.atlas.push(slice(sheet,j*sw,row*sh,sw,sh));
            if(!pens[i].placed)continue;
            const actor=uiNode(herd,name);this.animals[i]=actor;
            const shade=actor.addComponent(Graphics);
            oval(shade,0,0,pens[i].w*.42,6,'#395120',86);
            oval(shade,0,1,pens[i].w*.30,4,'#433214',65);
            if(i===2){
                this.ripple=uiNode(actor,'Ripples');
                const g=this.ripple.addComponent(Graphics);
                oval(g,0,0,32,6,'#F3FFF2',174);oval(g,0,0,29,5,'#4BC9DA',218);
            }
            const rig=uiNode(actor,'Stride');
            const [hip,sole,...cuts]=joints[i],legs=this.feet[i]=[] as Sprite[];
            const forms=this.forms[i]=this.atlas.slice(i*3,i*3+3);
            const part=(x:number,y:number,w:number,h:number)=>{
                const f=slice(sheet,x,row*sh+y,w,h);
                this.frames.push(f);return f;
            };
            forms.push(part(0,0,sw,hip+6));
            if(i===2)forms.push(part(0,0,sw,223),part(sw*2,0,sw,223));
            let left=0;
            for(const right of [...cuts,sw]){
                const sp=picture(rig,'Foot'),height=(sh-hip+2)*unit;
                const pivot=pivots[i][legs.length];
                place(sp,part(left,hip-2,right-left,sh-hip+2),
                    (pivot-sw/2)*unit,(sole-hip+2)*unit,(right-left)*unit,height);
                sp.node.getComponent(UITransform)!.setAnchorPoint((pivot-left)/(right-left),1);
                legs.push(sp);left=right;
            }
            this.grounded[i]=(sole-hip+2)*unit;
            this.body[i]=picture(rig,'Pose');
            const look=this.looks[i]=uiNode(rig,'HeadTurn').addComponent(Salute);
            look.sizeMode=Sprite.SizeMode.CUSTOM;look.node.active=false;
            const star=this.sparkle[i]=uiNode(actor,'Acquainted');
            const glow=star.addComponent(Graphics);
            for(const j of [-1,1]){
                const x=j*pens[i].w*.46,y=pens[i].w*.81;
                oval(glow,x,y,3,8,'#FFBA3A');oval(glow,x,y,8,3,'#FFBA3A');
                oval(glow,x,y,2,6,'#FFFEAB');oval(glow,x,y,6,2,'#FFFEAB');
            }
            star.active=false;
            if(i===5||i===7){
                const green=uiNode(rig,'Mouthful');this.mouthful[i]=green;
                green.setPosition(-pens[i].w*.31,i===5?12:20);
                glyph(green.addComponent(Graphics),1,0,0,34);
            }
            const mark=uiNode(actor,'Locate');this.marks[i]=mark;
            oval(mark.addComponent(Graphics),0,0,pens[i].w*.51,8,'#FFEA70',191);
            mark.setSiblingIndex(0);
            const bubble=this.bubbles[i]=uiNode(this.root,'Need').addComponent(Graphics);
            this.pointers[i]=uiNode(bubble.node,'Pointer').addComponent(Graphics);
            bubble.node.active=false;
        }
    }
    dispose(){
        this.disposed=true;
        for(const f of [...this.frames,...this.atlas])f?.destroy();
        for(const tex of this.textures.values())tex.decRef();
        this.textures.clear();
    }
    stopFlights(){
        this.age.fill(1);
        for(const n of this.flights)if(n)n.active=false;
    }
    hide(){
        this.root.active=false;this.growth=0;this.lifted.fill(0);this.stopFlights();
        for(const cue of this.listening){cue.left=0;cue.milestone=false;}
    }
    welcome(){
        this.time=0;
        for(const i of this.depth){
            this.walkers[i].welcome();
            if(this.bubbles[i])this.bubbles[i].node.active=false;
        }
    }
    show(f:Farm,now:number,room:House|null,focus:number,grazers:boolean){
        this.root.active=true;
        const {x,y,zoom}=this.camera;
        this.root.setScale(zoom,zoom,1);this.root.setPosition(x,y);
        const open=room==='small'?0:room==='large'?1:-1;
        this.opened=open;
        this.extensions.forEach((n,j)=>{
            n.active=f.houses[j%2?'large':'small']>=Math.floor(j/2)+2;
            if(!this.growth||this.built!==j)n.setScale(1,1,1);
        });
        const grass=grassState(f,now);
        this.grassCount=grass.count;this.grassCap=grass.cap;
        for(const a of LIVESTOCK){
            const i=a.slot;
            if(!pens[i].placed)continue;
            const r=this.walkers[i],p=penOf(f,i);
            r.owned=p.owned&&pens[i].placed;
            if(!r.owned)continue;
            const large=houseOf(i)==='large',done=p.readyAt>0&&p.readyAt<=now;
            this.states[i]=done?2:p.readyAt?1:0;
            this.marks[i].active=i===focus||!!(grazers&&large&&!p.readyAt);
            const kind=done?3:p.readyAt?0:large&&grass.count?2:1;
            if(this.tags[i]===kind)continue;
            const g=this.bubbles[i];
            this.tags[i]=kind;clearGlyphs(g);g.clear();
            if(kind){
                const size=done?22:17;
                const tip=this.pointers[i];
                tip.clear();
                tip.fillColor=paint(done?'#257653':'#935624');
                tip.moveTo(-8,-size+1);tip.lineTo(0,-size-10);tip.lineTo(8,-size+1);tip.close();tip.fill();
                tip.fillColor=paint(done?'#78D38B':'#FFD77D');
                tip.moveTo(-5,-size+2);tip.lineTo(0,-size-6);tip.lineTo(5,-size+2);tip.close();tip.fill();
                dot(g,0,-1,size+1,done?'#257653':'#935624');
                dot(g,0,0,size,done?'#78D38B':'#FFD77D');
                dot(g,0,0,size-2,'#FFFFEF');
                if(done)productArt(g,0,0,i,35);
                else if(kind===2)glyph(g,0,0,0,26);
                else cropIcon(g,0,0,a.feed,25);
            }
        }
        this.tick(0);
    }
    stop(i:number,seconds:number){this.walkers[i].hold=seconds;}
    greet(i:number,rank:Familiarity,milestone:boolean){
        const cue=this.listening[i];
        if(cue.milestone&&cue.left>0&&!milestone)return;
        cue.rank=rank;cue.milestone=milestone;
        cue.duration=cue.left=milestone?.76:rank===2?.63:rank===1?.53:.36;
        this.walkers[i].walking=false;this.stop(i,cue.duration);
    }
    react(i:number){
        if(!this.listening[i].left){this.lifted[i]=.52;this.stop(i,.55);}
    }
    enter(i:number){this.walkers[i].enter();this.react(i);}
    feed(i:number,grass:boolean){
        if(grass){this.walkers[i].graze();this.stop(i,this.listening[i].left);}
        else {this.walkers[i].bite=1.1;this.react(i);}
    }
    builtRoom(h:House,to:number){
        this.growth=.63;this.built=(to-2)*2+(h==='large'?1:0);
    }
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
    hitCenter(i:number){return this.walkers[i];}
    readyForPickup(i:number){return this.states[i]===2;}
    bounds(i:number){return this.nodes[i];}
    private layout(i:number){
        const r=this.walkers[i],b=this.nodes[i],cam=this.camera,z=cam.zoom;
        const width=b.w=pens[i].w*r.scale*z;
        b.x=cam.x+r.x*z;b.y=cam.y+r.y*z+width*.48;
        b.visible=r.owned&&this.opened<0&&Math.abs(b.x)<195+width/2&&b.y<245+width/2&&b.y> -294-width/2;
        this.animals[i].active=b.visible;
        b.placed=false;
        if(!b.visible||!this.tags[i]||this.opened>=0||Math.abs(b.x)>194||b.y>229||b.y< -274)this.bubbles[i].node.active=false;
    }
    private badge(i:number,dt:number){
        const b=this.nodes[i],z=this.camera.zoom;
        const done=this.tags[i]===3,g=this.bubbles[i].node;
        if(this.opened>=0||!b.visible||!this.tags[i]||Math.abs(b.x)>194||b.y>229||b.y< -274)return;
        // Select the least obstructed socket. Product bubbles have priority.
        let score=Infinity,best=0;
        const radius=b.w*.607+(done?27:22);
        for(let k=0;k<12;k++){
            const a=Math.ceil(k/2)*Math.PI/6*(k%2?1:-1)*(b.x>0?-1:1);
            const x=clamp(b.x+Math.sin(a)*radius,-167,167);
            const y=clamp(b.y+Math.cos(a)*radius,-266,219);
            let overlap=k+8*(1-Math.cos(a-b.angle));
            if(z===1&&y>82)overlap+=300;
            if(z===1&&this.time<2.5&&Math.abs(x)<48)overlap+=120;
            if(z===1&&y< -202&&x>47)overlap+=300;
            if(z>1&&x>71&&y< -203)overlap+=300;
            for(let j=0;j<this.nodes.length;j++){
                const q=this.nodes[j];if(!q.visible)continue;
                // Front-facing heads, rabbit ears and alpaca tufts sit
                // above the body centre. Let their silhouettes breathe.
                const face=q.x-this.walkers[j].facing*q.w*.17,crown=q.y+q.w*.29;
                if((q.x-x)**2+(q.y-y)**2<(q.w*.46+20)**2)overlap+=75;
                if((face-x)**2+(crown-y)**2<(q.w*.295+24)**2)overlap+=85;
                if(q.placed&&(q.bx-x)**2+(q.by-y)**2<48**2)overlap+=180;
            }
            if(overlap<score){best=a;score=overlap;}
            if(score<2)break;
        }
        // Walking past a neighbour should not teleport the bubble from one
        // side of the target to the other between paint and pointer down.
        const delta=best-b.angle,rate=dt*161/radius;
        b.angle=g.active?b.angle+clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-rate,rate):best;
        b.bx=clamp(b.x+Math.sin(b.angle)*radius,-167,167);
        b.by=clamp(b.y+Math.cos(b.angle)*radius,-266,219);
        // During a crossing, the arc between two safe sockets can still
        // pass over a neighbour. Ease around the moving head and reserve
        // the centre of each body for its own gestures, even mid-turn.
        for(const q of this.nodes){
            if(!q.visible)continue;
            if(q.placed)this.separate(b,q.bx,q.by,44);
            this.separate(b,q.x,q.y,34);
        }
        this.pointers[i].node.angle=Math.atan2(b.x-b.bx,b.by-b.y)*180/Math.PI;
        g.active=b.placed=true;
        g.setPosition((b.bx-this.camera.x)/z,(b.by-this.camera.y)/z);
        g.setScale(1/z,1/z,1);
    }
    private separate(b:{bx:number;by:number},x:number,y:number,gap:number){
        const dx=b.bx-x,dy=b.by-y,d2=dx*dx+dy*dy;
        if(d2>=gap*gap)return;
        const k=gap/Math.sqrt(d2||1);
        b.bx=clamp(x+(d2?dx*k:gap),-167,167);
        b.by=clamp(y+dy*k,-266,219);
    }
    private animate(i:number,dt:number,light:boolean){
        const r=this.walkers[i],actor=this.animals[i],p=pens[i],sp=this.body[i];
        const left=this.lifted[i]=Math.max(0,this.lifted[i]-dt);
        const {rank,milestone,left:remaining,duration}=this.listening[i],id=LIVESTOCK[i].id;
        const responding=remaining>0,t=responding?1-remaining/duration:0;
        const arc=Math.sin(t*Math.PI),twice=Math.abs(Math.sin(2*t*Math.PI));
        const close=responding&&rank===2,turn=responding&&rank>0&&!light;
        const swim=r.swimming,walk=r.walking&&!light&&!responding;
        const eating=r.bite>0&&!r.walking;
        let pose=swim?4:walk?3:left>0?2:eating?1:0;
        let angle=.14*arc,leap=0,stamp=0;
        if(responding){
            pose=swim?4:rank===1?0:2;
            if(turn&&close){
                // Use the supplied painted action frames as well as the
                // head, shoulders and feet. All timings are in active time.
                switch(id){
                case 'hen':
                    if(t<.45)pose=1;
                    angle=t<.45?.13*Math.sin(t*Math.PI/.45):-.11*arc;break;
                case 'duck':
                    if(swim)pose=5;
                    angle=.19*twice;break;
                case 'angora-rabbit':
                    leap=12*twice;angle=-.11*twice;break;
                case 'cow':
                    angle=-.23*arc;break;
                case 'sheep':
                    pose=3;stamp=twice;angle=.15*twice;break;
                case 'goat':
                    pose=t<.18||t>.86?0:2;angle=-.14*arc;break;
                case 'alpaca':
                    angle=.23*Math.sin(t*2*Math.PI);break;
                }
            }
        }
        const stars=this.sparkle[i];
        stars.active=responding&&(milestone||light&&rank>0);
        if(stars.active){
            const k=light?.85:.8+arc*.34;
            stars.setPosition(0,light?0:8*arc);stars.setScale(k,k,1);
        }
        if(i===2)this.ripple.active=swim;
        if(this.kinds[i]!==pose){
            this.kinds[i]=pose;
            const f=this.forms[i][pose],h=p.w*f.rect.height/f.rect.width;
            const base=pose===3?this.grounded[i]-8*p.w/f.rect.width:pose>=4?0:i<4?-p.w*.09:-p.w*.018;
            place(sp,f,0,base+h/2,p.w,h);
            for(const foot of this.feet[i])foot.node.active=pose===3;
        }
        const look=this.looks[i];
        look.node.active=turn;sp.node.active=!turn;
        if(turn){
            const f=this.forms[i][pose],h=p.w*f.rect.height/f.rect.width;
            if(look.spriteFrame!==f)place(look,f,0,sp.node.position.y,p.w,h);
            look.turn(id,p.w,h,angle*(milestone?1.12:1),arc*(rank===1?.089:.034));
        }
        actor.setPosition(r.x,r.y);actor.setScale(r.scale,r.scale,1);
        if(this.mouthful[i])this.mouthful[i].active=pose===1&&r.onGrass;
        const rig=sp.node.parent!,step=Math.sin(r.phase);
        const hop=light?0:responding?leap:walk&&i===4?12*Math.max(0,step):left>0?Math.sin(left*6)*5:0;
        rig.setPosition(0,hop);
        rig.setScale(r.facing,1,1);
        sp.node.angle=light||!p.speed?0:walk?step*(i===2?5:1.9):eating?Math.sin(this.time*11)*4:0;
        if(pose===3){
            const feet=this.feet[i];
            for(let j=0;j<feet.length;j++){
                const n=feet[j].node,diagonal=j===0||j===3?1:-1;
                if(responding){
                    n.angle=j===0?stamp*24:0;
                    n.setPosition(n.position.x,this.grounded[i]+(j===0?stamp*3:0));
                }else{
                    n.angle=diagonal*step*(i===4?13:21);
                    n.setPosition(n.position.x,this.grounded[i]+Math.max(0,Math.cos(r.phase)*diagonal)*2.4);
                }
            }
        }
    }
    tick(dt:number){
        if(!this.ready||!this.root.active)return;
        const light=lightMotion();
        dt=Math.min(dt,.08);
        this.time+=dt;
        this.timber.active=this.growth>0;
        if(this.growth>0){
            this.growth=Math.max(0,this.growth-dt);
            const n=this.extensions[this.built],factor=this.growth/.63;
            this.timber.setPosition(n.position.x,n.position.y+factor*32);
            this.timber.setScale(factor,factor,1);
            n.setScale(1,light?1:1-factor**3,1);
        }
        let uncut=this.grassCount;
        for(const i of this.depth){
            const r=this.walkers[i];
            if(r.owned){
                const cue=this.listening[i];
                if(cue.left>0){
                    cue.left=Math.max(0,cue.left-dt);
                    if(!cue.left)cue.milestone=false;
                }
                if(dt)r.tick(dt,this.walkers);
                if(r.grazing)uncut++;
            }
            this.layout(i);
        }
        for(let j=0;j<this.grass.length;j++){
            const n=this.grass[j],height=j<uncut?1:.46;
            n.active=j<this.grassCap;
            if(n.scale.y!==height)n.setScale(j<uncut?1:.71,height,1);
        }
        this.depth.sort((a,b)=>this.walkers[b].y-this.walkers[a].y);
        for(let j=0;j<this.depth.length;j++){
            const i=this.depth[j],n=this.animals[i];
            if(!n.active)continue;
            if(n.getSiblingIndex()!==j)n.setSiblingIndex(j);
            this.animate(i,dt,light);
            if(this.tags[i]===3)this.badge(i,dt);
        }
        for(const i of this.depth)if(this.tags[i]!==3)this.badge(i,dt);
        this.flights.forEach((n,i)=>{
            if(!n.active)return;
            const t=this.age[i]=Math.min(1,this.age[i]+(light?1:dt/.48));
            const at=this.walkers[i],{x,y}=this.camera.project(at.x,at.y+pens[i].w*.72),start=y,end={x:0,y:-329};
            const arc=Math.sin(t*Math.PI);
            n.setPosition(x+(end.x-x)*t+(i%2?23:-23)*arc,start+(end.y-start)*t+38*arc);
            const scale=1+.17*arc-.32*t;
            n.setScale(scale,scale,1);
            if(t===1)n.active=false;
        });
    }
}
