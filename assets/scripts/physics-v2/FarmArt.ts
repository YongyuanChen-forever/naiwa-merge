import {Graphics} from 'cc';
import {paint,fillBox} from '../render/UIPrimitives';
import type {FieldGrid} from './FarmLens';
import type {Plant} from './FarmCore';
import {cropIcon,cropCluster} from './FarmCrops';

const milk='#FFFBE9',brown='#733F20',leaf='#2D8148';
export function dot(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);g.circle(x,y,r);g.fill();
}
export function oval(g:Graphics,x:number,y:number,w:number,h:number,c:string,a=255){
    g.fillColor=paint(c,a);g.ellipse(x,y,w,h);g.fill();
}
function line(g:Graphics,x:number,y:number,a:number,b:number,w:number,c:string){
    g.strokeColor=paint(c);g.lineWidth=w;g.moveTo(x,y);g.lineTo(a,b);g.stroke();
}
function sprout(g:Graphics,x:number,y:number,w:number,h:number,c:string){
    g.fillColor=paint(c);g.moveTo(x,y);
    g.quadraticCurveTo(x+w,y+h*.12,x+w,y+h);g.quadraticCurveTo(x,y+h,x,y);g.fill();
}
function shape(g:Graphics,c:string,...p:number[]){
    g.fillColor=paint(c);g.moveTo(p[0],p[1]);
    for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
    g.close();g.fill();
}
export function produce(g:Graphics,x:number,y:number,i:number,s:number){
    cropIcon(g,x,y,i,44*s);
}
// Both diagonals come from the same projection that the lens tests on touch.
// The soil top stays flat. Its drop shadow and two cut faces sit below it.
function mound(g:Graphics,y:number,w:number,h:number,c:string,alpha=255){
    g.fillColor=paint(c,alpha);
    g.moveTo(-6,y+h-2);g.quadraticCurveTo(0,y+h+2,6,y+h-2);
    g.lineTo(w-3,y+4);g.quadraticCurveTo(w+3,y,w-3,y-4);
    g.lineTo(6,y-h+2);g.quadraticCurveTo(0,y-h-2,-6,y-h+2);
    g.lineTo(3-w,y-4);g.quadraticCurveTo(-3-w,y,3-w,y+4);
    g.close();g.fill();
}
function ridges(g:Graphics,index:number,w:number,h:number,wet:boolean){
    const small=w<50,rows=w<40?3:small?4:5;
    const dark=wet?'#51291D':'#8F411C',mid=wet?'#80432D':'#C97035';
    for(let row=0;row<rows;row++){
        const t=(row-(rows-1)/2)*.79/(rows-1);
        const a=t*w,b=t*h,phase=(index*7+row*4)*.61;
        // Each row is one soft ridge, with irregular highlights fixed to the bed.
        for(let layer=0;layer<2;layer++){
            const y=b-2+layer*2;
            g.fillColor=paint(layer?mid:dark);
            const u=w*.34,v=h*.34;
            g.moveTo(a-u-3,y+v-3);
            g.quadraticCurveTo(a-u-7,y+v+3,a-u+3,y+v+4);
            g.quadraticCurveTo(a+Math.sin(phase)*3,y+6,a+u+3,y-v+3);
            g.quadraticCurveTo(a+u+7,y-v-4,a+u-3,y-v-4);
            g.quadraticCurveTo(a+Math.sin(phase)*2,y-6,a-u-3,y+v-3);g.fill();
        }
        const pieces=w<40?4:small?5:6;
        for(let k=0;k<pieces;k++){
            const r=phase+k*2.63,u=(k/(pieces-1)-.5)*.66+.02*Math.sin(r);
            const x=a+w*u,y=b-h*u+Math.sin(r*3)*1.1;
            const radius=2.9+1.43*Math.cos(r*4);
            oval(g,x+.3,y-.6,radius+.7,radius*.72,wet?'#63331F':'#AA5223');
            oval(g,x-.4,y+1,radius,radius*.61,wet?'#A6643C':'#ED9550');
            if(k%3===1)oval(g,x-1,y+1.6,radius*.5,.77,wet?'#D6A479':'#FFD188');
        }
        if(wet&&row%2===0){
            const t=.21*Math.sin(phase*4),x=a+w*t,y=b-h*t;
            oval(g,x,y,6,2.4,'#4B3428');oval(g,x-1,y+1,4.8,1.6,'#589398');oval(g,x-2,y+1.4,2.3,.87,'#CEFBFB');
        }
    }
}
function lock(g:Graphics,x:number,y:number){
    dot(g,x,y+4,6.5,brown);dot(g,x,y+4,4,'#ADCA52');
    fillBox(g,x,y-3,19,15,4,brown);fillBox(g,x,y-2,16,11,3,'#FFDA67');
    dot(g,x,y,2,brown);line(g,x,y,x,y-5,2,brown);
}
// Status symbols stay inside their own field, including in the zoomed view.
function marker(g:Graphics,x:number,y:number,id:string){
    dot(g,x,y-1,10.6,'#6A3D20');dot(g,x,y,10,milk);
    if(id==='water'){
        g.fillColor=paint('#2DA6DF');g.moveTo(x,y+8);
        g.quadraticCurveTo(x+11,y-6,x,y-7);g.quadraticCurveTo(x-11,y-6,x,y+8);g.fill();
        dot(g,x-2,y-2,1.4,milk);
    }else if(id==='bug'){
        dot(g,x,y+4,3,'#422638');dot(g,x,y-1,6,'#DF4231');
        line(g,x,y+4,x,y-6,1.3,brown);
        for(let i=0;i<4;i++)dot(g,x+(i%2?3:-3),y+(i<2?1:-3),1.25,'#391934');
    }else if(id==='weed'){
        sprout(g,x,y-5,-7,8,leaf);sprout(g,x,y-5,1,12,'#34812F');sprout(g,x,y-5,7,7,'#88BA36');
        line(g,x-6,y-6,x+6,y+6,1.7,'#DF4B31');
    }else if(id==='ready'){
        dot(g,x,y,8,'#FFBB34');line(g,x-5,y,x-1,y-4,2.6,brown);line(g,x-2,y-4,x+5,y+4,2.6,brown);
    }else{
        line(g,x-5,y,x+5,y,3,'#6A5639');
    }
}
export function plot(g:Graphics,i:number,p:Plant|null|undefined,now:number,selected:boolean,unavailable:boolean,
    next:boolean,available:boolean,grid:FieldGrid){
    const wet=!!p?.wet,{half:w,rise:h}=grid;
    const tuft=(x:number,y:number)=>{
        sprout(g,x,y,-5,6,'#719F2E');sprout(g,x,y,1,8,'#FFEB80');sprout(g,x,y,6,5,'#9ECE35');
    };
    if(p===undefined){
        if(!next&&!grid.large){
            // The two resting beds complete the original garden silhouette.
            mound(g,-3,w-2,h-2,'#789631',126);mound(g,0,w-2,h-2,'#C0D961');
            mound(g,0,w-5,h-4,'#AFCE48');
        }
        if(next){
            mound(g,-6,w-1,h-1,'#687D26',190);mound(g,0,w-1,h-1,'#F9EC9A');mound(g,0,w-4,h-3,'#A6CA48');
        }
        for(let j=0;j<5;j++){
            const x=w*.62*Math.sin(17*i+j*4.7),y=(1-Math.abs(x)/w)*h*.65*Math.cos(i*11+j*3);
            if(next&&Math.abs(x)<20)continue;
            tuft(x,y-4);
            if(j===1)dot(g,x+3,y+3,2.3,milk);
        }
        if(!next)return;
        for(const d of [-1,1]){
            const x=(w-10)*d;
            oval(g,x+2,-4,6,2,'#50732A',104);
            fillBox(g,x,0,5,10,1,'#976131');oval(g,x,5,3,1.7,'#FFE8AD');
        }
        oval(g,2,-15,14,4,'#658325',158);
        const board=grid.side===5?32:38;
        fillBox(g,0,-7,7,18,2,'#974D20');fillBox(g,0,4,board,29,6,'#814621');
        fillBox(g,0,6,board-2,26,5,'#FFDF88');
        if(available){
            dot(g,0,6,11,'#36844F');line(g,-7,6,7,6,3,milk);line(g,0,-1,0,13,3,milk);
        }else lock(g,0,6);
        return;
    }
    mound(g,-9,w+1,h+1,'#4B6119',128);
    mound(g,-6,w,h,selected?'#CE7E12':wet?'#422117':'#693315');
    mound(g,-3,w,h,wet?'#60301F':'#A35021');
    shape(g,wet?'#502519':'#88401B',0,-h-5,w-2,-6,w-2,0,0,-h+4);
    if(selected)mound(g,-1,w+3,h+2,'#FFCB31');
    mound(g,0,w,h,selected?'#FFFDA5':wet?'#B78051':'#F4B363');
    mound(g,0,w-(selected?5:3),h-(selected?4:2),wet?'#66361F':'#A85425');
    ridges(g,i,w,h,wet);
    if(i%3!==1)tuft(-w+8,-6);
    if(i%3===1){tuft(w-9,-7);dot(g,w-8,0,2.6,milk);dot(g,w-8,0,1.1,'#F6A025');}
    if(!p)return;
    cropCluster(g,0,0,p,now,grid.side);
    if(p.fed)for(let k=0;k<3;k++)dot(g,-w*.52+k*4,-6+2*(k%2),2,'#FFE790');
    if(now>=p.end)marker(g,0,13-h,unavailable?'taken':'ready');
    else{
        const both=p.trouble&&!p.wet;
        const front=both?20-h:14-h;
        if(!p.wet)marker(g,both?-11:0,front,'water');
        if(p.trouble)marker(g,both?11:0,front,p.trouble);
    }
}
export function coin(g:Graphics,x:number,y:number){
    dot(g,x,y-1,12,'#BA6426');dot(g,x,y,12,'#FFDA4E');dot(g,x,y,9,'#EA9023');
    dot(g,x,y-1,8,'#FFBC2D');shape(g,'#FFF3A4',x,y+6,x+4,y,x,y-6,x-4,y);
    dot(g,x-6,y+7,2,milk);
}
export function navArt(g:Graphics,x:number,y:number,i:number){
    if(i===0){
        shape(g,brown,x-18,y-4,x,y+5,x+18,y-4,x+18,y-8,x,y-15,x-18,y-8);
        shape(g,'#EDA152',x-18,y-4,x,y+5,x+18,y-4,x,y-12);
        line(g,x,y-6,x,y+9,3,'#306A3B');
        sprout(g,x,y+1,-13,10,'#419845');sprout(g,x,y+4,13,11,'#72BF37');
        sprout(g,x,y+5,12,9,'#A7DB41');
    }else if(i===1){
        fillBox(g,x,y-4,27,21,3,brown);fillBox(g,x,y-4,24,18,2,'#FFD589');
        fillBox(g,x+4,y-7,8,13,2,'#86512E');fillBox(g,x-6,y-5,7,8,2,leaf);
        for(let n=-2;n<=2;n++){
            const a=x+6*n,c=n%2===0?'#E65730':milk;
            shape(g,c,a-3,y+13,a+3,y+13,a+3,y+4,a-3,y+4);
            dot(g,a,y+4,3,c);
        }
    }else if(i===2){
        dot(g,x-8,y+4,7,'#F56634');dot(g,x+6,y+5,7,'#FEC635');
        sprout(g,x,y+3,-6,13,'#339047');sprout(g,x,y+1,8,14,'#79B83C');
        fillBox(g,x,y-6,28,18,4,brown);fillBox(g,x,y-6,25,15,3,'#D88036');
        for(const h of [0,-6,-12])fillBox(g,x,y+h,30,4,1,'#FFBC5F');
        for(const s of [-11,11])dot(g,x+s,y-6,1.5,brown);
    }else if(i===3){
        for(const s of [1,-1]){
            const a=x+7*s,b=y+s*3;
            oval(g,a,b-7,10,6,s===1?'#42A9A9':'#E37D27');
            dot(g,a,b+4,8,brown);dot(g,a,b+4,7,s===1?'#FFF2CA':'#FFCF4A');
            for(const d of [-3,3])dot(g,a+d,b+4,1.3,brown);
        }
    }else{
        fillBox(g,x,y,24,30,4,brown);fillBox(g,x,y+2,23,26,4,'#C36D35');
        fillBox(g,x+2,y+2,17,22,2,'#FFF1BF');
        for(const v of [4,0,-4])line(g,x-4,y+v,x+6,y+v,1.5,'#A86334');
        fillBox(g,x+5,y+10,5,12,1,'#E75532');
    }
}
export function lensArt(g:Graphics,x:number,y:number,reset:boolean,zoomed:boolean){
    dot(g,x,y-2,19,'#705531');dot(g,x,y,19,'#FFFCDF');dot(g,x,y,16,'#FFE8AF');
    if(reset){
        dot(g,x,y,9,leaf);dot(g,x,y,6,'#FFE8AF');dot(g,x,y,3,leaf);
        for(const d of [-1,1]){
            line(g,x+d*8,y,x+d*13,y,2.5,leaf);line(g,x,y+d*8,x,y+d*13,2.5,leaf);
        }
    }else{
        dot(g,x-2,y+2,9,leaf);dot(g,x-2,y+2,7,'#FFE8AF');
        line(g,x+4,y-4,x+11,y-11,4,leaf);
        line(g,x-6,y+2,x+2,y+2,2,leaf);
        if(!zoomed)line(g,x-2,y-2,x-2,y+6,2,leaf);
    }
}

// Small stones lead away from the bridge. Keep the border out of the blanket's tap area.
export function fieldPath(g:Graphics){
    // Shallow facets, traces of grass and a gap at the lantern.
    for(const [x,y,r] of [[127,-326,8],[135,-338,10],[141,-350,9],[145,-367,11],
        [140,-382,9],[112,-445,11],[95,-470,14],[69,-491,15]]){
        const a=x*.014,l=x-r*.89,t=y+r*.41;
        oval(g,x-1,y-1,r+2,r*.51,'#697E26',119);
        shape(g,'#AD925C',x-r,y,l,y-r*.4,x+r*.63,y-r*.37,x+r,y,x+r*.77,y+r*.2,l,t);
        shape(g,'#D7BF85',x-r,y+.3,x-r*.47,t,x+r*.26,t+a,x+r,y+1,x+r*.51,y-r*.21,l,y-r*.13);
        sprout(g,l,y-r*.4,-3,3,'#95AF2B');
        sprout(g,l,y-r*.4,3,4,'#B9C830');
    }
    for(const [x,y] of [[-92,-476],[-65,-560],[117,-508],[-12,-530],[24,-605],[-145,-505],[136,-426]]){
        sprout(g,x,y,-3,4,'#AABB30');sprout(g,x,y,5,6,'#B6C631');
    }
}

// Small stones lead away from the bridge. Keep the border out of the blanket's tap area.
export function picnicGarden(g:Graphics){
    for(const [x,y,r] of [[130,-328,10],[138,-341,12],[139,-357,9],[137,-373,10],[132,-390,9],[122,-406,7]]){
        oval(g,x,y-1,r+2,r*.55,'#7E9627',146);
        fillBox(g,x,y,r*2,r,4,'#988255');
        fillBox(g,x-.5,y+1.7,r*2,r,4,'#FFF2CD');
        fillBox(g,x-.5,y+1,r*2-1,r-1,4,'#DBC59A');
        oval(g,x-r*.31,y+2,r*.24,.9,'#FFF2CD');
    }
    for(const [x,y,r] of [[-156,-398,8],[-146,-385,6],[-121,-364,5],[156,-358,6],[165,-375,8],
        [-132,-447,8],[-116,-453,6],[-99,-457,5],[93,-460,6],[109,-455,7],[125,-449,4]]){
        sprout(g,x,y,-1.6*r,1.2*r,'#609D2B');
        sprout(g,x,y,1.7*r,r,'#87B823');
        sprout(g,x,y,.3*r,1.8*r,'#A6C937');
        for(let i=0;i<6;i++){
            const a=i*Math.PI/3;
            dot(g,x+Math.cos(a)*.65*r,y+r*(1.46+.55*Math.sin(a)),.38*r,milk);
        }
        dot(g,x,y+1.46*r,.42*r,'#FFBC26');
    }
}
