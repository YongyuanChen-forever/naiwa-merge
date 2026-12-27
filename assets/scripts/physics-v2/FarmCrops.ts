import {glyph} from './FarmGlyphs';
import type {Color,Graphics} from 'cc';
import {paint} from '../render/UIPrimitives';
import {CROPS,type Plant} from './FarmCore';
import type {FieldGrid} from './FarmLens';

const greens=['#285D37','#539F3F','#ADDB4F'] as const;
const mint=['#266045','#359854','#83CE52'] as const;
const sunny=['#3E702F','#80BD38','#D4ED65'] as const;
const inks=new Map<string,Color>();
function ink(hex:string){
    let c=inks.get(hex);
    if(!c){c=paint(hex);inks.set(hex,c);}
    return c;
}

// Replay the same local outlines for a touch on an overhanging fruit or
// leaf. The probe runs only on press/release, without a canvas or GPU readback.
// Even-odd ray crossings ignore transparent shadows and the soil underneath.
class CropProbe {
    fillColor=ink('#FFFFFF');
    hit=false;
    private inside=false;
    private x=0;private y=0;
    private startX=0;private startY=0;
    constructor(private px:number,private py:number){}
    moveTo(x:number,y:number){
        this.inside=false;this.x=this.startX=x;this.y=this.startY=y;
    }
    lineTo(x:number,y:number){
        if((this.y>this.py)!==(y>this.py)&&this.px<this.x+(this.py-this.y)*(x-this.x)/(y-this.y))
            this.inside=!this.inside;
        this.x=x;this.y=y;
    }
    quadraticCurveTo(a:number,b:number,x:number,y:number){
        const x0=this.x,y0=this.y;
        for(let j=1;j<=6;j++){
            const t=j/6,v=1-t;
            this.lineTo(v*v*x0+2*v*t*a+t*t*x,v*v*y0+2*v*t*b+t*t*y);
        }
    }
    ellipse(x:number,y:number,rx:number,ry:number){
        this.inside=((this.px-x)/rx)**2+((this.py-y)/ry)**2<=1;
    }
    close(){this.lineTo(this.startX,this.startY);}
    fill(){if(this.inside&&this.fillColor.a===255)this.hit=true;this.inside=false;}
}
export function hitsCrop(x:number,y:number,p:Plant,now:number,side:FieldGrid['side']){
    const probe=new CropProbe(x,y);
    cropCluster(probe,0,0,p,now,side);
    return probe.hit;
}

// Local coordinates start at the root. The same outlines draw the crop icons on seed packets.
class Brush {
    constructor(readonly g:Graphics|CropProbe,readonly x:number,readonly y:number,readonly s:number,readonly lean=0){}
    private u(a:number,b:number){return this.x+(a+this.lean*b)*this.s;}
    private v(b:number){return this.y+b*this.s;}
    at(a:number,b:number){this.g.moveTo(this.u(a,b),this.v(b));}
    to(a:number,b:number){this.g.lineTo(this.u(a,b),this.v(b));}
    arc(a:number,b:number,x:number,y:number){
        this.g.quadraticCurveTo(this.u(a,b),this.v(b),this.u(x,y),this.v(y));
    }
    fill(c:string){
        this.g.fillColor=ink(c);this.g.close();this.g.fill();
    }
    poly(c:string,...points:number[]){
        this.at(points[0],points[1]);
        for(let i=2;i<points.length;i+=2)this.to(points[i],points[i+1]);
        this.fill(c);
    }
    oval(c:string,x:number,y:number,rx:number,ry:number,alpha=255){
        const g=this.g;
        g.fillColor=alpha===255?ink(c):paint(c,alpha);
        g.ellipse(this.u(x,y),this.v(y),rx*this.s,ry*this.s);g.fill();
    }
}

// The two halves meet at a curved vein. Only the upper plane catches the sunlight.
function leaf(b:Brush,x:number,y:number,dx:number,dy:number,colors:readonly string[],width=.47){
    const k=dx+dy*.3<0?-width:width,u=-dy*k,v=dx*k;
    const a=x+dx*.49,h=y+dy*.49;
    b.at(x,y);b.arc(a+u,h+v,x+dx,y+dy);b.arc(a-u,h-v,x,y);b.fill(colors[0]);
    const tx=x+dx*.87,ty=y+dy*.87;
    b.at(x+dx*.1,y+dy*.1);b.arc(a+u*.82,h+v*.82,tx,ty);
    b.arc(a-u*.73,h-v*.73,x+dx*.1,y+dy*.1);b.fill(colors[1]);
    b.at(x+dx*.22,y+dy*.22);b.arc(a+u*.83,h+v*.83,tx,ty);
    b.arc(a+u*.14,h+v*.14,x+dx*.22,y+dy*.22);b.fill(colors[2]);
}

function carrot(b:Brush){
    leaf(b,1,16,-12,11,greens);
    leaf(b,1,16,12,9,mint);
    leaf(b,1,16,2,16,sunny,.61);
    // A tapered root with a slight turn at the tip.
    b.at(-4,0);b.arc(-12,21,1,20);b.arc(16,19,-1,1);b.arc(-3,0,-4,0);b.fill('#8D4023');
    b.at(-3,1);b.arc(-10,20,1,18.8);b.arc(13,18,-3,1);b.fill('#DF5723');
    b.at(-3,3);b.arc(-9,19,1,18.7);b.arc(10,17,-3,3);b.fill(CROPS[0].color);
    b.at(-4.8,11);b.arc(-5,18,2,17.7);b.arc(-3,16,-4.8,11);b.fill('#FFD768');
    b.poly('#FFE9A2',-4.8,14,-3.4,16,-1,16.5,-2.7,14.7);
    b.poly('#BD5327',7,14,1,13.5,6.8,12.5);
    b.poly('#CD5521',-5,10,0,9.8,-4.8,8.7);
    b.poly('#BD5327',2,6,-1.6,5.8,1,4.7);
}

function calyx(b:Brush){
    b.poly('#255631',-2,23,-2,28,1,29,1,24,9,25,5,22,8,19,1,21,-2,17,-3,21,-10,21,-5,24,-8,26);
    b.poly('#74B53D',-1,24,-1,27,0,27,0,23,6,24,3,22,5,21,0,22,-2,19,-2,22,-7,22,-3,24,-5,25);
    b.poly('#D5ED69',-4,24,0,23,-2,22,-6,22);
}
function tomato(b:Brush,icon:boolean){
    leaf(b,-1,20,icon?11:15,8,greens,.56);
    leaf(b,0,20,icon?-10:-14,icon?7:10,sunny,.54);
    b.oval('#8D3225',0,12.5,14,12.5);
    b.oval('#D63727',0,12.8,12.7,11.2);
    b.oval(CROPS[1].color,-1,14.6,11.5,9.6);
    b.at(-11,10);b.arc(-12,21,-2,21);b.arc(4,19,-4,17);b.arc(-9,16,-11,10);b.fill('#FF9160');
    b.oval('#FFF4C7',-7.4,17.1,2.4,1.7);
    b.oval('#FFD896',-10,13.8,.9,1);
    calyx(b);
    b.poly('#FF9565',4,4,8,6,6,4);
}

function corn(b:Brush){
    b.at(-6,4);b.arc(-12,31,1,31);b.arc(11,30,6,4);b.fill('#996128');
    b.at(-5,4);b.arc(-10,30,1,29.6);b.arc(9,29,5,4);b.fill('#EE9121');
    b.at(-5,7);b.arc(-9,30,1,29.4);b.arc(6,28,4,10);b.fill(CROPS[2].color);
    for(let row=0;row<4;row++){
        const h=13+row*4,d=row===3?.8:0;
        for(const x of [-4.8+d,.4]){
            b.poly(row===3||x<0?'#FFF195':'#FFE675',x,h,x+.4,h+3,x+3,h+3.4,x+3.7,h+.4);
        }
        b.poly('#DE8621',-5.6+d,h-.3,-1,h+.1,5.5-d,h-.5,0,h-1);
    }
    leaf(b,0,0,-13,19,greens,.36);
    leaf(b,-2,0,16,21,sunny,.34);
}

function strawberry(b:Brush,icon:boolean){
    leaf(b,1,20,icon?-11:-15,7,mint,.59);
    leaf(b,0,20,icon?9:13,icon?8:11,greens,.57);
    b.at(0,0);b.arc(-13,5,-13,16);b.arc(-13,26,0,24);
    b.arc(13,26,13,16);b.arc(13,5,0,0);b.fill('#882638');
    b.at(0,1.5);b.arc(-12,7,-11.6,16);b.arc(-12,24,0,23);
    b.arc(12,24,11.6,16);b.arc(12,7,0,1.5);b.fill('#CC2845');
    b.at(-2,4);b.arc(-12,10,-11.3,17);b.arc(-11,24,2,22);
    b.arc(16,20,-2,4);b.fill(CROPS[3].color);
    b.at(-10,12);b.arc(-11,20,-5,20);b.arc(-3,19,-6,17);b.fill('#FF98A1');
    b.oval('#FFEAC8',-8,17.5,1.5,1.2);
    for(const [x,y] of [[-6,12],[0,14],[6,15],[-2,8],[4,9]]){
        b.poly('#FFE595',x-1,y+.9,x+.6,y+1.3,x+.9,y,x,y-1.5);
    }
    calyx(b);
}

function vine(b:Brush,icon:boolean){
    leaf(b,-1,19,icon?-9:-14,icon?5:7,greens,.58);
    b.at(-2,20);b.arc(-3,28,6,28);b.to(6,25);b.arc(2,26,2,20);b.fill('#49582A');
    b.at(-1,21);b.arc(-1,27,5,27);b.arc(0,26,0,21);b.fill('#A4C447');
}
function pumpkin(b:Brush,icon:boolean){
    vine(b,icon);
    for(const d of [-1,1]){
        b.oval('#914023',7*d,11.3,8.8,10.3);
        b.oval('#E76C22',7*d,11.4,7.6,9.2);
        b.oval(CROPS[4].color,7*d-.5,13.1,6.7,7.5);
    }
    b.oval('#B54A1A',0,11.3,8.9,11.3);
    b.oval('#F88C1D',0,11.6,7.5,10);
    b.oval('#FFBD2C',-.8,13,6.1,8.8);
    b.oval('#FFDD62',-2,15.4,3.6,5.2);
    b.oval('#FFF4BA',-3.3,17.3,1.6,2);
    b.at(-13,11);b.arc(-14,16,-8,19);b.arc(-11,15,-13,11);b.fill('#FFE281');
    b.at(9,19);b.arc(13,18,13,15);b.to(10,16);b.fill('#FFCA45');
}
function watermelon(b:Brush,icon:boolean){
    vine(b,icon);
    b.oval('#205332',0,12,14.6,12);
    b.oval('#469E4B',0,12.3,13.4,10.8);
    b.oval(CROPS[5].color,-1,13.8,12.2,9.7);
    b.oval('#B6DF64',-4,16,8.1,6);
    for(const d of [-1,1]){
        b.at(d*2,23);b.arc(7*d,17,5*d,12);b.to(6*d,12);b.arc(5*d,6,2*d,2);
        b.arc(3*d,9,2.6*d,11);b.to(2*d,11);b.arc(4*d,16,2*d,23);b.fill('#267144');
        b.at(6*d,22);b.arc(13*d,17,12*d,11);b.to(13*d,12);b.arc(12*d,6,6*d,3);
        b.arc(10*d,7,9*d,12);b.to(10*d,12);b.arc(10*d,17,6*d,22);b.fill('#257644');
    }
    b.oval('#F5FFBC',-7,17.6,2.7,1.6);
    b.oval('#DFFF89',-10.4,14.8,1,.9);
}

const mature=[carrot,tomato,corn,strawberry,pumpkin,watermelon];
export function cropIcon(g:Graphics,x:number,y:number,crop:number,size:number):void {
    const i=CROPS[crop].art,s=size/(i===0||i===4?34:i===2?33:32);
    if(i>=6){glyph(g,i<8?(i-6)*4+3:15+(i-8)*4,x,y,size);return;}
    mature[i](new Brush(g,x,y-(i>=4?14:16)*s,s),true);
}

function growing(b:Brush,i:number,young:boolean){
    const tall=i===2,wide=i>=4;
    const h=young?9:wide?10:15;
    b.poly('#385B2A',-2,0,2,0,1,h+2,-2,h);
    b.poly('#A9D94B',-1,1,.3,2,.3,h,-1,h);
    if(young){
        const rise=tall?12:wide?5:7;
        const width=tall?.32:wide?.75:.59;
        leaf(b,0,6,-11,rise,i===3?greens:sunny,width);
        leaf(b,0,9,10,rise+1,i===3?mint:greens,width);
        leaf(b,0,3,6,2,mint);
        b.oval('#E9FA91',-7,7+rise*.64,1.5,.8);
        b.oval('#DDF882',5,10+rise*.5,1.4,.8);
        return;
    }
    const width=tall?.31:wide?.7:.53;
    leaf(b,0,7,-15,tall?16:wide?3:7,mint,width);
    leaf(b,0,4,14,tall?14:wide?4:7,greens,width);
    leaf(b,0,h-2,10,tall?14:9,sunny,wide?.72:.47);
    leaf(b,0,h-5,-6,14,i===3?mint:greens,wide?.64:.47);
    if(i===0){
        b.oval('#9D4628',0,2,5.5,4.2);
        b.oval(CROPS[i].color,-.3,2.7,4.3,3);
        b.oval('#FFD675',-2,4,1.7,.8);
    }else if(tall){
        leaf(b,0,3,1,17,sunny,.28);
    }else{
        b.poly(i===3?'#FFFEE6':'#FFE66B',-4,15,-5,18,-2,18,-1,21,1,19,4,20,4,17,6,15,3,14,2,11,0,13,-3,12);
        b.oval('#E58C23',.2,16,2.1,2);
        b.oval('#FFCC41',-.3,16.6,1.4,1.2);
    }
}

// Leaves on the ground cross the fruit silhouette, especially on creeping vines.
function runner(b:Brush,side:number){
    b.at(side*4,1);b.arc(side*9,10,side*17,6);b.arc(side*12,-2,side*4,1);b.fill('#285F37');
    b.at(side*6,2);b.arc(side*10,8,side*15,5.7);b.arc(side*10,3,side*6,2);b.fill('#A2D74D');
}

// Back to front, with a little perspective and a different bend on each stem.
const rows=[[0,13,.79,.05],[-24,1,.97,-.075],[24,-1,1,.06],[1,-12,1.1,-.04]] as const;
const compactRows=[[-14,3,.83,-.09],[14,4,.86,.09],[0,-10,.99,-.05]] as const;
// Keep the fruit legible at 5×5 and leave room at the front for care markers.
const pairedRows=[[-6.5,1,.76,.045],[6,-2,.82,-.065]] as const;
export function cropCluster(g:Graphics|CropProbe,x:number,y:number,p:Plant,now:number,side:FieldGrid['side']):void {
    const ripe=now>=p.end,art=CROPS[p.crop].art;
    const progress=Math.max(0,(now-p.start)/Math.max(1,p.end-p.start));
    const young=progress<.27;
    const growth=ripe?1:young?.72+progress:.79+progress*.21;
    for(const [dx,dy,scale,lean] of side===5?pairedRows:side===4?compactRows:rows){
        if(g instanceof CropProbe&&g.hit)return;
        const b=new Brush(g,x+dx,y+dy,scale*growth,lean);
        const radius=ripe?14:young?9:12;
        b.oval('#502316',1.5,-.5,radius,4,86);
        b.oval('#4B1B11',.5,0,radius*.64,2.2,120);
        if(art>=6){
            const size=(ripe?34:young?20:29)*scale*growth;
            const cy=y+dy+size*.42;
            if(g instanceof CropProbe){
                g.fillColor=ink('#FFFFFF');g.ellipse(x+dx,cy,size*.42,size*.46);g.fill();
            }else glyph(g,(art<8?(art-6)*4:12+(art-8)*4)+(ripe?2:young?0:1),x+dx,cy,size);
        }else if(!ripe)growing(b,art,young);
        else {
            mature[art](b,false);
            if(art===1||art>=3)runner(b,lean>0?1:-1);
            if(art===1||art===5)runner(b,lean>0?-1:1);
        }
    }
}
