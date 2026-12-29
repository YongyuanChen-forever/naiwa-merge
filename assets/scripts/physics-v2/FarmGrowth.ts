// Task rules use successful actions, never UI, log text or net inventory deltas.
import type {Action,Farm} from './FarmCore';
import {barnStep,houseOf,canGraze,dayOf,penOf,spareFeed,achieved,cropOpen,ranchOpen} from './FarmSupply';
import {CROPS,DAILY_GEMS,GROWTH_RULES as rule,HERD_REWARDS as reward,LIVESTOCK,ORIGINAL_CROPS,
    PLANT_REWARDS,UNLOCKS} from './FarmCatalog';
import {dailyKey,drawDaily,validPick,type DailyPick} from './FarmDaily';

export interface FarmTask extends DailyPick {
    id:number;key:string;count:number;coins:number;xp:number;gems:number;claimed:boolean;level:number;
}
interface Base {
    id:number;count:number;gems:number;gathered?:number;day:number;
}
interface OldProgress extends Base {version:1;done:number;claimed:number}
interface Counter {count:number;paid:number}
type HerdAction='feedAnimal'|'collectAnimal';
type Counters=Record<HerdAction,Counter>;
interface DailyRecord extends DailyPick {key:string;count:number;claimed:boolean;gems:number;xp:number}
// Future varieties only enter at a tour boundary. The active route stays pinned.
interface Tour {start:number;round:number;route:string[];past:number}
interface Progress extends Base {
    version:2;seed:number;open:boolean;recent:string[][];daily:DailyRecord[];
    herd:Record<string,Counters>;bonusXp:number;dailyXp:number;tour?:Tour;
}
export type TaskProgress=Progress|OldProgress;
const actions:HerdAction[]=['feedAnimal','collectAnimal'];
const nat=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function husbandry(f:Farm){
    const total=(f.ranch?.collected??0)*reward.collectXP+(f.tasks?.version===2?f.tasks.bonusXp:0);
    const level=Math.floor(Math.sqrt(total/reward.collectXP+1));
    return {level,xp:total-(level*level-1)*reward.collectXP,need:(2*level+1)*reward.collectXP};
}
export function availableUnlocks(f:Farm){
    const open=ranchOpen(f),level=husbandry(f).level;
    return UNLOCKS.filter(u=>{
        if(u.pasture&&!open||f.level<u.level||level<u.herd)return false;
        if(u.kind!=='animal')return true;
        const a=LIVESTOCK.find(a=>a.id===u.id)!;
        return f.houses[houseOf(a.slot)]>=barnStep(a.slot);
    });
}
export function diamonds(f:Farm){return f.tasks?.gems??0;}
export function taskDate(f:Farm){return Math.max(f.day,f.yard?.day??-1,f.tasks?.day??-1);}
const size=(round:number)=>Math.min(rule.limit,rule.first+round);
function originalTour(id:number):Tour{
    const n=ORIGINAL_CROPS.length,round=Math.floor((id-1)/(2*n));
    // Constant time even for a very old/high numbered save.
    let past=round*n*rule.limit;
    for(let k=0;k<Math.min(round,rule.limit-rule.first);k++)past-=n*(rule.limit-size(k));
    return {start:round*n*2+1,round,route:ORIGINAL_CROPS.slice(),past};
}
function growthTask(t:Progress|OldProgress):FarmTask{
    const {id,count}=t,tour=t.version===2&&t.tour||originalTour(id);
    const pair=Math.floor((id-tour.start)/2),crop=CROPS.findIndex(c=>c.id===tour.route[pair]);
    const spec=CROPS[crop],kind=id%2===0?'harvest':'plant',goal=size(tour.round);
    const key='grow:'+tour.round+':'+kind+':'+spec.id;
    return {key,id,count,kind,crop,goal,animal:-1,level:spec.level,claimed:false,gems:0,
        coins:goal*(spec.growthCoins+(kind==='harvest'?rule.harvestCoins:0)),
        xp:spec.growthXp+(kind==='harvest'?rule.harvestXp:0)};
}
function nextPlant(f:Farm,t:Progress){
    const old=t.tour||originalTour(t.id);
    t.id++;t.count=t.gathered??0;t.gathered=0;
    if(t.id===old.start+2*old.route.length){
        const extras=CROPS.slice(ORIGINAL_CROPS.length).filter(c=>cropOpen(f,c.slot)).map(c=>c.id);
        if(t.tour||extras.length)t.tour={start:t.id,round:old.round+1,route:[...ORIGINAL_CROPS,...extras],
            past:old.past+size(old.round)*old.route.length};
    }
}
function threshold(paid:number){
    const steps=reward.steps;
    return steps[paid]??(steps[steps.length-1]+(paid-steps.length+1)*reward.stride);
}
const freshCounters=():Counters=>({feedAnimal:{count:0,paid:0},collectAnimal:{count:0,paid:0}});
function objectives(f:Farm,t:Progress){
    const all:FarmTask[]=[];
    for(const animal of LIVESTOCK){
        if(!penOf(f,animal.slot).owned)continue;
        const current=t.herd[animal.id]??freshCounters();
        for(const kind of actions){
            const c=current[kind],goal=threshold(c.paid);
            all.push({id:animal.slot,key:'herd:'+animal.id+':'+kind+':'+goal,kind,animal:animal.slot,crop:-1,
                count:Math.min(goal,c.count),goal,claimed:false,coins:reward.growthCoins,xp:reward.growthXP,gems:0,level:animal.level});
        }
    }
    return all;
}
function score(f:Farm,t:FarmTask,now:number){
    if(t.count>=t.goal)return 0;
    const p=penOf(f,t.animal),collect=t.kind==='collectAnimal';
    if(p.readyAt)return collect?(p.readyAt<=now?1:3):5;
    return collect?6:canGraze(f,t.animal,now)||spareFeed(f,t.animal,now)?2:4;
}
const oldDaily:DailyPick[]=(['login','harvest','water'] as const).map(kind=>({kind,crop:-1,animal:-1,goal:1}));
function record(d:DailyPick,id:number,old?:OldProgress):DailyRecord {
    return {...d,key:dailyKey(d),gems:DAILY_GEMS[id],xp:d.animal>=0?reward.dailyXP:0,
        count:Number(old?!!(old.done&(1<<id)):d.kind==='login'),claimed:!!old&&!!(old.claimed&(1<<id))};
}
function progressFor(f:Farm,now:number):Progress{
    const old=f.tasks,day=Math.max(dayOf(now),taskDate(f));
    if(old?.version===2&&old.day===day)return old;
    const t:Progress=old?.version===2?{...old}:{
        version:2,seed:(f.seedId??now)>>>0,day,open:ranchOpen(f),id:old?.id??1,count:old?.count??0,
        gathered:old?.gathered??0,gems:diamonds(f),bonusXp:0,dailyXp:0,herd:{},daily:[],recent:[]
    };
    if(old?.version===1&&old.day===day){
        t.daily=oldDaily.map((d,i)=>record(d,i,old));
        return t;
    }
    if(old){
        const last=old.version===1?oldDaily.map(dailyKey):old.daily.map(d=>d.key);
        t.recent=[last,...t.recent].slice(0,4);
    }
    t.day=day;
    t.daily=drawDaily(f,now,t.seed,t.recent).map((d,i)=>record(d,i));
    return t;
}
export function farmTasks(f:Farm,now:number){
    const day=dayOf(now),blocked=!nat(now)||day<taskDate(f),t=progressFor(f,now);
    const daily:FarmTask[]=t.daily.map((d,id)=>({...d,id,key:'daily:'+t.day+':'+id+':'+d.key+':'+d.goal,coins:0,level:1}));
    const herd=objectives(f,t);
    const recommended=herd.reduce<FarmTask|null>((a,b)=>!a||score(f,b,now)<score(f,a,now)?b:a,null);
    return {day,blocked,main:growthTask(t),daily,herd,recommended};
}
export function enterTasks(f:Farm,now:number){
    // Only convert the original day's slots when time rolls back. Never reroll a future board.
    if(dayOf(now)<taskDate(f)&&f.tasks?.day!==taskDate(f))return;
    f.tasks=progressFor(f,now);
}
export function taskStep(f:Farm,kind:DailyPick['kind'],crop:number,now:number,animal=-1){
    const t=f.tasks;
    if(t?.version!==2)return;
    if(dayOf(now)===t.day){
        for(const d of t.daily)if(d.kind===kind&&d.animal===animal&&(d.crop===-1||d.crop===crop)&&d.count<d.goal)d.count++;
    }
    if(animal>=0&&(kind==='feedAnimal'||kind==='collectAnimal')){
        const counters=t.herd[LIVESTOCK[animal].id]??=freshCounters();
        counters[kind].count++;
        return;
    }
    if(kind!=='plant'&&kind!=='harvest')return;
    const task=growthTask(t);
    if(kind===task.kind&&crop===task.crop&&t.count<task.goal)t.count++;
    if(task.kind==='plant'&&kind==='harvest'&&crop===task.crop&&(t.gathered??0)<t.count)
        t.gathered=(t.gathered??0)+1;
    if(achieved(t))t.open=true;
}

function check(condition:unknown,text:string):asserts condition {if(!condition)throw Error(text);}
export function claimTask(f:Farm,a:Action,now:number,earn:(f:Farm,xp:number)=>void){
    const list=farmTasks(f,now),t=f.tasks;
    check(!list.blocked,'请校准设备日期');
    check(a.crop===list.day,'日期已更新，请重新查看任务');
    const daily=a.type==='claimDaily',herd=a.type==='claimHerd';
    const task=daily?list.daily.find(d=>d.id===a.slot):herd?list.herd.find(d=>d.key===a.quote):list.main;
    check(t?.version===2&&task&&a.slot===task.id&&task.key===a.quote&&
        Object.keys(a).every(k=>k==='type'||k==='slot'||k==='crop'||k==='quote'),'任务已更新，请重新查看');
    check(!task.claimed,'这份奖励已领取');
    check(task.count>=task.goal&&f.level>=task.level,'任务尚未完成');
    if(task.animal>=0){
        check(ranchOpen(f)&&penOf(f,task.animal).owned,'牧场尚未开放');
        check(now>=Math.max(f.houses.at,f.ranch?.at??0),'请校准设备时间');
        check(nat(t.bonusXp+task.xp)&&nat(f.coins+task.coins),'牧场奖励超出上限');
    }
    if(daily){
        check(nat(t.gems+task.gems),'钻石数量超出上限');
        t.daily[task.id].claimed=true;t.gems+=task.gems;
        t.dailyXp+=task.xp;t.bonusXp+=task.xp;
        return '每日任务，钻石 +'+task.gems+(task.xp?' · 畜牧经验 +'+task.xp:'');
    }
    if(herd){
        const action=task.kind;
        check(action==='feedAnimal'||action==='collectAnimal','任务已更新');
        t.herd[LIVESTOCK[task.animal].id][action].paid++;
        t.bonusXp+=task.xp;f.coins+=task.coins;
        return '金币 +'+task.coins+' · 畜牧经验 +'+task.xp;
    }
    const xp=f.xp+task.xp,need=f.level*PLANT_REWARDS.stepXp,up=xp>=need;
    check(nat(xp)&&f.xp<need&&nat(t.id+2),'成长记录异常');
    check(nat(f.coins+task.coins+(up?PLANT_REWARDS.coins:0)),'金币数量超出上限');
    check(!up||nat(f.bags+PLANT_REWARDS.bags),'肥料数量超出上限');
    f.coins+=task.coins;earn(f,task.xp);
    nextPlant(f,t);
    if(achieved(t))t.open=true;
    return '成长任务，金币 +'+task.coins+'，种植经验 +'+task.xp;
}

function validCounters(f:Farm,t:Progress){
    if(!t.herd||typeof t.herd!=='object'||Array.isArray(t.herd)||!nat(t.bonusXp)||!nat(t.dailyXp))return false;
    let paid=0,feeds=0,collections=0;
    for(const id of Object.keys(t.herd)){
        const i=LIVESTOCK.findIndex(d=>d.id===id),p=penOf(f,i),pair=t.herd[id];
        if(i<0||!p.owned||!pair||Object.keys(pair).length!==actions.length)return false;
        for(const action of actions){
            const c=pair[action];
            if(!c||!nat(c.count)||!nat(c.paid)||c.paid>0&&threshold(c.paid-1)>c.count)return false;
            paid+=c.paid;
        }
        const delta=pair.feedAnimal.count-pair.collectAnimal.count;
        // A pre-migration animal may have a pending product with no recorded feeding.
        if(delta!==Number(!!p.readyAt)&&delta!==Number(!!p.readyAt)-1)return false;
        feeds+=pair.feedAnimal.count;collections+=pair.collectAnimal.count;
    }
    return collections<=(f.ranch?.collected??0)&&feeds+collections<=(f.ranch?.revision??0)&&
        t.dailyXp<=(feeds+collections)*reward.dailyXP&&t.bonusXp===paid*reward.growthXP+t.dailyXp;
}
export function validTasks(f:Farm):boolean{
    const t=f.tasks;
    if(t===undefined)return true;
    if(!t||t.version!==1&&t.version!==2||!nat(t.id)||t.id<1||!nat(t.id+1)||
        !nat(t.count)||!nat(t.day)||t.day>(f.yard?.day??-1)||!nat(t.gems))return false;
    const tour=t.version===2&&t.tour!==undefined?t.tour:originalTour(t.id);
    if(!tour||!nat(tour.start)||tour.start%2!==1||!nat(tour.round)||!nat(tour.past)||
        !Array.isArray(tour.route)||new Set(tour.route).size!==tour.route.length||
        !ORIGINAL_CROPS.every((id,i)=>tour.route[i]===id)||
        !tour.route.every(id=>CROPS.some(c=>c.id===id))||tour.start>t.id||t.id>=tour.start+2*tour.route.length||
        tour.start<1+2*tour.round*ORIGINAL_CROPS.length||tour.start>1+2*tour.round*CROPS.length||
        tour.past<(tour.start-1)/2*rule.first||tour.past>(tour.start-1)/2*rule.limit)return false;
    const task=growthTask(t),gathered=t.gathered===undefined?0:t.gathered;
    const past=tour.past+Math.floor((t.id-tour.start)/2)*task.goal;
    if(!nat(gathered)||gathered>(task.kind==='plant'?t.count:0)||
        task.level>f.level&&(t.version===1||task.kind!=='plant'||t.count!==0||task.level>f.level+1)||t.count>task.goal||
        f.picked<past+(task.kind==='harvest'?t.count:gathered))return false;
    let earned=0;
    if(t.version===1){
        if(!nat(t.done)||!(t.done&1)||t.done>7||!nat(t.claimed)||t.claimed>7||
            (t.claimed&t.done)!==t.claimed||((t.done&2)&&!f.picked))return false;
        DAILY_GEMS.forEach((g,i)=>{if(t.claimed&(1<<i))earned+=g;});
    }else{
        if(typeof t.open!=='boolean'||t.open!==(achieved(t)||!!f.ranch?.pens.some(p=>p.owned))||
            !nat(t.seed)||t.seed>0xffffffff||!Array.isArray(t.recent)||t.recent.length>4||
            !t.recent.every(row=>Array.isArray(row)&&row.length===DAILY_GEMS.length&&row.every(k=>typeof k==='string'&&k.length<128))||
            !Array.isArray(t.daily)||t.daily.length!==DAILY_GEMS.length||!validCounters(f,t))return false;
        const seen=new Set<string>();let xp=0;
        for(const [i,d] of t.daily.entries()){
            if(!validPick(d)||dailyKey(d)!==d.key||d.gems!==DAILY_GEMS[i]||d.xp!==(d.animal>=0?reward.dailyXP:0)||
                !nat(d.count)||d.count>d.goal||typeof d.claimed!=='boolean'||d.claimed&&d.count<d.goal||
                d.kind==='login'&&(i!==0||d.count!==1)||d.kind==='harvest'&&d.count>f.picked||
                d.animal>=0&&(!penOf(f,d.animal).owned||d.count>(t.herd[LIVESTOCK[d.animal].id]?.[d.kind as HerdAction].count??0)))return false;
            const key=d.animal>=0?'pen:'+d.animal:d.kind;
            if(seen.has(key))return false;
            seen.add(key);
            if(d.claimed){earned+=d.gems;xp+=d.xp;}
        }
        if(t.dailyXp<xp||t.dailyXp>xp+t.day*2*reward.dailyXP)return false;
    }
    return t.gems<=DAILY_GEMS.reduce<number>((n,v)=>n+v,0)*t.day+earned;
}
