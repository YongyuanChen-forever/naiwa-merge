import {GROWTH_RULES,HERD_REWARDS} from './FarmCatalog';
import {cropIcon} from './FarmCrops';
import {taskSign} from './FarmTasks';
import {dot,lensArt} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {nextXp,CROPS,LIVESTOCK,husbandry,ranchOpen,houseOf,barnStep,areaLevel,areaCost,MAX_FIELDS} from './FarmCore';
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
export function gardenSigns(ui:FarmUI,meal:string,zoomed:boolean,zoom:()=>void,reset:()=>void,picnic=false,back?:{animal:number;go:()=>void;portrait:(x:number,y:number)=>boolean}){
    const {g,box,word,area,change}=ui;
    for(const [x,w,s,id] of [[-136,102,meal,picnic?'picnic':ui.returnOrder?'stock':'meals'],[meal||back?-49:-132,meal||back?68:92,'小院','yard']] as const){
        if(!meal&&!back&&id!=='yard')continue;
        box(x,276,w,40,wood,12);box(x,278,w-3,39,'#DB8B3E',12);
        box(x,280,w-7,32,'#FFE5A6',9);
        const a=x-w/2+20;
        if(back&&id!=='yard'){
            const animal=LIVESTOCK[back.animal];
            if(!back.portrait(a,281))productArt(g,a,281,back.animal,28);
            word('回'+(animal.id==='bee'?'蜂箱':animal.name)+' ›',x+13,280,w-31,15,green);
            area('return-animal-'+back.animal,x,279,w,56,back.go);
            continue;
        }
        if(id!=='yard'){
            dot(g,a,280,12,'#C67743');dot(g,a,281,11,cream);
            dot(g,a,281,8,'#FBD696');dot(g,a-3,282,4,'#D95123');dot(g,a+3,279,4,'#62A536');
        }else toolArt(g,'shop',a,281,25);
        word(s,x+13,280,w-31,15,wood);
        area('sign-'+id,x,279,w,56,()=>change(id));
    }
    taskSign(ui,meal||back?29:-14,280);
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
            const upcoming=CROPS.filter(c=>f.level<c.level).sort((a,b)=>a.level-b.level);
            if(upcoming.length){
                const next=upcoming[0];
                cropIcon(g,-88,y-10,next.slot,32);
                word('种植 '+next.level+' 级 · '+next.name,18,y-10,186,17,green);
            }else word('做成长任务、收菜和交单升级',0,y-11,296,16);
            word(n<MAX_FIELDS?'第 '+(n+1)+' 块田 · 种植 '+areaLevel(n)+' 级 · '+areaCost(n)+' 金币':'全部 '+n+' 块田已开垦',0,y-49,305,17,wood);
        }else if(!ranchOpen(f)){
            const gate=CROPS.findIndex(c=>c.id===GROWTH_RULES.ranchGate);
            cropIcon(g,-110,y-25,gate,53);
            word('收完'+CROPS[gate].name+'开放后山牧场',22,y-8,228,17,wood);
            box(24,y-48,186,41,green,14);
            word('去做种植任务  ›',24,y-48,165,16,cream);
            ui.area('ranch-locked',24,y-48,202,51,ui.ranchLocked);
        }else{
            word('收取牧产 +'+HERD_REWARDS.collectXP+'   畜牧任务 +'+HERD_REWARDS.growthXP,0,y-6,298,16);
            // Upcoming unlocks come first. Existing species remain recognizable
            // after their requirements have been met.
            const offered=LIVESTOCK.filter(a=>a.herd>1);
            const locked=offered.filter(a=>a.herd>herd.level||a.level>f.level||f.houses[houseOf(a.slot)]<barnStep(a.slot));
            const eligible=offered.filter(a=>!locked.includes(a));
            const choices=[...locked,...eligible.slice(-2)].slice(0,2);
            choices.forEach((a,k)=>{
                const x=(k-(choices.length-1)/2)*148;
                productArt(g,x-52,y-49,a.slot,33);
                const open=!locked.includes(a);
                word(a.name+(open?' · 已解锁':''),x+16,y-(open?49:35),113,16,wood);
                if(!open)word(a.herd>herd.level||a.level>f.level?'种植 '+a.level+'  畜牧 '+a.herd:
                    (houseOf(a.slot)==='small'?'小舍':'大舍')+' '+barnStep(a.slot)+' 级',x+16,y-58,115,15,green);
            });
        }
    }
    ui.button('返回',0,-204,195,close,'#287554',46,18,'','levels-close');
}
