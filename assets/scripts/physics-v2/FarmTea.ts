import {assetManager,Graphics,isValid,Node,Sprite,SpriteFrame,Texture2D,UITransform} from 'cc';
import {picnicTexture} from './FarmAssets';
import {fillBox,paint,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {dot,oval} from './FarmArt';
import {tablecloth} from './FarmDecor';
import {dish} from './FarmDishes';

const honey='#FFB234',milk='#FFF7D5',light='#FFFFAB',bronze='#8B4C24';
function star(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);
    g.moveTo(x,y+r);
    for(let i=1;i<10;i++){
        const a=i*Math.PI/5,d=i%2?r*.52:r;
        g.lineTo(x+Math.sin(a)*d,y+Math.cos(a)*d);
    }
    g.close();g.fill();
}

// Keeps the centre of the portrait open for the taller characters.
export function lanterns(g:Graphics){
    const cord=(x:number)=>89+12*(x/154)**2;
    g.lineWidth=1.8;g.strokeColor=paint(bronze);
    g.moveTo(-154,cord(154));g.quadraticCurveTo(0,77,154,cord(154));g.stroke();
    for(let i=-5;i<=5;i++){
        const x=i*27,y=cord(x);
        if(Math.abs(i)===4||Math.abs(i)===5){
            const h=Math.abs(i)===5?31:14;
            g.moveTo(x,y);g.lineTo(x,y-h);g.stroke();
            oval(g,x,y-h,16,16,light,66);
            star(g,x,y-h,12,bronze);star(g,x,y-h,10,honey);star(g,x,y-h+1,6,light);
        }else{
            dot(g,x,y-2,3.8,bronze);dot(g,x,y-2,2.6,i%2?milk:honey);
        }
    }
}

function teaSet(g:Graphics,rounds:number){
    g.clear();
    tablecloth(g,2);
    // Amber teapot, porcelain cups and two seasonal plates.
    dish(g,-58,-51,[0,2,4][rounds%3],.60);
    dish(g,58,-51,rounds%2?3:5,.59);
    for(const d of [-1,1]){
        const x=d*31;
        oval(g,x,-65,10,4,bronze);oval(g,x,-63,10,4,milk);
        dot(g,x+7*d,-57,3.4,milk);dot(g,x+7*d,-57,1.7,bronze);
        fillBox(g,x,-58,14,12,5,milk);
        oval(g,x,-54,7,3,milk);oval(g,x,-54,5,2,'#C76627');
    }
    oval(g,1,-59,21,6,'#1F1635',155);
    for(const [r,c] of [[3.5,bronze],[2,honey]] as const){
        g.strokeColor=paint(c);g.lineWidth=r*2;
        g.moveTo(10,-42);g.bezierCurveTo(25,-32,23,-53,12,-52);g.stroke();
        g.moveTo(-10,-50);g.quadraticCurveTo(-18,-49,-19,-39);g.lineTo(-22,-38);g.stroke();
    }
    oval(g,0,-47,16,14,bronze);oval(g,0,-47,14,12,honey);
    oval(g,0,-44,13,10,milk);star(g,0,-46,7,'#F29023');
    oval(g,0,-36,12,5,bronze);oval(g,0,-35,10,3,honey);
    dot(g,0,-31,3.3,bronze);dot(g,0,-30,2.2,light);
}

const seats=[[-82,15],[83,6],[0,22]];
export class FarmTea {
    private readonly root:Node;
    private readonly photo:Sprite;
    private readonly guests:Sprite[]=[];
    private readonly treats:Graphics;
    private readonly sparks:Node[]=[];
    private frame:SpriteFrame|null=null;
    private loading=false;
    private disposed=false;
    private mask=-1;
    private lit=false;
    private round=-1;
    private t=0;
    constructor(parent:Node,theme:NaiwaTheme){
        const root=this.root=uiNode(parent,'TeaCard');
        root.setPosition(0,123);root.active=false;
        const edge=root.addComponent(Graphics);
        fillBox(edge,0,0,316,210,10,'#BF772C');
        fillBox(edge,0,1,313,206,9,'#FFF0A6');
        fillBox(edge,0,1,308,202,8,milk);
        fillBox(edge,0,1,300,200,4,'#384372');
        this.photo=uiNode(root,'MoonGarden').addComponent(Sprite);
        this.photo.sizeMode=Sprite.SizeMode.CUSTOM;
        this.photo.node.getComponent(UITransform)!.setContentSize(300,200);
        this.photo.node.setPosition(0,1);
        const ground=uiNode(root,'Candlelight').addComponent(Graphics);
        oval(ground,0,-45,135,45,light,35);
        for(const [i,rank] of ([6,5,8] as const).entries()){
            const n=uiNode(root,'Guest');
            const s=theme.mountPortrait(n,rank,[55,62,56][i],false,false);
            n.setPosition(seats[i][0],seats[i][1]);this.guests.push(s);
            oval(ground,seats[i][0],-32,i===1?38:25,6,'#110F33',150);
        }
        this.treats=uiNode(root,'TeaSet').addComponent(Graphics);
        for(let i=0;i<12;i++){
            const n=uiNode(root,'Firefly'),g=n.addComponent(Graphics);
            oval(g,0,0,5,5,honey,85);
            if(i%3)dot(g,0,0,1.7,light);
            else star(g,0,0,4.5,milk);
            this.sparks.push(n);
        }
    }
    private load(){
        if(this.frame||this.loading)return;
        this.loading=true;
        const complete=(tex:Texture2D|null,night:boolean)=>{
            this.loading=false;
            if(!tex||this.disposed||!isValid(this.root))return;
            const frame=this.frame=new SpriteFrame();
            frame.texture=tex;frame.packable=false;
            this.photo.spriteFrame=frame;
            if(!night)this.photo.color=paint('#828BD1');
        };
        const fallback=()=>picnicTexture(tex=>complete(tex,false));
        const bundle=assetManager.getBundle('naiwa-characters');
        if(!bundle){fallback();return;}
        bundle.load('tea-lights/texture',Texture2D,(err,tex)=>{
            if(this.disposed||!isValid(this.root))return;
            if(err||!tex)fallback();else complete(tex,true);
        });
    }
    refresh(show:boolean,mask:number,lit:boolean,rounds:number){
        if(this.disposed)return;
        const entering=!this.root.active;
        this.root.active=show;
        if(!show)return;
        if(entering)this.load();
        if(this.round!==rounds){
            this.round=rounds;
            teaSet(this.treats,rounds);
        }
        const seated=lit?7:mask;
        if(!entering&&this.mask===seated&&this.lit===lit)return;
        this.mask=seated;this.lit=lit;this.t=0;
        for(let i=0;i<3;i++)this.guests[i].color=seated&(1<<i)?paint('#FFFFFF'):paint('#BDD4FF',132);
        for(const n of this.sparks)n.active=lit;
        this.tick(0);
    }
    tick(dt:number){
        if(this.disposed||!this.root.active)return;
        const t=this.t+=Math.min(.05,dt);
        for(let i=0;i<3;i++){
            const a=t-i*.13;
            const dy=this.lit&&a>0&&a<.45?Math.sin(a*Math.PI/.45)*9:0;
            const idle=this.mask&(1<<i)?Math.sin(2.7*t+i)*1.1:0;
            this.guests[i].node.parent!.setPosition(seats[i][0],seats[i][1]+dy+idle);
        }
        if(!this.lit)return;
        for(let i=0;i<this.sparks.length;i++){
            const n=this.sparks[i],p=(i*.373+t*.147)%1,s=Math.sin(p*Math.PI);
            n.setPosition((i%2?1:-1)*(42+(i*43%94))+7*Math.sin(i+t*2),-50+p*138);
            n.setScale(s,s,1);
        }
    }
    dispose(){
        this.disposed=true;
        if(isValid(this.root))this.root.destroy();
        if(this.frame&&isValid(this.frame))this.frame.destroy();
    }
}
