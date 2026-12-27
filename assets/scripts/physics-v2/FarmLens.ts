// Keep the permanent slot numbers along the two axes of the original farm.
// Read the diagonals from the back of the field towards the player.
const slots=[[0,2,5,9],[1,4,7,10],[3,6,8,11],[15,14,13,12]];
// MilkValley coordinates (Y up). The near edge of the river is at about -310.
// The whole group, from the star lights to the fringe, fits on the lower lawn.
export const PICNIC_SITE={x:-6,y:-382,scale:.60} as const;
// Both the editor and the village use the same physical objects and ground anchors.
export const YARD_X=[0,-110,110] as const;
export const yardBase=PICNIC_SITE.y-24;
export const yardView={zoom:1.30,y:111} as const;
const seats=[[0],[-52,43],[-86,83,0]] as const;
export const picnicSeats=(stage:number)=>seats[stage<=1?0:stage===2?1:2];
export const picnicVisible=(panY:number,zoom:number)=>panY+(PICNIC_SITE.y+PICNIC_SITE.scale*85)*zoom> -300;
// The bottom edge of the fixed village controls is at y=251.
export const signsVisible=(y:number,zoom:number)=>y+143*zoom<250;
export const hostVisible=(y:number,zoom:number)=>y+169*zoom<250&&!picnicVisible(y,zoom);
interface XY {x:number;y:number}
export type Site=number|'shop'|'stock'|'host'|'picnic'|'trellis'|'lantern'|'pup'|'frog'|'pot'|null;
function project(stepX:number,stepY:number,top:number,large:boolean){
    const cells:XY[]=[];
    slots.forEach((ids,row)=>ids.forEach((id,col)=>{
        cells[id]={x:(col-row)*stepX,y:top-(col+row)*stepY};
    }));
    // Keep all nine beds at their original spacing until the player actually
    // expands. The next deed is a sign on the SE lawn, not an offscreen bed.
    if(!large)cells[9]={x:2*stepX,y:top-4*stepY};
    return {cells,large,half:stepX-4,rise:stepY-3};
}
export type FieldGrid=ReturnType<typeof project>;
const garden=project(62,38,48,false),orchard=project(47,33,54,true);
export const PAINT_ORDER=orchard.cells.map((_,i)=>i).sort((a,b)=>
    orchard.cells[b].y-orchard.cells[a].y||orchard.cells[a].x-orchard.cells[b].x);
const limit=(n:number,b:number)=>Math.min(b,Math.max(-b,n));

export class FarmLens {
    x=0;
    y=0;
    zoom=1;
    count=0;
    picnicStage:number|null=null;
    decorMask=0;
    get held(){return this.grab!==null;}
    showYard(edit:boolean){
        this.clear();
        this.zoom=edit?yardView.zoom:1;
        this.x=-PICNIC_SITE.x*this.zoom;
        this.y=edit?yardView.y-PICNIC_SITE.y*this.zoom:275;
    }
    private grab:XY|null=null;
    private anchor={x:0,y:0};
    moved=false;
    get grid(){return this.count>9?orchard:garden;}
    center(i:number):XY{
        const a=this.grid.cells[i];
        return {x:this.x+a.x*this.zoom,y:this.y+a.y*this.zoom};
    }
    setCount(count:number){
        const expanding=this.count===9&&count===10;
        const old=this.grid;
        this.count=count;
        if(this.grid===old)return;
        this.clear();
        if(expanding){
            // Pin the new bed to the old deed while keeping the front corner in view.
            const a=old.cells[9],b=this.grid.cells[9];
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
        const grid=this.grid,tip=grid.cells[grid.large?12:8].y-grid.rise-6;
        this.y=Math.max(-46,-189-tip*this.zoom,Math.min(y,275*this.zoom));
    }
    start(p:XY){
        this.grab={x:p.x,y:p.y};this.anchor={x:this.x,y:this.y};this.moved=false;
    }
    move(p:XY){
        if(!this.grab)return;
        const dx=p.x-this.grab.x,dy=p.y-this.grab.y;
        if(!this.moved&&dx*dx+dy*dy<=49)return;
        this.moved=true;
        this.scroll(this.anchor.x+dx,this.anchor.y+dy);
    }
    clear(){this.grab=null;this.moved=false;}
    at(p:XY,foreground?:(i:number,x:number,y:number)=>boolean):Site{
        const x=(p.x-this.x)/this.zoom,y=(p.y-this.y)/this.zoom;
        const {cells,half,rise}=this.grid;
        // Resolve the frontmost painted object first, including any part
        // of a crop that protrudes into another diamond. Skip unowned meadow.
        for(let k=PAINT_ORDER.length-1;k>=0;k--){
            const i=PAINT_ORDER[k];
            if(i>this.count)continue;
            const dx=x-cells[i].x,dy=y-cells[i].y;
            if(Math.abs(dx)/half+Math.abs(dy)/rise<=1)return i;
            if(i<this.count&&Math.abs(dx)<half&&dy>0&&dy<48&&foreground?.(i,dx,dy))return i;
        }
        if(this.picnicStage!==null&&picnicVisible(this.y,this.zoom)&&p.y> -298){
            const u=(x-PICNIC_SITE.x)/PICNIC_SITE.scale,v=(y-PICNIC_SITE.y)/PICNIC_SITE.scale;
            // The blanket stays full width. Above it only occupied seats respond.
            if(v>=-90&&v<=-24&&Math.abs(u)<=132)return 'picnic';
            if(v> -32&&v<=80&&picnicSeats(this.picnicStage).some(cx=>Math.abs(u-cx)<=47))return 'picnic';
        }
        if(p.y> -298&&picnicVisible(this.y,this.zoom)&&Math.abs(y-yardBase-28)<=35){
            if((this.decorMask&2)&&Math.abs(x-PICNIC_SITE.x-YARD_X[1])<=26)return 'trellis';
            if((this.decorMask&4)&&Math.abs(x-PICNIC_SITE.x-YARD_X[2])<=26)return 'lantern';
        }
        if(signsVisible(this.y,this.zoom)&&Math.abs(x+45)<=21&&Math.abs(y-120)<22)return 'picnic';
        if(hostVisible(this.y,this.zoom)&&Math.abs(x)<=26&&y>=103&&y<=163)return 'host';
        if(signsVisible(this.y,this.zoom)&&y>=93&&y<=243){
            if(Math.abs(x+106)<=71)return 'stock';
            if(Math.abs(x-118)<=71)return 'shop';
        }
        return null;
    }
}
