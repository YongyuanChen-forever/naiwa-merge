import {Graphics} from 'cc';
import {paint,fillBox} from '../render/UIPrimitives';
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
// Soft trapezoids share their receding edges with FarmLens.at. Stack the
// contact shadow, cut face, lip and ridges rather than scaling a flat tile.
function mound(g:Graphics,y:number,r:number,c:string,alpha=255){
    const h=r*.59;
    g.fillColor=paint(c,alpha);
    g.moveTo(-r+13,y+h);g.lineTo(r-13,y+h);
    g.quadraticCurveTo(r-4,y+h,r-3,y+h-9);
    g.lineTo(r+1,y-h+11);g.quadraticCurveTo(r+2,y-h,r-11,y-h);
    g.lineTo(11-r,y-h);g.quadraticCurveTo(-r-2,y-h,1-r,y-h+11);
    g.lineTo(4-r,y+h-10);g.quadraticCurveTo(5-r,y+h,13-r,y+h);
    g.close();g.fill();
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
export function plot(g:Graphics,i:number,p:Plant|null|undefined,now:number,selected:boolean,unavailable:boolean,next:boolean,available:boolean){
    const wet=!!p?.wet,phase=i*2.137;
    const tuft=(x:number,y:number)=>{
        sprout(g,x,y,-5,6,'#719F2E');sprout(g,x,y,1,8,'#FFEB80');sprout(g,x,y,6,5,'#9ECE35');
    };
    if(p===undefined){
        // Leave the unused meadow continuous. Only the next deed has a sign.
        for(const d of [-1,1]){
            const x=34*d,y=Math.sin(phase+d)*12;
            oval(g,x+2,y-3,6,2,'#50732A',104);
            fillBox(g,x,y,5,10,1,'#976131');oval(g,x,y+5,3,1.7,'#FFE8AD');
            tuft(x-5,y-5);
        }
        if(!next){
            for(let j=0;j<4;j++){
                const x=23*Math.sin(phase+j*9),y=16*Math.sin(i+j*2.3);
                tuft(x,y);if(j===1)dot(g,x+3,y+5,2.8,milk);
            }
            return;
        }
        mound(g,-5,41,'#809232',130);mound(g,-1,41,'#F3D899');mound(g,0,39,'#A6C94A');
        for(const d of [-1,1])for(let j=0;j<3;j++)tuft(d*(18+j*5),-16+j*11);
        fillBox(g,0,-8,7,24,2,'#974D20');fillBox(g,0,4,38,29,6,'#814621');
        fillBox(g,0,6,36,26,5,'#FFDF88');if(available){
            dot(g,0,6,11,'#36844F');line(g,-7,6,7,6,3,milk);line(g,0,-1,0,13,3,milk);
        }else lock(g,0,6);
        return;
    }
    mound(g,-10,43,'#4C661C',120);
    if(selected)mound(g,-3,45,'#FFFACC');
    mound(g,-8,42,selected?'#FFB617':wet?'#41251A':'#713613');
    mound(g,-5,42,wet?'#5D321E':'#A85626');
    for(let k=0;k<7;k++){
        const x=k*10-30;
        oval(g,x,-26,4,2+Math.sin(phase+k),wet?'#4A2A1A':'#82431A');
    }
    mound(g,0,42,selected?'#FFFF91':wet?'#9C6437':'#EB9B51');
    mound(g,0,40,wet?'#643820':'#A55125');
    for(let j=0;j<4;j++){
        const y=16-j*11,w=31+j*1.3,h=4.7+Math.sin(phase+j)*.7;
        const tilt=Math.sin(phase*7+j)*1.1;
        for(const k of [-1,1]){
            g.fillColor=paint(k===1?(wet?'#814829':'#BF6D34'):(wet?'#4D261B':'#89431F'));
            const t=y+k*1.3;
            g.moveTo(-w,t-h);g.quadraticCurveTo(-w-7,t,-w,t+h);
            g.quadraticCurveTo(0,t+h+tilt,w,t+h-.3);
            g.quadraticCurveTo(w+6,t,w,t-h);g.quadraticCurveTo(-4,t-h+tilt,-w,t-h);g.fill();
        }
        for(let a=0;a<6;a++){
            const t=phase*3+a*5.6+j*9.7,x=-29+a*11+Math.cos(t)*3,v=y+Math.sin(3*t)*2,r=2.5+1.1*Math.cos(2*t);
            oval(g,x+1,v-1,r+1,r*.64,wet?'#5E311B':'#9F4E22');
            oval(g,x,v+1,r,r*.67,wet?'#955C38':'#DF8746');
            if(a%3===1)oval(g,x-1,v+1.6,r*.72,.74,wet?'#C78F61':'#FFC774');
        }
        if(wet){
            const wx=23*Math.sin(phase+j*4);
            oval(g,wx,y-3,7,2,'#443129');oval(g,wx-1,y-2,5.5,1.3,'#659296');oval(g,wx-2,y-1.7,2.6,.8,'#CDFBFA');
        }
    }
    tuft(-38,-24);tuft(36,-26);
    if(i%3===1){dot(g,39,-21,3,milk);dot(g,39,-21,1.3,'#F4A12B');}
    if(!p)return;
    cropCluster(g,0,0,p,now);
    if(p.fed)for(let k=0;k<3;k++)dot(g,-25+k*4,-16+2*(k%2),2,'#FFE790');
    if(now>=p.end)marker(g,29,-15,unavailable?'taken':'ready');
    else{
        if(!p.wet)marker(g,26,p.trouble?-13:5,'water');
        if(p.trouble)marker(g,26,11,p.trouble);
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