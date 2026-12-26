// Each save slot has a stable address. The ordering is also the painter's order.
export const FIELDS=[[0,64],[-62,26],[62,26],[-124,-12],[0,-12],[124,-12],[-62,-50],[62,-50],[0,-88]] as const;
interface XY {x:number;y:number}
export type Site=number|'shop'|'stock'|'host'|'picnic'|null;
const limit=(n:number,b:number)=>Math.min(b,Math.max(-b,n));
export class FarmLens {
    x=0;
    y=0;
    zoom=1;
    hasTable=false;
    private grab:XY|null=null;
    private anchor={x:0,y:0};
    moved=false;
    reset(){
        this.clear();this.x=0;this.y=0;this.zoom=1;
    }
    toggle(){
        this.zoom=this.zoom===1?1.2:1;
        this.scroll(this.x,this.y);
    }
    private scroll(x:number,y:number){
        this.x=limit(x,this.zoom===1?70:117);
        // Keep the lowest plot's center and care icon above the fixed tool row.
        this.y=Math.max(this.zoom===1?-20:-3,Math.min(y,210*this.zoom));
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
        for(let i=0;i<FIELDS.length;i++){
            const [a,b]=FIELDS[i];
            if(Math.abs(x-a)/58+Math.abs(y-b)/34.5<=1)return i;
        }
        if(this.hasTable&&this.y>55&&Math.abs(x+54)<69&&y<=-131&&y>=-214)return 'picnic';
        if(this.y+120*this.zoom<=260&&Math.abs(x+45)<=21&&Math.abs(y-120)<22)return 'picnic';
        if(Math.abs(x)<=26&&y>=103&&y<=163)return 'host';
        if(this.y+115*this.zoom<=260&&y>=93&&y<=243){
            if(Math.abs(x+106)<=71)return 'stock';
            if(Math.abs(x-118)<=71)return 'shop';
        }
        return null;
    }
}
