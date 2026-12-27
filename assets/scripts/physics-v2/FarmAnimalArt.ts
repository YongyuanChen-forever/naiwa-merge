import type {Graphics} from 'cc';
import {paint,fillBox} from '../render/UIPrimitives';
import {oval} from './FarmArt';

type Pose='idle'|'eat'|'happy';
const ink='#59331F',snow='#FFFFF4',cream='#FFF2CB',shell='#EDBF81',black='#322838',coal='#494050';

// Local illustration space spans -50..50 on each axis, including the cast shadow.
// The head has its own origin so a feeding animal bends towards its trough.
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

function hen(g:Graphics,x:number,y:number,s:number,pose:Pose){
    const {o,box,shape}=brush(g,x,y,s);
    // Feet and high fan of tail feathers behind the breast.
    for(const a of [-10,10]){
        box(ink,a,-34,8,15,4);box('#FBA024',a,-34,4,12,2);
        o(ink,a-2,-40,9,4);o('#FFB227',a-2,-39.5,7,2);
    }
    shape(ink,13,4,36,39,39,14,55,18,44,0,52,-7,30,-19,18,-14,13,4);
    shape('#BB591E',17,4,36,33,36,9,52,16,40,-2,48,-6,30,-16,18,-12,17,4);
    shape('#FFB23D',19,6,34,30,34,9,32,7,25,2,24,4,19,6);
    shape('#F88A26',25,0,52,19,37,-1,30,-4,25,0);
    o(ink,3,-10,35,28);o(shell,3,-10,32.5,25.5);o(cream,1,-7,31,24);
    o(snow,-6,-6,21,20);
    // Folded golden wing with a lighter leading edge.
    shape('#A94D1E',1,-3,9,12,33,-2,40,-7,30,-11,34,-18,24,-18,20,-27,9,-21,-2,-16,1,-3);
    shape('#F48A27',3,-4,10,10,34,-5,35,-7,25,-10,31,-16,20,-15,21,-21,10,-19,2,-15,3,-4);
    shape('#FFD252',4,-4,10,9,30,-4,19,-3,17,-8,12,-6,9,-13,3,-11,4,-4);
    o('#FFF3A1',11,-2,4,2);
    const eat=pose==='eat';
    const head=brush(g,x-(eat?21:13)*s,y+(eat?-11:11)*s,s);
    // Comb with three distinct lobes.
    head.shape(ink,-12,14,-24,34,-9,31,0,45,7,31,22,35,13,14,0,9,-12,14);
    head.shape('#D4382C',-10,16,-21,34,-8,27,0,42,6,27,21,33,10,15,0,11,-10,16);
    head.o('#FF7152',-1,30,3.5,2.6);
    head.o(ink,0,0,24,22);head.o(shell,0,0,21.7,19.8);
    head.o(snow,-1,2,20.5,17.5);
    for(const a of [-15,6]){
        head.o('#FFAB85',a+1,-6,4.1,2.7);
        if(pose==='happy')head.shape(black,a-4,-1,a,10,a+4,-1,a,3,a-4,-1);
        else{
            head.o(black,a,2,3.4,4.6);
            head.o('#FFFFFF',a-1,3.5,1.25,1.45);
        }
    }
    if(eat){
        head.o(ink,0,-18,5.5,7);head.o('#E64B31',0,-18,3.6,5.2);
        head.shape(ink,-18,-11,-10,-3,-2,-11,-4,-16,-17,-24,-20,-16,-18,-11);
        head.shape('#FFB41F',-16,-12,-11,-7,-6,-11,-9,-15,-16,-20,-17,-15,-16,-12);
    }else{
        head.o(ink,-4,-14,5.5,7);head.o('#E64B31',-4,-14,3.6,5.2);
        head.shape(ink,-14,-5,-6,6,4,-5,-3,-19,-14,-5);
        head.shape('#FFB41F',-11,-5,-6,2,1,-5,-4,-13,-11,-5);
        head.o('#FFE781',-6,-4,4,1.5);
    }
}

function calf(g:Graphics,x:number,y:number,s:number,pose:Pose){
    const {o,box,shape}=brush(g,x,y,s);
    // Swishing tail, hind legs and piebald flank.
    shape(ink,20,3,42,-7,45,13,49,-12,20,-2);
    o(black,44,13,4.5,7);o(coal,43,15,3,4);
    for(const a of [-18,7,29]){
        box(ink,a,-31,13,23,5);box(cream,a-1,-30,8,17,3);
        box(black,a,-39,14,9,4);box(coal,a-1,-37,11,4,2);
    }
    o(ink,11,-10,30,26);o('#D9BCA0',11,-10,27.5,23.5);o(snow,10,-7,26,21);
    shape(black,19,12,36,5,37,-15,23,-20,27,-8,14,-7,19,12);
    shape(coal,20,11,34,5,35,-6,19,-4,20,11);
    o(black,13,-19,5,5);
    const eat=pose==='eat';
    const head=brush(g,x-11*s,y+(eat?-6:9)*s,s);
    // Leather collar and a brass bell hang beneath the chin.
    if(!eat){
        box(ink,-6,-17,35,12,6);box('#DA4A32',-6,-17,31,8,4);
        o(ink,-9,-23,8,8);o('#FFAE18',-9,-23,6,6);o('#FFFF86',-11,-21,3,2);
        o(ink,-9,-27,2.1,2.4);
    }
    for(const d of [-1,1]){
        head.shape(ink,d*9,20,d*17,26,d*18,34,d*31,23,d*20,15,d*16,15,d*9,20);
        head.shape('#F6B557',d*13,20,d*18,26,d*19,30,d*26,23,d*19,17,d*15,17,d*13,20);
        head.shape(black,d*18,11,d*24,25,d*38,13,d*35,-2,d*23,5,d*19,8,d*18,11);
        head.shape('#F79A88',d*22,11,d*27,19,d*34,12,d*30,4,d*22,11);
    }
    head.o(ink,0,0,26,25);head.o('#DFC6B4',0,0,23.5,22.5);
    head.o(snow,-1,2,22,20.5);
    head.shape(black,1,22,20,22,23,2,23,-12,9,-7,-4,-4,3,9,8,14,1,22);
    head.shape(coal,6,20,19,17,22,5,14,10,5,6,11,14,6,20);
    // Tiny ivory forelock over one patch.
    head.shape(ink,-10,20,-4,32,11,21,8,16,2,16,1,12,-3,12,-3,17,-10,20);
    head.shape(snow,-10,18,-3,29,8,21,5,18,0,18,1,16,-2,15,-5,18,-10,18);
    for(const a of [-15,9]){
        head.o('#FFAD92',a,-5,4,2.5);
        head.o(cream,a,2,4.8,6);
        if(pose==='happy')head.shape(black,a-4,0,a,10,a+4,0,a,4,a-4,0);
        else{
            head.o(black,a,2,3.7,5);
            head.o('#FFFFFF',a-1,4,1.5,1.5);
        }
    }
    head.o(ink,-3,-12,20,13);head.o('#E47D70',-3,-12,17.8,10.8);
    head.o('#FFB4A1',-4,-10,16.5,8.5);
    for(const a of [-11,4])head.o('#913E3A',a,-10,2.3,3.2);
    head.shape('#893D35',-9,-15,-4,-21,2,-15,-3,-17,-9,-15);
}

export function animalArt(g:Graphics,x:number,y:number,i:number,size:number,pose:Pose='idle'){
    const s=size/100;
    oval(g,x+3*s,y-41*s,37*s,7*s,'#54361A',66);
    if(i===0)hen(g,x,y,s,pose);
    else calf(g,x,y,s,pose);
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
