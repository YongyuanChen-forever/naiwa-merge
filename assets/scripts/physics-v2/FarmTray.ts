import {dot,lensArt,oval} from './FarmArt';
import {CROPS,nextXp} from './FarmCore';
import {seedPacket} from './FarmMarket';
import {toolArt} from './FarmTools';
import type {FarmUI} from './FarmUI';

export type Hand='water'|'feed'|'harvest'|'plant';
const cream='#FFFBE9',wood='#87401F',green='#245734';
export function resourcesBar(ui:FarmUI,settings:()=>void){
    const {g,me,area,box,word}=ui;
    const w=nextXp(me.level);
    box(-34,349,133,36,'#28694E',18);
    box(-34,351,133,35,cream,17);
    box(-73,351,49,31,'#28694E',15);
    word('Lv.'+me.level,-73,351,47,14,cream);
    box(-10,351,73,18,'#DFE4C5',9);
    const fill=Math.min(73,73*me.xp/w);
    if(fill>2)box(-46+fill/2,351,fill,18,'#A8D86D',8);
    word(me.xp+'/'+w,-10,351,72,13);
    box(85,349,92,36,'#A6652A',18);
    box(85,351,92,35,cream,17);
    toolArt(g,'coin',57,351,26);word(String(me.coins),99,351,59,17,wood);
    dot(g,163,348,21,'#AD682D');dot(g,163,351,21,cream);
    for(let i=0;i<8;i++){
        const t=i*Math.PI/4;
        dot(g,163+10*Math.cos(t),351+10*Math.sin(t),3.25,green);
    }
    dot(g,163,351,10.8,green);dot(g,163,351,5,cream);
    area('settings',163,351,55,56,settings);
}
export function gardenSigns(ui:FarmUI,meal:string,zoomed:boolean,zoom:()=>void,reset:()=>void,compact:boolean){
    const {g,box,word,area,change}=ui;
    if(!compact)for(const [x,w,s,id] of [[-123,123,meal,'meals'],[-12,83,'小院','yard']] as const){
        box(x,276,w,40,wood,12);box(x,278,w-3,39,'#DB8B3E',12);
        box(x,280,w-7,32,'#FFE5A6',9);
        const a=x-w/2+20;
        if(id==='meals'){
            dot(g,a,280,12,'#C67743');dot(g,a,281,11,cream);
            dot(g,a,281,8,'#FBD696');dot(g,a-3,282,4,'#D95123');dot(g,a+3,279,4,'#62A536');
        }else toolArt(g,'shop',a,281,25);
        word(s,x+13,280,w-31,15,wood);
        area('sign-'+id,x,279,w,56,()=>change(id));
    }
    for(const x of [98,159]){
        lensArt(g,x,280,x===159,zoomed);
        area(x===159?'lens-reset':'lens-zoom',x,280,58,58,x===159?reset:zoom);
    }
}
export function tray(ui:FarmUI,hand:Hand|null,onPick:(h:Hand)=>void){
    const {box,g,seed,me,word,area}=ui,y=-243;
    box(0,y-5,372,94,'#69371F',24);
    box(0,y-1,372,95,'#C67B38',23);
    box(0,y+2,369,93,'#FFCA72',22);
    box(0,y+2,359,86,'#7B3D1E',20);
    box(0,y,354,78,'#AE602F',18);
    for(let i=0;i<4;i++){
        box(0,y-29+i*19,350,17,i%2?'#CE8140':'#D98946',8);
        for(let j=0;j<6;j++)oval(g,j*52-149+Math.sin(i+j)*11,y-34+i*19,12,1,'#EC9D52');
    }
    (['plant','water','feed','harvest'] as const).forEach((id,i)=>{
        const x=(i-1.5)*88,active=hand===id,cy=y+(active?14:10);
        if(active){
            box(x,y+6,84,92,'#FFFABA',17);
            box(x,y+6,79,86,'#599339',15);box(x,y+8,73,79,'#EBF6A4',13);
        }
        oval(g,x+1,cy-21,30,6,'#633118',112);
        if(!i)seedPacket(g,x,cy,seed,53);
        else toolArt(g,id,x,cy,60);
        const n=i===0?me.seeds[seed]:i===2?me.bags:-1;
        if(n>=0){
            box(x+25,cy+17,31,23,wood,11);box(x+25,cy+18,29,21,n?cream:'#FFE088',10);
            word(String(n),x+25,cy+18,28,14,wood);
        }
        box(x,y-27,65,20,active?green:'#FFE9AB',10);
        word([CROPS[seed].name+'种子','浇水加速',me.bags?'施肥':'补肥料','收获'][i],x,y-27,64,14,active?cream:wood);
        area('tool-'+id,x,y+1,87,90,()=>onPick(id));
    });
}