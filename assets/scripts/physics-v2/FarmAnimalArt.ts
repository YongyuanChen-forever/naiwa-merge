import type {Graphics} from 'cc';
import {paint,fillBox} from '../render/UIPrimitives';
import {oval} from './FarmArt';

const snow='#FFFFF4';

// Small inventory symbols only. All animal poses come from the painted atlas.
function brush(g:Graphics,x:number,y:number,s:number){
    const u=(a:number)=>x+a*s,v=(b:number)=>y+b*s;
    return {
        o(c:string,a:number,b:number,w:number,h:number,alpha=255){
            oval(g,u(a),v(b),w*s,h*s,c,alpha);
        },
        box(c:string,a:number,b:number,w:number,h:number,r:number){
            fillBox(g,u(a),v(b),w*s,h*s,r*s,c);
        },
        // Start point followed by quadratic segments (control, endpoint).
        shape(c:string,a:number,b:number,...q:number[]){
            g.fillColor=paint(c);g.moveTo(u(a),v(b));
            for(let k=0;k<q.length;k+=4)g.quadraticCurveTo(u(q[k]),v(q[k+1]),u(q[k+2]),v(q[k+3]));
            g.close();g.fill();
        }
    };
}

export function productArt(g:Graphics,x:number,y:number,i:number,size:number){
    const {o,box,shape}=brush(g,x,y,size/100);
    o('#523015',3,-39,32,7,66);
    if(i===0){
        // A single tapered, speckled egg.
        shape('#8D4B22',0,45,26,45,33,-4,37,-42,0,-44,-37,-42,-33,-4,-26,45,0,45);
        shape('#E7944F',0,40,23,40,28,-4,32,-39,0,-39,-31,-37,-28,-4,-22,40,0,40);
        shape('#FFD897',-2,40,16,40,20,-2,20,-32,-5,-32,-30,-31,-28,-3,-22,40,-2,40);
        o('#FFF0B3',-5,9,17,24);o('#FFFFFF',-12,20,5,7);
        for(const [a,b,r] of [[-17,-15,4],[-7,-21,2.5],[13,-12,3],[21,-18,2],[10,21,3.3],[4,28,1.8]])
            o('#B06632',a,b,r,r*.89);
    }else{
        // Tinted glass shoulders, a striped red cap and a blue droplet label.
        box('#365C6D',0,23,34,32,6);box('#A1D8E7',0,23,25,27,4);
        box('#365C6D',0,-12,56,65,14);box('#A1D8E7',0,-12,48,57,11);
        box('#A1D8E7',0,18,25,16,2);box(snow,0,-12,43,52,9);box(snow,0,14,18,18,3);
        box('#7D392A',0,36,44,19,6);box('#F05036',0,37,36,12,3);
        box('#FF9984',-3,39,28,4,2);box('#FFDD98',-11,37,4,10,2);
        box('#3092B5',0,-11,46,28,5);
        shape(snow,0,0,17,-21,0,-21,-17,-21,0,0);
        box('#FFFFFF',-17,-1,4,24,2);
    }
}
