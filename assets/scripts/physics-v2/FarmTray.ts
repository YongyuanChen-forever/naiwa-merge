import {dot,lensArt} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {nextXp,LIVESTOCK,penOf} from './FarmCore';
import {toolArt} from './FarmTools';
import type {FarmUI} from './FarmUI';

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
export function gardenSigns(ui:FarmUI,meal:string,zoomed:boolean,zoom:()=>void,reset:()=>void,picnic=false){
    const {g,box,word,area,change}=ui;
    for(const [x,w,s,id] of [[-134,103,meal,picnic?'picnic':'meals'],[-45,71,'小院','yard'],[31,78,'牧场','ranch']] as const){
        box(x,276,w,40,wood,12);box(x,278,w-3,39,'#DB8B3E',12);
        box(x,280,w-7,32,'#FFE5A6',9);
        const a=x-w/2+20;
        if(id==='ranch'){
            let ready=0;
            for(let i=0;i<LIVESTOCK.length;i++){
                const p=penOf(ui.me,i);
                if(p.readyAt>0&&p.readyAt<=ui.now)ready|=1<<i;
            }
            if(!ready||ready===3){
                productArt(g,a+5,281,1,28);productArt(g,a-6,277,0,20);
            }else productArt(g,a,280,ready===1?0:1,30);
            if(ready){
                dot(g,a+9,289,9,wood);dot(g,a+9,289,8,cream);
                toolArt(g,'check',a+9,289,14);
            }
        }else if(id!=='yard'){
            dot(g,a,280,12,'#C67743');dot(g,a,281,11,cream);
            dot(g,a,281,8,'#FBD696');dot(g,a-3,282,4,'#D95123');dot(g,a+3,279,4,'#62A536');
        }else toolArt(g,'shop',a,281,25);
        word(s,x+13,280,w-31,15,wood);
        area('sign-'+id,x,279,w,56,()=>change(id));
    }
    for(const x of [100,158]){
        lensArt(g,x,280,x===158,zoomed);
        area(x===158?'lens-reset':'lens-zoom',x,280,56,58,x===158?reset:zoom);
    }
}
