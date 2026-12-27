// Read-only supply, meal and reservation queries. No mutation or imports from task execution.
import type {Farm,Meal,Pen,PicnicTask,Ticket} from './FarmCore';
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
export function order(f:Farm):Ticket{
    return f.ticket?.id===f.orders?f.ticket:issue(f.orders,f.level);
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
export function dailyMenu(f:Farm,now:number){
    const day=dayOf(now),y=f.yard,blocked=day<Math.max(y?.day??-1,f.day);
    const current=y&&y.day===day?y:null;
    const sources=current&&current.pick>=0?current.sources:mealSources(f);
    return {day,choices:choices(day,current?.rank||Math.min(5,f.level),sources),
        pick:current?.pick??-1,done:current?.done??false,blocked};
}
export function reservedMeal(f:Farm,now?:number){
    const y=f.yard;
    // Time rollback cannot let an extra-sale silently consume the later day's reservation.
    if(y&&y.pick>=0&&!y.done&&(now===undefined||dayOf(now)<=y.day))
        return choices(y.day,y.rank,y.sources)[y.pick];
}
export function reservedStock(f:Farm,now?:number){
    const keep=CROPS.map(()=>0),o=order(f);
    keep[o.i]=o.qty;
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
