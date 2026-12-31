import {YardRig} from './FarmYardRig';
import type {FarmUI} from './FarmUI';
import {lightMotion} from './FarmMotion';
import {clearGlyphs} from './FarmGlyphs';
import {PICNIC_SITE,picnicSeats,picnicVisible,signsVisible} from './FarmLens';
import {Graphics,Node,Label,Mask,Rect,Size,Sprite,SpriteFrame,UITransform,isValid} from 'cc';
import {picnicTexture} from './FarmAssets';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {dot,oval} from './FarmArt';
import {cropIcon} from './FarmCrops';
import {FarmDecor,tablecloth} from './FarmDecor';
import {dish} from './FarmDishes';
import {lanterns} from './FarmTea';

const cream='#FFFAE2',ink='#244E39',brown='#743915',red='#D4482A';
function line(g:Graphics,x:number,y:number,x2:number,y2:number,c:string,w:number){
    g.strokeColor=paint(c);g.lineWidth=w;g.moveTo(x,y);g.lineTo(x2,y2);g.stroke();
}
function label(n:Node,s:string,x:number,y:number,w:number,size:number,c=ink){
    const l=title(n,'Caption',s,w,size,c);l.isBold=true;l.node.setPosition(x,y);return l;
}
function basket(g:Graphics,x:number,y:number,s:number,crop:number){
    g.lineWidth=3*s;g.strokeColor=paint(brown);
    g.moveTo(x-13*s,y);g.bezierCurveTo(x-19*s,y+25*s,x+19*s,y+25*s,x+13*s,y);g.stroke();
    cropIcon(g,x-7*s,y+5*s,crop,19*s);cropIcon(g,x+6*s,y+5*s,crop,22*s);
    fillBox(g,x,y-7*s,31*s,16*s,6*s,brown);
    fillBox(g,x,y-6*s,28*s,13*s,5*s,'#E88F38');
    for(let i=-1;i<=1;i++)line(g,x+7*i*s,y,x+6*i*s,y-12*s,'#BB6529',2*s);
    line(g,x-13*s,y-7*s,x+13*s,y-7*s,'#FFCB66',2*s);
    fillBox(g,x,y,36*s,5*s,2*s,brown);fillBox(g,x,y+s,33*s,3*s,s,'#FFD46C');
}
function feast(g:Graphics,stage:number,served:number,live:boolean){
    g.clear();
    if(!stage){
        basket(g,served>=0?65:0,-57,served>=0?1.2:1.47,0);
        return;
    }
    basket(g,65,-51,1.28,0);
    // Leave the left cloth corner exposed for the dressing interaction.
    for(let i=live?1:0;i<2;i++){
        const x=i===0?-61:0,y=i===0?-53:-62;
        if(i===1&&served>=0)continue;
        oval(g,x,y-3,24,11,'#B75635');oval(g,x,y,24,11,cream);oval(g,x,y,19,8,'#AFD4BD');
        if(stage>=i+2||live&&stage>=2){
            for(let j=0;j<3;j++)cropIcon(g,x+(j-1)*11,y+(j===1?10:5),live&&stage===2?1:i+1,24);
        }
    }
    if(stage>=2)for(const x of [-29,31]){
        fillBox(g,x,-43,12,19,4,'#F6F5D7');fillBox(g,x,-44,9,13,3,'#EDAC30');
        oval(g,x,-36,6,2,cream);line(g,x,-38,x+3,-28,red,1.7);
    }
}
type Hotspot={id:string;x:number;y:number;w:number;h:number};
const ramp=(t:number)=>Math.max(0,Math.min(1,t));
const smooth=(t:number)=>{const a=ramp(t);return a*a*(3-2*a);};
const arc=(u:number)=>4*ramp(u)*(1-ramp(u));
// Feet are in the table's local coordinates. Positive y points toward the river.
const homes=[[-121,-17],[125,45],[39,129]],seats=[[-75,-28],[77,-28],[0,-17]];
const pace=[2.05,1.21,.89],rests=[2.3,1.65,2.4];
class Walker {
    readonly root:Node;
    readonly shadow:Node;
    readonly rig:YardRig;
    readonly wave:Node;
    readonly id:string;
    readonly hit:Hotspot;
    private face=1;
    private going=false;
    private phase:number;
    private fromX=0;
    private fromY=0;
    private toX=0;
    private toY=0;
    private moving=false;
    private reaction=-1;
    private guestTime=0;
    private jump=0;
    private dip=0;
    private drift=0;
    private depth=0;
    private visits=0;
    private ripple?:Node;
    constructor(parent:Node,readonly i:number,frame:SpriteFrame){
        this.id='yard-friend-'+i;
        this.hit={id:this.id,x:0,y:0,w:i===1?61:56,h:i===1?57:66};
        this.root=uiNode(parent,['Rabbit','Puppy','Frog'][i]);
        this.shadow=uiNode(this.root,'Shadow');
        oval(this.shadow.addComponent(Graphics),0,0,i===1?37:i===2?17:24,i===2?4:6,'#38451E',112);
        if(i===2){
            const ring=this.ripple=uiNode(this.root,'Landing');
            const g=ring.addComponent(Graphics);g.strokeColor=paint('#E4FFFF',210);g.lineWidth=2.4;
            for(const r of [13,22]){g.ellipse(0,0,r,r*.35);g.stroke();}
            ring.active=false;
        }
        this.rig=new YardRig(this.root,i,frame);
        this.wave=uiNode(this.root,'Hello');
        const g=this.wave.addComponent(Graphics);
        for(const [s,c] of [[1.2,cream],[1,'#E85247']] as const){
            g.fillColor=paint(c);g.moveTo(0,-10*s);
            g.bezierCurveTo(-21*s,3*s,-7*s,16*s,0,7*s);
            g.bezierCurveTo(7*s,16*s,21*s,3*s,0,-10*s);g.fill();
        }
        oval(g,-5,4,2,1.5,'#FFE8D0');
        this.wave.active=false;
        this.phase=[.45,.38,1.34][i];
        this.toX=homes[i][0];this.toY=homes[i][1];
        this.root.setPosition(this.toX,this.toY);
        this.rig.pose(0,0,0,0,0,0,0,0);
    }
    get tidy(){return !this.moving&&this.going&&this.reaction<0?arc(this.phase/1.15):0;}
    greet(){this.reaction=0;}
    clear(){this.reaction=-1;this.wave.active=false;}
    private travel(arrive:boolean,supper:boolean,meal=false){
        this.fromX=this.root.position.x;this.fromY=this.root.position.y;
        this.going=arrive;
        this.toX=(arrive?seats:homes)[this.i][0];
        this.toY=(arrive?seats:homes)[this.i][1];
        if(supper)this.toY=Math.min(40,this.toY);
        else if(this.i===2&&arrive&&!meal&&this.visits++%2===0){
            // Alternate between the shallow water left of the rock and the table.
            this.toX=-28;this.toY=148;
        }
        this.moving=true;this.phase=0;
    }
    meet(supper:boolean){this.travel(true,supper,true);}
    leave(supper:boolean){this.travel(false,supper);}
    tick(dt:number,dinner:number,event:number,supper:boolean,light:boolean){
        const i=this.i,dog=i===1,frog=i===2;
        const t=this.guestTime+=dt;
        const greeting=this.reaction>=0;
        let x=this.root.position.x,y=this.root.position.y;
        if(!greeting)this.phase+=dt;
        if(dinner<0&&!this.moving&&this.phase>=rests[i])this.travel(!this.going,supper);
        const delay=dinner>=0?[.32,0,.77][i]:0;
        const duration=pace[i]*(dinner>=0?.68:1);
        const u=ramp((this.phase-delay)/duration);
        const moving=this.moving&&u>0;
        if(moving){
            const p=frog?ramp((u-.23)/.62):smooth(u);
            x=this.fromX+(this.toX-this.fromX)*p;
            y=this.fromY+(this.toY-this.fromY)*p+arc(p)*(dog?11:3);
            this.face=this.toX>this.fromX?-1:1;
            if(u===1){this.moving=false;this.phase=0;}
        }
        if(supper)y=Math.min(y,40);
        this.root.setPosition(x,y);
        const rest=this.phase,steps=dog?4:3;
        const running=moving&&!greeting;
        const lean=!this.moving?arc(rest/1.15):0;
        const action=event-[1,0,1.76][i],cue=arc(action/1.25);
        const small=light?.32:1;
        let jump=frog&&moving?arc((u-.23)/.62):0;
        let crouch=frog&&moving?arc(u/.27)+arc((u-.83)/.17):0;
        let stride=running&&!frog?Math.sin(u*steps*2*Math.PI):0;
        let tilt=0,sniff=0,wave=0,wag=0,drift=0,depth=0;
        if(!this.moving)this.face=dog?1:frog?(this.going?1:-1):this.going?-1:1;
        if(dog){
            sniff=Math.max(!this.moving&&this.going?lean:0,cue);
            crouch=!this.moving?smooth((rest-.6)/.65):0;
            wag=running?.55:1;
            tilt=sniff*.08;
        }else if(frog){
            tilt=-.17*lean;
            jump=Math.max(jump,arc((action-.18)/.56));
            crouch=Math.max(crouch,arc(action/.2));wave=arc((action-.7)/.5);
        }else{
            sniff=!this.going?lean:0;
            wave=Math.max(cue,this.going&&!this.moving?lean*(.74+.25*Math.sin(rest*13)):0);
            tilt=wave*.13;
        }
        let heart=dinner<0?-1:(dinner-1.73-i*.23)/.98;
        if(greeting){
            const a=this.reaction+=dt;
            heart=a/1.21;
            if(dog){
                tilt=.34*arc(a/.7);sniff=0;
                const q=ramp((a-.49)/.98);
                drift=Math.sin(q*Math.PI*2)*20;depth=15*arc(q);
                stride=Math.sin(q*Math.PI*6);
                this.face=q<.25||q>.75?-1:1;
            }else if(frog){
                this.face=a<.2?1:-1;
                jump=arc((a-.14)/.54);
                drift=-12*arc((a-.12)/1.2);
                wave=arc((a-.58)/.79)*(.88+.12*Math.sin(16*a));crouch=arc(a/.17);
            }else{
                this.face=1;sniff=0;wave=arc(a/1.42)*(.87+.13*Math.sin(17*a));tilt=-.2*wave;
            }
            if(a>=1.48)this.clear();
        }
        this.depth=depth*small;this.drift=drift*small;this.jump=jump*small*(supper?16:35);this.dip=crouch*small;
        const torso=this.rig.skin.node;
        torso.setScale(this.face,1,1);torso.setPosition(this.drift,this.jump+this.depth);
        this.rig.pose(t,stride*small,tilt*small,sniff*small,wave*small,this.dip,jump*small,wag*small);
        this.shadow.setPosition(this.drift,this.depth);this.shadow.setScale(1-jump*.36,1-jump*.43,1);
        if(this.ripple){
            const q=this.moving?(u-.84)*.56:rest/.53;
            this.ripple.active=!light&&!supper&&y>135&&q>=0&&q<1;
            if(this.ripple.active)this.ripple.setScale(.7+q,.7+q,1);
        }
        this.wave.active=heart>0&&heart<1;
        if(this.wave.active){
            const k=Math.min(1,heart*6,(1-heart)*5);
            this.wave.setPosition(this.drift+19,91+heart*17+this.jump+this.depth);this.wave.setScale(k,k,1);
        }
    }
    locate(ox:number,oy:number,zoom:number,target=this.hit){
        target.x=ox+(this.root.position.x+this.drift)*zoom;
        target.y=oy+(this.root.position.y+this.jump+this.depth+39-this.dip*6)*zoom;
        return target;
    }
}
// A framed photo keeps the original seating. The live bank never mounts a
// second portrait, and only the current stage's walkers participate in input.
class Group {
    readonly root:Node;
    readonly frames:SpriteFrame[]=[];
    readonly walkers:Walker[]=[];
    private readonly actors:Node[]=[];
    private readonly shadows:Graphics;
    private readonly dishes:Graphics;
    private readonly clothNode:Graphics;
    private readonly lamps:Graphics;
    private stone?:SpriteFrame;
    private readonly saucer:Node;
    private plate?:Graphics;
    private toast=-1;
    private stage=-1;
    private cloth=-2;
    served=-1;
    private framed=false;
    private readonly heights=[15,6,22];
    private time=0;
    private next=6;
    private cooldown=0;
    private get view(){return this.root.parent!.parent!;}
    supper=false;
    constructor(parent:Node,theme:NaiwaTheme,frames?:SpriteFrame[]){
        const root=this.root=uiNode(parent,'Tableau');
        this.lamps=uiNode(root,'Lights').addComponent(Graphics);
        if(frames){lanterns(this.lamps);this.lamps.node.setPosition(0,77);}
        this.lamps.node.active=false;
        this.shadows=uiNode(root,'Shadows').addComponent(Graphics);
        if(frames){
            for(const i of [2,0,1])this.walkers[i]=new Walker(root,i,frames[i]);
        }else for(const [rank,r] of [[6,55],[5,62],[8,56]] as const){
            const actor=uiNode(root,'Guest');this.actors.push(actor);
            this.frames.push(theme.mountPortrait(actor,rank,r,false,false).spriteFrame!);
        }
        this.clothNode=uiNode(root,'CheckeredCloth').addComponent(Graphics);
        this.dishes=uiNode(root,'Food').addComponent(Graphics);
        this.saucer=uiNode(root,'Saucer');
        const g=this.saucer.addComponent(Graphics);
        oval(g,0,-2,14,6,'#964828');oval(g,0,0,14,6,cream);oval(g,0,0,10,4,'#C7DED0');
        this.saucer.active=false;
    }
    // Crop the flat top of the same river stone from the loaded valley texture.
    // The low seat is behind the frog and its foot shadow, never a new download.
    private mountSeat(){
        const texture=this.view.getChildByPath('Landscape/Dairy')?.getComponent(Sprite)?.spriteFrame?.texture;
        if(!texture)return;
        const seat=uiNode(this.root,'RiverSeat');seat.setSiblingIndex(1);
        seat.setPosition(0,-22);seat.getComponent(UITransform)!.setContentSize(57,20);
        seat.addComponent(Mask).type=Mask.Type.GRAPHICS_ELLIPSE;
        const slab=uiNode(seat,'Stone').addComponent(Sprite);
        const f=this.stone=new SpriteFrame();f.texture=texture;f.packable=false;
        f.rect=new Rect(605,1286,64,30);f.originalSize=new Size(64,30);
        slab.sizeMode=Sprite.SizeMode.CUSTOM;slab.spriteFrame=f;
        slab.node.getComponent(UITransform)!.setContentSize(57,20);
    }
    dispose(){if(this.stone&&isValid(this.stone))this.stone.destroy();}
    cheer(){
        if(this.toast>=0)return;
        this.toast=0;
        for(const w of this.walkers)if(w.root.active)w.meet(this.supper);
    }
    stopCheers(){
        if(this.toast>=0)for(const w of this.walkers)if(w.root.active)w.leave(this.supper);
        this.toast=-1;this.next=this.time+6;
        for(const w of this.walkers)w.clear();
        this.saucer.active=false;
        if(this.plate)this.plate.node.setPosition(0,0);
    }
    refresh(stage:number,cloth:number,framed=false,served=-1,lit=false){
        this.lamps.node.active=lit;
        if(stage!==this.stage||this.cloth!==cloth){
            this.clothNode.clear();
            if(cloth>=0||stage)tablecloth(this.clothNode,Math.max(0,cloth));
        }
        if(stage!==this.stage||this.cloth!==cloth||this.served!==served){
            this.served=served;this.cloth=cloth;
            clearGlyphs(this.dishes);feast(this.dishes,stage,served,this.walkers.length>0);
            if(served>=0){
                const plate=this.plate??=uiNode(this.root,'DishOfTheDay').addComponent(Graphics);
                plate.node.active=true;plate.clear();clearGlyphs(plate);
                dish(plate,0,stage?-53:-50,served,stage ? .74 : 1.02);
            }else if(this.plate)this.plate.node.active=false;
        }
        if(this.stage===stage&&this.framed===framed)return;
        this.framed=framed;
        this.stage=stage;this.shadows.clear();
        if(this.walkers.length){
            this.walkers.forEach((w,i)=>w.root.active=i<stage);
            return;
        }
        const xs=framed&&stage===3?[-68,64,0]:picnicSeats(stage);
        for(let i=0;i<3;i++){
            const a=this.actors[i];a.active=i<xs.length;if(!a.active)continue;
            const s=framed&&stage>=2?(i===1?.78:.9):1;
            this.heights[i]=(i===1?38:i===2?54:47)*s-32;
            a.setScale(s,s,1);a.setPosition(xs[i],this.heights[i]);
            oval(this.shadows,xs[i],-32,s*(i===1?40:27),6,'#524829',111);
        }
    }
    touches(ui:FarmUI){
        this.locate();
        for(const walker of this.walkers){
            if(!walker.root.active)continue;
            const {id,x,y,w,h}=walker.hit;
            ui.area(id,x,y,w,h,()=>walker.greet());
        }
    }
    private locate(buttons?:Hotspot[]){
        const world=this.view,zoom=world.scale.x;
        const x=world.position.x+PICNIC_SITE.x*zoom,y=world.position.y+PICNIC_SITE.y*zoom;
        for(const w of this.walkers){
            if(!w.root.active)continue;
            const hit=buttons?.find(b=>b.id===w.id);
            w.locate(x,y,zoom*PICNIC_SITE.scale,hit);
        }
    }
    walk(dt:number,buttons?:Hotspot[]){
        if(this.stage===3&&!this.stone)this.mountSeat();
        const light=lightMotion();
        this.cooldown+=dt;
        if(this.cooldown<(light?.10:buttons?0:.08))return;
        dt=this.cooldown;this.cooldown=0;
        this.time+=dt;
        if(this.toast>=0){
            this.toast+=dt;
            if(this.toast>=4.14)this.stopCheers();
            else{
                if(this.plate)this.plate.node.setPosition(0,light?0:38*(1-ramp(this.toast/.34)**2));
                const set=ramp((this.toast-1.25)/.82);
                this.saucer.active=this.stage>0&&set>0;
                if(this.saucer.active)this.saucer.setPosition(-62+27*set,-15-46*set+12*arc(set));
            }
        }
        const event=this.stage===3&&this.toast<0?this.time-this.next:-1;
        if(event>3.6)this.next=this.time+14;
        for(const w of this.walkers)if(w.root.active)w.tick(dt,this.toast,event,this.supper,light);
        const cloth=this.clothNode.node,tidy=this.stage&&!light?this.walkers[0].tidy:0;
        cloth.angle=tidy*1.7;cloth.setPosition(0,tidy*(4+Math.sin(this.time*16)*2));
        if(buttons)this.locate(buttons);
    }
    animate(t:number,bounce:number){
        for(let i=0;i<3;i++){
            const a=this.actors[i];if(!a.active)continue;
            const dy=Math.max(0,Math.sin((bounce-.07*i)*Math.PI*3));
            a.setPosition(a.position.x,this.heights[i]+1.2*Math.sin(t*3+i)+
                (bounce>.07*i&&bounce<.07*i+1/3?dy*10:0));
        }
    }
}

export class FarmPicnic {
    readonly bank:Node;
    private readonly worldDecor:FarmDecor;
    private readonly garden:Node;
    private readonly cardDecor:FarmDecor;
    private readonly small:Group;
    private readonly basketNode:Node;
    private key='';
    private readonly overlay:Node;
    private readonly curtain:Node;
    private readonly photo:Node;
    private readonly portrait:Group;
    private readonly matte:Graphics;
    private readonly stamp:Label;
    private readonly message:Label;
    private readonly subtitle:Label;
    private readonly dust:Node[]=[];
    private frame:SpriteFrame|null=null;
    private loading=false;
    private retryAfter=0;
    private disposed=false;
    private time=0;
    private tableAvailable=false;
    touches(ui:FarmUI){this.small.touches(ui);}
    cheer(){this.small.cheer();}
    stopCheers(){this.small.stopCheers();}
    get hasDish(){return this.small.served>=0;}
    get hasTable(){return this.bank.active&&this.tableAvailable;}
    constructor(world:Node,parent:Node,theme:NaiwaTheme){
        this.bank=uiNode(world,'RiverPicnic');
        this.garden=uiNode(this.bank,'Riverside');
        this.worldDecor=new FarmDecor(this.garden,false);
        this.basketNode=uiNode(this.bank,'Invite');
        this.basketNode.setPosition(-45,120);this.basketNode.addComponent(Graphics);
        const overlay=this.overlay=uiNode(parent,'PicnicAlbum');overlay.active=false;
        this.curtain=uiNode(overlay,'Darken');
        const c=this.curtain.addComponent(Graphics);c.fillColor=paint('#103724',172);c.rect(-1240,-1400,2480,2800);c.fill();
        const photo=this.photo=uiNode(overlay,'Memory');
        this.matte=photo.addComponent(Graphics);
        const pic=uiNode(photo,'Grove');this.picture=pic.addComponent(Sprite);
        this.picture.sizeMode=Sprite.SizeMode.CUSTOM;
        pic.getComponent(UITransform)!.setContentSize(312,208);
        this.cardDecor=new FarmDecor(photo,true);
        this.portrait=new Group(photo,theme);
        this.small=new Group(this.bank,theme,this.portrait.frames);
        this.small.root.setScale(PICNIC_SITE.scale,PICNIC_SITE.scale,1);
        this.small.root.setPosition(PICNIC_SITE.x,PICNIC_SITE.y);
        this.stamp=label(photo,'',0,-126,317,19);
        this.message=label(overlay,'',0,214,340,26,cream);
        this.subtitle=label(overlay,'',0,-194,344,16,cream);
        for(let i=0;i<14;i++){
            const n=uiNode(overlay,'FallingPetal'),g=n.addComponent(Graphics);
            oval(g,0,0,3,6,['#FFCE3E','#FF9D80','#EFFB83',cream][i%4]);this.dust.push(n);
        }
        this.load();
    }
    private readonly picture:Sprite;
    load(){
        if(this.frame||this.disposed||this.loading||Date.now()<this.retryAfter)return;
        this.loading=true;
        picnicTexture(tex=>{
            this.loading=false;
            if(!tex){this.retryAfter=Date.now()+15000;return;}
            if(this.disposed||!isValid(this.photo))return;
            const f=this.frame=new SpriteFrame();f.texture=tex;f.packable=false;this.picture.spriteFrame=f;
        });
    }
    dispose(){this.disposed=true;this.small.dispose();if(this.frame&&isValid(this.frame))this.frame.destroy();}
    refresh(stage:number,ready:boolean,guest:boolean,mode:'off'|'card'|'tour'|'yard'|'supper',replay:boolean,styles:readonly number[],served=-1,lit=false){
        this.bank.active=!guest&&mode!=='card';
        this.small.supper=mode==='supper';
        this.tableAvailable=stage>0||styles[0]>=0||lit||mode==='yard';
        if(!guest){
            this.worldDecor.set(styles);
            this.small.refresh(stage,styles[0],false,served,lit);
            this.placeOnBank();
        }
        const key=stage+'-'+ready;
        if(!guest&&key!==this.key){
            this.key=key;
            const b=this.basketNode.getComponent(Graphics)!;b.clear();
            dot(b,0,-1,20,brown);dot(b,0,1,19,cream);
            basket(b,0,2,.96,stage===1?1:stage===2?2:0);
            if(ready){dot(b,14,16,6,cream);dot(b,14,16,4.7,red);}
        }
        const tour=mode==='tour';
        this.overlay.active=tour||mode==='card';if(!this.overlay.active)return;
        this.load();this.curtain.active=this.message.node.active=this.subtitle.node.active=this.stamp.node.active=tour;
        for(const n of this.dust)n.active=tour;
        const g=this.matte;g.clear();
        fillBox(g,0,tour?-20:-1,328,tour?271:221,10,'#B07138');
        fillBox(g,0,tour?-18:0,326,tour?266:219,10,'#FFFEF4');
        fillBox(g,0,0,312,208,2,'#BEEBE8');fillBox(g,0,-51,312,106,1,'#BEDF6B');
        this.photo.setPosition(0,tour?22:96);this.photo.setScale(1,1,1);this.photo.angle=0;
        this.cardDecor.set(styles);
        // The completed picnic shows today's plate. Preserve the original
        // three milestone photos when replaying the first picnic.
        this.portrait.refresh(stage,styles[0],styles[1]>=0||styles[2]>=0,!tour&&stage===3?served:-1);
        if(tour){
            this.message.string=['','奶兔铺好了桌布','奶狗带来了番茄','奶家伙伴，到齐啦！'][stage];
            this.stamp.string=['','第一篮萝卜  ·  1 / 3','河边的午餐  ·  2 / 3','我们的第一场野餐'][stage];
            this.subtitle.string=(replay?'手记回放':'已存入手记')+'    ·    轻触返回';
            this.overlay.active=false;
        }
    }
    private placeOnBank(){
        const w=this.bank.parent!;
        this.basketNode.active=signsVisible(w.position.y,w.scale.y);
        this.garden.active=picnicVisible(w.position.y,w.scale.y);
        this.small.root.active=this.hasTable&&this.garden.active;
    }
    tick(dt:number,tourTime:number|null,buttons?:Hotspot[],held=false){
        const t=this.time+=Math.min(.06,dt);
        this.basketNode.setPosition(-45,120+Math.sin(t*3)*1.6);
        this.placeOnBank();
        if(!held&&this.bank.activeInHierarchy&&this.small.root.active){
            this.worldDecor.tick(t);
            this.small.walk(Math.min(.12,dt),buttons);
        }
        if(tourTime!==null){
            const a=tourTime-.53;
            this.overlay.active=a>=0&&tourTime<=2.32;
            if(!this.overlay.active)return;
            const q=Math.min(1,a/.2),s=.83+.17*(1-(1-q)**3);
            this.photo.setScale(s,s,1);this.photo.angle=(1-q)*-5;
            this.portrait.animate(t,a);
            for(let i=0;i<this.dust.length;i++){
                const n=this.dust[i];n.angle=i*51+140*a;
                n.setPosition((i%2?-1:1)*(125+48*Math.sin(i*11.3+a*4)),245-((a*144+79*i)%500));
            }
        }else if(this.overlay.active)this.portrait.animate(t,-1);
    }
}
