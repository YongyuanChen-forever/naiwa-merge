// Read-only supply, meal and reservation queries. No mutation or imports from task execution.
import type {Farm,Meal,Pen,PicnicTask,Ticket,Offer} from './FarmCore';
import {CROPS,LIVESTOCK,ORIGINAL_CROPS,GROWTH_RULES as rule} from './FarmCatalog';
const DISHES=['萝卜脆片','番茄小串','玉米烙','草莓冷杯','南瓜浓汤','西瓜冰沙'];
const SPECIALS=[
    {id:6,name:'番茄炒蛋',crop:1,products:[0],xp:12},
    {id:7,name:'玉米牛奶羹',crop:2,products:[1],xp:14},
    {id:8,name:'奶香蒸蛋',crop:null,products:[0,1],xp:16},
];
export const PICNIC:readonly PicnicTask[]=[
    {needs:[{i:0,qty:3}],price:17,xp:6},
    {needs:[{i:1,qty:4}],price:37,xp:6},
    {needs:[{i:0,qty:3},{i:2,qty:3}],price:59,xp:12},
];
export const dayOf=(ms:number)=>Math.floor((ms+28800000)/86400000);
export function issue(id:number,level:number):Ticket{
    // Existing orders and their quotes use the original rotation until a new ticket schema is released.
    const eligible=CROPS.slice(0,ORIGINAL_CROPS.length).filter(c=>c.level<=level);
    const i=eligible[id%eligible.length].slot,qty=3+id%3;
    return {id,i,qty,price:qty*CROPS[i].sell*2+5};
}
// The stored ticket always retains the original request. Read the selected line
// separately so that a preview, level-up or restart cannot reissue either price.
export function order(f:Farm):Ticket{
    const t=f.ticket?.id===f.orders?f.ticket:issue(f.orders,f.level);
    if(t.route!=='guest'||!t.guest)return t;
    const {kind,item,i,qty,price}=t.guest;
    return {...t,kind,item,i,qty,price};
}
const harvests=['wheat','potato','sunflower','grape','pineapple','hami-melon'];
const fibres=['wool','rabbit-fiber','alpaca-fiber'];
export const guestPrice=(value:number)=>value+Math.min(18,Math.ceil(value/4)+4);
function offer(item:string):Offer|undefined{
    const crop=harvests.includes(item);
    const c=crop?CROPS.find(c=>c.id===item):fibres.includes(item)?LIVESTOCK.find(a=>a.productId===item):undefined;
    if(c)return {kind:crop?'crop':'product',item,i:c.slot,qty:1,price:guestPrice(c.sell)};
}
// A freshly issued ticket may skip a promised ration. Pin the skipped
// stable IDs so verification never depends on tomorrow's daily draw.
function nextBase(id:number,level:number,avoid:string[]){
    const base=issue(id,level);
    const eligible=ORIGINAL_CROPS.filter((_,i)=>CROPS[i].level<=level);
    for(let hop=0;hop<eligible.length;hop++){
        const i=(base.i+hop)%eligible.length;
        if(!avoid.includes(CROPS[i].id))return {...base,i,price:base.qty*CROPS[i].sell*2+5};
    }
    return base;
}
export function validTicket(f:Farm,o:Ticket){
    if(o.version===undefined){
        if([o.kind,o.item,o.guest,o.level,o.route,o.avoid].some(v=>v!==undefined))return false;
        // A legacy ticket may have been issued before a level-up.
        return CROPS.some(c=>{
            const t=issue(o.id,c.level);
            return c.level<=f.level&&o.i===t.i&&o.qty===t.qty&&o.price===t.price;
        });
    }
    const level=o.level??0;
    if(o.version!==2||o.kind!=='crop'||o.id<2||!Number.isSafeInteger(level)||level<1||level>f.level)return false;
    if(o.avoid!==undefined&&(!Array.isArray(o.avoid)||!o.avoid.length||new Set(o.avoid).size!==o.avoid.length||
        o.avoid.some(k=>!LIVESTOCK.some(a=>a.feedId===k&&a.level<=level&&penOf(f,a.slot).owned))))return false;
    const t=nextBase(o.id,level,o.avoid??[]);
    if(o.i!==t.i||o.qty!==t.qty||o.price!==t.price||o.item!==CROPS[t.i].id)return false;
    const g=o.guest;
    if(g===undefined)return o.route==='base';
    if(!g||o.id%3!==2||!['base','guest','returned'].includes(o.route!))return false;
    const check=offer(g.item);
    return !!check&&g.i===check.i&&g.qty===check.qty&&g.price===check.price&&g.kind===check.kind&&
        (g.kind==='crop'?CROPS[g.i].level<=level:penOf(f,g.i).owned);
}
// A daily feed and collect for the same hungry animal only need one ration.
export function feedBudget(f:Farm,i:number,now:number){
    const t=f.tasks;
    if(t?.version!==2||t.day!==dayOf(now))return 0;
    const animals=new Set<number>();
    for(const d of t.daily){
        if(d.claimed||d.count>=d.goal||LIVESTOCK[d.animal]?.feed!==i)continue;
        if(d.kind==='feedAnimal'||d.kind==='collectAnimal'&&!penOf(f,d.animal).readyAt)animals.add(d.animal);
    }
    return animals.size;
}
export function guestNeed(f:Farm,g:Offer,now:number){
    return g.kind==='product'?g.qty:reservedStock(f,now)[g.i]+feedBudget(f,g.i,now)+g.qty;
}
export function canSwitch(f:Farm,now:number){
    const o=f.ticket,g=o?.guest;
    if(!g||o?.route!=='base'||dayOf(now)<Math.max(f.day,f.yard?.day??-1,f.tasks?.day??-1))return false;
    return (g.kind==='product'?penOf(f,g.i).stock:f.stock[g.i])>=guestNeed(f,g,now);
}
export function newTicket(f:Farm,now:number):Ticket{
    if(f.orders<2)return issue(f.orders,f.level);
    const avoid=ORIGINAL_CROPS.filter((_,i)=>feedBudget(f,i,now)>0);
    const t=nextBase(f.orders,f.level,avoid);
    const result:Ticket={...t,version:2,kind:'crop',item:CROPS[t.i].id,level:f.level,route:'base'};
    if(avoid.length&&t.i!==issue(t.id,f.level).i)result.avoid=avoid;
    if(t.id%3===2){
        // Do not count the previous ticket, which has just been settled.
        const next={...f,ticket:result};
        const candidates=[...harvests,...fibres].map(offer).filter((g):g is Offer=>!!g&&
            (g.kind==='crop'?cropOpen(f,g.i):penOf(f,g.i).owned)&&canSwitch({...next,ticket:{...result,guest:g}},now));
        if(candidates.length)result.guest=candidates[Math.floor(t.id/3)%candidates.length];
    }
    return result;
}
export function sharedPicnic(f:Farm){
    const stage=f.picnic??0;
    return stage<2&&stage===f.orders;
}
function recipe(id:number,prep:boolean):Meal{
    const needs=[{i:id,qty:3}];
    if(prep)needs.push({i:id===0||id===2||id===5?1:0,qty:2});
    const value=needs.reduce((n,c)=>n+c.qty*CROPS[c.i].sell,0);
    return {name:DISHES[id],id,needs,price:value*2+(prep?16:10),xp:prep?12+2*id:7};
}
export function mealSources(f:Farm){
    return Number(penOf(f,0).owned)+2*Number(penOf(f,1).owned);
}
function special(day:number,sources:number):Meal{
    // Two of every four days use both products. A single animal is enough for its own dish.
    const spec=SPECIALS[sources===3?[2,0,2,1][day%4]:sources-1];
    const needs=spec.crop===null?[]:[{i:spec.crop,qty:2}];
    const products=spec.products.map(i=>({i,qty:1}));
    const value=needs.reduce((n,c)=>n+c.qty*CROPS[c.i].sell,0)+
        products.reduce((n,p)=>n+p.qty*LIVESTOCK[p.i].sell,0);
    return {id:spec.id,name:spec.name,needs,products,price:value*2+16,xp:spec.xp};
}
function choices(day:number,rank:number,sources=0){
    const quick=day%2,prep=rank===1?1-quick:rank===2?2:3+day%(rank-2);
    const menu=[recipe(quick,false),recipe(prep,true)];
    if(sources)menu.push(special(day,sources));
    return menu;
}
// Stable wire IDs, distinct from art indices and the pre-119 two-bit menu.
const keys=['radish-crisps','tomato-skewers','corn-cakes','berry-cup','pumpkin-soup','melon-ice',
    'tomato-egg','corn-milk','custard','potato-duck','goat-porridge','grape-honey','melon-platter'];
const signatures=[
    {id:9,name:'土豆煎鸭蛋',crops:['potato'],product:'duck-egg',xp:14},
    {id:10,name:'麦香羊奶粥',crops:['wheat'],product:'goat-milk',xp:16},
    {id:11,name:'蜂蜜葡萄杯',crops:['grape'],product:'honey',xp:18},
    {id:12,name:'蜜瓜果盘',crops:['hami-melon','pineapple'],product:'',xp:20},
];
export function signatureDish(id:number):Meal{
    const spec=signatures.find(d=>d.id===id)!;
    const needs=spec.crops.map(k=>({i:CROPS.findIndex(c=>c.id===k),qty:1}));
    const products=spec.product?[{i:LIVESTOCK.findIndex(a=>a.productId===spec.product),qty:1}]:[];
    const value=needs.reduce((v,c)=>v+CROPS[c.i].sell,0)+products.reduce((v,p)=>v+LIVESTOCK[p.i].sell,0);
    return {name:spec.name,id,recipeId:keys[id],needs,...(products.length?{products}:{}),
        price:value+Math.ceil(value/2)+12,xp:spec.xp};
}
type Yard=NonNullable<Farm['yard']>;
export function lockMenu(y:Yard,menu:Meal[],pick:number){
    y.version=2;y.recipeId=keys[menu[pick].id];
    if(menu[2])y.specialId=keys[menu[2].id];
}
function locked(y:Yard){
    const list=choices(y.day,y.rank,y.sources);
    if(y.version===2&&y.specialId){
        const id=keys.indexOf(y.specialId);
        if(id>=9)list[2]=signatureDish(id);
    }
    return list;
}
export function validMenu(f:Farm,y:Yard){
    if(y.version===undefined)return y.recipeId===undefined&&y.specialId===undefined&&y.pick<=(y.sources?2:1);
    if(y.version!==2||y.pick<0||y.pick>2||y.specialId!==undefined&&keys.indexOf(y.specialId)<6)return false;
    if(y.sources&&y.specialId!==keys[special(y.day,y.sources).id])return false;
    if(!y.sources&&y.specialId!==undefined&&keys.indexOf(y.specialId)<9)return false;
    const menu=locked(y),dish=menu[y.pick];
    return !!dish&&keys[dish.id]===y.recipeId&&menu.every(m=>m.needs.every(c=>cropOpen(f,c.i))&&
        (m.products??[]).every(p=>penOf(f,p.i).owned));
}
export function mealSafe(f:Farm,m:Meal,now:number){
    const keep=reservedStock(f,now);
    return m.needs.every(c=>{
        const feed=feedBudget(f,c.i,now);
        return !feed||f.stock[c.i]-keep[c.i]-c.qty>=feed;
    });
}
function recommend(f:Farm,now:number,rank:number){
    const day=dayOf(now),menu=choices(day,rank,mealSources(f)),classic=menu[2];
    // No accepted meal here. Only the warehouse and picnic can already be holding ingredients.
    const keep=reservedStock(f,now);
    const free=(i:number)=>(f.stock[i]??0)-keep[i]-feedBudget(f,i,now);
    const safe=(m:Meal)=>mealSafe(f,m,now);
    const ready=(m:Meal)=>m.needs.every(c=>free(c.i)>=c.qty)&&
        (m.products??[]).every(p=>penOf(f,p.i).stock>=p.qty);
    const cutoff=(day+1)*86400000-28800000-15000;
    // Count each usable bed only once. Do not promise a pair of fruit
    // when the second seed would take the balance below zero.
    const beds=f.plots.map(p=>p?Math.max(p.end,now):now).sort((a,b)=>a-b);
    const dishes:Meal[]=[];
    for(const d of signatures){
        if(d.crops.some(k=>!CROPS.some(c=>c.id===k&&cropOpen(f,c.slot)))||
            d.product&&!LIVESTOCK.some(p=>p.productId===d.product&&penOf(f,p.slot).owned))continue;
        const m=signatureDish(d.id);
        if(!safe(m))continue;
        const waiting=m.needs.filter(c=>free(c.i)<c.qty&&!f.plots.some(p=>p?.crop===c.i&&p.end<=cutoff));
        if(waiting.length===m.needs.length)continue;
        let cost=0;
        const canGrow=waiting.sort((a,b)=>CROPS[b.i].time-CROPS[a.i].time).every(({i},k)=>{
            if(!f.seeds[i])cost+=CROPS[i].cost;
            return cost<=f.coins&&beds[k]+CROPS[i].time*1000<=cutoff;
        });
        const canRaise=(m.products??[]).every(p=>{
            const pen=penOf(f,p.i),a=LIVESTOCK[p.i];
            return pen.stock>=p.qty||(pen.readyAt?pen.readyAt<=cutoff:
                (canGraze(f,p.i,now)||free(a.feed)>Number(m.needs.some(c=>c.i===a.feed)))&&now+a.time*1000<=cutoff);
        });
        if(canGrow&&canRaise)dishes.push(m);
    }
    if(classic&&!safe(classic))menu.pop();
    if(!dishes.length)return menu;
    const pool=dishes.filter(ready);
    if(classic&&safe(classic)&&ready(classic))pool.push(classic);
    if(!pool.length)pool.push(...dishes,...(menu[2]?[menu[2]]:[]));
    menu[2]=pool[day%pool.length];
    return menu;
}
export function dailyMenu(f:Farm,now:number){
    const day=dayOf(now),y=f.yard,blocked=day<Math.max(y?.day??-1,f.day,f.tasks?.day??-1);
    const current=y&&y.day===day?y:null;
    return {day,choices:current&&current.pick>=0?locked(current):recommend(f,now,Math.min(5,f.level)),
        pick:current?.pick??-1,done:current?.done??false,blocked};
}
export function reservedMeal(f:Farm,now?:number){
    const y=f.yard;
    if(y&&y.pick>=0&&!y.done&&(now===undefined||dayOf(now)<=y.day))return locked(y)[y.pick];
}
export function reservedStock(f:Farm,now?:number){
    const keep=CROPS.map(()=>0),o=order(f);
    if(o.kind!=='product')keep[o.i]=o.qty;
    const task=PICNIC[f.picnic??0];
    if(task&&!sharedPicnic(f))for(const {i,qty} of task.needs)keep[i]+=qty;
    for(const {i,qty} of reservedMeal(f,now)?.needs??[])keep[i]+=qty;
    return keep;
}
export function emptyPen():Pen{return {owned:false,readyAt:0,stock:0};}
export function penOf(f:Farm,i:number):Readonly<Pen>{
    return f.ranch?.pens?.[i]??emptyPen();
}
export function spareFeed(f:Farm,i:number,now:number){
    const crop=LIVESTOCK[i].feed;
    // Read-only previews can receive a six-slot snapshot before FarmBook pads it.
    return Math.max(0,(f.stock[crop]??0)-reservedStock(f,now)[crop]);
}
const gate=ORIGINAL_CROPS.findIndex(id=>id===rule.ranchGate);
const milestone=2*gate+(rule.ranchAction==='harvest'?2:1);
if(gate<0)throw Error('缺少首轮牧场目标');
export function achieved(t?:Farm['tasks']){
    return !!t&&(t.id>milestone||t.id===milestone&&t.count>=rule.first);
}
export function ranchOpen(f:Farm){
    return !!(f.tasks?.version===2&&f.tasks.open||achieved(f.tasks)||f.ranch?.pens.some(p=>p.owned));
}
export function cropOpen(f:Farm,i:number){return !!CROPS[i]&&f.level>=CROPS[i].level;}

// House requirements are independent of the legacy atlas zone, slot and shop order.
export type House='small'|'large';
export type Ration='crop'|'grass';
export interface Houses {
    version:1;small:number;large:number;revision:number;at:number;
    grass:number;nextAt:number;
}
export const residents:Record<string,[House,number]>={
    hen:['small',1],duck:['small',2],'angora-rabbit':['small',3],bee:['small',4],
    cow:['large',1],sheep:['large',2],goat:['large',3],alpaca:['large',4],
};
const prices={small:[0,40,100,180],large:[0,65,140,250]};
const capacity=[2,3,4,6];
export const GRASS_INTERVAL=7200000;
export const houseOf=(i:number)=>residents[LIVESTOCK[i].id][0];
export const barnStep=(i:number)=>residents[LIVESTOCK[i].id][1];
export const upgradeCost=(house:House,to:number)=>prices[house][to-1]??0;
export const grassCap=(tier:number)=>capacity[tier-1];
export function baseHouses():Houses{
    // The two starter portions are inaccessible until the strawberry milestone.
    return {version:1,small:1,large:1,revision:0,at:0,grass:2,nextAt:0};
}
export function grassState(f:Farm,now:number){
    const {large,grass,nextAt,at}=f.houses,cap=grassCap(large);
    if(!ranchOpen(f))return {count:0,cap,nextAt:0};
    const elapsed=Math.max(now,at,f.ranch?.at??0)-nextAt;
    const gained=nextAt&&elapsed>=0?1+Math.floor(elapsed/GRASS_INTERVAL):0;
    const count=Math.min(cap,grass+gained);
    // Extra hours at full capacity never carry over into the next cycle.
    return {count,cap,nextAt:count===cap?0:nextAt+gained*GRASS_INTERVAL};
}
export function canGraze(f:Farm,i:number,now:number){
    const p=penOf(f,i);
    return p.owned&&!p.readyAt&&houseOf(i)==='large'&&grassState(f,now).count>0;
}
