import type {Graphics} from 'cc';
import {fillBox} from '../render/UIPrimitives';
import {oval} from './FarmArt';
import {cropIcon} from './FarmCrops';
import {productArt} from './FarmAnimalArt';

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
    }else if(id===6){
        // The small ingredient symbols behind the plate match the ones in storage.
        cropIcon(g,x-13*s,y+14*s,1,33*s);
        productArt(g,x+14*s,y+13*s,0,39*s);
        for(const [a,b] of [[-15,-9],[11,-6],[1,-14]]){
            o(a,b,13,8,dark);o(a,b+1,11,6,'#F39B27');o(a-2,b+4,9,5,'#FFE351');
            o(a+4,b+3,5,4,'#FFF187');
        }
        for(const [a,b] of [[-7,-5],[16,-13]]){
            o(a,b,9,6,'#BE3A23');o(a-1,b+2,8,5,'#FF6436');
            o(a-2,b+3,4,2,'#FFB64C');
        }
    }else if(id===4||id===7||id===8){
        if(id!==4){
            productArt(g,x+14*s,y+18*s,1,37*s);
            if(id===7)cropIcon(g,x-13*s,y+19*s,2,35*s);
            else productArt(g,x-13*s,y+17*s,0,37*s);
        }
        o(0,-4,28,18,dark);o(0,-3,26,16,white);
        o(0,3,29,12,dark);o(0,3,26,10,id===7?'#FFF0B5':id===8?'#FFCE50':'#FF9E26');
        if(id===7){
            for(const [a,b] of [[-15,4],[-8,1],[-5,7],[3,3],[11,7],[14,0]]){
                o(a,b,3.7,2.8,'#F3A227');o(a-1,b+1,2.6,2,'#FFE34D');
            }
        }else if(id===8){
            o(-8,6,9,2,'#FFF6BB');
            for(const [a,b] of [[-4,1],[2,5],[7,1]])o(a,b,3,1.9,'#488C39');
        }else{
            for(const a of [-10,0,10])o(a,2,3,2,white);
            crop(0,20,32);
        }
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
