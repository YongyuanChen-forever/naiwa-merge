import {mountLane} from './FarmLane';
import {Graphics,Node,Rect,Size,Sprite,SpriteFrame,Texture2D,UITransform,isValid} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {LIVESTOCK,penOf,grassState,houseOf,type House,type Farm} from './FarmCore';
import {meadowGround,orchardTexture} from './FarmAssets';

import {Walker,pens,lawn} from './FarmGrazing';
import {cropIcon} from './FarmCrops';
import {clearGlyphs,glyph} from './FarmGlyphs';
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
    room(h:House){this.zoom=1.74;this.pan(h==='small'?175:-160,-150);}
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

// The painterly background and transparent animal atlas live in the orchard
// subpackage. Hold one reference per texture, not one per frame or visit.
export class Pasture {
    private readonly root:Node;
    private readonly badges:Sprite[]=[];
    private used=0;
    private readonly frames:SpriteFrame[]=[];
    private readonly atlas:SpriteFrame[]=[];
    private readonly rooms:Node[]=[];
    private readonly extensions:Node[]=[];
    private readonly previewFrames:SpriteFrame[]=[];
    private readonly grass:Node[]=[];
    private readonly animals:Node[]=[];
    private readonly body:Sprite[]=[];
    private readonly feet:Sprite[][]=[];
    private readonly mouthful:Node[]=[];
    private readonly bubbles:Graphics[]=[];
    private readonly marks:Node[]=[];
    private readonly forms:SpriteFrame[][]=[];
    private readonly bees:Node[]=[];
    private readonly kinds=pens.map(()=>-1);
    private readonly grounded=pens.map(()=>0);
    private readonly lifted=pens.map(()=>0);
    private readonly states=pens.map(()=>0);
    private readonly flights:Node[]=[];
    private readonly age=pens.map(()=>1);
    private readonly walkers=pens.map((_,i)=>new Walker(i));
    private readonly depth=pens.map((_,i)=>i);
    private readonly nodes=pens.map(()=>({x:0,y:0,w:0,bx:0,by:0,angle:0,visible:false,placed:false}));
    private readonly roof:Node[]=[];
    private built=-1;
    private growth=0;
    private time=0;
    private reveal=0;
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
        // Reuse the river vista all the way across landscape tablets. Match
        // the horizon, then feather only the four non-interactive outer edges.
        const sky=uiNode(view,'Morning').addComponent(Graphics);
        sky.fillColor=paint('#89D8F6');sky.rect(-1250,-10,2500,930);sky.fill();
        sky.fillColor=paint('#779D32');sky.rect(-1250,-910,2500,905);sky.fill();
        const vista=this.textures.get('picnic-grove')!;
        const back=slice(vista,0,0,vista.width,vista.height);
        const lane=slice(bg,0,0,bg.width,bg.height);
        this.frames.push(back,lane);
        place(picture(view,'RiverVista'),back,0,0,1488,992);
        mountLane(view,lane);
        // Every improvement is a permanent piece of the existing building.
        // Reuse painted timber, lean-to, low nest, flower gate and raised gable.
        const floor=this.textures.get('hill-harvest')!;
        const wing=(i:number)=>slice(wings,i%2*312,Math.floor(i/2)*210,312,210);
        const ramp=slice(bg,198,222,72,60);
        const models=[ramp,wing(1),wing(0),slice(bg,198,222,72,60),wing(2),wing(3)];
        this.previewFrames.push(...models);this.frames.push(...models);
        const sites=[[-101,99,42],[142,96,95],[-143,98,103],[81,85,54],[-97,111,167],[91,115,181]];
        for(const [j,frame] of models.entries()){
            const [x,y,w]=sites[j],n=uiNode(view,'BarnExtension-'+j);
            n.setPosition(x,y);
            const height=w*frame.rect.height/frame.rect.width;
            oval(n.addComponent(Graphics),0,0,w*.43,4,'#603511',83);
            place(picture(n,'Timber'),frame,0,height/2,w,height);
            this.extensions.push(n);
        }
        for(const h of [0,1]){
            const x=h?92:-100,n=uiNode(view,'Inside');
            n.setPosition(x,112);this.rooms.push(n);
            const wall=slice(wings,h?312:0,108,312,102);
            const eave=slice(wings,h?312:0,0,312,125);
            this.frames.push(wall,eave);
            place(picture(n,'Straw'),wall,0,34,185,68);
            const top=picture(n,'Eave');
            place(top,eave,0,98,185,125*2/3);this.roof.push(top.node);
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
        const frame=this.previewFrames[(stage-2)*2+(h==='large'?1:0)];
        if(!frame)return;
        const idx=this.used++,sp=this.badges[idx]??(this.badges[idx]=picture(this.overlay,'Model'));
        sp.color=paint('#FFFFFF');
        const height=Math.min(88,width*frame.rect.height/frame.rect.width);
        place(sp,frame,x,y,height*frame.rect.width/frame.rect.height,height);
    }
    private install(){
        const herd=uiNode(this.root,'Herd'),flight=uiNode(this.root,'HiveFlight');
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
            const actor=uiNode(herd,name);this.animals.push(actor);
            const shade=actor.addComponent(Graphics);
            oval(shade,0,0,pens[i].w*.42,6,'#395120',86);
            oval(shade,0,1,pens[i].w*.30,4,'#433214',65);
            if(i===2){
                this.ripple=uiNode(actor,'Ripples');
                const g=this.ripple.addComponent(Graphics);
                oval(g,0,0,32,6,'#F3FFF2',174);oval(g,0,0,29,5,'#4BC9DA',218);
            }
            const rig=uiNode(actor,'Stride');
            for(let j=0;j<3;j++)this.atlas.push(slice(sheet,j*sw,row*sh,sw,sh));
            const [hip,sole,...cuts]=joints[i],legs=this.feet[i]=[] as Sprite[];
            const forms=this.forms[i]=this.atlas.slice(i*3,i*3+3);
            const part=(x:number,y:number,w:number,h:number)=>{
                const f=slice(sheet,x,row*sh+y,w,h);
                this.frames.push(f);return f;
            };
            if(i===6){
                // Isolate the clean second-cell hive. Its corner shares the
                // same atlas row as a bee, so attach the roof separately.
                forms[0]=part(168,84,111,105);
                const cap=part(168,48,87,36);
                const u=pens[i].w/111;
                place(picture(rig,'HiveRoof'),cap,-12*u,123*u-pens[i].w*.018,87*u,36*u);
                const bee=part(258,34,45,47);
                for(let j=0;j<3;j++){
                    const sp=picture(flight,'Forager');
                    place(sp,bee,0,0,18,19);this.bees.push(sp.node);
                }
            }else{
                forms.push(part(0,0,sw,hip+6));
                if(i===2)forms.push(part(0,0,sw,223));
                let left=0;
                for(const right of [...cuts,sw]){
                    const sp=picture(rig,'Foot'),height=(sh-hip+2)*unit;
                    const pivot=pivots[i][legs.length];
                    place(sp,part(left,hip-2,right-left,sh-hip+2),
                        (pivot-sw/2)*unit,(sole-hip+2)*unit,(right-left)*unit,height);
                    sp.node.getComponent(UITransform)!.setAnchorPoint((pivot-left)/(right-left),1);
                    legs.push(sp);left=right;
                }
            }
            this.grounded[i]=(sole-hip+2)*unit;
            this.body.push(picture(rig,'Pose'));
            if(i===5||i===7){
                const green=uiNode(rig,'Mouthful');this.mouthful[i]=green;
                green.setPosition(-pens[i].w*.31,i===5?12:20);
                glyph(green.addComponent(Graphics),1,0,0,34);
            }
            const mark=uiNode(actor,'Locate');this.marks.push(mark);
            oval(mark.addComponent(Graphics),0,0,pens[i].w*.51,8,'#FFEA70',191);
            mark.setSiblingIndex(0);
            this.bubbles.push(uiNode(this.root,'Need').addComponent(Graphics));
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
    }
    show(f:Farm,now:number,room:House|null,focus:number,grazers:boolean){
        this.root.active=true;
        const {x,y,zoom}=this.camera;
        this.root.setScale(zoom,zoom,1);this.root.setPosition(x,y);
        const open=room==='small'?0:room==='large'?1:-1;
        if(open!==this.opened){this.opened=open;this.reveal=open<0?0:.35;}
        this.rooms.forEach((n,i)=>n.active=i===open);
        this.extensions.forEach((n,j)=>{
            n.active=j%2!==open&&f.houses[j%2?'large':'small']>=Math.floor(j/2)+2;
            if(!this.growth||this.built!==j)n.setScale(1,1,1);
        });
        const grass=grassState(f,now);
        this.grassCount=grass.count;this.grassCap=grass.cap;
        for(const a of LIVESTOCK){
            const i=a.slot,r=this.walkers[i],p=penOf(f,i);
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
    react(i:number){this.lifted[i]=.52;this.stop(i,.55);}
    enter(i:number){this.walkers[i].enter();this.react(i);}
    feed(i:number,grass:boolean){
        if(grass)this.walkers[i].graze();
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
        b.visible=r.owned&&Math.abs(b.x)<195+width/2&&b.y<245+width/2&&b.y> -294-width/2;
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
        const radius=b.w*.52+(done?25:19);
        for(let k=0;k<8;k++){
            const a=k*Math.PI/4*(b.x>0?-1:1);
            const x=clamp(b.x+Math.sin(a)*radius,-167,167);
            const y=clamp(b.y+Math.cos(a)*radius,-266,219);
            let overlap=k+3*(1-Math.cos(a-b.angle));
            if(z===1&&y>154&&Math.abs(x)>18)overlap+=300;
            if(z===1&&y< -202&&x>47)overlap+=300;
            if(z>1&&x>71&&y< -203)overlap+=300;
            for(let j=0;j<this.nodes.length;j++){
                const q=this.nodes[j];if(!q.visible)continue;
                if((q.x-x)**2+(q.y-y)**2<(q.w*.45+17)**2)overlap+=20;
                if(q.placed&&(q.bx-x)**2+(q.by-y)**2<46**2)overlap+=80;
            }
            if(overlap<score){best=a;score=overlap;}
            if(score<2)break;
        }
        // Walking past a neighbour should not teleport the bubble from one
        // side of the target to the other between paint and pointer down.
        const delta=best-b.angle,rate=dt*146/radius;
        b.angle=g.active&&dt?b.angle+clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-rate,rate):best;
        b.bx=clamp(b.x+Math.sin(b.angle)*radius,-167,167);
        b.by=clamp(b.y+Math.cos(b.angle)*radius,-266,219);
        g.active=b.placed=true;
        g.setPosition((b.bx-this.camera.x)/z,(b.by-this.camera.y)/z);
        g.setScale(1/z,1/z,1);
    }
    private animate(i:number,dt:number,light:boolean){
        const r=this.walkers[i],actor=this.animals[i],p=pens[i],sp=this.body[i];
        const left=this.lifted[i]=Math.max(0,this.lifted[i]-dt);
        const swim=r.swimming,walk=r.walking&&!light;
        const eating=r.bite>0&&!r.walking;
        const pose=!p.speed?0:swim?4:walk?3:left>0?2:eating?1:0;
        if(i===2)this.ripple.active=swim;
        if(this.kinds[i]!==pose){
            this.kinds[i]=pose;
            const f=this.forms[i][pose],h=p.w*f.rect.height/f.rect.width;
            const base=pose===3?this.grounded[i]-8*p.w/f.rect.width:pose===4?0:i<4?-p.w*.09:-p.w*.018;
            place(sp,f,0,base+h/2,p.w,h);
            for(const foot of this.feet[i])foot.node.active=pose===3;
        }
        actor.setPosition(r.x,r.y);actor.setScale(r.scale,r.scale,1);
        if(this.mouthful[i])this.mouthful[i].active=pose===1&&r.onGrass;
        const rig=sp.node.parent!,step=Math.sin(r.phase);
        const hop=light?0:walk&&i===4?12*Math.max(0,step):left>0?Math.sin(left*6)*5:0;
        rig.setPosition(0,hop);
        rig.setScale(r.facing,1,1);
        sp.node.angle=light||!p.speed?0:walk?step*(i===2?5:1.9):eating?Math.sin(this.time*11)*4:0;
        if(pose===3){
            const feet=this.feet[i];
            for(let j=0;j<feet.length;j++){
                const n=feet[j].node,diagonal=j===0||j===3?1:-1;
                n.angle=diagonal*step*(i===4?13:21);
                n.setPosition(n.position.x,this.grounded[i]+Math.max(0,Math.cos(r.phase)*diagonal)*2.4);
            }
        }
        if(i===6){
            for(let j=0;j<this.bees.length;j++){
                const n=this.bees[j],a=this.time*(1.29-.13*j)+j*1.74;
                n.active=!light||!j;
                n.setPosition(r.x+24+(light?0:(1-Math.cos(a))*46),r.y+35+(light?0:Math.sin(a)*23-Math.sin(a*2)*19));
                n.setScale(Math.sin(a)>0?-1:1,1,1);
            }
        }
    }
    tick(dt:number){
        if(!this.ready||!this.root.active)return;
        const light=lightMotion();
        dt=Math.min(dt,.08);
        this.time+=dt;
        if(this.opened>=0){
            this.reveal=Math.max(0,this.reveal-dt);
            this.roof[this.opened].setPosition(0,98+1/3-(light?0:this.reveal*116));
        }
        this.timber.active=this.growth>0;
        if(this.growth>0){
            this.growth=Math.max(0,this.growth-dt);
            const n=this.extensions[this.built],factor=this.growth/.63;
            this.timber.setPosition(n.position.x,n.position.y+factor*62);
            this.timber.setScale(factor,factor,1);
            n.setScale(1,light?1:1-factor**3,1);
        }
        let uncut=this.grassCount;
        for(let i=0;i<this.walkers.length;i++){
            const r=this.walkers[i];
            if(r.owned){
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
        if(this.walkers[6]&&!this.animals[6].active)for(const n of this.bees)n.active=false;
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
