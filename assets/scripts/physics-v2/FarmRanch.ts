import type {Node} from 'cc';
import {toolArt} from './FarmTools';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {Pasture,pens} from './FarmPasture';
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
    constructor(parent:Node,overlay:Node,refresh:()=>void){this.scene=new Pasture(parent,overlay,refresh);}
    shadeBadges(y:number,h:number){this.scene.shadeBadges(y,h);}
    clearBadges(){this.scene.clearBadges();}
    dispose(){this.scene.dispose();}
    private assembled(ui:FarmUI){
        if(this.scene.ready)return true;
        if(!this.scene.error)this.scene.load();
        plaque(ui,0,0,249,104);
        if(this.scene.error)ui.button('重试加载牧场',0,0,213,()=>this.scene.load(),green,55,18,'','ranch-retry');
        else ui.word('正在准备牧场…',0,0,220,19,brown);
        return false;
    }
    get ready(){return this.scene.ready;}
    get open(){return !!this.offer;}
    stopFlights(){this.scene.stopFlights();}
    reset(){this.offer=null;}
    hide(){this.scene.hide();}
    tick(dt:number){this.scene.tick(dt);}

    // Two adjacent stalls on the animal side of the existing shop.
    market(ui:FarmUI){
        if(!this.assembled(ui))return;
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
            this.scene.portrait(x,81-(ui.pressed===id?4:0),i,119);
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

        ui.button('去牧场看看  ›',0,-242,251,()=>ui.change('ranch'),gold,56,19,'','market-ranch');
    }

    draw(ui:FarmUI){
        const {g,me,now}=ui;
        if(!this.assembled(ui))return;
        this.scene.show(me,now);
        plaque(ui,0,287,178,48,'#FFEDAE');
        for(const x of [-73,73]){
            dot(g,x,286,4,brown);dot(g,x-1,287,2,'#FFDA65');
        }
        ui.word('奶家牧场',0,288,138,23,brown);
        for(const [i,a] of LIVESTOCK.entries()){
            const p=penOf(me,i),x=i?-99:64,y=i?-64:195;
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
            const {x:ax,y:feet}=pens[i];
            if(!p.owned){
                const at=feet+39;
                oval(g,ax,feet,28,6,'#526814',113);
                ui.box(ax,at-23,12,35,brown,4);
                dot(g,ax,at+5,37,brown);dot(g,ax,at+7,35,'#FFD477');
                dot(g,ax,at+7,31,milk);
                this.scene.portrait(ax-2,at+8,i,58);
                if(!locked){
                    dot(g,ax+26,at-18,15,milk);dot(g,ax+26,at-18,13,green);
                    ui.box(ax+26,at-18,14,3,milk,1);ui.box(ax+26,at-18,3,14,milk,1);
                }
            }
            // One contextual action on the grass, leaving the doorway visible.
            // The same gesture works on the animal, sign or button.
            if(!p.owned){
                plaque(ui,x,y,150,102);
                ui.word(a.name,x-37,y+23,66,18);
                toolArt(g,'coin',x+9,y+24,24);
                ui.word(String(a.cost),x+42,y+24,55,18,brown);
                if(locked)ui.word(a.level+' 级解锁',x,y-17,126,17,brown);
                else ribbon(ui,'去领养 ›',x,y-17,129,false);
            }else if(waiting){
                const secs=Math.ceil((p.readyAt-now)/1000);
                plaque(ui,x,y,144,72);
                productArt(g,x-42,y+6,i,33);
                ui.word(Math.floor(secs/60)+':'+('0'+secs%60).slice(-2),x+18,y+7,87,19);
                ui.box(x,y-15,112,9,'#DDC898',4);
                const amount=112*Math.max(0,1-secs/a.time);
                if(amount>2)ui.box(x-56+amount/2,y-15,amount,9,'#67AC53',Math.min(4,amount/2));
            }else if(done){
                plaque(ui,x,y,146,66);
                productArt(g,x-48,y,i,44);
                ribbon(ui,'收'+a.product,x+21,y,87);
            }else{
                const label=spare?'喂'+crop.name+' ×1':ingredientButton(ingredient(me,{i:a.feed,qty:goal},now),now);
                plaque(ui,x,y,154,102);
                cropIcon(g,x-51,y+23,a.feed,29);
                ui.word(!spare&&me.stock[a.feed]?'已全部预留':crop.name+'余粮 '+spare,x+15,y+23,102,15,brown);
                ribbon(ui,label,x,y-17,132,spare>0);
            }
            ui.area('ranch-pen-'+i,ax,feet+(i?62:51),i?152:132,i?149:124,visit);
            ui.area('ranch-action-'+i,x,y,158,!p.owned||(!done&&!waiting)?111:82,visit);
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
        if(buy)this.scene.portrait(-105,dy,i,103);
        else if(feed)cropIcon(g,-108,dy,a.feed,72);
        else productArt(g,-108,dy+1,i,78);
        const spare=spareFeed(me,i,now);
        const first=buy?'每次喂'+crop.name+' ×1':feed?crop.name+'余粮 '+spare+' → '+Math.max(0,spare-1):
            action.qty===1?'':'每份 '+a.sell+' 金币';
        const second=buy||feed?minutes(i)+'后收'+a.product+' ×1':'出售后余额 '+(me.coins+(action.cost??0))+' 金币';
        if(first)ui.word(first,47,dy+21,207,18);
        ui.word(second,47,dy+(first?-12:1),207,17,brown);
        const tip=stale?'库存已更新，请重新确认':missing?'领养需 '+a.cost+' 金币，还差 '+missing+' 金币':
            buy?'余额 '+me.coins+' → '+(me.coins-a.cost)+' 金币':
            feed&&spare<me.stock[a.feed]?'不动用预留食材':'';
        if(tip)ui.word(tip,0,dy-59,311,16,stale||missing?'#A83923':green);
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
