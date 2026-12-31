import {clearGlyphs} from './FarmGlyphs';
import {screen,view,Graphics,Node,SpriteFrame,isValid,type Texture2D} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {areaLevel,areaCost,type Farm} from './FarmCore';
import {buildings,facade,FarmLens,PAINT_ORDER,PICNIC_SITE,signsVisible,hostVisible} from './FarmLens';
import {dot,oval,plot,fieldPath,picnicGarden} from './FarmArt';
import {hitsCrop} from './FarmCrops';
import {FarmCareFx} from './FarmCareFx';
import {orchardTexture} from './FarmAssets';
import {FarmBreeze} from './FarmBreeze';
import {SHOP_NAME} from './FarmUI';
import {FarmCompanion} from './FarmCompanion';
import {mountLawn} from './FarmLawn';
import {FarmLife} from './FarmLife';

export class FarmScene {
    readonly lens=new FarmLens();
    readonly world:Node;
    private readonly guide:Node;
    private readonly painted:{plant:Farm['plots'][number],at:number}[]=[];
    private readonly foreground=(i:number,x:number,y:number)=>{
        const tile=this.painted[i];
        return !!tile?.plant&&hitsCrop(x,y,tile.plant,tile.at,this.lens.grid.side);
    };
    at(p:{x:number;y:number}){
        if(!this.interactive)return null;
        const hit=this.lens.at(p,this.foreground);
        if(hit!==null&&hit!=='host')return this.visiting&&hit===this.lens.count?null:hit;
        const l=this.lens;
        return this.life.at((p.x-l.x)/l.zoom,(p.y-l.y)/l.zoom)??hit;
    }
    private readonly people:Node[]=[];
    private readonly plots:Graphics[]=[];
    private readonly fieldLayer:Node;
    private readonly keys:string[]=[];
    private readonly signs:Node[]=[];
    private visiting=false;
    private interactive=false;
    private readonly shimmer:Node[]=[];
    private readonly butterflies:Node[]=[];
    private readonly shade:Node;
    private elapsed=0;
    private readonly effects:FarmCareFx;
    private readonly breeze:FarmBreeze;
    readonly companion:FarmCompanion;
    readonly life:FarmLife;
    private readonly focus:Node;
    get ready(){return this.landscape.ready;}
    constructor(parent:Node,theme:NaiwaTheme,private readonly landscape=new FarmLandscape()){
        const fallback=uiNode(parent,'Meadow').addComponent(Graphics);
        fillBox(fallback,0,0,2400,2600,1,'#88B545');fillBox(fallback,0,757,2400,1200,1,'#96DCFF');
        const world=this.world=uiNode(parent,'MilkValley');
        this.breeze=new FarmBreeze(world);
        this.load();
        const guide=this.guide=uiNode(world,'VillageGuide');
        const shadow=uiNode(guide,'Footprints').addComponent(Graphics);
        oval(shadow,2,106,21,5,'#4E571E',104);
        const farmer=uiNode(guide,'Gardener');
        for(const rank of [6,5,8] as const)this.people.push(theme.mountPortrait(farmer,rank,34,false,false).node);
        this.companion=new FarmCompanion(farmer,shadow.node);
        for(const {x,id} of buildings){
            const text=id==='stock'?'仓库':SHOP_NAME;
            const sign=uiNode(world,'VillageSign');this.signs.push(sign);sign.setPosition(x,facade.signY);
            const g=sign.addComponent(Graphics),w=66;
            fillBox(g,0,-1,w+5,29,12,'#793F1F');fillBox(g,0,1,w+3,27,11,'#E09C54');
            fillBox(g,0,2,w,23,10,'#FFEEB4');
            for(const d of [-1,1])dot(g,d*(w/2-6),2,1.7,'#A3602D');
            const l=title(sign,'Name',text,w-16,15,'#633915');l.isBold=true;l.node.setPosition(0,2);
        }
        this.fieldLayer=uiNode(world,'KitchenGarden');
        for(const i of PAINT_ORDER){
            const n=uiNode(this.fieldLayer,'Furrow'+i);this.plots[i]=n.addComponent(Graphics);
        }
        this.orderFields();
        for(let k=0;k<2;k++){
            const n=uiNode(world,'Butterfly'),g=n.addComponent(Graphics);
            for(const d of [-1,1]){
                oval(g,d*4,3,4.5,5.5,'#4B4955');oval(g,d*3,-2,3.8,4.3,'#4B4955');
                oval(g,d*4,3,3.6,4.5,k?'#FF9026':'#41CAEE');oval(g,d*3,-2,2.5,3.2,k?'#FFE060':'#9BEAF8');
                dot(g,d*5.3,5,1.2,'#FFFFEC');
            }
            oval(g,0,0,1.2,5,'#4B3732');this.butterflies.push(n);
        }
        this.life=new FarmLife(world,guide,theme);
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
    private orderFields(){
        // The next deed can be on a different diagonal from the bed it buys.
        this.lens.grid.order.forEach((i,k)=>this.plots[i].node.setSiblingIndex(k));
    }
    load(){this.landscape.mount(this.world);}
    dispose(){this.clearFeedback();this.landscape.dispose();}
    position(){
        const l=this.lens;this.world.setPosition(l.x,l.y);this.world.setScale(l.zoom,l.zoom,1);
        this.landscape.showGarden(l.y/l.zoom>84);
        this.guide.active=hostVisible(l.y,l.zoom);
        for(const sign of this.signs)sign.active=!this.visiting&&signsVisible(l.y,l.zoom);
    }
    peek(fraction:number){
        const l=this.lens;
        const q=fraction*fraction*(3-2*fraction),z=l.zoom+(1.28-l.zoom)*q;
        // Move the picnic to the centre of the view just before the album opens.
        const x=-PICNIC_SITE.x*1.28,y=-PICNIC_SITE.y*1.28-68;
        this.world.setPosition(l.x+(x-l.x)*q,l.y+(y-l.y)*q);
        this.world.setScale(z,z,1);
        this.landscape.showGarden(this.world.position.y/z>84);
        this.guide.active=hostVisible(this.world.position.y,z);
        for(const sign of this.signs)sign.active=!this.visiting&&signsVisible(this.world.position.y,z);
    }
    // Convert logical screen pixels back to IslandStage units. Map zoom moves
    // the building, not the player's finger threshold. Freeze this at touch-down.
    navigationTolerance(){
        const pixels=view.getScaleY()*(this.world.parent?.worldScale.y??1)/screen.devicePixelRatio;
        return pixels>0?Math.max(7,Math.min(22,14/pixels)):14;
    }
    private pressedSign=-1;
    pressBuilding(id:'shop'|'stock'|null){
        const index=buildings.findIndex(b=>b.id===id);
        if(index===this.pressedSign)return;
        const prior=this.signs[this.pressedSign];
        if(prior){prior.setScale(1,1,1);prior.setPosition(prior.position.x,facade.signY);}
        this.pressedSign=index;
        const next=this.signs[index];
        if(next){next.setScale(1.12,1.12,1);next.setPosition(next.position.x,facade.signY-3);}
    }
    press(i:number){
        const k=i>=0?i:this.selection,point=this.lens.grid.cells[k];
        this.focus.active=!!point;
        if(point)this.focus.setPosition(point.x,point.y);
    }
    private selection=-1;
    animateFields(ids:number[],type:string,previous:Farm['plots']){
        this.effects.play(ids,type,previous,this.lens.grid);
        this.life.fieldAction(type);
    }
    clearFeedback(){this.effects.clear();this.companion.clear();this.life.clear();}
    reset(){
        this.lens.reset();this.position();this.clearFeedback();
    }
    refresh(f:Farm,now:number,selected:number,who:number,visitor:string,open:boolean,targets:readonly number[]=[],shop=false,editing=false,touring=false){
        this.shade.active=!open&&!shop&&!editing;
        this.life.set(open&&!visitor&&!touring,f.dogUntil>now);
        this.interactive=open&&!touring;
        this.fieldLayer.active=!shop;
        // Yard/album cameras retain the distant field, never the deed.
        if(!this.interactive&&this.plots[f.plots.length])this.plots[f.plots.length].node.active=false;
        const old=this.lens.grid;
        this.lens.setCount(f.plots.length);
        const grid=this.lens.grid;
        if(old!==grid){this.clearFeedback();this.position();this.orderFields();}
        this.selection=open?selected:-1;
        this.focus.setScale(grid.half/46,grid.side===5?.8:1,1);
        this.press(-1);
        this.visiting=!!visitor;
        this.guide.active=!shop&&hostVisible(this.lens.y,this.lens.zoom);
        this.signs.forEach(n=>n.active=!visitor&&!shop&&signsVisible(this.lens.y,this.lens.zoom));
        this.people.forEach((n,i)=>n.active=i===who);
        if(!open){this.clearFeedback();if(old===grid)return;}
        for(const i of PAINT_ORDER){
            const p=f.plots[i],taken=!!(visitor&&p&&(p.taken.includes(visitor)||p.taken.length>=2||now<f.dogUntil));
            const growth=p?(now>=p.end?10:Math.floor((now-p.start)/Math.max(1,p.end-p.start)*9)):0;
            const focused=selected===i||targets.includes(i);
            const next=i===f.plots.length&&!visitor;
            const node=this.plots[i].node;
            node.active=(i<grid.side*grid.side||next)&&(!next||this.interactive);
            if(!node.active)continue;
            const pos=grid.cells[i];
            node.setPosition(pos.x,pos.y);
            const available=next&&f.level>=areaLevel(i)&&f.coins>=areaCost(i);
            const key=[grid.side,next,available,p===undefined,p?.fed,p?.crop,p?.wet,p?.trouble,taken,p&&now-p.start>=(p.end-p.start)*.27,growth,focused].join('|');
            if(this.keys[i]===key)continue;
            this.painted[i]={plant:p??null,at:now};
            const g=this.plots[i];clearGlyphs(g);g.clear();plot(g,i,p,now,focused,taken,next,available,grid);this.keys[i]=key;
        }
        this.tick(0);
    }
    tick(dt:number){
        if(this.shade.active||!this.world.active)return;
        const t=this.elapsed+=Math.min(dt,.06);
        if(this.ready)this.breeze.tick(dt);
        this.companion.tick(dt);
        this.life.tick(dt,this.lens);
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

// Only immutable scenery is warmed on the map. The game, farm save and controls
// are created on entry. Reparent these same nodes instead of rebuilding the meshes.
export class FarmLandscape {
    private readonly terrain=['milk-valley','riverbanks','riverside'] as const;
    private readonly textures=new Map<string,Texture2D>();
    private scenery:Node|null=null;
    private path?:Node;
    private garden?:Node;
    showGarden(visible:boolean){
        if(this.path&&this.garden){
            this.path.active=!visible;
            this.garden.active=visible;
        }
    }
    private readonly frames:SpriteFrame[]=[];
    private stopped=false;
    loading=false;
    failed=false;
    get loaded(){return this.textures.size===this.terrain.length;}
    get ready(){return !!this.scenery;}
    preload(parent?:Node){
        if(this.loading||this.loaded||this.stopped)return;
        this.loading=true;
        this.failed=false;
        const pending=this.terrain.filter(k=>!this.textures.has(k));
        let left=pending.length;
        for(const id of pending)orchardTexture(id,tex=>{
            if(this.stopped)return;
            if(tex){tex.addRef();this.textures.set(id,tex);}
            if(--left)return;
            this.loading=false;
            this.failed=!this.loaded;
            if(this.loaded&&parent&&isValid(parent))this.mount(parent);
        });
    }
    mount(parent:Node){
        if(this.stopped||this.scenery?.parent===parent)return;
        if(!this.loaded){this.preload(parent);return;}
        if(this.scenery)this.scenery.setParent(parent);
        else{
            const scenery=this.scenery=uiNode(parent,'Landscape');
            const frame=(id:string)=>{
                const piece=new SpriteFrame();
                piece.texture=this.textures.get(id)!;piece.packable=false;
                this.frames.push(piece);return piece;
            };
            const village=frame('milk-valley');
            mountLawn(scenery,village,'Meadow');
            const banks=frame('riverbanks');
            mountLawn(scenery,banks,'Banks');
            mountLawn(scenery,village,'Dairy');
            mountLawn(scenery,village,'YardGrass');
            mountLawn(scenery,frame('riverside'));
            mountLawn(scenery,village,'FieldView');
            this.path=uiNode(scenery,'FieldPath');
            this.garden=uiNode(scenery,'GardenPath');
            fieldPath(this.path.addComponent(Graphics));
            picnicGarden(this.garden.addComponent(Graphics));
            this.showGarden(false);
        }
        this.scenery.setSiblingIndex(0);
    }
    dispose(){
        if(this.stopped)return;
        this.stopped=true;
        if(this.scenery&&isValid(this.scenery))this.scenery.destroy();
        this.scenery=null;
        for(const frame of this.frames)if(isValid(frame))frame.destroy();
        this.frames.length=0;
        for(const tex of this.textures.values())tex.decRef();
        this.textures.clear();
    }
}
