import {clearGlyphs} from './FarmGlyphs';
import {Graphics,Label,Node} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import {dot} from './FarmArt';
import type {Farm} from './FarmCore';
import {cropIcon} from './FarmCrops';
import type {FarmLens} from './FarmLens';

interface Flight {
    face:Graphics;
    age:number;
    crop:number;
    x:number;
    y:number;
    side:number;
}

// The burst on the field belongs to FarmCareFx. Only confirmed produce travels
// from that burst to the fixed warehouse tab, entirely in IslandStage units.
export class FarmHarvest {
    private readonly flights:Flight[]=[];
    private readonly ring:Node;
    private readonly badge:Node;
    private readonly count:Label;
    private total=0;
    private received=-1;
    private lens!:FarmLens;
    constructor(private readonly parent:Node){
        this.ring=uiNode(parent,'WarehouseGlow');
        this.ring.setPosition(0,-324);
        const glow=this.ring.addComponent(Graphics);
        glow.lineWidth=2;glow.strokeColor=paint('#F5BE2A',202);
        glow.circle(0,0,18);glow.stroke();
        for(const d of [-1,1]){
            dot(glow,23*d,-3,2.5,'#FBB93A');
            dot(glow,23*d,-3,1.2,'#FFFCEC');
            glow.fillColor=paint('#FFA321');
            glow.moveTo(27*d,15);glow.lineTo(32*d,8);glow.lineTo(27*d,1);glow.lineTo(22*d,8);
            glow.close();glow.fill();
            dot(glow,27*d,8,2.6,'#FFFED8');
        }
        this.badge=uiNode(parent,'StockGain');
        const tag=this.badge.addComponent(Graphics);
        fillBox(tag,0,-1,39,21,10,'#995320');
        fillBox(tag,0,0,39,20,10,'#FFDC68');
        this.count=title(this.badge,'Stored','',36,15,'#56350F');
        this.count.isBold=true;
        this.clear();
    }
    clear(){
        for(const item of this.flights)if(item){
            item.face.node.active=false;
            item.age=Infinity;
        }
        this.total=0;this.received=-1;this.ring.active=this.badge.active=false;
    }
    play(ids:number[],previous:Farm['plots'],lens:FarmLens,amount:number){
        if(amount<=0)return;
        this.lens=lens;
        let added=false;
        for(let j=0;j<ids.length;j++){
            const id=ids[j],crop=previous[id]?.crop;
            if(crop===undefined||!lens.grid.cells[id])continue;
            const f=this.flights[id]??={face:uiNode(this.parent,'ToWarehouse').addComponent(Graphics),
                age:0,crop:-1,x:0,y:0,side:1};
            if(f.crop!==crop){
                f.crop=crop;
                clearGlyphs(f.face);f.face.clear();
                dot(f.face,0,0,17,'#FFD75B');
                dot(f.face,0,0,15.5,'#FFFFE7');
                cropIcon(f.face,0,0,crop,27);
            }
            f.face.node.active=false;
            f.age=-.55-.032*j;
            added=true;
        }
        if(added)this.total+=amount;
    }
    tick(dt:number){
        if(!this.total)return;
        const step=Math.min(dt,.06);
        let flying=false;
        for(let i=0;i<this.flights.length;i++){
            const f=this.flights[i];
            if(!f||f.age>=.8)continue;
            const t=(f.age+=step)/.8,n=f.face.node;
            if(t>=1){
                n.active=false;
                this.received=0;
                this.count.string='+'+this.total;
                continue;
            }
            flying=true;
            if(t<0)continue;
            if(!n.active){
                const {x,y}=this.lens.center(i);
                f.x=Math.max(-170,Math.min(170,x));
                f.y=Math.min(205,y+44*this.lens.zoom);
                f.side=f.x<0||(!f.x&&i===4)?-1:1;
                n.active=true;
            }
            // Sweep around the care panel, then use the gutter above the tab
            // icons. At the narrowest point the fruit is under 19 units wide.
            const edge=182*f.side;
            let s=.53;
            if(t<.45){
                const v=t/.45;
                n.setPosition(f.x+(edge-f.x)*v*(2-v),f.y-(f.y+130)*v*v);
                s=1-.47*v;
            }else if(t<.7){
                n.setPosition(edge,-130-548*(t-.45));
            }else{
                const v=(t-.7)/.3,w=1-v;
                n.setPosition(edge*w*(1+v*w),-267-30*(1-w**8)-27*v**9);
                s*=Math.min(1,6*w);
            }
            n.setScale(s,s,1);n.angle=f.side*(25-93*t);
        }
        if(this.received<0)return;
        const age=this.received+=step;
        this.ring.active=age<.37;
        if(this.ring.active){
            const r=.67+.43*Math.sin(8.49*age);
            this.ring.setScale(r,r,1);
        }
        const b=this.badge;
        b.active=age<.83;
        if(b.active){
            const bump=Math.sin(Math.min(1,age*3.4)*Math.PI);
            const s=(1+.08*bump)*Math.min(1,(.83-age)*6);
            b.setScale(s,s,1);b.setPosition(-27,-313+4*bump);
        }else if(!flying)this.total=0;
    }
}
