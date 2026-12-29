import {canGraze,CROPS,penOf,reservedStock,type Farm,type Meal,type PicnicTask} from './FarmCore';

type Need=PicnicTask['needs'][number];
type Step='stored'|'gather'|'growing'|'sow'|'space'|'locked';
export interface Ingredient {
    i:number; qty:number; have:number;
    step:Step; slot:number; end:number;
}

type ProductNeed=Need&{have:number;end:number;step:'stored'|'collect'|'making'|'feed'|'adopt'};
function productNeed(f:Farm,{i,qty}:Need,now:number):ProductNeed{
    const {stock:have,readyAt:end,owned}=penOf(f,i);
    const step=have>=qty?'stored':!owned?'adopt':!end?'feed':end>now?'making':'collect';
    return {i,qty,have,end,step};
}

// Follow the crop already in the ground, independent of plot/depth order.
// A full field can point to a crop to free up, but never clears it for the player.
export function ingredient(f:Farm,{i,qty}:Need,now:number):Ingredient{
    const have=f.stock[i];
    const result=(step:Step,slot=-1,end=0):Ingredient=>({i,qty,have,step,slot,end});
    if(have>=qty)return result('stored');
    let matching=-1,first=-1,empty=false;
    for(let k=0;k<f.plots.length;k++){
        const p=f.plots[k];
        if(!p){empty=true;continue;}
        if(first<0||p.end<f.plots[first]!.end)first=k;
        if(p.crop===i&&(matching<0||p.end<f.plots[matching]!.end))matching=k;
    }
    if(matching>=0){
        const end=f.plots[matching]!.end;
        return result(end<=now?'gather':'growing',matching,end);
    }
    if(f.level<CROPS[i].level)return result('locked');
    if(empty||first<0)return result('sow');
    return result('space',first,f.plots[first]!.end);
}

// The next tap and the remaining wait answer two different questions.
// A ripe carrot should be picked first, but cannot hide a missing strawberry.
const priority:Record<Step,number>={gather:0,sow:1,growing:2,space:3,locked:4,stored:5};
export function kitchenPlan(f:Farm,task:PicnicTask&Pick<Meal,'products'>,now:number){
    // During a preview this dish owns nothing. Once accepted it may use its
    // own share, while the warehouse and picnic keep their respective shares.
    const keep=reservedStock(f,now);
    const accepted=!('name' in task)||!!(f.yard&&f.yard.pick>=0&&!f.yard.done);
    const rows=task.needs.map(c=>{
        const held=Math.max(0,keep[c.i]-(accepted?c.qty:0));
        const target=ingredient(f,{i:c.i,qty:c.qty+held},now);
        return {...target,qty:c.qty,have:Math.max(0,target.have-held)};
    });
    let next:Ingredient|undefined,waiting:Ingredient|undefined,plant:Ingredient|undefined;
    let unsown=0;
    for(const row of rows){
        if(row.step==='stored')continue;
        if(!next||priority[row.step]<priority[next.step])next=row;
        if(row.step==='growing'){
            if(!waiting||row.end>waiting.end)waiting=row;
        }else if(row.step!=='gather'){
            unsown++;
            if(!plant||CROPS[row.i].time>CROPS[plant.i].time)plant=row;
        }
    }
    // Pen indices and crop indices overlap. A ready egg still needs collecting
    // before it can be served, and it must never route to the carrot field.
    const products=(task.products??[]).map(p=>productNeed(f,p,now));
    const nextProduct=products.find(p=>p.step==='collect')??products.find(p=>p.step==='feed'&&canGraze(f,p.i,now))??
        products.find(p=>p.step==='feed')??
        products.find(p=>p.step!=='stored');
    return {rows,next,waiting,plant,unsown,products,nextProduct,ready:!next&&!nextProduct};
}

export function ingredientButton(item:Ingredient,now:number){
    const crop=CROPS[item.i].name;
    switch(item.step){
        case 'gather':return '去收'+crop;
        case 'growing':return '去看'+crop;
        case 'sow':return '去种'+crop;
        case 'space':return item.end<=now?'先去收获腾地':'看最早成熟的田';
        case 'locked':return '回田地升级';
        case 'stored':return '已备齐';
    }
}
