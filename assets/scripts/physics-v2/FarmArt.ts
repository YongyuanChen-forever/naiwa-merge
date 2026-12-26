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
function mound(g:Graphics,y:number,r:number,c:string,alpha=255){
    const h=r*.595;
    g.fillColor=paint(c,alpha);
    g.moveTo(-6,y+h-1);g.quadraticCurveTo(0,y+h+2,6,y+h-1);
    g.lineTo(r-3,y+4);g.quadraticCurveTo(r+3,y,r-3,y-4);
    g.lineTo(6,y-h+1);g.quadraticCurveTo(0,y-h-2,-6,y-h+1);
    g.lineTo(3-r,y-4);g.quadraticCurveTo(-3-r,y,3-r,y+4);g.close();g.fill();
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
export function plot(g:Graphics,i:number,p:Plant|null|undefined,now:number,selected:boolean,unavailable:boolean){
    const locked=p===undefined,wet=!!p?.wet;
    mound(g,-8,59,'#54661D',120);
    if(selected)mound(g,-1,62,'#FFEF71');
    mound(g,-5,57,locked?'#70852E':wet?'#48251C':'#703617');
    mound(g,-2,57,locked?'#869F2C':wet?'#5C301F':'#985029');
    mound(g,0,57,selected?'#FFF9AA':locked?'#E7F78E':wet?'#BB8353':'#F4BD72');
    mound(g,0,54,locked?'#ADCA52':wet?'#743923':'#AF602D');
    if(locked){
        for(let k=0;k<10;k++){
            const x=((k+3)*19+i*11)%69-34,y=Math.sin(i*4+k*7)*(21-Math.abs(x)*.39);
            sprout(g,x,y,4,4,'#789D2A');sprout(g,x,y,-3,6,'#D5E674');
            if(k%4===0)dot(g,x,y+4,2,milk);
        }
        lock(g,0,2);return;
    }
    // Rounded, broken ridges of turned earth, with fixed clumps per tile so nothing flickers.
    for(let row=-2;row<=2;row++){
        const x=row*9.1,y=5.45*row;
        const phase=(i*7+row*4)*.61;
        for(let k=-4;k<=4;k++){
            const a=phase+k*2.63,dx=k*4.84,dy=-dx*.59+Math.sin(a)*.8;
            const r=5.3+.64*Math.sin(a*2);
            oval(g,x+dx,y+dy-1.5,r+1,4.7,wet?'#572818':'#90431F');
        }
        for(let k=-4;k<=4;k++){
            const a=phase+k*2.63,dx=k*4.84,dy=-dx*.59+Math.sin(a)*.8;
            const r=5.3+.64*Math.sin(a*2);
            oval(g,x+dx,y+dy+.8,r,4.55,wet?'#82432D':'#C97136');
        }
        for(let k=0;k<6;k++){
            const a=k*13.137+phase,dx=k*7-18+Math.cos(a)*2.6,dy=-.59*dx+Math.sin(a*5)*1.85;
            const r=1.7+.92*Math.cos(a*12.4);
            oval(g,x+dx,y+dy,r,r*.71,wet?'#60321B':'#A9582D');
            oval(g,x+dx-.5,y+dy+.94,r*.95,r*.59,wet?'#AF6640':'#F8A95F');
        }
    }
    if(!p)return;
    cropCluster(g,0,0,p,now);
    if(now>=p.end)marker(g,0,-21,unavailable?'taken':'ready');
    else if(p.trouble||!p.wet){
        if(!p.wet)marker(g,p.trouble?-11:0,-18,'water');
        if(p.trouble)marker(g,p.wet?0:11,-18,p.trouble);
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