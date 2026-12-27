import type {Node} from 'cc';
import {dot,oval} from './FarmArt';
import {animalArt,productArt} from './FarmAnimalArt';
import {Pasture} from './FarmPasture';
import {cropIcon} from './FarmCrops';
import type {FarmUI} from './FarmUI';
import {CROPS,LIVESTOCK,penOf,spareFeed,reservedStock,ranchQuote,type Action} from './FarmCore';
import {ingredient,ingredientButton} from './FarmIngredients';

const milk='#FFFBE6',brown='#6F361D',green='#287554',gold='#FFD46A',ink='#214D39';
type Trade='adopt'|'feedAnimal'|'sellProduct';
interface Offer {kind:Trade;i:number;action:Action}
const minutes=(i:number)=>LIVESTOCK[i].time/60+' 分钟';

function plaque(ui:FarmUI,x:number,y:number,w:number,h:number,c=milk){
    ui.box(x,y-4,w,h,brown,17);ui.box(x,y,w,h,'#D78438',17);
    ui.box(x,y+2,w-5,h-4,'#FFD47B',15);ui.box(x,y+1,w-11,h-11,c,13);
}
function ribbon(ui:FarmUI,label:string,x:number,y:number,w:number,active=true){
    ui.box(x,y-3,w,45,active?'#124732':'#B76D29',14);
    ui.box(x,y,w,44,active?green:gold,14);
    ui.box(x,y+19,w-26,2,active?'#6EA976':'#FFFFBB',1);
    ui.word(label,x,y,w-7,17,active?milk:brown);
}

export class FarmRanch {
    private readonly scene:Pasture;
    private offer:Offer|null=null;
    constructor(parent:Node,overlay:Node){this.scene=new Pasture(parent,overlay);}
    get open(){return !!this.offer;}
    stopFlights(){this.scene.stopFlights();}
    reset(){this.offer=null;}
    hide(){this.scene.hide();}
    tick(dt:number){this.scene.tick(dt);}

    // Two adjacent stalls on the animal side of the existing shop.
    market(ui:FarmUI){
        const {g,me}=ui;
        for(const [i,a] of LIVESTOCK.entries()){
            const x=i?83:-83,p=penOf(me,i),id='market-animal-'+i;
            const locked=me.level<a.level;
            ui.box(x,-9,160,302,'#4B271B',55);
            ui.box(x,-7,153,295,'#DE9241',51);
            ui.box(x,-6,144,287,'#9D5129',47);
            ui.box(x,19,136,232,i?'#A2DFD1':'#FFE99E',43);
            // A hay bed sits behind each animal. The feed and product tags
            // share the same price and duration definitions as the transaction.
            oval(g,x,27,68,26,'#DC923A');oval(g,x,33,67,22,'#FFC855');
            for(let k=-3;k<=3;k++)oval(g,x+17*k,30+(k%2)*6,12,5,'#FFE590');
            animalArt(g,x,81-(ui.pressed===id?4:0),i,116,'idle');
            ui.box(x,10,127,32,i?'#235D5C':'#A2451C',11);
            ui.word(a.name,x,10,120,20,milk);
            ui.box(x,-50,143,83,milk,9);
            cropIcon(g,x-41,-33,a.feed,32);
            ui.word(CROPS[a.feed].name+' ×1',x+17,-33,91,16,brown);
            productArt(g,x-41,-69,i,33);
            ui.word(a.time/60+(i?'分钟产奶':'分钟产蛋'),x+17,-69,95,16);
            if(locked){
                ui.box(x,-122,136,43,'#574735',13);
                ui.word(a.level+' 级解锁',x,-122,128,17,milk);
            }else ribbon(ui,p.owned?'去牧场 ›':'领养 '+a.cost+' 金币',x,-122,136,!p.owned);
            ui.area(id,x,-5,161,302,()=>{
                if(locked){ui.tip('农场 '+a.level+' 级可领养'+a.name);return;}
                if(p.owned)ui.change('ranch');else this.ask(ui,'adopt',i);
            });
        }
        ui.box(0,-164,365,19,brown,7);ui.box(0,-159,363,13,'#F8AE51',5);
        ui.box(0,-155,355,3,'#FFEF9C',1);
        ui.word('每种可养一只，用田里的余粮喂养',0,-192,324,16,milk);
        ui.button('去牧场看看  ›',0,-242,251,()=>ui.change('ranch'),gold,56,19,'','market-ranch');
    }

    draw(ui:FarmUI){
        const {g,me,now}=ui;
        this.scene.show(me,now);
        plaque(ui,0,261,207,60,'#FFEDAE');
        for(const x of [-86,86]){
            dot(g,x,260,4,brown);dot(g,x-1,261,2,'#FFDA65');
        }
        ui.word('奶家牧场',0,262,159,27,brown);
        for(const [i,a] of LIVESTOCK.entries()){
            const p=penOf(me,i),d=i?-1:1,x=d*95,y=i?-81:96;
            const waiting=p.readyAt>now,done=!!p.readyAt&&!waiting;
            const crop=CROPS[a.feed],spare=spareFeed(me,i,now);
            const reserved=reservedStock(me,now)[a.feed];
            const locked=me.level<a.level,goal=reserved+1;
            const collect={type:'collectAnimal',slot:i,quote:ranchQuote(me,i,now)};
            const visit=()=>{
                if(!p.owned){
                    if(locked)ui.tip('农场 '+a.level+' 级可领养'+a.name);
                    else ui.change('animals');
                }else if(done){
                    if(ui.play(collect))this.scene.collect(i);
                }else if(waiting){this.scene.react(i);ui.tip('吃饱啦，等一会儿来收'+a.product);}
                else if(spare)this.ask(ui,'feedAnimal',i);
                else ui.findIngredient(a.feed,goal);
            };
            const animalX=-d*51;
            if(!p.owned){
                // An illustrated hanging sign shows which animal can move in.
                const at=y-2;
                oval(g,animalX,at-39,35,7,'#526814',105);
                ui.box(animalX,at-23,13,35,brown,4);
                dot(g,animalX,at+5,38,brown);dot(g,animalX,at+7,36,'#FFD477');
                dot(g,animalX,at+7,32,milk);animalArt(g,animalX,at+7,i,56);
                if(!locked){
                    dot(g,animalX+26,at-18,15,milk);dot(g,animalX+26,at-18,13,green);
                    ui.box(animalX+26,at-18,14,3,milk,1);ui.box(animalX+26,at-18,3,14,milk,1);
                }
            }else if(done){
                dot(g,animalX-55*d,y+37,26,'#CE7024');dot(g,animalX-55*d,y+39,24,milk);
                productArt(g,animalX-55*d,y+39,i,42);
            }
            plaque(ui,x,y,161,139);
            ui.word(a.name,x,y+44,135,20);
            if(!p.owned){
                ui.word('领养 '+a.cost+' 金币',x,y+12,138,16,brown);
            }else if(done||waiting){
                productArt(g,x-49,y+12,i,31);
                ui.word(done?'可以收啦':i?'产奶中':'产蛋中',x+16,y+12,105,16,brown);
            }else{
                cropIcon(g,x-51,y+12,a.feed,28);
                ui.word(!spare&&me.stock[a.feed]?'已全部预留':crop.name+'余粮 '+spare,x+15,y+12,106,15,brown);
            }
            if(waiting){
                const secs=Math.ceil((p.readyAt-now)/1000);
                ui.box(x,y-40,124,11,'#DDC898',5);
                const amount=123*Math.max(0,1-secs/a.time);
                if(amount>2)ui.box(x-61.5+amount/2,y-40,amount,10,'#67AC53',Math.min(5,amount/2));
                ui.word((secs>=60?Math.floor(secs/60)+' 分 ':'')+(secs%60?secs%60+' 秒':''),x,y-15,138,17,green);
            }else if(locked)ui.word(a.level+' 级解锁',x,y-29,132,17,brown);
            else {
                const label=!p.owned?'去商店领养':done?'收'+a.product:spare?'喂'+crop.name+' ×1':
                    ingredientButton(ingredient(me,{i:a.feed,qty:goal},now),now);
                ribbon(ui,label,x,y-32,137,p.owned&&(done||spare>0));
            }
            ui.area('ranch-pen-'+i,0,y,360,164,visit);
        }
        this.tray(ui);
    }
    private tray(ui:FarmUI){
        const {g,me}=ui;
        plaque(ui,0,-239,358,99,'#FFE5A1');
        for(const [i,a] of LIVESTOCK.entries()){
            const x=i?86:-86,qty=penOf(me,i).stock;
            ui.box(x,-240,164,76,qty?green:'#FFF7D8',11);
            productArt(g,x-53,-239,i,60);
            ui.word(a.product+' ×'+qty,x+23,-224,107,18,qty?milk:brown);
            ui.word(qty?'出售 +'+qty*a.sell+' ›':'单价 '+a.sell+' 金币',x+23,-254,107,15,qty?gold:ink);
            if(qty)ui.area('ranch-product-'+i,x,-240,164,82,()=>this.ask(ui,'sellProduct',i));
        }
    }

    private ask(ui:FarmUI,kind:Trade,i:number){
        const a=LIVESTOCK[i],qty=penOf(ui.me,i).stock;
        const terms=kind==='adopt'?{cost:a.cost}:kind==='feedAnimal'?{qty:1}:{qty,cost:qty*a.sell};
        this.scene.stopFlights();
        this.offer={kind,i,action:{type:kind,slot:i,quote:ranchQuote(ui.me,i,ui.now),...terms}};
    }
    drawer(ui:FarmUI){
        const offer=this.offer;
        if(!offer)return;
        const {kind,i,action}=offer,{g,me,now}=ui,a=LIVESTOCK[i];
        const buy=kind==='adopt',feed=kind==='feedAnimal',crop=CROPS[a.feed];
        const missing=buy?Math.max(0,a.cost-me.coins):0;
        const stale=ranchQuote(me,i,now)!==action.quote;
        // Keep confirmation outside the original animal / product hit band.
        const dy=buy||feed?-107:0;
        ui.modal(dy-27,266,()=>this.reset());
        plaque(ui,0,dy-27,353,266);
        const title=buy?'领养'+a.name:feed?'给'+a.name+'喂食':'出售'+a.product+' ×'+action.qty;
        ui.word(title,0,dy+70,310,23,brown);
        if(buy)animalArt(g,-105,dy,i,92);
        else if(feed)cropIcon(g,-108,dy,a.feed,72);
        else productArt(g,-108,dy+1,i,78);
        const first=buy?'每次喂'+crop.name+' ×1':feed?'用掉'+crop.name+' ×1':'单价 '+a.sell+' 金币';
        const second=buy||feed?minutes(i)+'后收'+a.product+' ×1':'共得 '+action.cost+' 金币';
        ui.word(first,47,dy+21,207,18);ui.word(second,47,dy-12,207,17,brown);
        const tip=stale?'库存或日期已更新，请重新确认':missing?'领养需 '+a.cost+' 金币，还差 '+missing+' 金币':
            buy?'余额 '+me.coins+' 金币，领养后剩 '+(me.coins-a.cost)+' 金币':
            feed?'余粮 '+spareFeed(me,i,now)+' 个，订单食材已留好':'出售后余额 '+(me.coins+(action.cost??0))+' 金币';
        ui.word(tip,0,dy-59,311,16,stale||missing?'#A83923':green);
        const disabled=stale||!!missing;
        ui.button('取消',stale?0:-106,dy-109,stale?194:96,()=>this.reset(),gold,55,18,'','ranch-cancel');
        if(disabled){
            if(missing&&!stale)ui.button('去仓库卖菜 ›',53,dy-109,196,()=>ui.change('stock'),green,55,18,'','ranch-warehouse');
            return;
        }
        const label=buy?'领养 · '+a.cost+' 金币':feed?'喂'+crop.name+' ×1':'卖出 +'+action.cost+' 金币';
        ui.button(label,53,dy-109,196,()=>{
            if(this.offer!==offer)return;
            this.reset();
            if(ui.play(action)){
                if(buy)ui.change('ranch');
                if(buy||feed)this.scene.react(i);
            }
        },green,55,18,'','ranch-confirm');
    }
}
