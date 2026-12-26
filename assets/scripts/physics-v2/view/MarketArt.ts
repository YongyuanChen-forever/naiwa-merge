import { Graphics, Node, UIOpacity } from 'cc';
import { fillBox, paint, uiNode } from '../../render/UIPrimitives';

// Night set in board coordinates. Static geometry is built once, behind all fruit.
function rect(g:Graphics, x:number,y:number,w:number,h:number,c:string,alpha=255) {
    g.fillColor=paint(c,alpha);g.rect(x,y,w,h);g.fill();
}
function path(g:Graphics,c:string,...points:number[]){
    g.fillColor=paint(c);g.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
    g.close();g.fill();
}
function line(g:Graphics,x:number,y:number,u:number,v:number,w:number,c:string) {
    g.lineWidth=w;g.strokeColor=paint(c);g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
export function dot(g:Graphics,x:number,y:number,r:number,c:string,alpha=255) {
    g.fillColor=paint(c,alpha);g.circle(x,y,r);g.fill();
}
export function star(g:Graphics,x:number,y:number,s:number,c:string) {
    path(g,c,x,y+s,x+s*.23,y+s*.24,x+s*.78,y,x+s*.23,y-s*.24,x,y-s,x-s*.23,y-s*.24,x-s*.78,y,x-s*.23,y+s*.24);
}
function mix(c:string,d:string,t:number):string {
    let rgb='#';
    for(let i=1;i<7;i+=2) {
        const a=parseInt(c.slice(i,i+2),16), b=parseInt(d.slice(i,i+2),16);
        rgb+=Math.round(a+(b-a)*t).toString(16).padStart(2,'0');
    }
    return rgb;
}
function sky(g:Graphics,x:number,w:number,y:number,top:number,c:string,d:string,n:number) {
    const h=(top-y)/n;
    for(let i=0;i<n;i++)rect(g,x,y+i*h,w,h+.12,mix(c,d,i/(n-1)));
}
function lantern(g:Graphics,x:number,y:number,s:number) {
    line(g,x,y+9*s,x,y-20*s,1.4*s,'#EBAC64');
    fillBox(g,x,y,10*s,24*s,1.5*s,'#8A4260');
    dot(g,x,y,14*s,'#FFAC57',36);
    fillBox(g,x,y,17*s,20*s,7*s,'#E46755');
    fillBox(g,x,y,11*s,20*s,5*s,'#FFA453');
    fillBox(g,x-2*s,y+1*s,4*s,13*s,2*s,'#FFE39C');
    fillBox(g,x,y-18*s,3*s,7*s,1*s,'#F5774E');
}
function lights(g:Graphics,y:number,r:number,sag:number,n:number) {
    let last=y;
    for(let i=1;i<=n;i++){
        const x=-r+2*r*i/n,h=y-4*sag*i*(n-i)/(n*n);
        line(g,x-2*r/n,last,x,h,1.2,'#473254');
        last=h;
        if(i===n)continue;
        if(i%4===1)lantern(g,x,h-8,.65);
        else {
            line(g,x,h,x,h-3,1,'#473254');
            dot(g,x,h-4,6,'#FFCF73',48);
            dot(g,x,h-4,2.35,i%2?'#FFE598':'#FFB675');
        }
    }
}
function wheel(g:Graphics,x:number,y:number,r:number) {
    const ink='#AC7397',shine='#FFD391';
    for(const side of [-1,1])line(g,x,y,x+side*r*.51,y-r*1.4,3,ink);
    for(const rr of [.85,1]) {
        g.lineWidth=1.25;g.strokeColor=paint(ink);g.circle(x,y,r*rr);g.stroke();
    }
    for(let i=0;i<12;i++) {
        const t=i*Math.PI/6,xx=x+Math.sin(t)*r,yy=y+Math.cos(t)*r;
        line(g,x,y,xx,yy,.8,ink);dot(g,xx,yy,2,shine);
        fillBox(g,xx,yy-4,6.5,6,2,i%2?'#A46B92':'#C4758E');
        fillBox(g,xx,yy-3.2,4,2,1,shine);
    }
    dot(g,x,y,6,ink);dot(g,x,y,3.4,shine);
}
function stall(g:Graphics,x:number,y:number,w:number,c:string) {
    const post='#67426A';
    rect(g,x,y-58,w,56,post);
    rect(g,x+4,y-44,w-8,39,'#E3856D');
    rect(g,x+6,y-38,w-12,31,'#FFC47C');
    for(let j=1;j<4;j++)rect(g,x+w*j/4-1,y-40,2,35,post);
    for(let i=0;i<7;i++) {
        const a=x+i*w/7,b=a+w/7,col=i%2?'#FFE0A0':c;
        path(g,col,a,y,b,y,b-4+(6-i)*1.35,y+13,a-4+(7-i)*1.35,y+13);
        fillBox(g,(a+b)/2,y-1,w/7+.1,9,4,col);
    }
    rect(g,x,y-49,w,11,'#4F375D');
}
function market(g:Graphics) {
    sky(g,-169,338,-89,43,'#FEB184','#AC83BF',55);
    sky(g,-169,338,43,149,'#AC83BF','#535495',48);
    rect(g,-169,-254,338,166,'#FEB184');
    // Soft gold moon and wisps.
    dot(g,-91,62,43,'#FFD59B',29);dot(g,-91,62,33,'#FFE0A6',53);
    dot(g,-91,62,25,'#FFE8A6');dot(g,-97,69,14,'#FFF1C0');
    for(const [x,y,w] of [[-126,45,59],[-111,39,41],[78,30,50],[119,36,27],[-35,-14,46],[14,-19,21]]) {
        fillBox(g,x,y,w,3.4,1.7,'#F3B5AC');
    }
    for(let i=0;i<29;i++){
        const x=(i*103%321)-160,y=(i*59%120)+12;
        if(Math.hypot(x+91,y-62)>29) {
            if(i%5===0)star(g,x,y,4,'#FFE9AC');else dot(g,x,y,i%2?1.1:.72,'#FFE8C3');
        }
    }
    // Layered riverside silhouette with a lit observation wheel.
    wheel(g,99,-67,53);
    path(g,'#C38096',-169,-49,-137,-38,-79,-76,-43,-57,-8,-63,33,-50,82,-91,169,-62,169,-166,-169,-166);
    for(let j=0;j<15;j++) {
        const x=j*23-169,top=-74-(j*37%42);
        rect(g,x,top-93,Math.min(23,169-x),93,'#9A6B92');
        if(j%3===1)rect(g,x+4,top,13,8,'#9A6B92');
        if(j<14)for(let k=0;k<4;k++)if((k+j)%3!==0)
            rect(g,x+4+9*(k%2),top-8-8*Math.floor(k/2),4,4,'#FFCA8D');
    }
    for(const [x,w] of [[-168,71],[-96,66],[-28,57],[31,66],[99,69]]) {
        stall(g,x,-126-10*Math.cos(x),w,x%2?'#E96B5B':'#528490');
    }
    rect(g,-169,-245,338,94,'#584575');
    sky(g,-169,338,-245,-154,'#3C365E','#71527E',24);
    for(let i=0;i<24;i++)rect(g,i*79%308-158,-159-i*11%53,6+i%4*5,1.5,i%2?'#FFBE85':'#F18794',96);
    lights(g,144,167,23,14);
    fillBox(g,0,-237,337,35,8,'#3C365E');
}
export function drawCardSky(g:Graphics,night:boolean) {
    fillBox(g,0,145,294,174,16,night?'#514480':'#9AD6DE');
    sky(g,-147,294,94,214,night?'#FFA782':'#FFE29B',night?'#514480':'#9AD6DE',32);
    if(night) {
        dot(g,48,189,11,'#FFDF97',67);dot(g,48,189,8,'#FFE9AD');
        lights(g,226,125,20,10);
    } else {
        dot(g,49,193,10,'#FFF4BD');
        fillBox(g,-92,177,48,6,3,'#FFF3D4');fillBox(g,-60,181,29,5,2.5,'#FFF3D4');
    }
    for(const x of [-125,-58,56,124])star(g,x,140+(x*x%37),4.4,'#FFF5CB');
    fillBox(g,0,85,294,54,16,night?'#543968':'#F9CB85');
    rect(g,-147,98,294,14,night?'#543968':'#F9CB85');
}
export function nightSet(parent:Node):Node {
    const n=uiNode(parent,'NightMarketSet'),g=n.addComponent(Graphics);
    rect(g,-950,-1200,1900,2400,'#242344');
    sky(g,-950,1900,-356,302,'#784763','#332D5F',78);
    sky(g,-950,1900,302,430,'#332D5F','#242344',20);
    for(let i=0;i<90;i++){
        const x=(i*223%554)-277,y=i*139%933-374;
        if(Math.abs(x)<174 && y<422 && (y<170 || y>303))continue;
        if(i%4===0)star(g,x,y,3.1,'#FFCD79');else dot(g,x,y,i%2?1.15:.75,'#E2D3FF',166);
    }
    for(const s of [-1,1]){
        const x=184*s;
        line(g,x,574,x,269,1.2,'#C17E68');
        lantern(g,x,296,1.12);lantern(g,x,255,.74);
        for(let i=0;i<9;i++)star(g,x,199-i*52,i%2?2.7:3.8,'#FFC579');
    }
    market(g);
    // Cut the frame out of the painted set, without changing the collision bounds.
    for(const s of [-1,1]){
        fillBox(g,169*s,-50,5.5,403,2.5,'#C77B52');
        fillBox(g,168.6*s,-50,2,402,1,'#FFCC82');
    }
    fillBox(g,0,-253,337,6,3,'#FFC982');
    fillBox(g,0,149,340,6,3,'#FFE3B2');
    fillBox(g,118,162,76,18,8,'#FFE3B2');
    return n;
}

// Finite burst, instantiated once. Only transforms and opacity change while playing.
export class Festival {
    private readonly sparks: { node:Node; alpha:UIOpacity }[]=[];
    private age=2;
    constructor(parent:Node){
        for(let i=0;i<3;i++) {
            const node=uiNode(parent,'Firework'+i);
            node.setPosition([-95,80,-6][i],[64,82,24][i]);
            const g=node.addComponent(Graphics);
            for(let k=0;k<15;k++){
                const a=k*2*Math.PI/15,u=Math.cos(a),v=Math.sin(a),r=33+(k%2)*9;
                const c=k%2?'#FFF6C6':['#FF8265','#86F0E9','#FFBD4E'][i];
                line(g,u*17,v*17,u*r,v*r,2.3,c);
                dot(g,u*(r+6),v*(r+6),1.6,c);
            }
            this.sparks.push({node,alpha:node.addComponent(UIOpacity)});
            node.active=false;
        }
    }
    start(){this.age=0;this.update(0);}
    stop(){this.age=2;for(const b of this.sparks)b.node.active=false;}
    update(dt:number){
        if(this.age>=2)return;
        this.age+=dt;
        for(let i=0;i<3;i++){
            const t=(this.age-.26*i)/.96,b=this.sparks[i];
            b.node.active=t>=0 && t<1;
            if(!b.node.active)continue;
            b.node.setScale(.15+.87*(1-(1-t)**3),.15+.87*(1-(1-t)**3),1);
            b.alpha.opacity=Math.round(255*Math.min(1,3*(1-t)));
        }
        if(this.age>1.51)this.stop();
    }
}
