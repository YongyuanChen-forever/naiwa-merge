// Shared, server-clocked rules. Callers commit a snapshot only after the entire action succeeds.
export const INITIAL_FIELDS=6,MAX_FIELDS=25;
export const MAX_SEED_BUY=99,BAG_COST=1,DOG_COST=30,DOG_DURATION=3600000;
const LEVEL_BONUS=10;
export const CROPS=[
    {name:'萝卜',time:30,cost:3,sell:2,xp:4,level:1,color:'#FF813D'},
    {name:'番茄',time:90,cost:6,sell:4,xp:7,level:1,color:'#F75837'},
    {name:'玉米',time:300,cost:11,sell:7,xp:10,level:2,color:'#FFD250'},
    {name:'草莓',time:900,cost:19,sell:12,xp:16,level:3,color:'#EF4160'},
    {name:'南瓜',time:3600,cost:32,sell:20,xp:28,level:4,color:'#FA942A'},
    {name:'西瓜',time:14400,cost:48,sell:32,xp:48,level:5,color:'#86CB62'},
];
export const LIVESTOCK=[
    {name:'母鸡',product:'鸡蛋',level:1,herd:1,cost:18,feed:0,time:60,sell:7},
    {name:'奶牛',product:'牛奶',level:2,herd:1,cost:65,feed:2,time:180,sell:18},
    {name:'白鸭',product:'鸭蛋',level:2,herd:2,cost:95,feed:1,time:120,sell:12},
    {name:'绵羊',product:'羊毛',level:3,herd:3,cost:160,feed:3,time:300,sell:32},
] as const;
const STARTER_PENS=2;
interface Pen {owned:boolean;readyAt:number;stock:number}
interface Ranch {version:1|2;revision:number;at:number;pens:Pen[];collected?:number}
export interface Plant {
    crop:number; start:number; end:number; wet:boolean; fed:boolean; trouble:'weed'|'bug'|'';
    cared:boolean; taken:string[];
    visibleAt?:number; // Local neighbor's first ripe display for this planting.
}
export interface Ticket {id:number;i:number;qty:number;price:number}
export interface PicnicTask {needs:readonly {i:number;qty:number}[];price:number;xp:number}
export interface Meal extends PicnicTask {name:string;id:number;products?:readonly {i:number;qty:number}[]}
export interface FarmTask {
    id:number;kind:'plant'|'harvest'|'water'|'login';crop:number;count:number;goal:number;
    coins:number;xp:number;gems:number;claimed:boolean;level:number;
}
interface TaskProgress {
    version:1;id:number;count:number;gems:number;
    gathered?:number; // Matching harvests made before the planting reward was collected.
    day:number;done:number;claimed:number; // Daily bit positions are the stable IDs below.
}
interface Yard {
    day:number;pick:number;rank:number;done:boolean;
    sources?:number; // Egg/milk availability when the order was accepted. Older orders had two choices.
    made:number;owned:number[];styles:number[];
}
export const STYLE_COSTS:number[][]=[[0,28,56],[0,38,76],[0,48,96]];
const DECOR=['桌布','花架','路灯'];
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
export interface Farm {
    level:number; xp:number; coins:number; seeds:number[]; stock:number[]; plots:(Plant|null)[];
    dogUntil:number; bags:number; day:number; orders:number; log:string[]; picked:number; visits:number;
    ticket?:Ticket;picnic?:number; // Both absent on 1.1.4 and earlier farms.
    yard?:Yard; // Added on a successful write, never by reading an older save.
    ranch?:Ranch; // The first adoption creates the ranch in the same transaction as payment.
    tasks?:TaskProgress; // Older saves start with no credit from previous harvests or log text.
}
export interface Action {
    type:string;slot?:number;crop?:number;
    qty?:number;cost?:number; // Confirmed quantity and total price, never a unit-price override.
    forSow?:boolean; // Restock exactly the shortfall without sowing.
    quote?:string; // State when the player was shown the transaction.
}
export function makeFarm(now:number):Farm {
    return {level:1,xp:0,coins:40,seeds:[6,3,0,0,0,0],stock:CROPS.map(()=>0),plots:Array(INITIAL_FIELDS).fill(null),
        dogUntil:0,bags:2,day:-1,orders:0,log:[],picked:0,visits:0,ticket:issue(0,1),picnic:0};
}
export function cropAt(f:Farm,i:number,now:number,slot:number):Plant {
    return {crop:i,start:now,end:now+CROPS[i].time*1000,wet:false,fed:false,cared:false,taken:[],
        trouble:(slot+f.picked+i)%3===1?'bug':(slot+f.picked+i)%3===2?'weed':''};
}
export const dayOf=(ms:number)=>Math.floor((ms+28800000)/86400000);
export const nextXp=(level:number)=>level*18;
export function husbandry(f:Farm){
    // Costs 3, 5, 7, ... so level n starts at n² - 1 successful collections.
    const total=f.ranch?.collected??0,level=Math.floor(Math.sqrt(total+1));
    return {level,xp:total-(level*level-1),need:2*level+1};
}
export const areaLevel=(n:number)=>n-4;
export const areaCost=(n:number)=>(n-5)*55;
export const feedAdvance=(p:Plant,now:number)=>p.fed?0:Math.max(0,Math.min(p.end-now,CROPS[p.crop].time*500));
export const yieldOf=(p:Plant)=>4+Number(p.wet)+Number(p.cared)-Number(!!p.trouble)-p.taken.length;
const DAILY_TASKS=[
    {kind:'login',gems:1},{kind:'harvest',gems:2},{kind:'water',gems:2}
] as const;
// Finish a planting and a harvest for each crop. The first tour alone earns enough
// XP to unlock each next crop. Later tours keep distinct claim IDs and fit six beds.
function growthTask(id:number,count:number):FarmTask{
    const pair=Math.floor((id-1)/2),crop=pair%CROPS.length,harvest=id%2===0;
    const goal=Math.min(INITIAL_FIELDS,3+Math.floor(pair/CROPS.length));
    return {id,kind:harvest?'harvest':'plant',crop,count,goal,level:CROPS[crop].level,claimed:false,
        coins:goal*(4+crop*3+Number(harvest)),xp:6+2*crop+2*Number(harvest),gems:0};
}
export function validTasks(f:Farm):boolean{
    const t=f.tasks;
    if(t===undefined)return true;
    if(!t||t.version!==1||!Number.isSafeInteger(t.id)||t.id<1||!Number.isSafeInteger(t.id+1)||
        !Number.isInteger(t.count)||t.count<0||!Number.isInteger(t.day)||t.day<0||t.day>(f.yard?.day??-1)||
        !Number.isInteger(t.done)||t.done<1||t.done>7||!(t.done&1)||
        !Number.isInteger(t.claimed)||t.claimed<0||t.claimed>7||(t.claimed&t.done)!==t.claimed||
        !Number.isSafeInteger(t.gems)||t.gems<0)return false;
    const task=growthTask(t.id,t.count);
    const earned=DAILY_TASKS.reduce((n,d,i)=>n+((t.claimed&(1<<i))?d.gems:0),0);
    const gathered=t.gathered===undefined?0:t.gathered;
    if(!Number.isInteger(gathered)||gathered<0||gathered>(task.kind==='plant'?t.count:0))return false;
    const pairs=Math.floor((t.id-1)/2);
    const past=3*pairs+Math.max(0,pairs-6)+Math.max(0,pairs-12)+Math.max(0,pairs-18);
    return task.level<=f.level&&t.count<=task.goal&&t.gems<=5*t.day+earned&&
        (!(t.done&2)||f.picked>0)&&f.picked>=past+(task.kind==='harvest'?t.count:gathered);
}
export function diamonds(f:Farm):number{return f.tasks?.gems??0;}
function taskDate(f:Farm){return Math.max(f.day,f.yard?.day??-1,f.tasks?.day??-1);}
// Never issue a replacement task or lose a receipt on a read or a clock rollback.
function progressFor(f:Farm,day:number):TaskProgress{
    const t=f.tasks;
    if(t&&t.day===day)return t;
    return {version:1,id:t?.id??1,count:t?.count??0,gathered:t?.gathered??0,gems:diamonds(f),day,done:1,claimed:0};
}
export function farmTasks(f:Farm,now:number):{day:number;blocked:boolean;main:FarmTask|null;daily:FarmTask[]}{
    const day=dayOf(now),last=taskDate(f),blocked=!Number.isSafeInteger(now)||now<0||day<last;
    const t=progressFor(f,Math.max(day,last));
    const daily=DAILY_TASKS.map(({kind,gems},id)=>({id,kind,gems,level:1,crop:-1,
        count:Number(!!(t.done&(1<<id))),goal:1,coins:0,xp:0,claimed:!!(t.claimed&(1<<id))}));
    return {day,blocked,main:growthTask(t.id,t.count),daily};
}
function taskStep(f:Farm,kind:'plant'|'water'|'harvest',crop:number,now:number){
    const day=dayOf(now),last=taskDate(f),t=progressFor(f,Math.max(day,last));
    if(day>=last){
        if(kind==='harvest')t.done|=2;
        if(kind==='water')t.done|=4;
    }
    const task=growthTask(t.id,t.count);
    if(kind===task.kind&&crop===task.crop&&t.count<task.goal)t.count++;
    // Plant and harvest are one pair. A player may work the entire field
    // before opening the board. Preserve those real picks, never old stock.
    if(task.kind==='plant'&&kind==='harvest'&&crop===task.crop&&(t.gathered??0)<t.count)
        t.gathered=(t.gathered??0)+1;
    f.tasks=t;
}
function claimTask(f:Farm,a:Action,now:number){
    const list=farmTasks(f,now);
    requireRule(!list.blocked,'请校准设备日期');
    requireRule(a.crop===list.day,'日期已更新，请重新查看任务');
    const daily=a.type==='claimDaily',task=daily?list.daily.find(d=>d.id===a.slot):list.main;
    requireRule(task&&task.id===a.slot&&Object.keys(a).every(k=>k==='type'||k==='slot'||k==='crop'),'任务已更新，请重新查看');
    requireRule(!task.claimed,'这份奖励已领取');
    requireRule(task.count===task.goal&&f.level>=task.level,'任务尚未完成');
    const t=progressFor(f,list.day);
    if(daily){
        t.claimed|=1<<task.id;t.gems+=task.gems;f.tasks=t;
        return note(f,'每日任务，钻石 +'+task.gems);
    }
    const xp=f.xp+task.xp,need=nextXp(f.level),up=xp>=need;
    requireRule(Number.isSafeInteger(xp)&&f.xp<need&&Number.isSafeInteger(t.id+2),'成长记录异常');
    requireRule(Number.isSafeInteger(f.coins+task.coins+(up?LEVEL_BONUS:0)),'金币数量超出上限');
    requireRule(!up||Number.isSafeInteger(f.bags+1),'肥料数量超出上限');
    t.id++;t.count=t.gathered??0;t.gathered=0;
    f.tasks=t;f.coins+=task.coins;earn(f,task.xp);
    return note(f,'成长任务，金币 +'+task.coins+'，种植经验 +'+task.xp);
}
function issue(id:number,level:number):Ticket{
    const n=CROPS.filter(c=>c.level<=level).length,i=id%n,qty=3+id%3;
    return {id,i,qty,price:qty*CROPS[i].sell*2+5};
}
export function order(f:Farm):Ticket{
    return f.ticket?.id===f.orders?f.ticket:issue(f.orders,f.level);
}
export function validOrders(f:Farm):boolean{
    if(f.ticket===undefined&&f.picnic===undefined)return true;
    const o=f.ticket,stage=f.picnic;
    if(!o||o.id!==f.orders||stage===undefined||!Number.isInteger(stage)||stage<0||stage>PICNIC.length||
        f.orders<Math.min(2,stage))return false;
    // A ticket may have been issued before a level-up. Its price must still be authentic.
    return CROPS.some(c=>{
        if(c.level>f.level)return false;
        const t=issue(o.id,c.level);
        return o.i===t.i&&o.qty===t.qty&&o.price===t.price;
    });
}
export function sharedPicnic(f:Farm){
    const stage=f.picnic??0;
    return stage<2&&stage===f.orders;
}
export function decorOpen(f:Farm,slot:number){
    return Number.isInteger(slot)&&slot>=0&&slot<DECOR.length&&(f.picnic??0)+(f.yard?.made??0)>slot;
}
export function yardOf(f:Farm){
    const y=f.yard;
    return {made:y?.made??0,owned:DECOR.map((_,i)=>decorOpen(f,i)?(y?.owned[i]??0)|1:0),
        styles:y?y.styles.slice():[0,0,0]};
}
export function validYard(f:Farm){
    const y=f.yard;
    if(y===undefined)return true;
    if(!y||!Number.isInteger(y.day)||y.day<0||y.day>dayOf(Number.MAX_SAFE_INTEGER)||y.day<f.day||
        !Number.isInteger(y.made)||y.made<0||y.made>y.day+Number(y.done)||typeof y.done!=='boolean'||
        !Number.isInteger(y.pick)||y.pick< -1||y.pick>(y.sources?2:1)||!Number.isInteger(y.rank)||
        (y.pick<0?y.rank!==0||y.done:y.rank<1||y.rank>Math.min(5,f.level))||y.done&&y.made===0||
        (y.sources!==undefined&&(y.pick<0||!Number.isInteger(y.sources)||y.sources<1||y.sources>3||
            (y.sources&mealSources(f))!==y.sources||y.sources>=2&&y.rank<2))||
        !Array.isArray(y.owned)||!Array.isArray(y.styles)||y.owned.length!==3||y.styles.length!==3)return false;
    return DECOR.every((_,slot)=>{
        const bits=y.owned[slot],i=y.styles[slot];
        if(!Number.isInteger(bits)||bits<0||bits>7||!Number.isInteger(i)||i<0||i>2)return false;
        return decorOpen(f,slot)?!!(bits&1)&&!!(bits&(1<<i)):bits===0&&i===0;
    });
}
// Keep the most recent committed date even if the device clock rolls back.
// The caller owns the transaction; simply displaying a task never persists anything.
export function advanceYard(f:Farm,now:number){
    const day=Math.max(dayOf(now),f.day);
    if(!f.yard||day>f.yard.day)f.yard={...yardOf(f),day,pick:-1,rank:0,done:false};
    return f.yard;
}
function recipe(id:number,prep:boolean):Meal{
    const needs=[{i:id,qty:3}];
    if(prep)needs.push({i:id===0||id===2||id===5?1:0,qty:2});
    const value=needs.reduce((n,c)=>n+c.qty*CROPS[c.i].sell,0);
    return {name:DISHES[id],id,needs,price:value*2+(prep?16:10),xp:prep?12+2*id:7};
}
function mealSources(f:Farm){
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
function mealProducts(f:Farm,dish:Meal,now:number,serve:boolean){
    if(!dish.products)return;
    const r=f.ranch;
    requireRule(r&&validRanch(f),'牧场存档异常');
    requireRule(now>=r.at,'请校准设备时间');
    requireRule(Number.isSafeInteger(r.revision+1),'牧场记录已满');
    if(serve){
        for(const p of dish.products)requireRule(r.pens[p.i].stock>=p.qty,'牧场的'+LIVESTOCK[p.i].product+'还不够');
        for(const p of dish.products)r.pens[p.i].stock-=p.qty;
    }
    // Both reserving and consuming a product invalidate earlier quotes and prevent clock rollback.
    r.revision++;r.at=now;
}
function mealAction(f:Farm,a:Action,now:number){
    const menu=dailyMenu(f,now);
    requireRule(!menu.blocked,'请校准设备日期再接单');
    requireRule(menu.day===a.slot,'日期已更新，请查看今日订单');
    requireRule(!menu.done,'今日订单已完成');
    const pick=menu.choices.findIndex(c=>c.id===a.crop);
    requireRule(pick>=0,'请重新查看今日菜品');
    const dish=menu.choices[pick];
    if(a.type==='takeMeal'){
        requireRule(menu.pick<0,'今天已经接过单了');
        mealProducts(f,dish,now,false);
        const y=advanceYard(f,now);y.rank=Math.min(5,f.level);y.pick=pick;
        if(menu.choices.length>2)y.sources=mealSources(f);
        return note(f,'今日接单 · '+dish.name);
    }
    requireRule(menu.pick===pick,'请先接下这份订单');
    for(const c of dish.needs)requireRule(f.stock[c.i]>=c.qty,'仓库里的'+CROPS[c.i].name+'还不够');
    const bonus=f.xp+dish.xp>=nextXp(f.level)?LEVEL_BONUS:0;
    requireRule(Number.isSafeInteger(f.coins+dish.price+bonus),'金币数量超出上限');
    mealProducts(f,dish,now,true);
    for(const c of dish.needs)f.stock[c.i]-=c.qty;
    const y=advanceYard(f,now);
    y.done=true;y.made++;f.coins+=dish.price;earn(f,dish.xp);
    return note(f,'完成'+dish.name+'，金币 +'+dish.price);
}
function styleAction(f:Farm,slot:number,i:number,buy:boolean,now:number){
    requireRule(decorOpen(f,slot),'先做菜解锁这处装饰');
    requireRule(Number.isInteger(i)&&i>=0&&i<3,'请选择装饰款式');
    const state=yardOf(f),owned=!!(state.owned[slot]&(1<<i)),cost=STYLE_COSTS[slot][i];
    if(buy){
        requireRule(!owned,'已拥有这款装饰');
        requireRule(f.coins>=cost,'金币不足，去交单或出售收成');
    }else{
        requireRule(owned,'还未拥有这款装饰');
        requireRule(state.styles[slot]!==i,'已在使用这款装饰');
    }
    const y=advanceYard(f,now);
    if(buy){f.coins-=cost;y.owned[slot]|=1<<i;}
    y.styles[slot]=i;
    return note(f,'换上新'+DECOR[slot]+(buy?'，金币 -'+cost:''));
}
function reservedMeal(f:Farm,now?:number){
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
// All explicit deliveries have equal priority. If the same crop is
// promised twice, let the player choose which order gets it first.
export function deliveryImpact(f:Farm,kind:string,now:number){
    const meal=reservedMeal(f,now),picnic=PICNIC[f.picnic??0],ticket=order(f);
    const shared=sharedPicnic(f);
    const tasks=[
        {name:shared?'野餐单':'仓库订单',needs:[ticket],selected:kind==='order'||shared&&kind==='picnic'},
        {name:'野餐单',needs:shared?[]:picnic?.needs??[],selected:kind==='picnic'&&!shared},
        {name:meal?.name??'今日餐单',needs:meal?.needs??[],selected:kind==='serveMeal'}
    ];
    const task=tasks.find(t=>t.selected);
    if(!task||task.needs.some(n=>f.stock[n.i]<n.qty))return null;
    const keep=reservedStock(f,now);
    const lacking=task.needs.filter(n=>keep[n.i]>f.stock[n.i]);
    if(!lacking.length)return null;
    const names=tasks.filter(t=>!t.selected&&t.needs.some(n=>lacking.some(l=>l.i===n.i))).map(t=>t.name);
    const deficits=lacking.map(n=>({i:n.i,qty:keep[n.i]-f.stock[n.i]}));
    return {name:task.name,names,deficits};
}
export function reservedProduct(f:Farm,i:number,now:number){
    return reservedMeal(f,now)?.products?.find(p=>p.i===i)?.qty??0;
}
export function sellableProduct(f:Farm,i:number,now:number){
    return Math.max(0,penOf(f,i).stock-reservedProduct(f,i,now));
}
export function extraValue(f:Farm,now?:number){
    const keep=reservedStock(f,now);
    return f.stock.reduce((sum,n,i)=>sum+Math.max(0,n-keep[i])*CROPS[i].sell,0);
}
function emptyPen():Pen{return {owned:false,readyAt:0,stock:0};}
export function penOf(f:Farm,i:number):Readonly<Pen>{
    return f.ranch?.pens?.[i]??emptyPen();
}
export function validRanch(f:Farm){
    const r=f.ranch;
    if(r===undefined)return true;
    if(!r||r.version!==1&&r.version!==2||!Number.isSafeInteger(r.revision)||r.revision<1||
        !Number.isSafeInteger(r.at)||r.at<0||!Array.isArray(r.pens)||
        r.pens.length!==(r.version===1?STARTER_PENS:LIVESTOCK.length)||
        r.collected!==undefined&&(!Number.isSafeInteger(r.collected)||r.collected<0))return false;
    let minActions=0,stock=0,starter=false,expanded=false;
    const herd=husbandry(f).level;
    for(const [i,p] of r.pens.entries()){
        const spec=LIVESTOCK[i];
        if(!p||typeof p.owned!=='boolean'||!Number.isSafeInteger(p.stock)||p.stock<0||
            !Number.isSafeInteger(p.readyAt)||p.readyAt<0)return false;
        if(!p.owned){
            if(p.stock||p.readyAt)return false;
            continue;
        }
        const duration=spec.time*1000;
        if(f.level<spec.level||herd<spec.herd||p.readyAt>0&&(p.readyAt<duration||p.readyAt-duration>r.at))return false;
        if(i<STARTER_PENS)starter=true;else expanded=true;
        stock+=p.stock;
        minActions+=1+Number(p.readyAt!==0);
    }
    // Pre-1.1.14 stock may exceed the recorded collections. Never infer XP from stock or sales.
    return starter&&expanded===(r.version===2)&&minActions+2*Math.max(stock,r.collected??0)<=r.revision;
}
export function spareFeed(f:Farm,i:number,now:number){
    const crop=LIVESTOCK[i].feed;
    return Math.max(0,f.stock[crop]-reservedStock(f,now)[crop]);
}
// The sequence prevents an old tap from matching a later cycle with identical balances.
export function ranchQuote(f:Farm,i:number,now:number){
    const p=penOf(f,i);
    return JSON.stringify([i,f.ranch?.revision??0,p.owned,p.readyAt,p.stock,reservedProduct(f,i,now),
        f.coins,f.level,f.ranch?.collected??0,saleQuote(f,now)]);
}
function ranchAction(f:Farm,a:Action,i:number,now:number){
    const spec=LIVESTOCK[i];
    requireRule(Number.isInteger(i)&&spec,'请选择牧场动物');
    requireRule(validRanch(f),'牧场存档异常');
    requireRule(now>=(f.ranch?.at??0)&&dayOf(now)>=Math.max(f.day,f.yard?.day??-1),'请校准设备时间');
    requireRule(a.quote===ranchQuote(f,i,now),'牧场或库存已更新，请重新确认');
    requireRule(f.level>=spec.level,'种植 '+spec.level+' 级解锁');
    requireRule(husbandry(f).level>=spec.herd,'畜牧 '+spec.herd+' 级解锁');
    const r:Ranch=f.ranch??{version:1,revision:0,at:now,pens:Array.from({length:STARTER_PENS},emptyPen)};
    requireRule(Number.isSafeInteger(r.revision+1),'牧场记录已满');
    const p=r.pens[i];
    let msg:string;
    if(a.type==='adopt'){
        requireRule(!p?.owned,'已有'+spec.name);
        requireRule(a.cost===spec.cost&&(a.qty===undefined||a.qty===1),'价格已更新，请重新确认');
        requireRule(f.coins>=spec.cost,'金币不足，去仓库出售收成');
        if(r.version===1&&i>=STARTER_PENS){
            r.version=2;
            while(r.pens.length<LIVESTOCK.length)r.pens.push(emptyPen());
        }
        f.coins-=spec.cost;r.pens[i].owned=true;
        msg=spec.name+'到家了，金币 -'+spec.cost;
    }else{
        requireRule(p?.owned,'先去商店购买'+spec.name);
        if(a.type==='feedAnimal'){
            requireRule(!p.readyAt,p.readyAt<=now?'请先收取'+spec.product:spec.name+'已经吃饱了');
            requireRule(a.qty===1,'每次投喂 1 份');
            requireRule(spareFeed(f,i,now)>0,'没有多余的'+CROPS[spec.feed].name);
            const readyAt=now+spec.time*1000;
            requireRule(Number.isSafeInteger(readyAt),'请校准设备时间');
            f.stock[spec.feed]--;p.readyAt=readyAt;
            msg='喂了'+spec.name+'，'+CROPS[spec.feed].name+' -1';
        }else if(a.type==='collectAnimal'){
            requireRule(p.readyAt>0&&now>=p.readyAt,'还没有可收取的'+spec.product);
            // A single feeding produces exactly one item, however long the player was away.
            p.readyAt=0;p.stock++;r.collected=(r.collected??0)+1;
            msg=spec.product+' +1';
        }else{
            const qty=sellableProduct(f,i,now),amount=qty*spec.sell;
            requireRule(qty>0&&a.qty===qty&&a.cost===amount,'库存或价格已更新，请重新确认');
            requireRule(Number.isSafeInteger(f.coins+amount),'金币数量超出上限');
            msg='售出'+spec.product+' ×'+qty+'，金币 +'+amount;
            p.stock-=qty;f.coins+=amount;
        }
    }
    r.revision++;r.at=now;f.ranch=r;
    return note(f,msg);
}
// Equal totals can hide a different order, reservation or item mix.
export function saleQuote(f:Farm,now:number):string{
    const o=order(f),y=f.yard;
    return JSON.stringify([dayOf(now),o.id,o.i,o.qty,o.price,f.picnic??0,y?.day,y?.pick,y?.rank,y?.done,
        f.stock,reservedStock(f,now),CROPS.map(c=>c.sell)]);
}
function sell(f:Farm,a:Action,now:number){
    const single=a.type==='sell'||a.type==='sellExtra'&&a.crop!==undefined,i=a.crop??-1;
    if(single)requireRule(Number.isInteger(i)&&CROPS[i],'请选择要卖的收成');
    requireRule(a.slot===undefined||a.slot===dayOf(now),'已换日，请核对预留后再卖');
    requireRule(a.quote===saleQuote(f,now),'库存或订单已更新，请重新核价');
    const extra=a.type==='sellExtra',keep=reservedStock(f,now);
    const qty=f.stock.map((n,k)=>single&&k!==i?0:extra?Math.max(0,n-keep[k]):n);
    const amount=qty.reduce((sum,n,k)=>sum+n*CROPS[k].sell,0);
    requireRule(amount>0,extra?'已为各项订单留货，暂无多余收成':single?'仓库里没有'+CROPS[i].name:'仓库还没有收成');
    requireRule(Number.isSafeInteger(f.coins+amount),'金币数量超出上限');
    for(let k=0;k<qty.length;k++)f.stock[k]-=qty[k];
    f.coins+=amount;
    return note(f,'出售'+(extra?'多余':'')+(single?CROPS[i].name:extra?'收成':'全部收成')+'，金币 +'+amount);
}
function deliver(f:Farm,a:Action){
    const stage=f.picnic??0,o=order(f),shared=sharedPicnic(f);
    const party=a.type==='picnic';
    if(party)requireRule(a.slot===stage&&stage<PICNIC.length,'这份野餐已经交付');
    else requireRule(a.slot===undefined||a.slot===o.id,'订单已更新，请重新查看');
    const task=party?PICNIC[stage]:{needs:[o],price:o.price,xp:6};
    // Check all ingredients before debiting anything, including the two-crop finale.
    for(const {i,qty} of task.needs)requireRule(f.stock[i]>=qty,'仓库里的'+CROPS[i].name+'还不够');
    for(const {i,qty} of task.needs)f.stock[i]-=qty;
    f.coins+=task.price;earn(f,task.xp);
    if(!party||shared)f.ticket=issue(++f.orders,f.level);
    if(party||shared)f.picnic=stage+1;
    const label=party||shared?['奶兔的萝卜篮','奶狗的番茄盘','奶蛙的玉米沙拉'][stage]:CROPS[o.i].name+'订单';
    return note(f,'交付'+label+'，金币 +'+task.price);
}
function note(f:Farm,s:string){
    f.log.unshift(s);f.log.length=Math.min(f.log.length,20);return s;
}
function requireRule(ok:unknown,msg:string):asserts ok {if(!ok)throw Error(msg);}
function earn(f:Farm,n:number){
    f.xp+=n;
    while(f.xp>=nextXp(f.level)){f.xp-=nextXp(f.level);f.level++;f.coins+=LEVEL_BONUS;f.bags++;}
}
export function act(self:Farm,a:Action,now:number,other?:Farm,actorCode='邻居'):string {
    requireRule(other!==self,'不能访问自己的农场');requireRule(Number.isSafeInteger(now)&&now>=0,'农场时钟异常');
    requireRule(validTasks(self),'农场任务存档异常');
    // Keep an older player's previously visible order even if this very action levels them up.
    // Apply defaults only after success. A rejected action must not dirty the old save.
    const before=order(self);
    const msg=applyAction(self,a,now,other,actorCode);
    self.ticket??=before;self.picnic??=0;
    const y=advanceYard(self,now);
    // Each newly eligible first style belongs to this very same save revision.
    for(let i=0;i<3;i++)if(decorOpen(self,i))y.owned[i]|=1;
    return msg;
}
function applyAction(self:Farm,a:Action,now:number,other:Farm|undefined,actorCode:string){
    const f=other??self,visitor=!!other,slot=a.slot??-1,i=a.crop??-1,c=CROPS[i],p=f.plots[slot];
    const pay=(n:number)=>{
        requireRule(a.cost===n,'价格已更新，请重新确认');
        requireRule(self.coins>=n,'金币不足，去仓库出售收成');
        self.coins-=n;
    };
    if(visitor)requireRule(['steal','water','weed','bug'].includes(a.type),'只能帮忙或摘菜');
    switch(a.type){
        case 'claimGrowth':case 'claimDaily':return claimTask(f,a,now);
        case 'adopt':case 'feedAnimal':case 'collectAnimal':case 'sellProduct':return ranchAction(f,a,slot,now);
        case 'takeMeal':case 'serveMeal':return mealAction(f,a,now);
        case 'buyStyle':case 'wearStyle':return styleAction(f,slot,i,a.type==='buyStyle',now);
        case 'reap':case 'irrigate':case 'sow':{
            const collect=a.type==='reap',water=a.type==='irrigate';
            const pick=f.plots.map((plant,k)=>plant===null?(!collect&&!water?k:-1):
                (collect&&plant.end<=now||water&&plant.end>now&&!plant.wet)?k:-1).filter(k=>k>=0);
            requireRule(pick.length,collect?'还没有成熟的作物':water?'没有需要浇水的地块':'没有空地');
            if(!collect&&!water){
                requireRule(Number.isInteger(i)&&c&&f.level>=c.level,'请选择可种植的种子');
                requireRule(f.seeds[i]>=pick.length,'批量播种只用已有种子，请先补充');
            }
            for(const k of pick)act(self,{type:collect?'harvest':water?'water':'plant',slot:k,crop:i},now);
            return (collect?'收获':water?'浇水':'播种')+'完成，共 '+pick.length+' 块田';
        }
        case 'daily':
            requireRule(dayOf(now)>=taskDate(self),'请校准设备日期');
            requireRule(dayOf(now)>self.day,'今天的礼包已领过');self.day=dayOf(now);
            self.seeds[0]+=3;self.bags++;self.coins+=8;return note(self,'领取萝卜种子 ×3、肥料 ×1、金币 +8');
        case 'dog':
            requireRule(f.dogUntil<=now,'奶狗正在看家');pay(DOG_COST);f.dogUntil=now+DOG_DURATION;
            return note(f,'奶狗看家 1 小时，邻居仍可帮忙');
        case 'bag':
            requireRule(a.cost===BAG_COST&&(a.qty===undefined||a.qty===1),'价格已更新，请重新确认');
            requireRule(f.tasks&&f.tasks.gems>=BAG_COST,'钻石不足，去做每日任务');
            requireRule(Number.isSafeInteger(f.bags+1),'肥料数量超出上限');
            f.tasks.gems-=BAG_COST;f.bags++;return note(f,'肥料 +1，钻石 -'+BAG_COST);
        case 'expand':{
            const n=f.plots.length;
            requireRule(n<MAX_FIELDS,'土地已全部开垦');
            requireRule(f.level>=areaLevel(n),'种植升到 '+areaLevel(n)+' 级再开地');
            requireRule(slot===n,'地块已更新，请重新选择');
            pay(areaCost(n));f.plots.push(null);return note(f,'新开一块田！');
        }
        case 'order':case 'picnic':return deliver(f,a);
        case 'sell':case 'sellAll':case 'sellExtra':return sell(f,a,now);
        case 'buy':case 'buyPlant':case 'plant':
            requireRule(Number.isInteger(i)&&c,'请选择种子');
            requireRule(f.level>=c.level,'种植 '+c.level+' 级解锁');
            if(a.type==='buy'){
                const qty=a.qty;
                requireRule(qty!==undefined&&Number.isInteger(qty)&&qty>=1&&qty<=MAX_SEED_BUY,'请选择有效购买数量');
                requireRule(Number.isSafeInteger(f.seeds[i]+qty),'种子数量超出上限');
                if(a.forSow)requireRule(qty===f.plots.filter(p=>p===null).length-f.seeds[i],'空地或库存已更新，请重新确认');
                pay(c.cost*qty);f.seeds[i]+=qty;
                return c.name+'种子 +'+qty;
            }
            requireRule(Number.isInteger(slot)&&slot>=0&&slot<f.plots.length&&!p,'请选择空地');
            if(a.type==='buyPlant'){
                requireRule(a.qty===undefined||a.qty===1,'补种只能买一颗');
                requireRule(f.seeds[i]===0,'已有种子，请直接播种');
                pay(c.cost);
            }else{
                requireRule(f.seeds[i]>0,c.name+'种子用完了，请先补货');
                f.seeds[i]--;
            }
            f.plots[slot]=cropAt(f,i,now,slot);
            taskStep(self,'plant',i,now);
            return '种下'+c.name+'，点地块可以照料';
    }
    requireRule(Number.isInteger(slot)&&p,'这块地没有作物');
    const crop=CROPS[p.crop],ripe=now>=p.end;
    if(a.type==='harvest'){
        requireRule(ripe,'还没成熟');const n=yieldOf(p);
        f.stock[p.crop]+=n;f.plots[slot]=null;f.picked++;earn(f,crop.xp);
        taskStep(self,'harvest',p.crop,now);
        return note(f,'收获'+crop.name+' ×'+n+'，经验 +'+crop.xp);
    }
    if(a.type==='steal'){
        requireRule(visitor,'去邻居家摘菜吧');
        requireRule(ripe,'还没成熟');requireRule(f.dogUntil<=now,'奶狗正在守护这片农场');
        requireRule(!p.taken.includes(actorCode),'这茬已经摘过了');
        requireRule(p.taken.length<2&&yieldOf(p)>2,'剩下的留给主人吧');
        p.taken.push(actorCode);self.stock[p.crop]++;self.visits++;earn(self,1);
        note(f,actorCode+' 摘走了'+crop.name+' ×1');
        return note(self,'在邻居家摘到'+crop.name+' ×1');
    }
    requireRule(!ripe,'作物已经成熟');
    let msg:string;
    if(a.type==='water'){
        requireRule(!p.wet,'这茬浇过水了');p.wet=true;
        p.end=Math.max(now,p.end-crop.time*150);msg='浇水';
        // Only the actor gets credit. A neighbor's automatic visit cannot complete our task.
        taskStep(self,'water',p.crop,now);
    }else if(a.type==='feed'){
        requireRule(!p.fed,'这茬施过肥了');requireRule(f.bags>0,'去商店补充肥料');
        f.bags--;p.end-=feedAdvance(p,now);p.fed=true;msg='施肥';
    }else{
        requireRule((a.type==='weed'||a.type==='bug')&&a.type===p.trouble,'无需处理');
        msg=p.trouble==='bug'?'除虫':'除草';p.trouble='';p.cared=true;
    }
    earn(self,1);
    if(visitor){note(f,actorCode+' 帮忙'+msg+'了');return note(self,'帮邻居'+msg+'，经验 +1');}
    return msg+'成功，经验 +1';
}
