import {MAX_FIELDS} from './FarmCore';

// The old diamond read by diagonals. Preserve both neighbour axes and all save IDs.
// Grow down the right edge and back across the near edge, independent of paint order.
const slots=[[0,2,5,9],[1,4,7,10],[3,6,8,11],[15,14,13,12]];
export const PAINT_ORDER=slots.reduce<number[]>((a,row)=>a.concat(row),[]);
export const BED={half:42,back:27,front:31,picnicY:-263};
export const FIELDS=Array.from({length:MAX_FIELDS},(_,i)=>{
    const j=PAINT_ORDER.indexOf(i),row=Math.floor(j/4);
    return [(j%4-1.5)*(89+row*1.4),48-66*row] as const;
});
interface XY {x:number;y:number}
export type Site=number|'shop'|'stock'|'host'|'picnic'|null;
const limit=(n:number,b:number)=>Math.min(b,Math.max(-b,n));
export class FarmLens {
    x=0;
    y=0;
    zoom=1;
    count=0;
    hasTable=false;
    private grab:XY|null=null;
    private anchor={x:0,y:0};
    moved=false;
    // Centre the original three columns while the new border is still hidden.
    get inset(){return this.count<9?45:0;}
    center(i:number):XY{
        const [a,b]=FIELDS[i];
        return {x:this.x+(a+this.inset)*this.zoom,y:this.y+b*this.zoom};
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
        this.y=Math.max(-46,Math.min(y,275*this.zoom));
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
    at(p:XY):Site{
        const x=(p.x-this.x)/this.zoom,y=(p.y-this.y)/this.zoom;
        for(let i=0;i<=this.count&&i<FIELDS.length;i++){
            const [a,b]=FIELDS[i],dy=y-b,dx=Math.abs(x-a-this.inset);
            if(dy>BED.back||dy< -BED.front)continue;
            const half=BED.half-dy*.095;
            // Exclude the channels and the rounded corners between adjacent beds.
            if(dx<=half&&dx+Math.abs(dy+2)<half+22)return i;
        }
        if(this.hasTable&&this.y>55&&Math.abs(x+54)<69&&Math.abs(y-BED.picnicY)<43)return 'picnic';
        if(this.y+120*this.zoom<=260&&Math.abs(x+45)<=21&&Math.abs(y-120)<22)return 'picnic';
        if(Math.abs(x)<=26&&y>=103&&y<=163)return 'host';
        if(this.y+115*this.zoom<=260&&y>=93&&y<=243){
            if(Math.abs(x+106)<=71)return 'stock';
            if(Math.abs(x-118)<=71)return 'shop';
        }
        return null;
    }
}