import {clearGlyphs} from './FarmGlyphs';
import {PICNIC_SITE,picnicSeats,picnicVisible,signsVisible} from './FarmLens';
import {Graphics,Node,Label,Sprite,SpriteFrame,UITransform,isValid} from 'cc';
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
function feast(g:Graphics,stage:number,cloth:number,served:number){
    g.clear();
    if(cloth>=0||stage)tablecloth(g,Math.max(0,cloth));
    if(!stage){
        if(served<0)basket(g,0,-57,1.47,0);
        return;
    }
    basket(g,-65,-51,1.28,0);
    for(let i=0;i<2;i++){
        const x=i===0?61:0,y=i===0?-53:-62;
        if(i===1&&served>=0)continue;
        oval(g,x,y-3,24,11,'#B75635');oval(g,x,y,24,11,cream);oval(g,x,y,19,8,'#AFD4BD');
        if(stage>=i+2){
            for(let j=0;j<3;j++)cropIcon(g,x+(j-1)*11,y+(j===1?10:5),i+1,24);
        }
    }
    if(stage>=2)for(const x of [-29,31]){
        fillBox(g,x,-43,12,19,4,'#F6F5D7');fillBox(g,x,-44,9,13,3,'#EDAC30');
        oval(g,x,-36,6,2,cream);line(g,x,-38,x+3,-28,red,1.7);
    }
}
// One representation for both the miniature in the village and the full album.
class Group {
    readonly root:Node;
    private readonly actors:Node[]=[];
    private readonly shadows:Graphics;
    private readonly dishes:Graphics;
    private plate?:Graphics;
    private readonly hearts:Node[]=[];
    private toast=-1;
    private stage=-1;
    private cloth=-2;
    private served=-1;
    private lit=false;
    private framed=false;
    private readonly heights=[15,6,22];
    constructor(parent:Node,theme:NaiwaTheme){
        const root=this.root=uiNode(parent,'Tableau');
        this.shadows=uiNode(root,'Shadows').addComponent(Graphics);
        for(const [rank,r] of [[6,55],[5,62],[8,56]] as const){
            const actor=uiNode(root,'Guest');this.actors.push(actor);
            theme.mountPortrait(actor,rank,r,false,false);
        }
        this.dishes=uiNode(root,'Food').addComponent(Graphics);
    }
    cheer(){this.toast=0;}
    stopCheers(){
        this.toast=-1;
        for(const heart of this.hearts)heart.active=false;
        if(this.plate)this.plate.node.setPosition(0,0);
    }
    private heart(i:number){
        if(this.hearts[i])return this.hearts[i];
        const n=uiNode(this.root,'SupperHeart');
        const g=n.addComponent(Graphics);
        for(const [s,c] of [[1.22,cream],[1,'#EE5150']] as const){
            g.fillColor=paint(c);g.moveTo(0,-10*s);
            g.bezierCurveTo(-21*s,3*s,-7*s,16*s,0,7*s);
            g.bezierCurveTo(7*s,16*s,21*s,3*s,0,-10*s);g.fill();
        }
        oval(g,-5,4,2,1.5,'#FFE8D0');
        this.hearts[i]=n;
        return n;
    }
    refresh(stage:number,cloth:number,framed=false,served=-1,lit=false){
        if(stage!==this.stage||this.cloth!==cloth||this.served!==served||this.lit!==lit){
            this.served=served;this.cloth=cloth;feast(this.dishes,stage,cloth,served);
            if(served>=0){
                const plate=this.plate??=uiNode(this.root,'DishOfTheDay').addComponent(Graphics);
                plate.node.active=true;plate.clear();clearGlyphs(plate);
                dish(plate,0,stage?-53:-50,served,stage ? .74 : 1.02);
            }else if(this.plate)this.plate.node.active=false;
            this.lit=lit;
            if(lit)lanterns(this.dishes);
        }
        if(this.stage===stage&&this.framed===framed)return;
        this.framed=framed;
        this.stage=stage;this.shadows.clear();
        const xs=framed&&stage===3?[-68,64,0]:picnicSeats(stage);
        for(let i=0;i<3;i++){
            const a=this.actors[i];a.active=i<xs.length;if(!a.active)continue;
            const s=framed&&stage>=2?(i===1?.78:.9):1;
            this.heights[i]=(i===1?38:i===2?54:47)*s-32;
            a.setScale(s,s,1);a.setPosition(xs[i],this.heights[i]);
            oval(this.shadows,xs[i],-32,s*(i===1?40:27),6,'#524829',111);
        }
    }
    animate(t:number,bounce:number,dt=0){
        if(this.toast>=0){
            this.toast+=dt;
            if(this.toast>=1.4)this.stopCheers();
            else{
                // A single visual clock. Replaying the greeting cannot reissue a meal.
                const drop=Math.min(1,this.toast/.34);
                if(this.plate)this.plate.node.setPosition(0,38*(1-drop*drop));
                bounce=this.toast-.26;
                for(let i=0;i<this.actors.length;i++){
                    const actor=this.actors[i],heart=this.heart(i);
                    const progress=(bounce-i*.09)/.88;
                    heart.active=actor.active&&progress>0&&progress<1;
                    if(!heart.active)continue;
                    const s=Math.min(1,progress*6,(1-progress)*4);
                    heart.setScale(s,s,1);
                    heart.setPosition(actor.position.x+9*Math.sin(progress*5+i),2*this.heights[i]+49+progress*29);
                }
            }
        }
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
    cheer(){this.small.cheer();}
    stopCheers(){this.small.stopCheers();}
    get hasTable(){return this.bank.active&&this.tableAvailable;}
    constructor(world:Node,parent:Node,theme:NaiwaTheme){
        this.bank=uiNode(world,'RiverPicnic');
        this.garden=uiNode(this.bank,'Riverside');
        this.worldDecor=new FarmDecor(this.garden,false);
        this.small=new Group(this.bank,theme);
        this.small.root.setScale(PICNIC_SITE.scale,PICNIC_SITE.scale,1);
        this.small.root.setPosition(PICNIC_SITE.x,PICNIC_SITE.y);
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
    dispose(){this.disposed=true;if(this.frame&&isValid(this.frame))this.frame.destroy();}
    refresh(stage:number,ready:boolean,guest:boolean,mode:'off'|'card'|'tour'|'yard',replay:boolean,styles:readonly number[],served=-1,lit=false){
        this.bank.active=!guest;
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
    tick(dt:number,tourTime:number|null){
        const t=this.time+=Math.min(.06,dt);
        this.basketNode.setPosition(-45,120+Math.sin(t*3)*1.6);
        this.placeOnBank();
        if(this.bank.active&&this.small.root.active){
            this.worldDecor.tick(t);
            this.small.animate(t,tourTime??-1,Math.min(.06,dt));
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
