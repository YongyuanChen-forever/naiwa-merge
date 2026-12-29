import type {Farm} from './FarmCore';
import {CROPS,LIVESTOCK} from './FarmCatalog';
import {cropOpen,dayOf,penOf,ranchOpen,spareFeed} from './FarmSupply';

// These wire names are permanent. Eligible animals and crops are read from the
// catalog on a new day, never used to reorder yesterday's saved slots.
const DAILY_POOL={
    plant:        {weight:6,max:3},
    harvest:      {weight:6,max:3},
    water:        {weight:5,max:2},
    care:         {weight:5,max:1},
    login:        {weight:3,max:1},
    viewStorage:  {weight:1,max:1},
    viewField:    {weight:1,max:1},
    feedAnimal:   {weight:3,max:1},
    collectAnimal:{weight:4,max:1},
} as const;
export interface DailyPick {
    kind:keyof typeof DAILY_POOL;
    crop:number;animal:number;goal:number;
}
export function dailyKey(t:DailyPick):string{
    return t.kind+(t.animal>=0?':'+LIVESTOCK[t.animal].id:t.crop>=0?':'+CROPS[t.crop].id:'');
}
// Validate the shape, not today's eligibility. The seed or feed may already
// have been consumed, and the animal may have gone back to sleep.
export function validPick(d:DailyPick):boolean{
    if(!d||typeof d.kind!=='string'||!Object.prototype.hasOwnProperty.call(DAILY_POOL,d.kind)||
        !Number.isInteger(d.goal)||d.goal<1||d.goal>DAILY_POOL[d.kind].max||
        !Number.isInteger(d.crop)||!Number.isInteger(d.animal))return false;
    if(d.kind==='feedAnimal'||d.kind==='collectAnimal')
        return d.crop===-1&&d.animal>=0&&!!LIVESTOCK[d.animal];
    return d.animal===-1&&(d.crop===-1||d.kind==='harvest'&&d.crop>=0&&!!CROPS[d.crop]);
}

const DAY=86400000,ZONE=28800000,LAST_MINUTE=60000,TAP_MARGIN=15000;
const DOUBLE_HERD_CHANCE=0.18;
function lottery(seed:number,day:number){
    // Mix even sequential saves and dates. The draw does not use Math.random
    // or sample again while laying out frames, navigating or confirming a trade.
    let state=(seed^Math.imul(day+1,0x9e3779b1))>>>0;
    return ()=>{
        state=(state+0x6d2b79f5)>>>0;
        let n=Math.imul(state^(state>>>15),state|1);
        n^=n+Math.imul(n^(n>>>7),n|61);
        return ((n^(n>>>14))>>>0)/4294967296;
    };
}
interface Option {
    task:DailyPick;weight:number;yesterday:boolean;
    // -1 means the requested product already exists or is in production.
    feed:number;
}
const preview=(kind:DailyPick['kind']):DailyPick=>({kind,crop:-1,animal:-1,goal:1});
const view=(t:DailyPick)=>t.kind==='viewField'||t.kind==='viewStorage';
const field=(t:DailyPick)=>t.animal<0&&t.kind!=='login'&&!view(t);

export function drawDaily(f:Farm,now:number,seed:number,recent:string[][]):DailyPick[]{
    const day=dayOf(now),midnight=(day+1)*DAY-ZONE;
    if(midnight-now<=LAST_MINUTE)return [preview('login'),preview('viewField'),preview('viewStorage')];
    const random=lottery(seed,day),options:Option[]=[],until=midnight-TAP_MARGIN;
    const add=(kind:DailyPick['kind'],cap=1,crop=-1,animal=-1,feed=-1,scale=1)=>{
        if(cap<=0)return;
        const spec=DAILY_POOL[kind],goal=1+Math.floor(random()*Math.min(cap,spec.max));
        const task={kind,crop,animal,goal},key=dailyKey(task);
        const age=recent.findIndex(keys=>keys.includes(key));
        options.push({task,weight:spec.weight*scale*(age<0?1:[.35,.6,.8][age]??1),yesterday:age===0,feed});
    };

    // One planting can also be watered and harvested. Never count a purchased
    // seed, rented bed, shortened growth timer or another player's garden.
    let empty=0,dry=0,trouble=0,seeds=0,fast=0,ripe=0;
    const byCrop=CROPS.map(()=>0);
    for(const p of f.plots){
        if(!p){empty++;continue;}
        if(p.end<=until){byCrop[p.crop]++;ripe++;}
        if(p.end>now+TAP_MARGIN){
            if(!p.wet)dry++;
            // A player may tap water before tending the same crop. Do not
            // offer care if that first tap would immediately ripen it.
            if(p.trouble&&(p.wet||p.end>now+TAP_MARGIN+CROPS[p.crop].time*150))trouble++;
        }
    }
    for(const [i,c] of CROPS.entries()){
        if(!cropOpen(f,i))continue;
        const bags=f.seeds[i]??0;
        seeds+=bags;
        if(now+c.time*1000<=until)fast+=bags;
    }
    const sow=Math.min(empty+ripe,seeds);
    add('plant',sow);
    add('water',dry+sow);
    add('care',trouble);
    add('harvest',ripe+Math.min(empty,fast));
    // Split the species-specific weight across the available varieties so
    // adding more crops does not crowd out watering and care.
    const kinds=byCrop.filter(n=>n>0).length;
    byCrop.forEach((qty,i)=>{if(qty>0)add('harvest',qty,i,-1,-1,1/kinds);});
    add('login');

    const countBefore=options.length,spare=new Map<number,number>();
    // Draw only against available crops. A shared or future grass portion is never guaranteed.
    if(ranchOpen(f)&&now>=Math.max(f.ranch?.at??0,f.houses.at)){
        for(const [i,a] of LIVESTOCK.entries()){
            const pen=penOf(f,i);
            if(!pen.owned||pen.readyAt>until)continue;
            const available=spareFeed(f,i,now);
            spare.set(a.feed,available);
            // An occupied pen must first be collectible today. Collecting that
            // item does not require another unit of feed.
            if(available>0)add('feedAnimal',1,-1,i,a.feed);
            if(pen.readyAt)add('collectAnimal',1,-1,i);
            else if(available>0&&now+a.time*1000<=until)add('collectAnimal',1,-1,i,a.feed);
        }
    }
    const animals=options.length>countBefore;
    const want=animals?(random()<DOUBLE_HERD_CHANCE?2:1):0;
    const fieldKinds=new Set(options.filter(o=>field(o.task)).map(o=>o.task.kind));
    if(fieldKinds.size+1<(animals?2:3)){
        add('viewField');add('viewStorage');
    }

    // Draw an unordered triple without replacement. Sampling whole feasible
    // groups avoids greedy dead ends, e.g. two future species share one feed.
    // Keep only one weighted reservoir, even when the catalog grows.
    let best=Infinity,total=0,chosen:DailyPick[]=[];
    const conflicts=(a:Option,b:Option)=>{
        if(a.task.animal<0)return a.task.kind===b.task.kind;
        if(a.task.animal===b.task.animal)return true;
        return a.feed>=0&&a.feed===b.feed&&(spare.get(a.feed)??0)<2;
    };
    for(let i=0;i<options.length-2;i++)for(let j=i+1;j<options.length-1;j++){
        const a=options[i],b=options[j];
        if(conflicts(a,b))continue;
        for(let k=j+1;k<options.length;k++){
            const c=options[k];
            if(conflicts(a,c)||conflicts(b,c))continue;
            const x=a.task,y=b.task,z=c.task;
            const n=Number(x.animal>=0)+Number(y.animal>=0)+Number(z.animal>=0);
            if(animals&&!n||n>2)continue;
            if(fieldKinds.size?!(field(x)||field(y)||field(z)):
                x.kind!=='viewField'&&y.kind!=='viewField'&&z.kind!=='viewField')continue;
            const repeat=a.yesterday&&b.yesterday&&c.yesterday;
            const rank=Number(repeat)*10+Math.abs(n-want)*3+Number(view(x))+Number(view(y))+Number(view(z));
            if(rank>best)continue;
            if(rank<best){best=rank;total=0;}
            const w=a.weight*b.weight*c.weight;
            total+=w;
            if(random()*total<w)chosen=[x,y,z];
        }
    }
    // Shuffle just the selected goals. Visiting, when drawn, always pays 1.
    for(let i=chosen.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [chosen[i],chosen[j]]=[chosen[j],chosen[i]];
    }
    const visit=chosen.findIndex(t=>t.kind==='login');
    if(visit>0)[chosen[0],chosen[visit]]=[chosen[visit],chosen[0]];
    return chosen;
}
