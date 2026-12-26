import {Graphics,Label,Node} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import {FOAM,GOLD,MILK,MINT,INK,disc,ring,line,layer,keycap,room} from './CueArt';
import {spinAt} from './CueSpin';
import type {Point} from '../ui/TouchInput';

export const FELT_SCALE=.85;
export function playfield(root:Node){
    room(layer(root,'CueBackground'));
    const felt=uiNode(root,'Felt');
    felt.setScale(FELT_SCALE,FELT_SCALE,1);felt.setPosition(-28,0);
    return felt;
}
export const onFelt=(p:Point)=>({x:(p.x+28)/FELT_SCALE,y:p.y/FELT_SCALE});
export const onCloth=(p:Point)=>p.x>=-188&&p.x<127&&Math.abs(p.y)<220;
const X=155,Y=85,LENGTH=200;
const FINE_Y=-244;
const onFine=(p:Point)=>Math.abs(p.x)<=181&&Math.abs(p.y-FINE_Y)<=22;
// Clockwise on a y-up table. Do not pass fine input through the coarse
// direction snap. Every move rotates the original lock, not the last preview.
export function turned<T extends {dx:number;dy:number}>(dir:T,degrees:number):T{
    const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    return {...dir,dx:dir.dx*c+dir.dy*s,dy:dir.dy*c-dir.dx*s};
}
const close=(p:Point,x:number,y:number,r:number)=>Math.hypot(x-p.x,y-p.y)<=r;
function label(n:Node,text:string,x:number,y:number,w:number,size:number,c=FOAM){
    const l=title(n,'DialLabel',text,w,size,c);l.node.setPosition(x,y);l.isBold=true;return l;
}
export class CueDial {
    spin=spinAt();
    private mode:'pull'|'open'|'spin'|'reset'|'close'|'ignore'|'fine'|null=null;
    private start=0;
    private readonly fine:Graphics;
    private readonly fineLabel:Label;
    private delta=0;
    private offset=0;
    private readonly popup:Node;
    private readonly pointer:Graphics;
    private readonly marks:Graphics;
    private readonly dot:Graphics;
    private readonly name:Label;
    private readonly dialState:Label;
    constructor(root:Node,private preview:(power:number)=>void,private releaseShot:(power:number)=>void,
        private adjust:(degrees:number,commit:boolean)=>void){
        const g=layer(root,'ShotControls');
        fillBox(g,X,-26,49,314,24,'#05211D');
        fillBox(g,X,-26,46,310,22,'#295448');
        fillBox(g,X,-15,31,252,14,'#071F1C');
        for(let i=0;i<=20;i++){
            const y=Y-i*10;
            line(g,X-(i%5?8:13),y,X+(i%5?8:13),y,i%5?1:2,i>17?'#FE9B73':i>12?GOLD:MINT,168);
        }
        for(const y of [30,17]){
            line(g,X-6,y+4,X,y-2,2.2,MILK);line(g,X+6,y+4,X,y-2,2.2,MILK);
        }
        this.dialState=label(root,'下拉',X,-159,50,15,MILK);
        disc(g,X,184,25,'#09231F');disc(g,X,185,23,GOLD);
        disc(g,X,185,21,'#DFDFCE');disc(g,X,187,19,MILK);
        ring(g,X,185,13,1.2,'#B9B787');
        this.name=label(root,'加塞',X,146,57,14,MILK);
        this.pointer=layer(root,'PowerKnob');
        this.marks=layer(root,'TipOffset');
        this.fine=layer(root,'FineAim');
        this.fineLabel=label(this.fine.node,'滑动微调',0,FINE_Y,91,15,GOLD);
        const k=layer(root,'SpinPanel');this.popup=k.node;
        k.fillColor=paint('#021915',194);k.rect(-900,-1200,1800,2400);k.fill();
        fillBox(k,0,0,319,408,28,GOLD);fillBox(k,0,0,315,404,26,'#0E3C32');
        label(this.popup,'选择母球击点',0,165,285,22,GOLD);
        label(this.popup,'拖动红点调节，松开确定',0,130,292,15);
        disc(k,0,1,89,'#DEDBBE');disc(k,0,6,85,'#FFFEEC');
        ring(k,0,4,66,1.5,'#7FAD9D');ring(k,0,4,36,1,'#9ABFB0');
        line(k,-81,4,81,4,1,'#7FAD9D');line(k,0,-76,0,84,1,'#7FAD9D');
        label(this.popup,'高杆',0,104,76,15,MILK);label(this.popup,'低杆',0,-103,76,15,MILK);
        for(const i of [-1,1]){
            label(this.popup,i<0?'左塞':'右塞',120*i,4,53,15,MILK);
            keycap(k,i*72,-155,116,46,i>0);
            label(this.popup,i<0?'居中':'完成',i*72,-155,106,16,i<0?MILK:INK);
        }
        this.dot=layer(this.popup,'CuePoint');
        this.reset();
    }
    get active(){return this.mode!==null;}
    get modal(){return this.popup.active;}
    get pulling(){return this.mode==='pull';}
    setReady(ready:boolean){this.fine.node.active=ready;}
    private drawFine(){
        const g=this.fine,y=FINE_Y;
        g.clear();
        fillBox(g,0,y,354,37,16,'#416F60');
        fillBox(g,0,y,351,34,15,'#0A2624');
        for(const side of [-1,1]){
            const x=148*side;
            fillBox(g,x,y,52,31,13,'#296653');
            for(const sign of [-1,1])line(g,x-3*side,y+sign*6,x+4*side,y,3,MILK);
            for(let i=0;i<11;i++){
                const tick=side*(51+i*6),h=i%5?4:8;
                line(g,tick,y-h,tick,y+h,i%5?1.3:2,i%5?FOAM:GOLD,i%5?151:239);
            }
        }
        const d=Math.round((this.offset+this.delta)*100)/100;
        this.fineLabel.string=d?(d>0?'右 ':'左 ')+Math.abs(d).toFixed(2)+'°':'滑动微调';
        if(d)disc(g,Math.sign(d)*(51+Math.min(60,Math.abs(d)*15)),y,3.6,MINT);
    }
    private turn(p:Point,commit:boolean){
        const button=Math.abs(this.start)>=120;
        const valid=Number.isFinite(p.x+p.y)&&Math.abs(p.y-FINE_Y)<62;
        const d=!valid?0:button?
            (onFine(p)&&p.x*Math.sign(this.start)>=120?Math.sign(this.start)*.1:0):
            Math.round(p.x-this.start)*.02;
        if(this.delta===d&&!commit)return;
        if(commit){this.offset+=d;this.delta=0;}else this.delta=d;
        this.drawFine();this.adjust(d,commit);
    }
    private draw(power=0){
        const g=this.pointer,y=Y-power*LENGTH;
        g.clear();
        if(power>0)line(g,X,Y,X,y,6,power>.88?'#FF9268':GOLD);
        disc(g,X,y-2,21,'#041C18');disc(g,X,y,20,'#AD622E');
        disc(g,X,y+1,18.5,MILK);disc(g,X,y,16.5,GOLD);
        for(let k=-1;k<=1;k++)line(g,X-8,y+4*k,X+8,y+4*k,2,INK);
        this.dialState.string=power?Math.round(100*power)+'%':'下拉';
    }
    private mark(){
        const s=this.spin,g=this.marks,k=this.dot;
        g.clear();k.clear();
        disc(g,X+s.side*14,185+s.top*14,4.4,'#DB432D');
        disc(k,s.side*66,4+s.top*66,10,'#992213');disc(k,s.side*66,4+s.top*66,8,'#E74B2C');
        const lr=Math.abs(s.side)>.18?s.side>0?'右':'左':'';
        const ud=Math.abs(s.top)>.18?s.top>0?'高':'低':'';
        this.name.string=ud?lr+ud+'杆':lr?lr+'塞':'加塞';
    }
    private pending=spinAt();
    begin(p:Point){
        if(this.active)return false;
        if(this.modal){
            this.mode=close(p,0,4,95)?'spin':Math.abs(p.y+155)<27&&Math.abs(Math.abs(p.x)-72)<63?(p.x<0?'reset':'close'):'ignore';
            this.pending=this.spin;
            this.move(p);
        }else if(close(p,X,184,31)||Math.abs(p.x-X)<27&&Math.abs(p.y-147)<15)this.mode='open';
        else if(Math.abs(p.x-X)<28&&Math.abs(p.y-Y)<30){this.mode='pull';this.start=p.y;}
        else if(this.fine.node.active&&onFine(p)){
            this.mode='fine';this.start=p.x;this.turn(p,false);
        }
        return this.active;
    }
    private power(p:Point){
        if(!Number.isFinite(p.x+p.y)||Math.abs(p.x-X)>75)return 0;
        const d=(this.start-p.y)/LENGTH;
        return d<.045?0:Math.min(1,Math.round(d*100)/100);
    }
    move(p:Point){
        if(this.mode==='fine'){this.turn(p,false);return;}
        if(this.pulling){const value=this.power(p);this.draw(value);this.preview(value);}
        if(this.mode==='spin'){this.spin=close(p,0,4,8)?spinAt():spinAt(p.x/66,(p.y-4)/66);this.mark();}
    }
    release(p:Point){
        const mode=this.mode;
        if(mode==='spin')this.move(p);
        this.mode=null;
        if(mode==='fine'){this.turn(p,true);return;}
        if(mode==='open'&&Math.abs(p.x-X)<34&&p.y>=130&&p.y<=217)this.popup.active=true;
        if(mode==='spin'||(mode==='close'||mode==='reset')&&Math.abs(p.x-(mode==='close'?72:-72))<63&&Math.abs(p.y+155)<27){
            if(mode==='reset')this.spin=spinAt();
            this.popup.active=false;this.mark();this.preview(0);
        }
        if(mode==='pull'){
            const power=this.power(p);
            this.draw();if(power)this.releaseShot(power);else this.preview(0);
        }
    }
    clear(){
        if(this.mode==='spin')this.spin=this.pending;
        this.delta=0;this.drawFine();
        this.popup.active=false;this.mode=null;this.mark();this.draw();
    }
    coarse(){if(this.offset){this.offset=0;this.drawFine();}}
    reset(){this.mode=null;this.offset=0;this.spin=spinAt();this.clear();}
}
