import { Graphics, Node } from 'cc';
import { fillBox, paint, uiNode } from '../render/UIPrimitives';
import { CRUST, DRUM, GATE, ORIGIN, STAR } from './SlingCore';
import type { Prop } from './SlingCore';

export const INK='#234866', OCEAN='#246F92', CREAM='#FFFBEA', GOLD='#FFD04C', SNOW='#FFFFFF';
const BRONZE='#9C5528', TIMBER='#DC8242', SKY='#B0E5FA', BERRY='#E54A43';

export function layer(parent:Node,name:string){
    const g=uiNode(parent,name).addComponent(Graphics);
    g.lineCap=Graphics.LineCap.ROUND;g.lineJoin=Graphics.LineJoin.ROUND;
    return g;
}
export function dot(g:Graphics,x:number,y:number,r:number,color:string,alpha=255){
    g.fillColor=paint(color,alpha);g.circle(x,y,r);g.fill();
}
export function ring(g:Graphics,x:number,y:number,r:number,w:number,color:string,alpha=255){
    g.strokeColor=paint(color,alpha);g.lineWidth=w;g.circle(x,y,r);g.stroke();
}
export function line(g:Graphics,x:number,y:number,u:number,v:number,w:number,color:string,alpha=255){
    g.strokeColor=paint(color,alpha);g.lineWidth=w;g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
function poly(g:Graphics,color:string,xy:number[]){
    g.fillColor=paint(color);g.moveTo(xy[0],xy[1]);
    for(let i=2;i<xy.length;i+=2)g.lineTo(xy[i],xy[i+1]);
    g.close();g.fill();
}
export function spark(g:Graphics,x:number,y:number,r:number,color:string){
    poly(g,color,[x,y+r,x+r*.24,y+r*.24,x+r*.87,y,x+r*.24,y-r*.24,x,y-r,x-r*.24,y-r*.24,x-r*.87,y,x-r*.24,y+r*.24]);
}
function cloud(g:Graphics,x:number,y:number,r:number,c:string){
    line(g,x-r*1.34,y,x+r*1.21,y,1.14*r,c);
    dot(g,x-r*.55,y+r*.28,.84*r,c);dot(g,x+r*.27,y+r*.44,.99*r,c);
    dot(g,x+r,y+r*.1,.6*r,c);
}
function balloon(g:Graphics,x:number,y:number,r:number){
    for(const s of [-1,1])line(g,x+s*r*.65,y-.5*r,x+s*r*.21,y-1.48*r,1.5,'#74B0C4');
    fillBox(g,x,y-1.6*r,.66*r,.38*r,2,'#C5A092');
    fillBox(g,x,y-1.48*r,.7*r,.13*r,1,'#FFDEAD');
    const colors=['#FFA999','#FFF0D6','#FFAD98'];
    for(let i=0;i<3;i++){
        const a=r*(1-i*.34);
        g.fillColor=paint(colors[i]);
        g.moveTo(x,y-1.22*r);
        g.bezierCurveTo(x-a*.2,y-1.22*r,x-a,y-r*.68,x-a,y);
        g.bezierCurveTo(x-a,y+r*.61,x-a*.57,y+r,x,y+r);
        g.bezierCurveTo(x+a*.57,y+r,x+a,y+r*.61,x+a,y);
        g.bezierCurveTo(x+a,y-r*.68,x+a*.2,y-1.22*r,x,y-1.22*r);
        g.close();g.fill();
    }
    fillBox(g,x,y-1.17*r,.6*r,.21*r,1.2,'#FFF3CC');
}
// Block-print sky, banks of clouds and a pair of distant passenger balloons.
export function sky(g:Graphics,sunset=false){
    g.fillColor=paint(sunset?'#514691':'#3984C6');g.rect(-1200,-1200,2400,2400);g.fill();
    const hues=sunset?['#514691','#594896','#614A99','#684DA0','#7052A5','#7E58A8',
        '#8C5EAB','#9F65AF','#B573B1','#C17CB2','#CE85AD','#DD8CA8','#E496A5',
        '#ECA09F','#F8A991','#FFBA8F','#FFCE9E']:
        ['#3984C6','#3C8BCB','#4093D0','#439AD5','#46A1D9','#4AA8DE','#50AFE2',
        '#58B6E6','#60BEEB','#69C4EF','#71CBF1','#7CD1F4','#89D9F6','#97DFF9','#A4E5FA','#B2EBFB','#C4F0FC'];
    for(let i=0;i<hues.length;i++){
        g.fillColor=paint(hues[i]);g.rect(-1200,387-i*33,2400,34);g.fill();
    }
    g.fillColor=paint('#D6F3FF');g.rect(-1200,-1200,2400,1060);g.fill();
    for(let i=0;i<90;i++){
        const x=(i*131+51)%435-217,y=(i*83+(i*i)%43)%515-134;
        if(i%8)dot(g,x,y,1+i%3*.28,SNOW,65);
        else spark(g,x,y,2.7+i%4,'#C5F0FF');
    }
    for(const s of [-1,1]){
        line(g,s*78,351,s*95,351,2.5,SKY);
        spark(g,s*80,351,6,CREAM);
        for(let i=0;i<3;i++)line(g,s*(83+i*5),392+i*6,s*(109+i*8),392+i*6,2,SNOW,98);
    }
    for(let i=0;i<5;i++)dot(g,-179,219,83-i*12,'#FFF1AB',24);
    dot(g,-179,219,29,'#FFF8BE');ring(g,-179,219,34,2,CREAM,132);
    cloud(g,-156,199,22,sunset?'#C68DB7':'#AFDFF8');cloud(g,-153,202,20,sunset?'#F0C3BD':'#E2F5FF');
    cloud(g,185,146,31,sunset?'#CD8BB0':'#9DD9F6');cloud(g,187,148,27,sunset?'#F4B8BA':'#C7EAFE');
    if(!sunset){cloud(g,-71,131,11,'#9CD8F9');cloud(g,74,208,10,'#92D0F4');}
    else for(const [x,y] of [[101,248],[-55,231],[-20,195],[78,146]]){
        line(g,x,y,x-20,y-11,1.6,'#FFDEDB',132);
        spark(g,x-20,y-11,3,CREAM);
    }
    for(const [x,y] of [[70,135],[93,143],[102,130],[-123,81],[-98,88]]){
        for(const s of [-1,1])line(g,x,y,x+s*5,y+2.4,1.8,CREAM,178);
    }
    if(!sunset){balloon(g,-167,52,15);balloon(g,153,-26,23);}
    for(const [x,y,r] of [[-190,-33,44],[189,-109,47],[-89,-79,13],[106,-64,10]]){
        cloud(g,x,y,r,sunset?'#F4AF9E':'#BBEAFB');cloud(g,x+3,y+4,r*.86,sunset?'#FFDBC0':'#DDF4FF');
    }
    // Far ridges peek through the cloud sea.
    for(const s of [-1,1]){
        poly(g,sunset?'#BD94C3':'#87C8E4',[s*33,-245,s*141,-91,s*204,-184,s*255,-58,s*390,-265]);
        poly(g,'#EFFBFF',[s*120,-121,s*141,-91,s*161,-120,s*149,-115,s*142,-129,s*132,-116]);
        poly(g,sunset?'#957EB8':'#72B7DE',[s*77,-280,s*199,-121,s*308,-280]);
    }
    for(let i=0;i<2;i++){
        const c=sunset?(i?'#FFF2EE':'#EED8ED'):(i?'#E7F7FF':'#B5DBF1');
        for(const s of [-1,1]){
            cloud(g,216*s,-202-10*i,49,c);cloud(g,123*s,-232-11*i,38,c);
            cloud(g,56*s,-254-12*i,26,c);
        }
        g.fillColor=paint(c);g.rect(-1200,-1200,2400,944-i*11);g.fill();
    }
    for(const s of [-1,1]){
        cloud(g,173*s,-280,43,SNOW);cloud(g,78*s,-291,34,SNOW);
    }
    g.fillColor=paint(SNOW);g.rect(-1200,-1200,2400,900);g.fill();
    for(const s of [-1,1])cloud(g,128*s,-429,31,'#E1F4FD');
    cloud(g,0,-292,26,SKY);cloud(g,0,-286,25,CREAM);
}

export function key(g:Graphics,x:number,y:number,w:number,h:number,lit:boolean){
    const r=Math.min(20,h/2);
    fillBox(g,x,y-3,w,h,r,lit?'#CF7130':'#3180AD');
    fillBox(g,x,y,w,h,r,lit?'#ED9A32':'#86CCE7');
    fillBox(g,x,y+1,w-3,h-4,r-2,lit?'#FFD463':CREAM);
    line(g,x-w*.22,y+h*.39,x+w*.18,y+h*.39,1.8,SNOW,162);
}

function starShape(g:Graphics,x:number,y:number,r:number,c:string){
    // Plump, rounded points.
    const xy=(i:number)=>{
        const a=i*Math.PI/5,d=i%2?r*.59:r;
        return [x+d*Math.sin(a),y+d*Math.cos(a)];
    };
    g.fillColor=paint(c);
    for(let i=0;i<10;i++){
        const [u,v]=xy(i),[a,b]=xy(i-1),[e,f]=xy(i+1);
        const round=i%2?.18:.3;
        const sx=u+(a-u)*round,sy=v+(b-v)*round;
        if(!i)g.moveTo(sx,sy);else g.lineTo(sx,sy);
        g.quadraticCurveTo(u,v,u+(e-u)*round,v+(f-v)*round);
    }
    g.close();g.fill();
}
function starFace(g:Graphics,x:number,y:number,r:number){
    starShape(g,x,y-r*.1,r*1.22,'#BB5723');
    starShape(g,x,y,r*1.22,'#EA8A18');
    starShape(g,x,y+r*.06,r*1.09,'#FFF5A3');
    starShape(g,x,y,r,'#FFD23D');
    for(const s of [-1,1]){
        line(g,x+s*r*.22,y,x+s*r*.22,y+r*.13,.14*r,'#783B23');
        dot(g,x+s*r*.38,y-r*.13,.10*r,'#FC9064');
    }
    g.strokeColor=paint('#783B23');g.lineWidth=r*.078;
    g.moveTo(x-r*.12,y-.09*r);g.quadraticCurveTo(x,y-.29*r,x+r*.12,y-.09*r);g.stroke();
    dot(g,x-.1*r,y+.53*r,.088*r,SNOW);
}
export function hud(g:Graphics){
    key(g,144,351,72,39,false);
    key(g,0,295,355,47,false);
    for(const s of [-1,1])line(g,82*s,284,82*s,306,2,'#A9D9E7');
    starFace(g,99,295,10);
    fillBox(g,-49,-345,267,60,21,'#C7EAF5');fillBox(g,-49,-343,267,60,21,'#E9F8FF');
    key(g,136,-342,89,53,true);
}
function wafer(g:Graphics,w:number){
    const h=2*CRUST;
    fillBox(g,0,-1,w,h+1,6,'#98452B');
    fillBox(g,0,0,w-3,h-2,5,'#EE9653');
    line(g,-w/2+4,-6,w/2-4,-6,2.7,'#FFEE96');
    fillBox(g,0,4,w-4,13,4,'#FFD27A');
    for(let i=0;i<w-16;i+=12){
        const x=-w/2+9+i;
        line(g,x-3,1,x+3,7,2,'#DE8A4E');line(g,x-3,7,x+3,1,2,'#DE8A4E');
    }
    for(const s of [-1,1])line(g,s*4,10,s,5,2,'#FFF7D7');
}
function pinwheel(g:Graphics){
    dot(g,0,0,22,'#FFFFFF',98);ring(g,0,0,24,1.4,SNOW,182);
    for(let i=0;i<4;i++){
        const a=Math.PI*i/2,c=Math.cos(a),s=Math.sin(a);
        const p=(x:number,y:number)=>[x*c-y*s,y*c+x*s];
        poly(g,'#B34546',[0,0,...p(-10,9),...p(-9,22),...p(8,18),...p(9,12)]);
        poly(g,i%2?'#FFD459':'#FF7159',[0,0,...p(-8,10),...p(-8,20),...p(7,17),...p(7,12)]);
        poly(g,'#FFF5CB',[0,0,...p(-8,20),...p(-8,10)]);
    }
    dot(g,0,0,6.4,'#994541');dot(g,0,1,5,CREAM);dot(g,0,1,2.6,GOLD);
}
function drum(g:Graphics){
    dot(g,0,-2,DRUM,'#50409D');dot(g,0,0,DRUM,'#7866D2');
    ring(g,0,0,27,3,'#E7DCFF');dot(g,0,0,23,'#483888');dot(g,0,1,21,'#9A7BEE');
    for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        dot(g,27*Math.cos(a),27*Math.sin(a),2.1,'#FFD469');
    }
    for(const y of [-8,2])for(const s of [-1,1])line(g,s*10,y,0,y+7,4.7,CREAM);
}
function portal(g:Graphics,dir:number){
    const border=dir?'#912465':'#064A83',color=dir?'#FF65A8':'#44E9F2';
    dot(g,0,0,GATE+5,CREAM,86);
    dot(g,0,0,GATE+1.5,border);ring(g,0,0,GATE-2,4.5,color);
    ring(g,0,0,GATE-5,1.4,CREAM);
    // Converging arrows at the inlet, two arrows pointing along the ejection velocity at the outlet.
    if(dir){
        for(const dx of [-4,5]){
            for(const sign of [-1,1])line(g,dir*(dx-4-sign*4),dx*.54-2+sign*7,
                dir*(dx+4),dx*.54+2,4.3,CREAM);
        }
    }else{
        for(const s of [-1,1])for(const t of [-1,1])line(g,s*14,t*6,s*7,0,3.2,CREAM);
        spark(g,0,0,5,color);
    }
    for(const s of [-1,1]){
        dot(g,s*17,s*17,5,border);spark(g,s*17,s*17,4.7,SNOW);
    }
}
export function drawProp(g:Graphics,p:Prop){
    if(p.kind==='gate')portal(g,0);
    if(p.kind==='exit')portal(g,p.dir);
    if(p.kind==='wafer')wafer(g,p.width);
    if(p.kind==='fan')pinwheel(g);
    if(p.kind==='drum')drum(g);
    if(p.kind==='star'){
        dot(g,0,0,29,'#FFF38D',64);
        starShape(g,0,0,STAR*1.54,CREAM);
        starFace(g,0,0,STAR*1.14);
    }
}

const ARM=42, REST=ORIGIN.y;
export function sling(g:Graphics){
    // Curved wooden forks with wrapped red binding and brass studs.
    for(const [w,c] of [[28,'#834329'],[23,TIMBER],[15,'#F6B764']] as const){
        line(g,0,REST-42,0,REST-91,w,c);
        for(const s of [-1,1]){
            g.strokeColor=paint(c);g.lineWidth=w*.74;
            g.moveTo(0,REST-48);g.quadraticCurveTo(s*ARM,REST-38,s*ARM,REST);g.stroke();
        }
    }
    for(const s of [-1,1]){
        line(g,s*23,REST-32,s*32,REST-24,2,CREAM,164);
        const x=s*ARM;
        line(g,x,REST+4,x,REST-10,22,BRONZE);
        for(let i=0;i<3;i++){
            line(g,x-9,REST+3-i*5,x+9,REST+6-i*5,6,'#A12F2B');
            line(g,x-9,REST+4-i*5,x+9,REST+7-i*5,4,BERRY);
        }
    }
    poly(g,BERRY,[-9,REST-55,-47,REST-61,-35,REST-68,-39,REST-76,-9,REST-66]);
    fillBox(g,0,REST-57,36,16,7,'#AC3D2B');fillBox(g,0,REST-55,36,13,6,'#FA6548');
    dot(g,0,REST-56,6.8,BRONZE);dot(g,0,REST-55,5.8,GOLD);spark(g,0,REST-55,4,CREAM);
    for(let i=0;i<3;i++)line(g,-9,REST-70-i*6,9,REST-73-i*6,2,TIMBER);
    cloud(g,0,REST-102,16,SKY);cloud(g,0,REST-100,15,SNOW);
}
export function strings(g:Graphics,x:number,y:number){
    for(const s of [-1,1]){
        const u=s*ARM;
        line(g,u,REST,x,y-3,8,'#6C3829');
        line(g,u,REST+1,x,y-2,4,'#FA9946');
        dot(g,u,REST,7,'#9E4C22');dot(g,u,REST+.5,5.5,'#FBC359');dot(g,u-1,REST+2,2,CREAM);
    }
}
export function badge(g:Graphics){
    g.fillColor=paint('#073458',142);g.rect(-1100,-1100,2200,2200);g.fill();
    fillBox(g,0,-5,319,288,31,'#347CAD');fillBox(g,0,0,318,286,31,'#9CDAEF');
    fillBox(g,0,0,310,278,27,CREAM);
    for(const s of [-1,1]){
        cloud(g,71*s,49,17,'#C8EFFD');
        spark(g,s*55,69,10,GOLD);spark(g,s*102,65,6,'#FF9961');
        spark(g,s*45,39,5,'#FF9961');
    }
    dot(g,0,54,34,'#F9AA43');dot(g,0,55,32,'#FFE789');ring(g,0,55,29,1.8,CREAM);
    key(g,-69,-90,122,46,false);key(g,69,-90,122,46,true);
}
