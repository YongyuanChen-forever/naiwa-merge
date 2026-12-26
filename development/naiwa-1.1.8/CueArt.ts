import { Graphics, Node } from 'cc';
import { fillBox, paint, uiNode } from '../render/UIPrimitives';
import { X, Y, POCKETS, R } from './CueCore';

export const INK='#102E2C', MILK='#FFF5D7', GOLD='#FFDE82', MINT='#8EF4CA', FOAM='#B1DCD0';
const BRASS='#D79345',BARK='#4A251D',MOSS='#1B7156';
const PALETTES=[
    ['#A4BFC0','#FFFFFF','#FFFBEF'],['#A41E42','#F14161','#FF96A3'],
    ['#143782','#3072EB','#87CEFF'],['#B04B02','#FF9618','#FFE464'],
    ['#4E1FA5','#9556ED','#F3B8EB'],['#9D3708','#F3671F','#FFA75B']
] as const;
export const cueColor=(id:number)=>PALETTES[id][2];
export function layer(n:Node,name:string):Graphics{
    const g=uiNode(n,name).addComponent(Graphics);
    g.lineCap=Graphics.LineCap.ROUND;g.lineJoin=Graphics.LineJoin.ROUND;
    return g;
}
export function disc(g:Graphics,x:number,y:number,r:number,c:string,a=255){
    g.fillColor=paint(c,a);g.circle(x,y,r);g.fill();
}
export function ring(g:Graphics,x:number,y:number,r:number,w:number,c:string,a=255){
    g.strokeColor=paint(c,a);g.lineWidth=w;g.circle(x,y,r);g.stroke();
}
export function line(g:Graphics,x:number,y:number,u:number,v:number,w:number,c:string,a=255){
    g.strokeColor=paint(c,a);g.lineWidth=w;g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
export function spark(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);g.moveTo(x,y+r);
    for(let i=1;i<8;i++){
        const t=i*Math.PI/4,d=r*(i%2?.32:1);
        g.lineTo(x+Math.sin(t)*d,y+Math.cos(t)*d);
    }
    g.close();g.fill();
}
export function keycap(g:Graphics,x:number,y:number,w:number,h:number,lit:boolean){
    fillBox(g,x,y-3,w,h,17,lit?'#95552A':'#0C2320');
    fillBox(g,x,y,w,h,17,lit?'#FFF4C2':'#79B6A1');
    fillBox(g,x,y-1,w-3,h-4,15.5,lit?GOLD:'#24584C');
}

export function room(g:Graphics){
    g.fillColor=paint('#0D312E');g.rect(-1100,-1400,2200,2800);g.fill();
    for(let i=-15;i<=15;i++){
        line(g,-500,44*i-312,500,44*i+312,1,'#5BC69C',32);
        line(g,500,44*i-312,-500,44*i+312,1,'#5BC69C',32);
    }
    for(const s of [-1,1]){
        for(let i=0;i<9;i++)disc(g,238*s,391*s,280-30*i,'#66D0AB',6);
        for(let j=0;j<3;j++){
            const y=22*j+377;
            line(g,-141,y*s,-93,y*s,1.3,BRASS,112);
            line(g,93,y*s,141,y*s,1.3,BRASS,112);
        }
        for(let i=0;i<9;i++){
            const x=146-i*14,y=382+i*3;
            spark(g,x*s,y*s,i===3?6.5:2.4,i%3?'#44755D':'#AA8F53');
        }
        // Short brass bars and tapered rays framing the title.
        line(g,69*s,351,92*s,351,2,BRASS);
        line(g,71*s,356,79*s,356,1,GOLD);line(g,71*s,346,79*s,346,1,GOLD);
        spark(g,89*s,351,6,GOLD);
    }
    keycap(g,144,351,72,39,false);
    fillBox(g,0,292,354,57,17,'#658A67');
    fillBox(g,0,292,351,54,16,'#143F38');
    for(const s of [-1,1]){
        line(g,89*s,274,89*s,310,1.3,'#4C7761');
        spark(g,89*s,292,3.7,'#92AA73');
    }
    keycap(g,126,-345,106,45,true);
    ring(g,95,-342,6.7,2.2,INK);line(g,91,-350,99,-350,2.2,INK);
    line(g,93,-354,97,-354,2,INK);
    fillBox(g,-58,-345,239,45,16,'#4F795E');fillBox(g,-58,-345,236,42,15,INK);
    fillBox(g,-52,-345,104,16,8,'#051D19');
}

// A triangular rack, crossed cues and a frog stamped into the nap.
function crest(g:Graphics){
    const c='#195D49',lit='#3B8E6B';
    for(const s of [-1,1]){
        line(g,-39*s,-35,39*s,35,3,c);
        line(g,-39*s,-35,-23*s,-20,5,c);
        line(g,-31*s,-28,-29*s,-26,5,lit);
        line(g,-25*s,-14,0,31,5,c);
    }
    line(g,-25,-14,25,-14,5,c);
    for(const s of [-1,1]){
        disc(g,9*s,9,7,c);
        disc(g,9*s,9,5.5,MOSS);
        disc(g,9*s,9,1.9,c);
    }
    fillBox(g,0,-1,34,17,8,c);fillBox(g,0,-1,30,14,7,MOSS);
    g.strokeColor=paint(c);g.lineWidth=2;g.moveTo(-6,1);g.quadraticCurveTo(0,-6,6,1);g.stroke();
    spark(g,0,-29,4.5,lit);
    for(const s of [-1,1])line(g,8*s,-29,19*s,-29,1.3,lit);
}

function felt(g:Graphics){
    fillBox(g,0,0,328,472,10,'#134C3C');
    fillBox(g,0,0,X*2,Y*2,4,'#136249');
    // Pool of overhead light, fine woven flecks and dark seams at the rails.
    for(let i=0;i<16;i++){
        const w=X*2-i*10,h=Y*2-i*16;
        g.fillColor=paint('#5EC088',5);
        g.roundRect(-w/2,-h/2,w,h,4+i*4);g.fill();
    }
    for(let i=0;i<420;i++){
        const x=(i*71%301)-150,y=((i*103+(i*i)%191)%442)-221;
        line(g,x,y,x+.9,y+.6,1,i%2?'#D2EDBC':'#083E35',25);
    }
    for(const s of [-1,1]){
        for(let i=0;i<3;i++){
            const x=(X-2-i*3)*s,y=(Y-2-i*3)*s;
            line(g,x,-Y+4,x,Y-4,4,'#092A27',44-i*14);
            line(g,-X+4,y,X-4,y,4,'#092A27',44-i*14);
        }
        line(g,-146,s*116,146,s*116,1.1,'#9ADCA0',53);
        ring(g,0,s*116,4,1.1,'#BAE8A8',110);
        disc(g,0,s*116,1.5,'#E0E8AB',100);
    }
    crest(g);
}
function trim(g:Graphics){
    // Six separate cushions. Gaps line up with pocket centers.
    for(const s of [-1,1]){
        for(const [w,c] of [[9,'#113B2D'],[6,'#328860'],[2,'#5BC084']] as const){
            const y=(Y+4)*s;
            line(g,-122,y,122,y,w,c);
            for(const t of [-1,1]){
                const x=(X+4)*s;
                line(g,x,28*t,x,194*t,w,c);
            }
        }
        for(const t of [-1,1]){
            const x=171*s;
            line(g,x,22*t,x,202*t,7,'#F6A756',47);
            line(g,x+4*s,22*t,x+4*s,202*t,1,'#331818',167);
            line(g,29*t,239*s,119*t,239*s,1,'#FDEFA4',76);
        }
        const sights=(x:number,y:number)=>{
            spark(g,x,y-.7,5.1,BARK);spark(g,x,y,4.6,GOLD);
            disc(g,x,y,1.3,MILK);
        };
        for(const i of [-3,-2,-1,1,2,3])sights(s*171,i*55);
        for(const i of [-1,0,1])sights(i*72,s*242);
    }
    for(const {x,y} of POCKETS){
        const sx=Math.sign(x),sy=Math.sign(y);
        disc(g,x+sx*6,y+sy*6,24.5,BARK);
        disc(g,x+sx*6,y+sy*6,23,'#AD5F28');
        disc(g,x+sx*6,y+sy*6+1.7,22,GOLD);
        disc(g,x+sx*5,y+sy*5,20,BRASS);
        // Leather lip, lit edge, dark throat.
        disc(g,x,y,22.7,'#12312A',190);
        disc(g,x,y+.5,21.6,'#FFEB9E');
        disc(g,x,y-.25,20.3,'#C58341');
        disc(g,x,y,18.6,'#57382B');
        disc(g,x,y+1,17.2,'#081B19');
        disc(g,x,y+3,14.5,'#040F0D');
        disc(g,x+sx*23,y+sy*15,1.9,'#965721');
        disc(g,x+sx*22.5,y+sy*15+.55,1,MILK);
    }
}

export function table(g:Graphics){
    fillBox(g,0,-6,366,504,34,'#071F1D');
    fillBox(g,0,-2,364,504,33,'#351C16');
    fillBox(g,0,1,362,501,32,'#E6A353');
    fillBox(g,0,0,358,498,32,'#673323');
    fillBox(g,0,1,351,492,30,'#995534');
    fillBox(g,0,1,335,478,25,'#522D26');
    felt(g);trim(g);
}

export function shell(g:Graphics,x:number,y:number,id:number,scale:number){
    const [low,mid,top]=PALETTES[id],r=R*scale;
    disc(g,x+1,y-r*.19,r*1.04,'#042C22',110);
    disc(g,x,y-r*.08,r,'#0B312E',174);
    disc(g,x,y,r,low);
    disc(g,x,y+r*.065,r*.925,mid);
    disc(g,x,y+r*.17,r*.812,top);
    if(id)disc(g,x,y+r*.05,r*.665,'#FFFBDC');
    else ring(g,x,y,r*.92,1.6*scale,MILK);
    disc(g,x-.44*r,y+.68*r,r*.122,'#FFFFFF',225);
    disc(g,x-.65*r,y+.48*r,r*.058,'#FFFFFF',225);
}
