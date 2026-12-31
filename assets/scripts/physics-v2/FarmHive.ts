import {Graphics,Node,Rect,Size,Sprite,SpriteFrame,UITransform} from 'cc';
import type {Point} from '../ui/TouchInput';
import {uiNode} from '../render/UIPrimitives';
import {dot,oval} from './FarmArt';
import {orchardTexture} from './FarmAssets';
import {type Farm,LIVESTOCK,penOf} from './FarmCore';
import {glyph,clearGlyphs,harvestArt} from './FarmGlyphs';
import type {FarmLens} from './FarmLens';
import type {Familiarity} from './FarmFriendship';
import {lightMotion} from './FarmMotion';

export const apiary=LIVESTOCK.findIndex(a=>a.id==='bee');

// An owned hive is part of the flower bank, in the same coordinate system
// as the garden. It never creates a second pen, clock or inventory.
export class FarmHive {
    private readonly root:Node;
    private readonly glow:Graphics;
    private readonly bed:Graphics;
    private readonly sign:Graphics;
    private readonly swarm:Node[]=[];
    private readonly frames:SpriteFrame[]=[];
    private loading=false;
    private disposed=false;
    private visible=false;
    private state=-1;
    private wanted=0;
    private painted=false;
    private elapsed=0;
    private marked=0;
    private retry=0;
    private readonly cue={rank:0 as Familiarity,milestone:false,left:0,duration:0};
    constructor(parent:Node){
        const root=this.root=uiNode(parent,'FlowerBank');
        root.setPosition(-141,-234);root.active=false;
        this.glow=uiNode(root,'FlowerLight').addComponent(Graphics);
        oval(this.glow,0,4,34,11,'#FFE465',225);this.glow.node.active=false;
        this.bed=uiNode(root,'Sunflowers').addComponent(Graphics);
        oval(this.bed,1,3,26,7,'#413118',98);
        this.sign=uiNode(root,'Honey').addComponent(Graphics);
    }
    private load(){
        if(this.loading||this.frames.length||this.retry<0||Date.now()<this.retry)return;
        this.loading=true;
        orchardTexture('meadow-friends',tex=>{
            if(this.disposed)return;
            this.loading=false;
            if(!tex){
                // Keep the honey jar usable even after both requests fail.
                this.retry=this.retry?-1:Date.now()+2500;
                this.root.active=this.visible&&this.painted;return;
            }
            this.retry=0;
            const part=(name:string,u:number,v:number,w:number,h:number,x:number,y:number,k:number)=>{
                const frame=new SpriteFrame();
                this.frames.push(frame);frame.texture=tex;frame.packable=false;
                frame.rect=new Rect(u,v,w,h);frame.originalSize=new Size(w,h);
                const sprite=uiNode(this.root,name).addComponent(Sprite);
                sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.spriteFrame=frame;
                sprite.node.getComponent(UITransform)!.setContentSize(w*k,h*k);
                sprite.node.setPosition(x,y);return sprite.node;
            };
            // Split around the bee at the eaves to preserve the original roof.
            const k=.36;
            part('HoneyBox',168,84,111,105,0,105*k/2,k);
            part('Eaves',168,48,87,36,-12*k,123*k,k);
            for(let i=0;i<3;i++)this.swarm.push(part('Scout',258,34,45,47,0,0,i===0?.34:.27));
            this.sign.node.setSiblingIndex(this.root.children.length-1);
            this.root.active=this.visible;this.painted=false;this.tick(0);
        });
    }
    show(f:Farm,now:number,land:boolean){
        const p=land&&apiary>=0?penOf(f,apiary):null;
        if(!p?.owned){this.hide();return;}
        if(!this.visible&&this.retry<0)this.retry=0;
        this.visible=true;this.load();
        this.wanted=!p.readyAt?0:p.readyAt>now?1:2;
        this.paint();
        this.root.active=this.frames.length>0||this.painted&&!!this.retry;
    }
    private paint(){
        const state=this.wanted;
        if(!harvestArt.loaded||this.state===state&&this.painted)return;
        if(!this.painted){
            clearGlyphs(this.bed);
            glyph(this.bed,14,-22,13,27);glyph(this.bed,15,21,10,20);
            if(!this.frames.length)glyph(this.bed,28,0,19,42);
            this.painted=true;
        }
        this.state=state;
        const g=this.sign;g.clear();clearGlyphs(g);
        if(state!==1){
            dot(g,38,24,17,state?'#EB9827':'#638C49');dot(g,38,25,15,'#FFF8D9');
            glyph(g,state?28:14,38,25,25);
        }
    }
    hit(p:Point,l:FarmLens){
        if(!this.root.active)return false;
        const x=(p.x-l.x)/l.zoom-this.root.position.x,y=(p.y-l.y)/l.zoom-this.root.position.y;
        return Math.abs(x)<26&&y>=-4&&y<=49||this.state!==1&&Math.hypot(x-38,y-25)<21;
    }
    press(on:boolean){this.glow.node.active=on;this.root.setScale(on?.96:1,on?.96:1,1);}
    focus(){this.marked=1.6;}
    bond(rank:Familiarity,milestone:boolean){
        const c=this.cue;
        c.rank=rank;c.milestone=milestone;
        c.left=c.duration=milestone?.78:rank?.61:.34;
        this.tick(0);
    }
    tick(dt:number){
        if(!this.visible)return;
        if(this.retry>0&&!this.loading&&Date.now()>=this.retry)this.load();
        if(!this.painted&&harvestArt.loaded){this.paint();if(this.retry)this.root.active=true;}
        if(!this.root.active)return;
        if(this.marked>0){
            this.marked=Math.max(0,this.marked-dt);
            this.glow.node.active=this.marked>0;
        }
        const c=this.cue,low=lightMotion();
        if(c.left>0){
            c.left=Math.max(0,c.left-dt);
            if(!c.left)c.milestone=false;
            this.glow.node.active=c.left>0&&(low||c.milestone)||this.marked>0;
        }
        if(low&&dt>0)return;
        const t=c.left?1-c.left/c.duration:0,weight=Math.sin(Math.PI*t);
        this.elapsed+=Math.min(.06,dt);
        for(let i=0;i<this.swarm.length;i++){
            const n=this.swarm[i],a=this.elapsed*(1.45+i*.17)+i*2.1;
            // Short lift, gathering at the flowers, then a ring above the roof.
            let x=Math.sin(a)*30,y=31+14*Math.cos(a)+6*Math.sin(2*a+i);
            if(weight){
                const b=2.1*i+(c.rank===2?t*6.28:0);
                const radius=c.rank===2?(c.milestone?29:21):11;
                if(c.rank)x+=(radius*Math.cos(b)-(c.rank===1?19:0)-x)*weight;
                y+=(c.rank?(c.rank===1?28:43)+radius*.48*Math.sin(b)-y:8)*weight;
            }
            n.setPosition(x,y);n.setScale(Math.cos(a)>0?-1:1,1,1);
        }
    }
    hide(){this.cue.left=0;this.cue.milestone=false;this.visible=this.root.active=false;this.marked=0;this.press(false);}
    dispose(){this.disposed=true;this.hide();this.root.destroy();for(const f of this.frames)f.destroy();}
}
