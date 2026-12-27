import {glyph} from './FarmGlyphs';
import {LIVESTOCK} from './FarmCore';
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

export function productArt(g:Graphics,x:number,y:number,animal:number,size:number){
    const i=LIVESTOCK[animal].art;
    if(i===4||i===5){glyph(g,i===4?8:9,x,y,size);return;}
    const {o,box,shape}=brush(g,x,y,size/100);
    o('#523015',3,-39,32,7,66);
    if(i===3){
        // Curled fleece wrapped with a red wool band.
        for(const [c,r] of [['#914F29',20],['#E6B879',16],['#FFF5CC',13]] as const){
            for(let k=0;k<8;k++){
                const a=k*Math.PI/4;
                o(c,24*Math.cos(a),21*Math.sin(a)+(c==='#FFF5CC'?5:0),r,r);
            }
            o(c,0,0,27,26);
        }
        o('#FFFDF2',-16,15,13,10);o('#FFFDF2',23,8,10,9);
        box('#A84322',1,1,21,72,7);box('#FF7644',0,2,14,67,6);
        o('#9D471B',1,1,13,13);o('#FFCF4D',1,2,10,10);o(snow,-2,6,3,3);
    }else if(i===2){
        shape('#35625A',0,45,24,45,34,-4,37,-42,0,-44,-37,-42,-34,-4,-24,45,0,45);
        shape('#6EBDAB',0,40,22,40,29,-4,32,-39,0,-39,-32,-39,-29,-4,-22,40,0,40);
        shape('#C0F7DE',-2,40,16,40,21,-2,22,-33,-5,-32,-30,-30,-29,-3,-20,40,-2,40);
        for(const [a,b] of [[-19,-9],[-11,-21],[11,-12],[20,-19],[11,19],[3,28]])o('#418F84',a,b,3.6,3);
        o(snow,-10,13,7,10);
    }else if(i===0){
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
