import {kitchenPlan} from './FarmIngredients';
import {glyph} from './FarmGlyphs';
import {canGraze,dailyMenu,BAG_COST,CROPS,diamonds,farmTasks,LIVESTOCK,penOf,ranchOpen,type FarmTask} from './FarmCore';
import {dot,navArt,oval,produce} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {toolArt} from './FarmTools';
import type {FarmUI} from './FarmUI';

const paper='#FFF8E1',wood='#784329',ivy='#22533D',gold='#FFD46A',tea='#287554',blue='#194D75';
const ready=(t:FarmTask)=>t.count>=t.goal&&!t.claimed;
const livestock=(t:FarmTask)=>t.kind==='feedAnimal'||t.kind==='collectAnimal';
export interface TaskView {herd:boolean;animal:number}
type Portrait=(i:number,x:number,y:number,size:number)=>boolean;

function image(ui:FarmUI,t:FarmTask,x:number,y:number,size:number){
    const {g}=ui;
    if(t.kind==='collectAnimal')productArt(g,x,y,t.animal,size);
    else if(t.kind==='feedAnimal'&&canGraze(ui.me,t.animal,ui.now))glyph(g,0,x,y,size);
    else if(t.kind==='feedAnimal')produce(g,x,y,LIVESTOCK[t.animal].feed,size/44);
    else if(t.kind==='viewStorage'||t.kind==='viewField')navArt(g,x,y,t.kind==='viewStorage'?2:0);
    else if(t.kind==='care')toolArt(g,ui.me.plots.find(p=>p?.trouble&&p.end>ui.now)?.trouble||'weed',x,y,size);
    else if(t.crop>=0)produce(g,x,y,t.crop,size/44);
    else toolArt(g,t.kind==='login'?'shop':t.kind,x,y,size);
}
function label(t:FarmTask){
    switch(t.kind){
        case 'login':return '来到农场';
        case 'viewStorage':return '查看仓库';
        case 'viewField':return '查看田地';
        case 'care':return '除虫或除草';
        case 'water':return '浇水';
        case 'harvest':return '收'+t.goal+'块'+(t.crop<0?'':CROPS[t.crop].name)+'田';
        case 'plant':return t.crop>=0?'种下'+t.goal+'株'+CROPS[t.crop].name:'播种';
        case 'feedAnimal':return LIVESTOCK[t.animal].id==='bee'?'摆花':'喂'+LIVESTOCK[t.animal].name;
        case 'collectAnimal':return LIVESTOCK[t.animal].collectLabel;
    }
}
function tick(ui:FarmUI,x:number,y:number){
    dot(ui.g,x,y-1,10,wood);dot(ui.g,x,y,10,gold);toolArt(ui.g,'check',x,y,15);
}

// Keep a single opening gesture and never claim rewards from the sign.
export function taskSign(ui:FarmUI,x:number,y:number,herd=false,animal=-1){
    const {g,box,word}=ui,{main,recommended,daily,blocked,herd:all}=farmTasks(ui.me,ui.now);
    const back=ui.returnTask;
    const focus=back&&daily.find(t=>t.key===back.key);
    const task=focus??(back?(back.herd?herdGoal(ui,back,all,recommended):main):herd?herdGoal(ui,{animal,herd},all,recommended):main);
    const growth=ready(main)||all.some(ready);
    const w=herd?112:85;
    box(x,y-3,w+1,44,wood,13);box(x,y,w,43,'#F2AA4A',12);box(x,y+1,w-6,38,paper,10);
    if(task)image(ui,task,x-w/2+20,y+1,30);
    else toolArt(g,'order',x-w/2+20,y+1,28);
    word(back?'回任务':'任务',x+14,y+9,47,14,wood);
    let status=herd?'去领养':'完成';
    if(task){
        const verb=focus?'':task.kind==='plant'?'种':task.kind==='feedAnimal'?(LIVESTOCK[task.animal].id==='bee'?'摆花':'喂'):'收';
        status=ready(task)?'可领':verb+task.count+'/'+task.goal;
    }
    word(status,x+14,y-7,w-39,13,tea);
    const right=x+w/2-3;
    if(mealReady(ui)){
        dot(g,x-w/2+4,y+19,13,wood);dot(g,x-w/2+4,y+20,12,paper);
        oval(g,x-w/2+4,y+20,9,6,'#FFBE49');dot(g,x-w/2+1,y+22,4,'#D95827');dot(g,x-w/2+8,y+20,4,tea);
    }
    if(!blocked&&growth)tick(ui,right,y+21);
    else if(!blocked&&daily.some(ready)){
        dot(g,right,y+17,10,wood);dot(g,right,y+18,9,gold);toolArt(g,'gem',right,y+18,15);
    }
    ui.area(ui.returnGrowth?'return-growth':'sign-tasks',x,y,w,60,()=>ui.change('tasks'));
}

// The small emblems belong to the tab controls. Animal portraits use the same
// atlas as the shop and the pasture, with product tokens during loading.
function emblem(ui:FarmUI,x:number,y:number,paw:boolean,active:boolean){
    const {g}=ui,c=active?gold:wood;
    if(paw){
        oval(g,x,y-4,8,6,c);
        for(const d of [-1,1]){
            oval(g,x+d*3.5,y+7,2.9,4,c);oval(g,x+d*9.5,y+3,2.5,3.5,c);
        }
    }else{
        ui.box(x,y-2,2,19,c,1);
        oval(g,x,y+10,2.5,4,c);
        for(const d of [-1,1])for(let i=0;i<3;i++){
            const px=x+d*4,py=y+5-i*5;
            oval(g,px,py,3.5,2,c);oval(g,px+d*2,py+1,2.4,1.9,c);
        }
    }
}
function mealReady(ui:FarmUI){
    const m=dailyMenu(ui.me,ui.now),meal=m.choices[m.pick];
    return !m.done&&!m.blocked&&!!meal&&kitchenPlan(ui.me,meal,ui.now).ready;
}
function tab(ui:FarmUI,view:TaskView,paw:boolean,hasReward:boolean){
    const x=paw?0:-109,y=245,on=paw===view.herd;
    ui.box(x,y-3,102,46,on?'#124732':'#CB9856',15);
    ui.box(x,y,102,46,on?tea:'#FFE3A5',15);
    emblem(ui,x-33,y,paw,on);
    ui.word(paw?'畜牧':'种植',x+10,y,65,18,on?paper:wood);
    if(!on){
        if(hasReward)tick(ui,x+41,y+15);
        ui.area(paw?'task-tab-herd':'task-tab-plant',x,y,106,54,()=>{view.herd=paw;});
    }
}

function herdGoal(ui:FarmUI,view:TaskView,herd:FarmTask[],recommended:FarmTask|null){
    const own=herd.filter(t=>t.animal===view.animal);
    if(!own.length)return recommended;
    const kind=penOf(ui.me,view.animal).readyAt?'collectAnimal':'feedAnimal';
    return own.find(ready)??own.find(t=>t.kind===kind)??own[0];
}

function portraits(ui:FarmUI,view:TaskView,herd:FarmTask[],active:number,portrait?:Portrait){
    const animals=Array.from(new Set(herd.map(t=>t.animal)));
    // Room for four tokens, or three plus a paging key. Keep the badge and its
    // touch area the same size when another pasture is added.
    const paging=animals.length>4,perPage=paging?3:4;
    const start=Math.floor(animals.indexOf(active)/perPage)*perPage;
    const visible=animals.slice(start,start+perPage),y=182;
    const earned=(i:number)=>herd.some(t=>t.animal===i&&ready(t));
    visible.forEach((i,k)=>{
        const selected=i===active,x=(k-(visible.length-1+Number(paging))/2)*74;
        const id='task-animal-'+i;
        ui.box(x,y-2,64,47,selected?'#A05D21':'#CCAB72',19);
        ui.box(x,y+1,64,47,selected?gold:paper,19);
        if(selected)ui.box(x,y+1,57,40,'#FFF8CB',16);
        if(!portrait?.(i,x,y+2,44))productArt(ui.g,x,y+2,i,35);
        if(earned(i))tick(ui,x+25,y+17);
        ui.area(id,x,y,70,61,()=>{view.animal=i;});
    });
    if(paging){
        const next=start+perPage<animals.length?start+perPage:0;
        const page=Math.floor(start/perPage)+1;
        ui.button(page+'/'+Math.ceil(animals.length/perPage)+' ›',111,y,69,
            ()=>{view.animal=animals[next];},'#F5DEAE',57,17,'','task-next-group');
        if(animals.some(i=>!visible.includes(i)&&earned(i)))tick(ui,137,y+16);
    }
}

function guide(ui:FarmUI,portrait?:Portrait){
    const starter=LIVESTOCK[0],i=starter.slot;
    dot(ui.g,-111,137,40,paper);
    if(!portrait?.(i,-111,140,77))productArt(ui.g,-111,137,i,50);
    ui.word('领养'+starter.name,-6,180,120,19,ivy);
    toolArt(ui.g,'coin',-41,139,25);ui.word(starter.cost+' 金币',6,139,72,17,wood);
    produce(ui.g,-42,100,starter.feed,.65);ui.word('喂'+CROPS[starter.feed].name,7,100,82,16,ivy);
    ui.button('看'+starter.name,108,136,86,()=>ui.findProduct(i),tea,58,17,'','task-adopt');
}

export function taskBoard(ui:FarmUI,go:(task:FarmTask)=>void,bags:()=>void,
    view:TaskView={herd:false,animal:-1},portrait?:Portrait){
    const {g,box,word,me}=ui,{main,daily,day,blocked,herd,recommended}=farmTasks(me,ui.now);
    const open=ranchOpen(me),animals=open&&view.herd;
    const doTask=(t:FarmTask,y:number,growth=false)=>{
        const earn=ready(t);
        if(t.claimed||blocked||(!livestock(t)&&me.level<t.level)){
            if(t.claimed)toolArt(g,'check',89,y,21);
            word(t.claimed?'已领':blocked?'已暂停':t.level+' 级',t.claimed?125:113,y,65,16,ivy);
            return;
        }
        const id=growth?(animals?'task-herd':'task-growth'):'task-daily-'+t.id;
        ui.button(earn?'领取':'去做',110,y,85,()=>{
            if(!earn){go(t);return;}
            const type=growth?(animals?'claimHerd':'claimGrowth'):'claimDaily';
            ui.play({type,slot:t.id,crop:day,quote:t.key});
        },earn?gold:tea,61,18,'',id);
    };

    for(const x of [-123,123]){
        box(x,282,9,65,wood,4);box(x-1,283,4,64,'#F4BE67',2);
    }
    box(0,2,361,576,'#643F28',25);box(0,7,360,575,'#BE7337',25);
    box(0,10,352,566,'#F1BC74',23);box(0,11,344,557,paper,21);
    for(const x of [-123,123]){
        dot(g,x,278,7,wood);dot(g,x,280,5,'#ECB46A');dot(g,x-2,282,2,paper);
    }
    if(open){
        tab(ui,view,false,!!main&&!blocked&&ready(main));
        tab(ui,view,true,!blocked&&herd.some(ready));
    }else word('农场任务',-63,247,145,23,ivy);
    const menu=dailyMenu(me,ui.now),done=menu.done&&!menu.blocked,serve=mealReady(ui);
    ui.button(done?'已交餐 ✓':serve?'去交餐':'餐单',109,245,102,()=>ui.change('meals'),
        serve?gold:'#F8E1B5',46,17,done?'':'order','task-meals');

    const wait=main.kind==='harvest'&&!animals&&!blocked&&!ready(main)&&
        CROPS[main.crop].time>=1200?Math.min(...me.plots.map(p=>p?.crop===main.crop?p.end:Infinity))-ui.now:0;
    const waiting=Number.isFinite(wait)&&wait>0;
    const target=animals?herdGoal(ui,view,herd,recommended):main;
    box(0,129,322,164,animals?'#DAAD66':'#B7CA8C',18);
    box(0,132,322,164,animals?'#FFE7B4':'#E0F2C3',18);
    if(target){
        const t=target,y=animals?118:waiting?175:147;
        if(animals)portraits(ui,view,herd,t.animal,portrait);
        else if(!open){
            box(-91,195,114,29,ivy,12);
            word('种植成长',-91,195,108,16,paper);
        }
        dot(g,-123,y,29,'#FFFBE4');image(ui,t,-123,y,47);
        word(label(t),-18,y+13,151,19,ivy);
        toolArt(g,'coin',-77,y-15,22);word('+'+t.coins,-44,y-15,43,16,wood);
        word('经验 +'+t.xp,21,y-15,81,15,ivy);
        const progressY=animals?73:waiting?133:87,fill=195*Math.min(t.count/t.goal,1);
        box(-44,progressY,195,11,animals?'#DAAD66':'#B7D597',5);
        if(fill>0)box(-141.5+fill/2,progressY,fill,11,tea,5);
        word(t.count+' / '+t.goal,103,progressY,100,16,ivy);
        doTask(t,y,true);
        if(waiting){
            const minutes=Math.ceil(wait/60000),hours=Math.floor(minutes/60);
            const remaining=hours?hours+'时'+(minutes%60?minutes%60+'分':''):minutes+'分';
            const available=(i:number)=>{const end=penOf(me,i).readyAt;return end>0&&end<=ui.now;};
            const pen=daily.find(d=>d.kind==='collectAnimal'&&!d.claimed&&d.count<d.goal&&available(d.animal))?.animal
                ??LIVESTOCK.findIndex(a=>available(a.slot));
            const ripe=me.plots.find(p=>p&&p.end<=ui.now);
            word(remaining+'后熟',pen>=0||ripe?-84:0,86,142,16,ivy);
            if(pen>=0||ripe){
                const i=pen>=0?pen:ripe!.crop;
                const text=pen>=0?LIVESTOCK[i].collectLabel:'收'+CROPS[i].name;
                ui.button('　 '+text+' ›',71,86,158,()=>ui.detour?.(i,pen>=0),'#FFF9DE',54,16,'','task-now');
                if(pen>=0)productArt(g,16,86,i,36);else produce(g,16,86,i,.67);
            }
        }
    }else if(animals)guide(ui,portrait);
    else word('成长任务已完成',0,136,285,20);

    word('每日任务',-102,18,106,19,wood);
    box(86,18,144,34,'#DBF3FE',16);toolArt(g,'gem',38,18,26);
    word('钻石 '+diamonds(me),99,18,103,16,blue);
    daily.forEach((t,i)=>{
        const y=-36-i*68;
        if(i)box(0,y+34,292,1.5,'#ECD6AB',1);
        dot(g,-124,y,25,t.claimed?'#F3E9D0':'#FFEBB5');
        image(ui,t,-124,y,36);
        word(label(t),-46,y+12,100,17,ivy);
        word(t.count+'/'+t.goal,33,y+12,46,15,t.claimed?'#6D774A':tea);
        toolArt(g,'gem',-70,y-13,20);word('+'+t.gems,-45,y-13,36,16,blue);
        if(livestock(t))word('畜牧 +'+t.xp,14,y-13,79,15,wood);
        doTask(t,y);
    });
    if(blocked)word('请校准设备时间',0,-238,290,16,'#993D1B');
    else {
        const toRanch=animals&&herd.length>0&&LIVESTOCK[view.animal]?.id!=='bee';
        ui.button(toRanch?'回牧场':'回田地',-82,-237,134,()=>ui.change(toRanch?'ranch':'land'),'#F5DEAE',58,16,'back','tasks-back');
        if(diamonds(me)>=BAG_COST)ui.button('钻石换肥料',79,-237,147,bags,'#D3EDF6',58,16,'feed','task-fertilizer');
        else if(daily.every(t=>t.claimed))word('明日再领钻石',81,-237,148,16,ivy);
        else {
            toolArt(g,'gem',25,-237,21);toolArt(g,'bag',134,-237,29);
            word(BAG_COST+' 颗换 1 袋',76,-237,82,14,wood);
        }
    }
}
