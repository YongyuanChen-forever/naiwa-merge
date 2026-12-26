import {Graphics,Node,Sprite,SpriteFrame,UITransform,Rect,Size,isValid} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {areaLevel,type Farm} from './FarmCore';
import {FarmLens,PAINT_ORDER,signsVisible,hostVisible} from './FarmLens';
import {dot,oval,plot} from './FarmArt';
import {hitsCrop} from './FarmCrops';
import {FarmCareFx} from './FarmCareFx';
import {orchardTexture} from './FarmAssets';
import {FarmBreeze} from './FarmBreeze';
import {FarmCompanion} from './FarmCompanion';

export class FarmScene {
    readonly lens=new FarmLens();
    readonly world:Node;
    private readonly guide:Node;
    private readonly painted:{plant:Farm['plots'][number],at:number}[]=[];
    private readonly foreground=(i:number,x:number,y:number)=>{
        const tile=this.painted[i];
        return !!tile?.plant&&hitsCrop(x,y,tile.plant,tile.at,this.lens.grid.large);
    };
    at(p:{x:number;y:number}){
        const hit=this.lens.at(p,this.foreground);
        return this.visiting&&hit===this.lens.count?null:hit;
    }
    private readonly people:Node[]=[];
    private readonly plots:Graphics[]=[];
    private readonly fieldLayer:Node;
    private readonly keys:string[]=[];
    private readonly signs:Node[]=[];
    private visiting=false;
    private readonly shimmer:Node[]=[];
    private readonly butterflies:Node[]=[];
    private readonly frames:SpriteFrame[]=[];
    private readonly shade:Node;
    private elapsed=0;
    private readonly effects:FarmCareFx;
    private readonly breeze:FarmBreeze;
    readonly companion:FarmCompanion;
    private readonly focus:Node;
    private stopped=false;
    private loading=false;
    ready=false;
    constructor(parent:Node,theme:NaiwaTheme){
        const fallback=uiNode(parent,'Meadow').addComponent(Graphics);
        fillBox(fallback,0,0,2400,2600,1,'#88B545');fillBox(fallback,0,757,2400,1200,1,'#96DCFF');
        const world=this.world=uiNode(parent,'MilkValley');
        this.scenery=uiNode(world,'Landscape');
        this.breeze=new FarmBreeze(world);
        this.load();
        const guide=this.guide=uiNode(world,'VillageGuide');
        const shadow=uiNode(guide,'Footprints').addComponent(Graphics);
        oval(shadow,2,106,21,5,'#4E571E',104);
        const farmer=uiNode(guide,'Gardener');
        for(const rank of [6,5,8] as const)this.people.push(theme.mountPortrait(farmer,rank,34,false,false).node);
        this.companion=new FarmCompanion(farmer,shadow.node);
        for(const [x,text] of [[-106,'仓库'],[118,'种子店']] as const){
            const sign=uiNode(world,'VillageSign');this.signs.push(sign);sign.setPosition(x,115);
            const g=sign.addComponent(Graphics),w=text.length===2?66:79;
            fillBox(g,0,-1,w+5,29,12,'#793F1F');fillBox(g,0,1,w+3,27,11,'#E09C54');
            fillBox(g,0,2,w,23,10,'#FFEEB4');
            for(const d of [-1,1])dot(g,d*(w/2-6),2,1.7,'#A3602D');
            const l=title(sign,'Name',text,w-16,15,'#633915');l.isBold=true;l.node.setPosition(0,2);
        }
        this.fieldLayer=uiNode(world,'KitchenGarden');
        for(const i of PAINT_ORDER){
            const n=uiNode(this.fieldLayer,'Furrow'+i);this.plots[i]=n.addComponent(Graphics);
        }
        for(let k=0;k<2;k++){
            const n=uiNode(world,'Butterfly'),g=n.addComponent(Graphics);
            for(const d of [-1,1]){
                oval(g,d*4,3,4.5,5.5,'#4B4955');oval(g,d*3,-2,3.8,4.3,'#4B4955');
                oval(g,d*4,3,3.6,4.5,k?'#FF9026':'#41CAEE');oval(g,d*3,-2,2.5,3.2,k?'#FFE060':'#9BEAF8');
                dot(g,d*5.3,5,1.2,'#FFFFEC');
            }
            oval(g,0,0,1.2,5,'#4B3732');this.butterflies.push(n);
        }
        // One reusable selection frame sits above the last plotted tile, including at 1.2×.
        const focus=this.focus=uiNode(this.fieldLayer,'SelectedPlot');
        const line=focus.addComponent(Graphics);
        for(const c of [-1,1]){
            line.lineWidth=4;line.strokeColor=paint('#FFF89F');
            line.moveTo(36*c,10);line.lineTo(42*c,1);line.lineTo(36*c,-8);line.stroke();
            dot(line,c*42,1,4,'#E4931B');dot(line,c*42,1,2.5,'#FFFAC3');
        }
        focus.active=false;
        this.effects=new FarmCareFx(world);
        for(let i=0;i<5;i++){
            const n=uiNode(world,'Sunbeam'),g=n.addComponent(Graphics);
            g.fillColor=paint('#FFFFFF');
            g.moveTo(0,7);g.lineTo(1.3,1.5);g.lineTo(5,0);g.lineTo(1.3,-1.5);g.lineTo(0,-7);
            g.lineTo(-1.3,-1.5);g.lineTo(-5,0);g.lineTo(-1.3,1.5);g.close();g.fill();
            this.shimmer.push(n);const [x,y]=[[-180,96],[175,97],[-76,-156],[102,226],[-114,206]][i];n.setPosition(x,y);
        }
        this.shade=uiNode(parent,'DimValley');const dim=this.shade.addComponent(Graphics);
        dim.fillColor=paint('#102F29',121);dim.rect(-1200,-1400,2400,2800);dim.fill();
    }
    private readonly scenery:Node;
    load(){
        if(this.loading||this.ready||this.stopped)return;
        this.loading=true;
        orchardTexture('milk-valley',tex=>{
            this.loading=false;
            if(this.stopped||!isValid(this.scenery)||!tex)return;
            // Only the sky and grass edge extend on tall screens. The village itself keeps its aspect.
            const w=590,h=w*tex.height/tex.width,mid=-27;
            const part=(name:string,y:number,height:number,strip:number,band=2)=>{
                const sprite=uiNode(this.scenery,name).addComponent(Sprite);
                const frame=new SpriteFrame();frame.texture=tex;frame.packable=false;
                // Keep filtering inside the selected band on renderers with wrapping samplers.
                const rows=strip>=0?band:tex.height-4;
                frame.rect=new Rect(0,strip>=0?strip:2,tex.width,rows);
                frame.originalSize=new Size(tex.width,rows);
                this.frames.push(frame);sprite.sizeMode=Sprite.SizeMode.CUSTOM;sprite.spriteFrame=frame;
                sprite.node.getComponent(UITransform)!.setContentSize(w,height);sprite.node.setPosition(0,y);
                return sprite;
            };
            part('Sky',mid+h/2+249,500,1);
            // Mirror a real hedgerow instead of stretching a single scanline below the river.
            const band=Math.floor(80*tex.width/w),edge=mid-h/2;
            for(let k=0;k<5;k++){
                const hedge=part('Hedge',edge-55-k*111,113,tex.height-band-2,band);
                if(k%2===0)hedge.node.setScale(1,-1,1);
                hedge.color=paint(['#EBF3EB','#ADCAAB','#81AE84','#709D75','#65966C'][k]);
            }
            part('Dairy',mid,h,-1);
            this.ready=true;
        });
    }
    dispose(){this.stopped=true;this.clearFeedback();for(const f of this.frames)if(isValid(f))f.destroy();}
    position(){
        const l=this.lens;this.world.setPosition(l.x,l.y);this.world.setScale(l.zoom,l.zoom,1);
        this.guide.active=hostVisible(l.y,l.zoom);
        for(const sign of this.signs)sign.active=!this.visiting&&signsVisible(l.y,l.zoom);
    }
    peek(fraction:number){
        const l=this.lens;
        const q=fraction*fraction*(3-2*fraction),z=l.zoom+(1.28-l.zoom)*q;
        this.world.setPosition(l.x+(68-l.x)*q,l.y+(220-l.y)*q);
        this.world.setScale(z,z,1);
        this.guide.active=hostVisible(this.world.position.y,z);
        for(const sign of this.signs)sign.active=!this.visiting&&signsVisible(this.world.position.y,z);
    }
    press(i:number){
        const k=i>=0?i:this.selection,point=this.lens.grid.cells[k];
        this.focus.active=!!point;
        if(point)this.focus.setPosition(point.x,point.y);
    }
    private selection=-1;
    animateFields(ids:number[],type:string,previous:Farm['plots']){
        this.effects.play(ids,type,previous,this.lens.grid);
    }
    clearFeedback(){this.effects.clear();this.companion.clear();}
    reset(){
        this.lens.reset();this.position();this.clearFeedback();
    }
    refresh(f:Farm,now:number,selected:number,who:number,visitor:string,open:boolean,targets:readonly number[]=[],shop=false){
        this.shade.active=!open&&!shop;
        this.fieldLayer.active=!shop;
        const old=this.lens.grid;
        this.lens.setCount(f.plots.length);
        const grid=this.lens.grid;
        if(old!==grid){this.clearFeedback();this.position();}
        this.selection=open?selected:-1;
        this.focus.setScale(grid.half/46,1,1);
        this.press(-1);
        this.visiting=!!visitor;
        this.signs.forEach(n=>n.active=!visitor&&!shop&&signsVisible(this.lens.y,this.lens.zoom));
        this.people.forEach((n,i)=>n.active=i===who);
        if(!open){this.clearFeedback();return;}
        for(const i of PAINT_ORDER){
            const p=f.plots[i],taken=!!(visitor&&p&&(p.taken.includes(visitor)||p.taken.length>=2||now<f.dogUntil));
            const growth=p?(now>=p.end?10:Math.floor((now-p.start)/Math.max(1,p.end-p.start)*9)):0;
            const focused=selected===i||targets.includes(i);
            const next=i===f.plots.length&&!visitor;
            const node=this.plots[i].node;
            node.active=grid.large||i<9||next;
            if(!node.active)continue;
            const pos=grid.cells[i];
            node.setPosition(pos.x,pos.y);
            const available=next&&f.level>=areaLevel(i);
            const key=[grid.large,next,available,p===undefined,p?.fed,p?.crop,p?.wet,p?.trouble,taken,p&&now-p.start>=(p.end-p.start)*.27,growth,focused].join('|');
            if(this.keys[i]===key)continue;
            this.painted[i]={plant:p??null,at:now};
            const g=this.plots[i];g.clear();plot(g,i,p,now,focused,taken,next,available,grid);this.keys[i]=key;
        }
        this.tick(0);
    }
    tick(dt:number){
        if(this.shade.active)return;
        const t=this.elapsed+=Math.min(dt,.06);
        if(this.ready)this.breeze.tick(dt);
        this.companion.tick(dt);
        for(let i=0;i<this.shimmer.length;i++){
            const k=Math.max(.01,Math.sin(t*2.7+i*7.6));this.shimmer[i].setScale(k,k,1);
        }
        for(let i=0;i<this.butterflies.length;i++){
            const n=this.butterflies[i],a=t+i*5;
            n.setPosition((i?1:-1)*(139+32*Math.sin(a*.81)),87+9*Math.cos(a*1.4)+4*Math.sin(a*3));
            n.setScale(.63+.35*Math.sin(a*12),.92,1);n.angle=24*Math.sin(a*1.6);
        }
        this.effects.tick(dt);
    }
}
