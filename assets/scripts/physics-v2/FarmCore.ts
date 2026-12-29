import {baseHouses,barnStep,canGraze,grassCap,grassState,GRASS_INTERVAL,houseOf,upgradeCost,type House,type Houses,type Ration} from './FarmSupply';
export {barnStep,canGraze,grassState,GRASS_INTERVAL,houseOf,upgradeCost,type House,type Ration} from './FarmSupply';
import {newTicket,validTicket,validMenu,lockMenu,canSwitch,mealSafe,PICNIC,dayOf,issue,order,sharedPicnic,mealSources,dailyMenu,reservedMeal,reservedStock,emptyPen,penOf,spareFeed,ranchOpen,cropOpen} from './FarmSupply';
export {canSwitch,guestNeed,mealSafe,PICNIC,dayOf,order,sharedPicnic,dailyMenu,reservedStock,penOf,spareFeed,ranchOpen,cropOpen} from './FarmSupply';
// Shared, server-clocked rules. Callers commit a snapshot only after the entire action succeeds.
export const INITIAL_FIELDS=6,MAX_FIELDS=25;
export const MAX_SEED_BUY=99,BAG_COST=1,DOG_COST=30,DOG_DURATION=3600000;
import {CROPS,LIVESTOCK,ORIGINAL_PENS,PLANT_REWARDS} from './FarmCatalog';
import {claimTask,enterTasks,husbandry,taskDate,taskStep,type TaskProgress,validTasks} from './FarmGrowth';
export {CROPS,LIVESTOCK,HERD_REWARDS,PLANT_REWARDS} from './FarmCatalog';
export {availableUnlocks,diamonds,enterTasks,farmTasks,husbandry,taskDate,validTasks,type FarmTask} from './FarmGrowth';

const LEVEL_BONUS=PLANT_REWARDS.coins;
const STARTER_PENS=2;
export interface Pen {owned:boolean;readyAt:number;stock:number}
interface Ranch {version:1|2;revision:number;at:number;pens:Pen[];collected?:number}
export interface Plant {
    crop:number; start:number; end:number; wet:boolean; fed:boolean; trouble:'weed'|'bug'|'';
    cared:boolean; taken:string[];
    visibleAt?:number; // Local neighbor's first ripe display for this planting.
}
export interface Offer {kind:'crop'|'product';item:string;i:number;qty:number;price:number}
export interface Ticket {
    id:number;i:number;qty:number;price:number;
    version?:2;kind?:Offer['kind'];item?:string;level?:number;
    avoid?:string[];guest?:Offer;route?:'base'|'guest'|'returned';
}
export interface PicnicTask {needs:readonly {i:number;qty:number}[];price:number;xp:number}
export interface Meal extends PicnicTask {recipeId?:string;name:string;id:number;products?:readonly {i:number;qty:number}[]}
interface Yard {
    day:number;pick:number;rank:number;done:boolean;
    version?:2;recipeId?:string;specialId?:string;
    sources?:number; // Egg/milk availability when the order was accepted. Older orders had two choices.
    made:number;owned:number[];styles:number[];
}
export const STYLE_COSTS:number[][]=[[0,28,56],[0,38,76],[0,48,96]];
const DECOR=['桌布','花架','路灯'];
export interface Farm {
    level:number; xp:number; coins:number; seeds:number[]; stock:number[]; plots:(Plant|null)[];
    dogUntil:number; bags:number; day:number; orders:number; log:string[]; picked:number; visits:number;
    ticket?:Ticket;picnic?:number; // Both absent on 1.1.4 and earlier farms.
    yard?:Yard; // Added on a successful write, never by reading an older save.
    houses:Houses;
    ranch?:Ranch; // The first adoption creates the ranch in the same transaction as payment.
    seedId?:number;
    tasks?:TaskProgress; // Older saves start with no credit from previous harvests or log text.
}
export interface Action {
    type:string;slot?:number;crop?:number;
    house?:House;from?:number;to?:number;ration?:Ration;
    qty?:number;cost?:number; // Confirmed quantity and total price, never a unit-price override.
    forSow?:boolean; // Restock exactly the shortfall without sowing.
    quote?:string; // State when the player was shown the transaction.
}
export function makeFarm(now:number):Farm {
    return {houses:baseHouses(),level:1,xp:0,coins:40,seedId:now>>>0,seeds:CROPS.map(c=>c.starter),stock:CROPS.map(()=>0),plots:Array(INITIAL_FIELDS).fill(null),
        dogUntil:0,bags:2,day:-1,orders:0,log:[],picked:0,visits:0,ticket:issue(0,1),picnic:0};
}
export function cropAt(f:Farm,i:number,now:number,slot:number):Plant {
    return {crop:i,start:now,end:now+CROPS[i].time*1000,wet:false,fed:false,cared:false,taken:[],
        trouble:(slot+f.picked+i)%3===1?'bug':(slot+f.picked+i)%3===2?'weed':''};
}
export const nextXp=(level:number)=>level*PLANT_REWARDS.stepXp;
export const areaLevel=(n:number)=>n-4;
export const areaCost=(n:number)=>(n-5)*55;
export const feedAdvance=(p:Plant,now:number)=>p.fed?0:Math.max(0,Math.min(p.end-now,CROPS[p.crop].time*500));
export const yieldOf=(p:Plant)=>4+Number(p.wet)+Number(p.cared)-Number(!!p.trouble)-p.taken.length;
export function validOrders(f:Farm):boolean{
    if(f.ticket===undefined&&f.picnic===undefined)return true;
    const o=f.ticket,stage=f.picnic;
    if(!o||o.id!==f.orders||stage===undefined||!Number.isInteger(stage)||stage<0||stage>PICNIC.length||
        f.orders<Math.min(2,stage))return false;
    return validTicket(f,o);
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
        !Number.isInteger(y.pick)||y.pick< -1||!Number.isInteger(y.rank)||
        (y.pick<0?y.rank!==0||y.done:y.rank<1||y.rank>Math.min(5,f.level))||y.done&&y.made===0||
        (y.sources!==undefined&&(y.pick<0||!Number.isInteger(y.sources)||y.sources<1||y.sources>3||
            (y.sources&mealSources(f))!==y.sources||y.sources>=2&&y.rank<2))||
        !validMenu(f,y)||!Array.isArray(y.owned)||!Array.isArray(y.styles)||y.owned.length!==3||y.styles.length!==3)return false;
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
        requireRule(mealSafe(f,dish,now),'给今日喂养留一份，先去喂食');
        mealProducts(f,dish,now,false);
        const y=advanceYard(f,now);y.rank=Math.min(5,f.level);y.pick=pick;
        lockMenu(y,menu.choices,pick);
        if(menu.choices[2]&&menu.choices[2].id<9)y.sources=mealSources(f);
        return note(f,'今日接单 · '+dish.name);
    }
    requireRule(menu.pick===pick,'请先接下这份订单');
    for(const c of dish.needs)requireRule(f.stock[c.i]>=c.qty,'仓库里的'+CROPS[c.i].name+'还不够');
    for(const p of dish.products??[])requireRule(penOf(f,p.i).stock>=p.qty,'牧场的'+LIVESTOCK[p.i].product+'还不够');
    requireRule(canDeliver(f,'serveMeal',now),'食材还不够，请先补货');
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
// A shortage points to the missing ingredient without spending another reservation.
export function deliveryImpact(f:Farm,kind:string,now:number){
    const meal=reservedMeal(f,now),picnic=PICNIC[f.picnic??0],ticket=order(f);
    const shared=sharedPicnic(f);
    const tasks=[
        {name:shared?'野餐单':'仓库订单',needs:ticket.kind==='product'?[]:[ticket],selected:kind==='order'||shared&&kind==='picnic'},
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
    const o=order(f);
    return (o.kind==='product'&&o.i===i?o.qty:0)+(reservedMeal(f,now)?.products?.find(p=>p.i===i)?.qty??0);
}
export function sellableProduct(f:Farm,i:number,now:number){
    return Math.max(0,penOf(f,i).stock-reservedProduct(f,i,now));
}
export function extraValue(f:Farm,now?:number){
    const keep=reservedStock(f,now);
    return f.stock.reduce((sum,n,i)=>sum+Math.max(0,n-keep[i])*CROPS[i].sell,0);
}
export function validRanch(f:Farm){
    const r=f.ranch;
    if(r===undefined)return true;
    if(!r||r.version!==1&&r.version!==2||!Number.isSafeInteger(r.revision)||r.revision<1||
        !Number.isSafeInteger(r.at)||r.at<0||!Array.isArray(r.pens)||
        (r.version===1?r.pens.length!==STARTER_PENS:r.pens.length<ORIGINAL_PENS.length||r.pens.length>LIVESTOCK.length)||
        r.collected!==undefined&&(!Number.isSafeInteger(r.collected)||r.collected<0))return false;
    let minActions=0,stock=0,starter=false,expanded=false,firstAllowed=false;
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
        if(spec.herd===1)firstAllowed=true;
        stock+=p.stock;
        minActions+=1+Number(p.readyAt!==0);
    }
    // Pre-1.1.14 stock may exceed the recorded collections. Never infer XP from stock or sales.
    return (starter||firstAllowed)&&expanded===(r.version===2)&&minActions+2*Math.max(stock,r.collected??0)<=r.revision;
}
export function barnLimit(f:Farm,h:House){
    if(!ranchOpen(f))return 1;
    const herd=husbandry(f).level;
    return LIVESTOCK.reduce((top,a)=>houseOf(a.slot)===h&&a.level<=f.level&&a.herd<=herd?
        Math.max(top,barnStep(a.slot)):top,1);
}
export function validHouses(f:Farm){
    const h=f.houses;
    if(!h||h.version!==1||![h.small,h.large,h.grass,h.nextAt,h.at,h.revision].every(n=>Number.isSafeInteger(n)&&n>=0)||
        h.small<1||h.small>4||h.large<1||h.large>4||h.grass>grassCap(h.large))return false;
    if(h.grass===grassCap(h.large)?h.nextAt!==0:h.nextAt<=h.at||h.nextAt-h.at>GRASS_INTERVAL)return false;
    if(!ranchOpen(f)&&(h.small!==1||h.large!==1||h.grass!==2||h.revision||h.at))return false;
    return !f.ranch||f.ranch.pens.every((p,i)=>!p.owned||h[houseOf(i)]>=barnStep(i));
}
// Called only for a validated, pre-120 wire format. Never infer a free upgrade on a current save.
export function migrateBarn(f:Farm,old:number|undefined,now:number){
    const h=f.houses=baseHouses();
    if(!ranchOpen(f))return;
    // 1.1.17 granted the entire hillside when either resident first became eligible.
    const hill=old===undefined&&(['small','large'] as const).some(k=>barnLimit(f,k)>=3);
    h.small=h.large=old===undefined?(hill?3:2):old+1;
    f.ranch?.pens.forEach((p,i)=>{
        if(p.owned||p.readyAt||p.stock)h[houseOf(i)]=Math.max(h[houseOf(i)],barnStep(i));
    });
    h.at=Math.max(now,f.ranch?.at??0);
    h.nextAt=h.at+GRASS_INTERVAL;
}
export function upgradeAction(f:Farm,house:House):Action{
    const h=f.houses,from=h[house],to=from+1,cost=upgradeCost(house,to);
    const quote=JSON.stringify([house,from,to,cost,f.coins,f.level,husbandry(f).level,h.revision,f.ranch?.revision??0]);
    return {type:'upgradeHouse',house,from,to,cost,quote};
}
function checkPasture(f:Farm,now:number){
    requireRule(validRanch(f)&&validHouses(f),'牧场存档异常');
    requireRule(now>=Math.max(f.ranch?.at??0,f.houses.at)&&dayOf(now)>=taskDate(f),'请校准设备时间');
    requireRule(ranchOpen(f),'收完草莓开放');
}
function upgradeHouse(f:Farm,a:Action,now:number){
    checkPasture(f,now);
    const h=f.houses,k=a.house;
    requireRule(k==='small'||k==='large','请选择房舍');
    const expected=upgradeAction(f,k),to=h[k]+1;
    requireRule(to<=4&&a.quote===expected.quote&&a.from===h[k]&&a.to===to&&a.cost===expected.cost,'房舍报价已更新');
    requireRule(to<=barnLimit(f,k),'种植或畜牧等级不足');
    const cost=upgradeCost(k,to);
    requireRule(cost>0&&f.coins>=cost,'金币不足，去仓库出售收成');
    requireRule(Number.isSafeInteger(h.revision+1),'牧场记录已满');
    // Settle elapsed time at the OLD cap. Start a fresh interval only if previously full.
    const grass=grassState(f,now);
    const next=grass.nextAt||(k==='large'?now+GRASS_INTERVAL:0);
    requireRule(Number.isSafeInteger(next),'请校准设备时间');
    f.coins-=cost;h[k]=to;h.revision++;h.at=now;h.grass=grass.count;h.nextAt=next;
    return note(f,(k==='large'?'大':'小')+'动物舍 '+to+' 级，金币 -'+cost);
}
// Quotes bind the selected ration, available grass, reservations and both transaction sequences.
export function ranchQuote(f:Farm,i:number,now:number,ration:Ration='crop'){
    const p=penOf(f,i);
    return JSON.stringify([i,f.houses.revision,f.houses[houseOf(i)],ration,ration==='grass'?grassState(f,now):null,
        f.ranch?.revision??0,p.owned,p.readyAt,p.stock,reservedProduct(f,i,now),
        f.coins,f.level,f.ranch?.collected??0,husbandry(f).level,ranchOpen(f),saleQuote(f,now)]);
}
function ranchAction(f:Farm,a:Action,i:number,now:number){
    const spec=LIVESTOCK[i];
    requireRule(Number.isInteger(i)&&spec,'请选择牧场动物');
    checkPasture(f,now);
    requireRule(a.ration===undefined||a.type==='feedAnimal'&&(a.ration==='crop'||a.ration==='grass'),'请选择口粮');
    requireRule(a.quote===ranchQuote(f,i,now,a.ration),'牧场或库存已更新，请重新确认');
    requireRule(f.level>=spec.level,'种植 '+spec.level+' 级解锁');
    requireRule(husbandry(f).level>=spec.herd,'畜牧 '+spec.herd+' 级解锁');
    const r:Ranch=f.ranch??{version:1,revision:0,at:now,pens:Array.from({length:STARTER_PENS},emptyPen)};
    requireRule(Number.isSafeInteger(r.revision+1),'牧场记录已满');
    const p=r.pens[i];
    let msg:string;
    if(a.type==='adopt'){
        requireRule(!p?.owned,'已有'+spec.name);
        requireRule(f.houses[houseOf(i)]>=barnStep(i),'请先扩建'+(houseOf(i)==='small'?'小':'大')+'动物舍');
        requireRule(a.cost===spec.cost&&(a.qty===undefined||a.qty===1),'价格已更新，请重新确认');
        requireRule(f.coins>=spec.cost,'金币不足，去仓库出售收成');
        if(i>=r.pens.length){
            r.version=2;
            // The original valley always has four v2 slots. Later zones grow on adoption only.
            while(r.pens.length<Math.max(ORIGINAL_PENS.length,i+1))r.pens.push(emptyPen());
        }
        f.coins-=spec.cost;r.pens[i].owned=true;
        msg=spec.name+'到家了，金币 -'+spec.cost;
    }else{
        requireRule(p?.owned,'先去商店购买'+spec.name);
        if(a.type==='feedAnimal'){
            requireRule(!p.readyAt,p.readyAt<=now?'请先收取'+spec.product:spec.name+'已经吃饱了');
            requireRule(a.qty===1,'每次投喂 1 份');
            const readyAt=now+spec.time*1000;
            requireRule(Number.isSafeInteger(readyAt),'请校准设备时间');
            if(a.ration==='grass'){
                requireRule(canGraze(f,i,now),'没有可用牧草');
                const h=f.houses,grass=grassState(f,now),next=grass.nextAt||now+GRASS_INTERVAL;
                requireRule(Number.isSafeInteger(next)&&Number.isSafeInteger(h.revision+1),'牧场记录已满');
                h.grass=grass.count-1;h.nextAt=next;h.at=now;h.revision++;
                msg=spec.name+'吃草，牧草 -1';
            }else{
                requireRule(spareFeed(f,i,now)>0,'没有多余的'+CROPS[spec.feed].name);
                f.stock[spec.feed]--;
                msg=spec.id==='bee'?'已摆花，蜜蜂开始采蜜':'喂了'+spec.name+'，'+CROPS[spec.feed].name+' -1';
            }
            p.readyAt=readyAt;
        }else if(a.type==='collectAnimal'){
            requireRule(p.readyAt>0&&now>=p.readyAt,'还没有可收取的'+spec.product);
            // A single feeding produces exactly one item, however long the player was away.
            p.readyAt=0;p.stock++;r.collected=(r.collected??0)+1;
            msg=spec.product+' +1';
        }else{
            const max=sellableProduct(f,i,now),qty=a.qty??0,amount=qty*spec.sell;
            requireRule(Number.isSafeInteger(qty)&&qty>0&&qty<=max&&a.cost===amount,'库存或价格已更新，请重新确认');
            requireRule(Number.isSafeInteger(f.coins+amount),'金币数量超出上限');
            msg='售出'+spec.product+' ×'+qty+'，金币 +'+amount;
            p.stock-=qty;f.coins+=amount;
        }
    }
    r.revision++;r.at=now;f.ranch=r;
    if(a.type==='feedAnimal'||a.type==='collectAnimal')taskStep(f,a.type,-1,now,i);
    return note(f,msg);
}
// Equal totals can hide a different order, reservation or item mix.
export function saleQuote(f:Farm,now:number):string{
    const o=order(f),y=f.yard;
    return JSON.stringify([dayOf(now),o.id,o.i,o.qty,o.price,o.kind,o.route,o.guest,o.guest?.kind==='product'?f.ranch?.revision:0,y?.recipeId,f.picnic??0,y?.day,y?.pick,y?.rank,y?.done,
        f.stock,reservedStock(f,now),CROPS.map(c=>c.sell)]);
}
function sell(f:Farm,a:Action,now:number){
    const single=a.type==='sell'||a.type==='sellExtra'&&a.crop!==undefined,i=a.crop??-1;
    if(single)requireRule(Number.isInteger(i)&&CROPS[i],'请选择要卖的收成');
    requireRule(a.slot===undefined||a.slot===dayOf(now),'已换日，请核对预留后再卖');
    requireRule(a.quote===saleQuote(f,now),'库存或订单已更新，请重新核价');
    const extra=a.type==='sellExtra',keep=reservedStock(f,now);
    requireRule(extra||!keep.some((n,k)=>n&&f.stock[k]&&(!single||i===k)),'只能出售预留之外的余量');
    const qty=f.stock.map((n,k)=>single&&k!==i?0:extra?Math.max(0,n-keep[k]):n);
    const amount=qty.reduce((sum,n,k)=>sum+n*CROPS[k].sell,0);
    requireRule(amount>0,extra?'已为各项订单留货，暂无多余收成':single?'仓库里没有'+CROPS[i].name:'仓库还没有收成');
    requireRule(Number.isSafeInteger(f.coins+amount),'金币数量超出上限');
    for(let k=0;k<qty.length;k++)f.stock[k]-=qty[k];
    f.coins+=amount;
    return note(f,'出售'+(extra?'多余':'')+(single?CROPS[i].name:extra?'收成':'全部收成')+'，金币 +'+amount);
}
export function canDeliver(f:Farm,kind:'order'|'picnic'|'serveMeal',now:number){
    const o=order(f),needs=reservedStock(f,now);
    if(kind==='order'&&o.kind==='product')return penOf(f,o.i).stock>=reservedProduct(f,o.i,now);
    const task=kind==='order'?{needs:[o],products:undefined}:kind==='picnic'?
        {...PICNIC[f.picnic??0],products:undefined}:reservedMeal(f,now);
    return !!task?.needs&&task.needs.every(n=>f.stock[n.i]>=needs[n.i])&&
        (task.products??[]).every(p=>penOf(f,p.i).stock>=reservedProduct(f,p.i,now));
}
function changeOrder(f:Farm,a:Action,now:number){
    const o=f.ticket;
    requireRule(o?.version===2&&o.guest&&a.slot===o.id&&a.quote===saleQuote(f,now),'订单已更新，请重新查看');
    requireRule(dayOf(now)>=taskDate(f),'请校准设备日期');
    const back=a.type==='returnOrder';
    if(back)requireRule(o.route==='guest','已回到原单');
    else requireRule(canSwitch(f,now),'余量不足，请保留原单');
    o.route=back?'returned':'guest';
    return note(f,back?'已回到原单':'已为熟客留货');
}
function deliver(f:Farm,a:Action,now:number){
    const stage=f.picnic??0,o=order(f),shared=sharedPicnic(f);
    const party=a.type==='picnic';
    if(party)requireRule(a.slot===stage&&stage<PICNIC.length,'这份野餐已经交付');
    else requireRule(a.slot===o.id&&(!o.version||a.quote===saleQuote(f,now)),'订单已更新，请重新查看');
    requireRule(dayOf(now)>=taskDate(f),'请校准设备日期');
    const task=party?PICNIC[stage]:{needs:[o],price:o.price,xp:6};
    const product=!party&&o.kind==='product';
    if(!product)for(const {i,qty} of task.needs)requireRule(f.stock[i]>=qty,'仓库里的'+CROPS[i].name+'还不够');
    requireRule(canDeliver(f,party?'picnic':'order',now),'其他单子已预留，请先补货');
    requireRule(Number.isSafeInteger(f.coins+task.price+Number(f.xp+task.xp>=nextXp(f.level))*LEVEL_BONUS),'金币数量超出上限');
    if(product){
        const r=f.ranch!;
        requireRule(now>=r.at&&Number.isSafeInteger(r.revision+1),'请核对牧场时间与库存');
        r.pens[o.i].stock-=o.qty;r.revision++;r.at=now;
    }else for(const {i,qty} of task.needs)f.stock[i]-=qty;
    f.coins+=task.price;earn(f,task.xp);
    if(party||shared)f.picnic=stage+1;
    if(!party||shared){f.orders++;f.ticket=newTicket(f,now);}
    const label=party||shared?['奶兔的萝卜篮','奶狗的番茄盘','奶蛙的玉米沙拉'][stage]:
        (product?LIVESTOCK[o.i].product:CROPS[o.i].name)+'订单';
    return note(f,'交付'+label+'，金币 +'+task.price);
}
function note(f:Farm,s:string){
    f.log.unshift(s);f.log.length=Math.min(f.log.length,20);return s;
}
function requireRule(ok:unknown,msg:string):asserts ok {if(!ok)throw Error(msg);}
function earn(f:Farm,n:number){
    f.xp+=n;
    while(f.xp>=nextXp(f.level)){f.xp-=nextXp(f.level);f.level++;f.coins+=LEVEL_BONUS;f.bags+=PLANT_REWARDS.bags;}
}
export function act(self:Farm,a:Action,now:number,other?:Farm,actorCode='邻居'):string {
    requireRule(other!==self,'不能访问自己的农场');requireRule(Number.isSafeInteger(now)&&now>=0,'农场时钟异常');
    requireRule(validTasks(self),'农场任务存档异常');
    // Keep an older player's previously visible order even if this very action levels them up.
    // Apply defaults only after success. A rejected action must not dirty the old save.
    if(dayOf(now)<taskDate(self)&&self.tasks?.day!==taskDate(self)&&
        ['sow','irrigate','reap','plant','buyPlant','harvest','feedAnimal','collectAnimal'].includes(a.type))
        throw Error('请校准设备日期');
    const before=order(self);
    // Freeze today's board *before* the first successful action can consume a seed or feed.
    // A denied operation must leave even an unversioned farm byte-for-byte unchanged.
    const old=self.tasks;
    let msg:string;
    try{
        enterTasks(self,now);
        msg=applyAction(self,a,now,other,actorCode);
    }catch(error){
        if(old===undefined)delete self.tasks;
        else self.tasks=old;
        throw error;
    }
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
        case 'upgradeHouse':return upgradeHouse(f,a,now);
        case 'enterTasks':return '';
        case 'viewStorage':case 'viewField':taskStep(self,a.type,-1,now);return '';
        case 'claimGrowth':case 'claimHerd':case 'claimDaily':return note(f,claimTask(f,a,now,earn));
        case 'adopt':case 'feedAnimal':case 'collectAnimal':case 'sellProduct':return ranchAction(f,a,slot,now);
        case 'takeMeal':case 'serveMeal':return mealAction(f,a,now);
        case 'buyStyle':case 'wearStyle':return styleAction(f,slot,i,a.type==='buyStyle',now);
        case 'reap':case 'irrigate':case 'sow':{
            const collect=a.type==='reap',water=a.type==='irrigate';
            const pick=f.plots.map((plant,k)=>plant===null?(!collect&&!water?k:-1):
                (collect&&plant.end<=now||water&&plant.end>now&&!plant.wet)?k:-1).filter(k=>k>=0);
            requireRule(pick.length,collect?'还没有成熟的作物':water?'没有需要浇水的地块':'没有空地');
            if(!collect&&!water){
                requireRule(Number.isInteger(i)&&c&&cropOpen(f,i),'请选择可种植的种子');
                requireRule(f.seeds[i]>=pick.length,'批量播种只用已有种子，请先补充');
            }
            for(const k of pick)applyAction(self,{type:collect?'harvest':water?'water':'plant',slot:k,crop:i},now,undefined,actorCode);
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
        case 'switchOrder':case 'returnOrder':return changeOrder(f,a,now);
        case 'order':case 'picnic':return deliver(f,a,now);
        case 'sell':case 'sellAll':case 'sellExtra':return sell(f,a,now);
        case 'buy':case 'buyPlant':case 'plant':
            requireRule(Number.isInteger(i)&&c,'请选择种子');
            requireRule(cropOpen(f,i),'种植 '+c.level+' 级解锁');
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
        if(!visitor)taskStep(self,'care',p.crop,now);
    }
    earn(self,1);
    if(visitor){note(f,actorCode+' 帮忙'+msg+'了');return note(self,'帮邻居'+msg+'，经验 +1');}
    return msg+'成功，经验 +1';
}
