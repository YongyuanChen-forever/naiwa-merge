// Keep the permanent slot numbers along the two axes of the original farm.
// Read the diagonals from the back of the field towards the player.
const slots=[
    [0, 2, 5, 9,16],
    [1, 4, 7,10,17],
    [3, 6, 8,11,18],
    [15,14,13,12,19],
    [24,23,22,21,20],
];
// MilkValley coordinates (Y up). The near edge of the river is at about -310.
// The whole group, from the star lights to the fringe, fits on the lower lawn.
export const PICNIC_SITE={x:-6,y:-382,scale:.60} as const;
// Both the editor and the village use the same physical objects and ground anchors.
export const YARD_X=[0,-110,110] as const;
export const yardBase=PICNIC_SITE.y-24;
export const yardView={zoom:1.36,y:-15} as const;
const seats=[[0],[-52,43],[-86,83,0]] as const;
export const picnicSeats=(stage:number)=>stage===0?[]:seats[stage<=1?0:stage===2?1:2];
export const picnicVisible=(panY:number,zoom:number)=>panY+(PICNIC_SITE.y+PICNIC_SITE.scale*85)*zoom> -300;
// The bottom edge of the fixed village controls is at y=251.
export const signsVisible=(y:number,zoom:number)=>y+143*zoom<250;
export const hostVisible=(y:number,zoom:number)=>y+169*zoom<250&&!picnicVisible(y,zoom);
interface XY {x:number;y:number}
export type Site=number|'shop'|'stock'|'host'|'picnic'|'cloth'|'trellis'|'lantern'|'pup'|'frog'|'pot'|null;
function project(side:3|4|5,stepX:number,stepY:number,top:number){
    const cells:XY[]=[];
    for(let row=0;row<side;row++)for(let col=0;col<side;col++){
        cells[slots[row][col]]={x:(col-row)*stepX,y:top-(col+row)*stepY};
    }
    // Keep the old spacing until purchase. The second deed sits on the upper
    // lawn, clear of the walking companions and the path to the bridge.
    if(side===3)cells[9]={x:2*stepX,y:top-4*stepY};
    if(side===4)cells[16]={x:3*stepX,y:top-stepY};
    const order=cells.map((_,i)=>i).sort((a,b)=>cells[b].y-cells[a].y||cells[a].x-cells[b].x);
    return {cells,order,side,large:side>3,front:slots[side-1][side-1],half:stepX-4,rise:stepY-3};
}
export type FieldGrid=ReturnType<typeof project>;
const garden=project(3,62,38,48),orchard=project(4,47,33,54),estate=project(5,37,26,54);
export const PAINT_ORDER=estate.order;
const limit=(n:number,b:number)=>Math.min(b,Math.max(-b,n));

// The two hand-painted buildings and their signs share camera and hit coordinates.
export const buildings=[
    {id:'stock',x:-106},{id:'shop',x:118},
] as const;
export const facade={minY:93,maxY:243,halfWidth:71,signY:115};
export class FarmLens {
    x=0;
    y=0;
    zoom=1;
    count=0;
    picnicStage:number|null=null;
    decorMask=0;
    get held(){return this.grab!==null;}
    showYard(edit:boolean,browse=false){
        this.clear();
        this.zoom=edit?(browse?yardView.zoom:1.3):1;
        this.x=-PICNIC_SITE.x*this.zoom;
        this.y=edit?(browse?yardView.y:111)-PICNIC_SITE.y*this.zoom:275;
    }
    private grab:XY|null=null;
    private anchor={x:0,y:0};
    moved=false;
    get grid(){return this.count>16?estate:this.count>9?orchard:garden;}
    center(i:number):XY{
        const a=this.grid.cells[i];
        return {x:this.x+a.x*this.zoom,y:this.y+a.y*this.zoom};
    }
    setCount(count:number){
        const previous=this.count;
        const old=this.grid;
        this.count=count;
        if(this.grid===old)return;
        this.clear();
        if(count===previous+1){
            // Pin the new bed to the old deed while keeping the front corner in view.
            const a=old.cells[previous],b=this.grid.cells[previous];
            this.scroll(this.x+(a.x-b.x)*this.zoom,this.y+(a.y-b.y)*this.zoom);
        }else this.reset();
    }
    reset(){
        this.clear();this.x=0;this.y=0;this.zoom=1;
    }
    toggle(){
        this.zoom=this.zoom===1?1.2:1;
        this.scroll(this.x,this.y);
    }
    private scroll(x:number,y:number){
        this.x=limit(x,this.zoom===1?72:128);
        // Keep the front corner and its marker above the context actions and guest controls.
        const grid=this.grid,tip=grid.cells[grid.front].y-grid.rise-6;
        this.y=Math.max(-46,-189-tip*this.zoom,Math.min(y,275*this.zoom));
    }
    private dragDistance2=49;
    start(p:XY,tolerance=7){
        this.dragDistance2=tolerance*tolerance;
        this.grab={x:p.x,y:p.y};this.anchor={x:this.x,y:this.y};this.moved=false;
    }
    move(p:XY){
        if(!this.grab)return;
        const dx=p.x-this.grab.x,dy=p.y-this.grab.y;
        if(!this.moved&&dx*dx+dy*dy<=this.dragDistance2)return;
        this.moved=true;
        this.scroll(this.anchor.x+dx,this.anchor.y+dy);
    }
    clear(){this.grab=null;this.moved=false;}
    at(p:XY,foreground?:(i:number,x:number,y:number)=>boolean):Site{
        const x=(p.x-this.x)/this.zoom,y=(p.y-this.y)/this.zoom;
        const {cells,half,rise,order,side}=this.grid;
        // Resolve the frontmost painted object first, including any part
        // of a crop that protrudes into another diamond. Skip unowned meadow.
        for(let k=order.length-1;k>=0;k--){
            const i=order[k];
            if(i>this.count)continue;
            const dx=x-cells[i].x,dy=y-cells[i].y;
            if(Math.abs(dx)/half+Math.abs(dy)/rise<=1)return i;
            // At 5×5 the shortest centre spacing is just over 45. Fill in a
            // 44-unit touch circle while keeping each shared edge unclaimed.
            if(side===5&&dx*dx+dy*dy<=22*22+1e-8)return i;
            if(i<this.count&&Math.abs(dx)<half&&dy>0&&dy<48&&foreground?.(i,dx,dy))return i;
        }
        if(this.picnicStage!==null&&picnicVisible(this.y,this.zoom)&&p.y> -298){
            const u=(x-PICNIC_SITE.x)/PICNIC_SITE.scale,v=(y-PICNIC_SITE.y)/PICNIC_SITE.scale;
            // Only the basket and plate open the old picnic destination.
            // Walking companions own their own moving targets in the close-up.
            if(v>=-90&&v<=-24&&Math.abs(u)<=132){
                if(Math.abs(u-(this.picnicStage?65:0))<=25||Math.abs(u)<=25)return 'picnic';
                return 'cloth';
            }
        }
        if(p.y> -298&&picnicVisible(this.y,this.zoom)&&Math.abs(y-yardBase-28)<=35){
            if((this.decorMask&2)&&Math.abs(x-PICNIC_SITE.x-YARD_X[1])<=26)return 'trellis';
            if((this.decorMask&4)&&Math.abs(x-PICNIC_SITE.x-YARD_X[2])<=26)return 'lantern';
        }
        if(signsVisible(this.y,this.zoom)&&Math.abs(x+45)<=21&&Math.abs(y-120)<22)return 'picnic';
        if(hostVisible(this.y,this.zoom)&&Math.abs(x)<=26&&y>=103&&y<=163)return 'host';
        if(signsVisible(this.y,this.zoom)&&y>=facade.minY&&y<=facade.maxY){
            for(const building of buildings)if(Math.abs(x-building.x)<=facade.halfWidth)return building.id;
        }
        return null;
    }
}
