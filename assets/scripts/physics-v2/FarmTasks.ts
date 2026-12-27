import {BAG_COST,CROPS,diamonds,farmTasks,type FarmTask} from './FarmCore';
import {dot,produce} from './FarmArt';
import {toolArt} from './FarmTools';
import type {FarmUI} from './FarmUI';

const paper='#FFF8E1',wood='#784329',ivy='#22533D',gold='#FFD46A',tea='#287554';
const ready=(t:FarmTask)=>t.count>=t.goal&&!t.claimed;
const subject=(t:FarmTask)=>t.crop>=0?CROPS[t.crop].name:'';
function image(ui:FarmUI,t:FarmTask,x:number,y:number,size:number){
    if(t.crop>=0)produce(ui.g,x,y,t.crop,size/44);
    else toolArt(ui.g,t.kind==='login'?'shop':t.kind,x,y,size);
}
function label(t:FarmTask){
    switch(t.kind){
        case 'login':return '来到农场';
        case 'water':return t.goal===1?'浇水一次':'浇水 '+t.goal+' 次';
        case 'harvest':return '收获 '+t.goal+' 块田'+(t.crop>=0?'的'+subject(t):'');
        case 'plant':return '种下 '+t.goal+' 株'+(subject(t)||'作物');
    }
}

// Same target in the sign, ledger and field shortcut. Opening either never claims a reward.
export function taskSign(ui:FarmUI,x:number,y:number){
    const {g,box,word}=ui,{main,daily,blocked}=farmTasks(ui.me,ui.now);
    const earn=!blocked&&(main&&ready(main)||daily.some(ready));
    box(x,y-3,86,44,wood,13);box(x,y,85,43,'#F2AA4A',12);box(x,y+1,79,38,paper,10);
    if(main)image(ui,main,x-23,y+1,30);
    else toolArt(g,'order',x-23,y+1,28);
    word('任务',x+14,y+9,40,14,wood);
    word(main?(main.kind==='plant'?'种':'收')+main.count+'/'+main.goal:'完成',x+14,y-7,46,13,tea);
    if(earn){
        dot(g,x+36,y+17,10,wood);dot(g,x+36,y+18,9,gold);
        toolArt(g,main&&ready(main)?'check':'gem',x+36,y+18,15);
    }
    ui.area('sign-tasks',x,y,86,56,()=>ui.change('tasks'));
}

export function taskBoard(ui:FarmUI,go:(task:FarmTask)=>void,bags:()=>void){
    const {g,box,word,me}=ui,{main,daily,day,blocked}=farmTasks(me,ui.now);
    const doTask=(t:FarmTask,y:number,growth=false)=>{
        const earn=ready(t);
        if(t.claimed||blocked||me.level<t.level){
            if(t.claimed)toolArt(g,'check',89,y,21);
            word(t.claimed?'已领':blocked?'已暂停':t.level+' 级',t.claimed?125:113,y,65,16,ivy);
            return;
        }
        const id=growth?'task-growth':'task-daily-'+t.id;
        ui.button(earn?'领取':'去做',110,y,85,()=>{
            if(!earn){go(t);return;}
            ui.play({type:growth?'claimGrowth':'claimDaily',slot:t.id,crop:day});
        },earn?gold:tea,56,18,'',id);
    };
    for(const x of [-123,123]){
        box(x,277,9,75,wood,4);box(x-1,278,4,74,'#F4BE67',2);
    }
    box(0,2,361,563,'#643F28',25);box(0,7,360,562,'#BE7337',25);
    box(0,10,352,553,'#F1BC74',23);box(0,11,344,544,paper,21);
    for(const x of [-123,123]){
        dot(g,x,269,8,wood);dot(g,x,271,6,'#ECB46A');dot(g,x-2,273,2,paper);
    }
    word('农场任务',0,251,210,25,ivy);
    box(0,144,322,143,'#B7CA8C',18);box(0,147,322,142,'#E0F2C3',18);
    box(-90,198,112,29,ivy,12);
    word('成长任务',-90,198,105,16,paper);
    if(main){
        const t=main;
        word(t.count+' / '+t.goal,110,197,83,17,ivy);
        dot(g,-123,150,29,'#FFFBE4');image(ui,t,-123,150,47);
        word(label(t),-19,160,156,18,ivy);
        toolArt(g,'coin',-77,129,22);
        word('+'+t.coins,-46,129,43,16,wood);
        word('经验 +'+t.xp,20,129,84,15,ivy);
        const fill=277*Math.min(t.count/t.goal,1);
        box(0,98,277,10,'#B7D597',5);
        if(fill>0)box((fill-277)/2,98,fill,10,tea,5);
        doTask(t,147,true);
    }else word('成长任务已全部完成',0,136,285,20);
    word('每日任务',-102,45,106,19,wood);
    box(86,45,144,34,'#DBF3FE',16);toolArt(g,'gem',38,45,26);
    word('钻石 '+diamonds(me),99,45,103,16,'#194D75');
    daily.forEach((t,i)=>{
        const y=-18-i*79;
        if(i)box(0,y+40,292,1.5,'#ECD6AB',1);
        dot(g,-124,y,26,t.claimed?'#F3E9D0':'#FFEBB5');
        image(ui,t,-124,y,38);
        word(label(t),-21,y+12,142,17);
        toolArt(g,'gem',-48,y-13,21);word('+'+t.gems,-16,y-13,41,16,'#194D75');
        doTask(t,y);
    });
    if(blocked)word('请校准设备时间',0,-238,290,16,'#993D1B');
    else {
        ui.button('回田地',-82,-237,134,()=>ui.change('land'),'#F5DEAE',47,16,'back','tasks-back');
        if(diamonds(me)>=BAG_COST)ui.button('钻石换肥料',79,-237,147,bags,'#D3EDF6',47,16,'feed','task-fertilizer');
        else if(daily.every(t=>t.claimed))word('明日再领钻石',81,-237,148,16,ivy);
        else {
            toolArt(g,'gem',27,-237,22);toolArt(g,'bag',129,-237,30);
            word(BAG_COST+' 颗换 1 袋',74,-237,82,14,wood);
        }
    }
}
