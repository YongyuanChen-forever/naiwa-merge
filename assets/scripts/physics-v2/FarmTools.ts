import type {Color,Graphics} from 'cc';
import {paint} from '../render/UIPrimitives';

const wood='#69391F', amber='#E99533', gold='#FFD358', white='#FFF8D7',
    ivy='#1D573D', lime='#98D947', green='#45A442', navy='#174B59',
    teal='#27C2BB', ice='#A6F3E7', red='#E9573F';
const colors=new Map<string,Color>();
function ink(c:string){
    let v=colors.get(c);
    if(!v){v=paint(c);colors.set(c,v);}
    return v;
}

// Centred, y-up 32-unit silhouettes. Keep the local spout and blade tips stable for the field effects.
class Tool {
    constructor(readonly g:Graphics,readonly x:number,readonly y:number,readonly s:number){}
    dot(c:string,x:number,y:number,w:number,h=w){
        const {g,s}=this;
        g.fillColor=ink(c);g.ellipse(this.x+x*s,this.y+y*s,w*s,h*s);g.fill();
    }
    box(c:string,x:number,y:number,w:number,h:number,r:number){
        const {g,s}=this;
        g.fillColor=ink(c);g.roundRect(this.x+(x-w/2)*s,this.y+(y-h/2)*s,w*s,h*s,r*s);g.fill();
    }
    path(c:string,w:number,x:number,y:number,...p:number[]){
        const {g,s}=this;
        g.moveTo(this.x+x*s,this.y+y*s);
        for(let i=0;i<p.length;i+=2)g.lineTo(this.x+p[i]*s,this.y+p[i+1]*s);
        if(w){g.strokeColor=ink(c);g.lineWidth=w*s;g.stroke();}
        else {g.fillColor=ink(c);g.close();g.fill();}
    }
    leaf(x:number,y:number,dx:number,dy:number){
        const {g,s}=this;
        x=this.x+x*s;y=this.y+y*s;dx*=s;dy*=s;
        const u=x+.45*dx,v=y+.45*dy,m=dx<0?1:-1;
        const a=u+dy*m*.6,b=v-dx*m*.6;
        g.moveTo(x,y);g.quadraticCurveTo(a,b,x+dx,y+dy);
        g.quadraticCurveTo(u-dy*m*.6,v+dx*m*.6,x,y);g.fillColor=ink(ivy);g.fill();
        g.moveTo(x+.13*dx,y+.13*dy);g.quadraticCurveTo(a,b,x+.87*dx,y+.87*dy);
        g.close();g.fillColor=ink(lime);g.fill();
    }
    coin(x:number,y:number,r:number){
        this.dot(wood,x,y,r);this.dot(gold,x,y,r*.88);
        this.dot('#DA7618',x,y,r*.68);this.dot('#FFBA23',x,y-.7,r*.59);
        this.path(white,0,x,y+.44*r,x+.29*r,y,x,y-.44*r,x-.29*r,y);
        this.dot(white,x-r*.49,y+r*.49,r*.13);
    }
}

function water(b:Tool){
    // Hollow handle, raised rim, brass rose and two droplets.
    b.path(navy,5,0,3,0,9,3,12,9,12,12,9,12,3);
    b.path(ice,2,0,3,0,9,3,12,9,12,12,9,12,3);
    b.path(navy,0,-12,4,-9,7,0,-3,0,-12,-5,-10);
    b.path(teal,0,-11,4,-9,5,-2,-3,-2,-10,-4,-9);
    b.path(navy,0,-15,3,-10,9,-7,6,-11,0);
    b.path(gold,0,-13,3,-10,7,-9,6,-11,2);
    b.box(navy,5,-4,20,19,5);b.box('#1C889A',5,-4,17,16,4);
    b.box(teal,4,-3,15,14,4);
    b.box(navy,5,4,21,5,2);b.box(ice,5,4,18,2,1);
    b.box(ice,0,-3,2,7,1);
    b.path(white,0,7,1,10,-4,9,-7,5,-7,4,-4);
    for(let i=0;i<2;i++){
        const x=-14+4*i,y=-3-i*4;
        b.path('#217DB4',0,x,y+3,x+2,y-1,x+1,y-2,x-1,y-2,x-2,y-1);
        b.dot('#84E9FF',x,y,1.15,1.5);
    }
}

function feed(b:Tool){
    b.path(wood,0,-5,6,-9,14,-4,16,0,14,5,16,9,14,5,6,11,0,13,-9,10,-14,-9,-14,-13,-11,-11,-1);
    b.path(amber,0,-3,5,-7,13,-4,14,1,12,6,14,4,6,10,-2,11,-9,9,-12,-8,-12,-11,-10,-10,-2);
    b.path('#FFDF8F',0,-3,6,-6,13,0,11,5,13,3,5,7,1,8,-7,5,-10,-9,-10,-10,-5,-8,0);
    b.path(white,0,-9,-7,-7,0,-3,4,-5,-3);
    b.box(wood,0,6,15,5,2);b.box(red,0,6,13,2,1);
    b.dot(white,0,-3,6.1);
    b.path(ivy,1.7,0,-8,0,-3);
    b.leaf(0,-4,-5,4);b.leaf(0,-5,5,6);
    for(let i=0;i<3;i++){
        const x=6+i*3,y=i===1?-9:-13;
        b.dot(wood,x,y,2.8);b.dot('#BD763B',x,y+.5,1.7);b.dot(gold,x-.4,y+1,1);
    }
}

function blade(b:Tool,weed:boolean){
    if(weed){
        b.leaf(-5,1,-10,7);b.leaf(-5,1,-2,14);b.leaf(-5,1,7,10);
        b.path(ivy,2,-6,-6,-5,4);
    }
    b.path(wood,6,-5,-5,11,11);b.path(amber,3,-5,-5,11,11);
    if(weed){
        b.path(wood,8,6,6,12,12);b.path(red,5,6,6,12,12);
        b.path('#FFBA72',1.5,6,8,10,12);
    }else{
        b.path(wood,0,5,15,10,15,15,10,15,5,10,3,4,4,3,10);
        b.path(red,0,6,13,9,13,13,9,13,6,6,5,5,10);
        b.path(wood,0,7,11,11,7,7,7);
    }
    b.path(navy,0,-14,-14,-13,-4,-7,2,2,-7,-4,-13);
    b.path('#6DA7B5',0,-12,-12,-11,-4,-7,0,0,-7,-4,-11);
    b.path(ice,0,-12,-12,-11,-4,-7,0,-5,-2);
    b.path(white,2,-10,-7,-8,-3);
    b.path(navy,3,-6,-6,0,0);
    b.path('#54899D',1.4,-5,-5,0,0);
}

function spray(b:Tool){
    b.path(navy,3,2,8,-4,2);b.box(navy,3,9,18,8,3);
    b.box('#FF8755',3,10,15,4,1);b.box(navy,-6,9,4,8,1);
    b.box(ice,5,11,7,1.5,.7);
    b.path(navy,0,1,7,8,7,8,2,14,-3,14,-12,11,-15,-4,-15,-6,-12,-6,-4,1,2);
    b.path('#769851',0,3,6,6,6,6,1,12,-4,12,-12,-4,-12,-4,-5,3,1);
    b.path(lime,0,3,6,6,6,6,1,9,-3,9,-10,-4,-10,-4,-5,3,1);
    b.box(white,4,-7,12,11,4);b.dot(wood,4,-7,3,3.6);b.dot(red,4,-7,2);
    b.path(red,1.8,-1,-11,9,-3);
    b.path('#2188BF',2,-10,10,-14,13);b.path('#2188BF',2,-10,7,-15,6);
    b.dot(ice,-14,13,1.5);b.dot(ice,-14,6,1.5);
}

function basket(b:Tool){
    b.path(wood,4,-10,0,-8,9,-4,13,4,13,8,9,10,0);
    b.path(gold,1.8,-10,0,-8,9,-4,13,4,13,8,9,10,0);
    b.dot(wood,5,4,7);b.dot(gold,5,4,5.5);
    b.dot(wood,-6,3,7.5);b.dot(red,-6,3,6);
    b.dot(white,-9,5,1.4);b.leaf(-6,7,9,5);b.leaf(-6,7,-8,5);
    b.path(wood,0,-15,0,15,0,11,-14,-11,-14);
    b.path(amber,0,-12,0,12,0,9,-12,-9,-12);
    for(let i=-1;i<=1;i++)b.path('#A45528',2,i*6,0,i*5,-12);
    b.box(wood,0,0,32,6,2);b.box(gold,0,.4,29,3,1);
    b.box(gold,0,-7,22,2,1);
}

function seeds(b:Tool){
    b.box(wood,0,-3,26,24,3);b.box('#E58436',0,-3,23,21,2);
    b.box('#FFE7A5',0,-3,21,14,1);b.path(wood,0,-5,-10,8,-10,3,-6,-2,-6);
    b.path(ivy,2.5,0,-7,0,8);
    b.leaf(0,3,-13,10);b.leaf(0,4,13,12);
    b.dot('#B96427',-7,-4,1.7,2.3);b.dot(amber,6,-1,1.6,2.2);
}

function shop(b:Tool){
    b.box(wood,0,-4,27,21,3);b.box('#FFD889',0,-4,24,18,2);
    b.box(wood,5,-7,8,13,1);b.box(ivy,-5,-5,7,7,1);
    b.path(wood,0,-16,4,-11,14,11,14,16,4,15,0,-15,0);
    for(let i=-2;i<=2;i++){
        const c=i%2?white:red;
        b.path(c,0,i*6-3,4,i*4-2,12,i*4+2,12,i*6+3,4);
        b.dot(c,i*6,4,3);
    }
}

function puppy(b:Tool){
    b.box(wood,0,-1,24,25,11);b.box(gold,0,-1,21,22,10);
    for(const s of [-1,1]){
        b.path(wood,0,s*5,10,s*10,13,s*16,8,s*14,-2,s*11,-3);
        b.path('#A76C32',0,s*8,10,s*10,11,s*14,7,s*13,1);
        b.dot(wood,s*4,1,1.6,2);
    }
    b.dot(white,0,-5,7,5);b.dot(wood,0,-3,3,2);
    b.dot(red,0,-8,2.1,2.8);
}

function book(b:Tool,list:boolean){
    b.box(wood,0,-1,25,28,4);b.box(list?'#D79953':'#D26C35',0,0,22,24,3);
    b.box(white,list?0:1,-1,18,20,2);
    for(let i=0;i<3;i++)b.box(amber,1,4-i*5,11,2,1);
    if(list){
        b.box(navy,0,11,14,8,3);b.box(ice,0,11,10,3,1);
        b.path(ivy,4,2,-5,6,-9,14,0);
    }else b.path(red,0,2,13,8,13,8,2,5,5,2,2);
}

function lens(b:Tool,id:string){
    if(id==='reset'){
        b.dot(navy,0,0,12);b.dot(ice,0,0,9);b.dot(navy,0,0,4);
        for(const i of [-1,1]){
            b.path(navy,3,i*8,0,i*15,0);b.path(navy,3,0,i*8,0,i*15);
        }
    }else{
        b.path(navy,7,4,-4,13,-13);b.path(amber,3,6,-6,13,-13);
        b.dot(navy,-3,3,12);b.dot(ice,-3,3,9.5);
        b.path(navy,3,-9,3,3,3);
        if(id==='zoomIn')b.path(navy,3,-3,-3,-3,9);
    }
}

function music(b:Tool){
    b.path(navy,0,-9,-9,-9,11,13,15,13,-6,9,-6,9,4,-5,1,-5,-9);
    b.path(teal,0,-7,5,-7,9,11,13,11,9);
    for(const x of [-10,8]){
        const y=x<0?-10:-7;
        b.dot(navy,x,y,6,5);b.dot(teal,x,y,4,3);b.dot(white,x-1.5,y+1,1);
    }
}

function sound(b:Tool,mute:boolean){
    b.path(navy,0,-15,6,-9,6,0,13,0,-13,-9,-6,-15,-6);
    b.path(ice,0,-13,4,-8,4,-2,9,-2,-9,-8,-4,-13,-4);
    b.box(teal,-11,0,4,8,1);
    if(mute){
        b.path(red,3.6,4,5,14,-5);b.path(red,3.6,4,-5,14,5);
    }else{
        b.path(navy,3,4,5,7,0,4,-5);
        b.path(navy,3,8,10,12,6,14,0,12,-6,8,-10);
    }
}

export function toolArt(g:Graphics,id:string,x:number,y:number,size:number):void {
    const b=new Tool(g,x,y,size/32);
    switch(id){
        case 'irrigate':case 'water':return water(b);
        case 'bag':case 'feed':return feed(b);
        case 'weed':case 'expand':return blade(b,id==='weed');
        case 'bug':return spray(b);
        case 'steal':case 'reap':case 'harvest':return basket(b);
        case 'sow':case 'plant':return seeds(b);
        case 'buy':case 'shop':return shop(b);
        case 'dog':return puppy(b);
        case 'diary':case 'order':return book(b,id==='order');
        case 'zoomIn':case 'zoomOut':case 'reset':return lens(b,id);
        case 'music':return music(b);
        case 'sound':case 'mute':return sound(b,id==='mute');
        case 'gem':
            b.path('#255180',0,-16,5,-9,13,9,13,16,5,0,-14);
            b.path('#4191DC',0,-13,5,-8,11,8,11,13,5,0,-10);
            b.path('#AEF7FF',0,-13,5,-8,11,8,11,13,5);
            b.path('#5CDAF5',0,-6,5,0,11,6,5,0,-10);
            b.path('#F5FFFF',0,-11,5,-8,10,-3,10,-6,5);
            b.path('#E7FFFF',1.3,-13,5,13,5);return;
        case 'coin':return b.coin(0,0,15);
        case 'sell':case 'sellAll':case 'sellExtra':b.coin(-5,3,11);b.coin(4,-4,11);return;
        case 'check':b.path(ivy,7,-12,0,-4,-9,13,9);b.path(lime,3,-12,0,-4,-9,13,9);return;
        case 'back':b.path(navy,6,1,11,-12,0,1,-11);b.path(navy,6,-10,0,14,0);return;
        case 'help':
            b.dot(navy,0,0,15);b.dot(ice,0,0,12);
            b.path(navy,3.5,-5,4,-4,7,1,8,5,6,5,3,0,-1,0,-3);
            b.dot(navy,0,-7,2);return;
    }
}
