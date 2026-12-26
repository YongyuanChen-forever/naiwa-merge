import type {Graphics} from 'cc';
import {paint,fillBox} from '../render/UIPrimitives';
import {oval} from './FarmArt';
import {cropIcon} from './FarmCrops';

// Plate illustrations use the same produce and colours as the fields.
export function dish(g:Graphics,x:number,y:number,id:number,s=1){
    const dark='#7A421E',white='#FFFEF4';
    const o=(a:number,b:number,w:number,h:number,c:string)=>oval(g,x+a*s,y+b*s,w*s,h*s,c);
    const box=(a:number,b:number,w:number,h:number,r:number,c:string)=>fillBox(g,x+a*s,y+b*s,w*s,h*s,r*s,c);
    const crop=(a:number,b:number,d:number)=>cropIcon(g,x+a*s,y+b*s,id,d*s);
    o(0,-20,37,10,'#CFAC6B');o(0,-17,38,13,dark);o(0,-15,36,12,white);o(0,-15,29,8,'#A9DACE');
    if(id===0||id===2){
        // Crisps, or warm corn cakes dotted with kernels.
        const carrot=id===0;
        for(const [a,b] of [[-12,-12],[12,-10],[0,0]]){
            const w=carrot?13:16;
            o(a,b,w+2,10,dark);o(a,b+1,w,8,carrot?'#E77226':'#E19134');
            o(a,b+4,w,7,carrot?'#FFA03B':'#FFE44D');
            if(carrot){o(a,b+4,6,4,'#FFCD5E');o(a,b+4,3,2,'#FD892B');}
            else for(const [dx,dy] of [[-6,0],[2,-2],[6,2]])o(a+dx,b+4+dy,2.4,1.7,'#FFA126');
        }
        crop(0,19,28);
    }else if(id===1){
        for(const a of [-12,12]){
            box(a,5,4,46,2,dark);box(a,5,2,44,1,'#F5C779');
            for(let j=0;j<3;j++)crop(a,-9+j*14,24);
        }
    }else if(id===4){
        o(0,-4,28,18,dark);o(0,-3,26,16,white);
        o(0,3,29,12,dark);o(0,3,26,10,'#FF9E26');
        for(const a of [-10,0,10])o(a,2,3,2,white);
        crop(0,20,32);
    }else{
        box(13,12,5,38,2,dark);box(13,12,2,36,1,'#EC6148');
        box(0,-2,42,37,10,dark);box(0,-1,38,34,8,white);
        box(0,-4,34,24,7,id===3?'#FD6993':'#F65442');
        o(0,10,19,6,id===3?'#FFCCD6':'#FF9E93');
        for(let j=0;j<3;j++){
            o(j*9-9,j===1?-7:-2,2,2.6,id===3?white:'#702C21');
            o(j*11-11,j===1?17:12,9,8,white);
        }
        crop(-6,21,26);
        box(-12,1,3,12,1.5,white);
    }
}

const palettes=[
    [['#DA4A39','#FFAEA0'],['#2F85CD','#87DEF5'],['#54318E','#FFC645']],
    [['#5E9A43','#FFFFFF'],['#408459','#FF6996'],['#518535','#FFE15C']],
    [['#A76127','#FFDA68'],['#166C62','#BAF3A3'],['#503479','#FFD871']]
];
export function swatch(g:Graphics,x:number,y:number,slot:number,i:number){
    const [base,accent]=palettes[slot][i];
    fillBox(g,x,y,50,17,7,base);
    for(const dx of [-14,0,14]){
        if(slot===0&&i===0)fillBox(g,x+dx,y,7,16,1,accent);
        else if(slot===1){
            for(let j=0;j<5;j++)oval(g,x+dx+3*Math.cos(j*1.257),y+3*Math.sin(j*1.257),2.7,2.7,accent);
            oval(g,x+dx,y,2.7,2.7,i===0?'#FAA929':'#A44228');
        }else if(slot===0&&i===1){
            oval(g,x+dx,y-1,7,4,accent);oval(g,x+dx+1,y+1,6,3,base);
        }else{
            g.fillColor=paint(accent);g.moveTo(x+dx-4,y);g.lineTo(x+dx,y+6);
            g.lineTo(x+dx+4,y);g.lineTo(x+dx,y-6);g.close();g.fill();
        }
    }
}
