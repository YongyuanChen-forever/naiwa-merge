import {dot,lensArt} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {nextXp,LIVESTOCK,penOf,husbandry,areaLevel,areaCost,MAX_FIELDS} from './FarmCore';
import {toolArt} from './FarmTools';
import type {FarmUI} from './FarmUI';

const cream='#FFFBE9',wood='#87401F',green='#245734';
export function resourcesBar(ui:FarmUI,settings:()=>void,ranch:boolean){
    const {g,me,area,box,word}=ui;
    const {level,xp,need}=ranch?husbandry(me):{level:me.level,xp:me.xp,need:nextXp(me.level)};
    box(-34,349,133,36,'#28694E',18);
    box(-34,351,133,35,cream,17);
    box(-67,351,62,31,'#28694E',15);
    word((ranch?'畜牧 ':'种植 ')+level,-67,351,57,14,cream);
    box(-1,351,60,19,'#DFE4C5',9);
    const fill=Math.min(60,60*xp/need);
    if(fill>2)box(-31+fill/2,351,fill,19,'#A8D86D',8);
    word(xp+'/'+need,-1,351,59,13);
    area('farm-levels',-34,351,132,48,ui.levels);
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
        let ready=-1;
        if(id==='ranch'){
            ready=LIVESTOCK.findIndex((_,i)=>{
                const p=penOf(ui.me,i);
                return p.readyAt>0&&p.readyAt<=ui.now;
            });
            if(ready<0){
                productArt(g,a+5,281,1,28);productArt(g,a-6,277,0,20);
            }else{
                productArt(g,a,280,ready,30);
                dot(g,a+9,289,9,wood);dot(g,a+9,289,8,cream);
                toolArt(g,'check',a+9,289,14);
            }
        }else if(id!=='yard'){
            dot(g,a,280,12,'#C67743');dot(g,a,281,11,cream);
            dot(g,a,281,8,'#FBD696');dot(g,a-3,282,4,'#D95123');dot(g,a+3,279,4,'#62A536');
        }else toolArt(g,'shop',a,281,25);
        word(s,x+13,280,w-31,15,wood);
        area('sign-'+id,x,279,w,56,()=>ready<0?change(id):ui.findProduct(ready));
    }
    for(const x of [100,158]){
        lensArt(g,x,280,x===158,zoomed);
        area(x===158?'lens-reset':'lens-zoom',x,280,56,58,x===158?reset:zoom);
    }
}

export function levelsCard(ui:FarmUI,close:()=>void){
    const {me:f,g,box,word}=ui,herd=husbandry(f),n=f.plots.length;
    ui.modal(0,485,close);
    box(0,-5,352,474,wood,24);box(0,0,352,474,cream,24);
    word('农牧成长',0,201,285,24);
    for(const pasture of [false,true]){
        const y=pasture?-91:88;
        const {level,xp,need}=pasture?herd:{level:f.level,xp:f.xp,need:nextXp(f.level)};
        box(0,y,316,164,pasture?'#FFEBBD':'#E1F0C8',19);
        if(pasture)productArt(g,-128,y+50,0,43);
        else toolArt(g,'expand',-128,y+50,39);
        word((pasture?'畜牧 ':'种植 ')+level+' 级',-47,y+50,116,20,green);
        word(xp+' / '+need,87,y+50,111,17,wood);
        box(0,y+19,270,10,'#D2C29B',5);
        const fill=270*xp/need;
        if(fill>1)box(-135+fill/2,y+19,fill,10,'#549B52',5);
        if(!pasture){
            word('照料、收菜和交单积累经验',0,y-11,296,16);
            word(n<MAX_FIELDS?'第 '+(n+1)+' 块田 · 种植 '+areaLevel(n)+' 级 · '+areaCost(n)+' 金币':'全部 '+n+' 块田已开垦',0,y-49,305,17,wood);
        }else{
            word('收取蛋、奶或羊毛，畜牧经验 +1',0,y-6,298,16);
            for(const i of [2,3]){
                const a=LIVESTOCK[i],x=i===2?-74:74;
                productArt(g,x-52,y-49,i,33);
                const open=a.herd<=herd.level&&a.level<=f.level;
                word(a.name+(open?' · 已解锁':''),x+16,y-(open?49:35),113,16,wood);
                if(!open)word('种植 '+a.level+'  畜牧 '+a.herd,x+16,y-58,115,15,green);
            }
        }
    }
    ui.button('返回',0,-204,195,close,'#287554',46,18,'','levels-close');
}
