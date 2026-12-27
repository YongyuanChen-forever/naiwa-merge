import {GROWTH_RULES} from './FarmCatalog';
import {taskSign} from './FarmTasks';
import type {Node} from 'cc';
import {toolArt} from './FarmTools';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {Pasture,pens,productSpot,pastures,regionOf,berth} from './FarmPasture';
import {cropIcon} from './FarmCrops';
import type {FarmUI} from './FarmUI';
import {ranchOpen,CROPS,LIVESTOCK,penOf,spareFeed,reservedStock,ranchQuote,sellableProduct,husbandry,type Action,type Farm} from './FarmCore';
import {ingredient,ingredientButton} from './FarmIngredients';

const milk='#FFFBE6',brown='#6F361D',green='#287554',gold='#FFD46A',ink='#214D39';
type Trade='adopt'|'feedAnimal'|'sellProduct';
interface Offer {kind:Trade;i:number;action:Action;guide:boolean}
const sectionSize=2,shopSections=Math.ceil(LIVESTOCK.length/sectionSize);
const gateCrop=CROPS.findIndex(c=>c.id===GROWTH_RULES.ranchGate);
const firstPen=LIVESTOCK.findIndex(a=>a.id==='hen');
const minutes=(i:number)=>LIVESTOCK[i].time/60+' 分钟';

function lock(f:Farm,i:number){
    const a=LIVESTOCK[i],herd=husbandry(f);
    if(herd.level<a.herd&&f.level<a.level)return '种植 '+a.level+'  畜牧 '+a.herd;
    if(herd.level<a.herd)return '畜牧 '+a.herd+' 级解锁';
    return f.level<a.level?'种植 '+a.level+' 级解锁':'';
}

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
    readonly scene:Pasture;
    private shopPage=0;
    private region=0;
    private focusSlot=-1;
    private focusTime=0;
    private offer:Offer|null=null;
    constructor(parent:Node,overlay:Node,private readonly refresh:()=>void){
        this.scene=new Pasture(parent,overlay,refresh);
    }
    get marketFirst(){return this.shopPage*sectionSize;}
    portrait(id:number,x:number,y:number,size:number){
        if(!LIVESTOCK[id])return false;
        if(!this.scene.ready){
            if(!this.scene.error)this.scene.load();
            return false;
        }
        this.scene.portrait(x,y,id,size);
        return true;
    }
    focus(slot:number){
        if(!LIVESTOCK[slot])return;
        this.shopPage=Math.floor(slot/sectionSize);this.region=regionOf(slot);
        this.focusSlot=slot;this.focusTime=1.8;
    }
    shadeBadges(y:number,h:number){this.scene.shadeBadges(y,h);}
    clearBadges(){this.scene.clearBadges();}
    dispose(){this.scene.dispose();}
    private selector(ui:FarmUI){
        const y=-202;
        plaque(ui,0,y,309,53,'#FFE7AD');
        if(shopSections>2){
            const pair=LIVESTOCK.slice(this.marketFirst,this.marketFirst+sectionSize);
            ui.word(pair.map(a=>a.name).join(' · ')+'   '+(this.shopPage+1)+'/'+shopSections,0,y,182,16,brown);
            for(const step of [-1,1]){
                const page=this.shopPage+step;
                if(page<0||page>=shopSections)continue;
                const x=step*119;
                ui.box(x,y+1,53,39,green,12);ui.word(step<0?'‹':'›',x,y+2,43,27,milk);
                ui.area('market-zone-'+page,x,y,62,56,()=>{this.shopPage=page;});
            }
            return;
        }
        for(const j of [0,1]){
            const on=j===this.shopPage,x=j?74:-74;
            if(on)ui.box(x,y+1,146,41,green,13);
            productArt(ui.g,x-49,y+1,j*sectionSize,30);
            ui.word(j?'鸭塘羊圈':'鸡舍牛棚',x+9,y+1,92,18,on?milk:brown);
            const ready=ui.me.ranch?.pens.some((p,i)=>Math.floor(i/sectionSize)===j&&p.readyAt&&p.readyAt<=ui.now);
            if(ready&&!on){
                dot(ui.g,x+61,y+11,10,milk);
                toolArt(ui.g,'check',x+61,y+11,18);
            }
            if(!on)ui.area('market-zone-'+j,x,y,148,54,()=>{this.shopPage=j;});
        }
    }
    private switchPasture(ui:FarmUI){
        if(pastures.length<=1)return;
        const page=(this.region+1)%pastures.length;
        const ready=pastures[page].slots.find(i=>{
            const at=penOf(ui.me,i).readyAt;
            return at>0&&at<=ui.now;
        });
        plaque(ui,121,279,122,47);
        ui.word('牧区 '+(this.region+1)+'/'+pastures.length+' ›',121,279,113,17,brown);
        if(ready!==undefined)toolArt(ui.g,'check',168,296,22);
        ui.area('pasture-page-'+page,121,279,122,56,()=>{
            this.scene.stopFlights();this.region=page;this.focusSlot=-1;
        });
    }
    private preview(ui:FarmUI){
        // No empty-pen purchase hit boxes exist before the gate opens.
        const {g}=ui;
        plaque(ui,0,-42,299,230);
        ui.word('后山牧场',0,41,171,22,ink);
        dot(g,-101,41,15,'#F5CF8A');dot(g,101,41,15,'#F5CF8A');
        productArt(g,-101,41,firstPen,28);productArt(g,101,41,1,28);
        ui.box(0,-26,256,75,'#F3EAC4',17);
        cropIcon(g,-89,-25,gateCrop,53);
        ui.word('收完'+CROPS[gateCrop].name+'开放',28,-25,166,22,brown);
        ui.button('去做种植任务  ›',0,-105,221,ui.ranchLocked,green,54,18,'','ranch-locked');
    }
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
    reset(){this.offer=null;this.focusSlot=-1;}
    hide(){this.scene.hide();}
    tick(dt:number,buttons?:{id:string;x:number;y:number}[]){
        this.scene.tick(dt);
        if(!buttons||!this.ready)return;
        if(this.focusSlot>=0&&(this.focusTime-=dt)<=0){
            this.focusSlot=-1;
            this.refresh();
            return;
        }
        for(const i of pastures[this.region].slots){
            const key='ranch-pen-'+i;
            for(const b of buttons)if(b.id===key){
                const at=this.scene.hitCenter(i);
                b.x=at.x;b.y=at.y+pens[i].w*.48;
                break;
            }
        }
    }

    // Two adjacent stalls on the animal side of the existing shop.
    market(ui:FarmUI){
        if(!ranchOpen(ui.me)){this.preview(ui);return;}
        this.selector(ui);
        if(!this.assembled(ui))return;
        const {g,me}=ui;
        for(let local=0;local<sectionSize;local++){
            const i=this.marketFirst+local,a=LIVESTOCK[i];
            if(!a)continue;
            const x=local?83:-83,p=penOf(me,i),id='market-animal-'+i;
            const locked=lock(me,i);
            ui.box(x,-9,160,302,'#4B271B',55);
            ui.box(x,-7,153,295,'#DE9241',51);
            ui.box(x,-6,144,287,'#9D5129',47);
            ui.box(x,19,136,232,local?'#A2DFD1':'#FFE99E',43);
            // A hay bed sits behind each animal. The feed and product tags
            // share the same price and duration definitions as the transaction.
            oval(g,x,27,68,26,'#DC923A');oval(g,x,33,67,22,'#FFC855');
            for(let k=-3;k<=3;k++)oval(g,x+17*k,30+(k%2)*6,12,5,'#FFE590');
            this.scene.portrait(x,81-(ui.pressed===id?4:0),i,119);
            ui.box(x,10,127,32,local?'#235D5C':'#A2451C',11);
            ui.word(a.name,x,10,120,20,milk);
            ui.box(x,-50,143,83,milk,9);
            cropIcon(g,x-41,-33,a.feed,32);
            ui.word(CROPS[a.feed].name+' ×1',x+17,-33,91,16,brown);
            productArt(g,x-41,-69,i,33);
            ui.word(a.time/60+'分钟 · '+a.product,x+17,-69,95,16);
            if(locked){
                ui.box(x,-122,136,43,'#574735',13);
                ui.word(locked,x,-122,128,16,milk);
            }else if(p.owned){
                toolArt(g,'check',x-39,-120,26);
                ui.word('已领养',x+12,-121,96,18,milk);
            }else ribbon(ui,'领养 '+a.cost+' 金币',x,-122,136);
            ui.area(id,x,-5,161,302,()=>{
                if(locked){ui.levels();return;}
                if(p.owned)ui.findProduct(i);else this.ask(ui,'adopt',i);
            });
        }
        ui.box(0,-164,365,19,brown,7);ui.box(0,-159,363,13,'#F8AE51',5);
        ui.box(0,-155,355,3,'#FFEF9C',1);

        ui.button('去牧场看看  ›',0,-263,251,()=>{this.region=regionOf(this.marketFirst);ui.change('ranch');},gold,49,18,'','market-ranch');
    }

    draw(ui:FarmUI){
        const {g,me,now}=ui;
        if(!this.assembled(ui))return;
        this.scene.show(me,now,this.region);
        if(!ranchOpen(me)){this.preview(ui);return;}
        this.switchPasture(ui);
        taskSign(ui,0,279,true);
        const reserved=reservedStock(me,now);
        for(const i of pastures[this.region].slots){
            const local=berth(i),a=LIVESTOCK[i],p=penOf(me,i),x=local%2?105:-105,y=local<2?76:-119;
            const waiting=p.readyAt>now,done=!!p.readyAt&&!waiting;
            const crop=CROPS[a.feed],spare=spareFeed(me,i,now);
            const locked=lock(me,i),goal=reserved[a.feed]+1;
            const collect={type:'collectAnimal',slot:i,quote:ranchQuote(me,i,now)};
            const visit=()=>{
                if(!p.owned){
                    if(locked)ui.levels();
                    else if(i===firstPen&&!me.ranch?.pens.some(p=>p.owned))this.ask(ui,'adopt',i,true);
                    else {this.shopPage=Math.floor(i/sectionSize);ui.change('animals');}
                }else if(done){
                    if(ui.play(collect))this.scene.collect(i);
                }else if(waiting){this.scene.react(i);ui.tip('吃饱啦，等一会儿来收'+a.product);}
                else if(spare)this.ask(ui,'feedAnimal',i);
                else ui.findIngredient(a.feed,goal);
            };
            const {x:ax,y:feet}=this.scene.hitCenter(i);
            if(!p.owned){
                const at=feet+36;
                oval(g,ax,feet,24,5,'#526814',113);
                ui.box(ax,at-22,11,32,brown,4);
                dot(g,ax,at+3,32,brown);dot(g,ax,at+5,30,'#FFD477');
                dot(g,ax,at+5,27,milk);
                this.scene.portrait(ax-1,at+5,i,51);
                if(!locked){
                    dot(g,ax+23,at-14,14,milk);dot(g,ax+23,at-14,12,green);
                    ui.box(ax+23,at-14,14,3,milk,1);ui.box(ax+23,at-14,3,14,milk,1);
                }
            }
            // Keep the active target on the rail. The doorway and the entire
            // walking route stay clear even when every pen needs attention.
            if(this.focusSlot===i)ui.box(x,y-1,156,62,'#FFF895',20);
            if(!p.owned){
                if(locked){
                    plaque(ui,x,y,143,49,'#FCEDC7');
                    ui.word(a.name,x,y+10,116,16,brown);
                    ui.word(locked,x,y-8,124,14,brown);
                }else{
                    plaque(ui,x,y,143,47,gold);
                    ui.word('领养'+a.name,x-27,y+1,77,17,brown);
                    toolArt(g,'coin',x+23,y+1,21);
                    ui.word(String(a.cost),x+47,y+1,35,16,brown);
                }
            }else if(waiting){
                const secs=Math.ceil((p.readyAt-now)/1000);
                plaque(ui,x,y,121,48);
                productArt(g,x-34,y+3,i,30);
                ui.word(Math.floor(secs/60)+':'+('0'+secs%60).slice(-2),x+16,y+5,64,18);
                ui.box(x+12,y-10,64,6,'#DDC898',3);
                const amount=64*Math.max(0,1-secs/a.time);
                if(amount>2)ui.box(x-20+amount/2,y-10,amount,6,'#67AC53',Math.min(3,amount/2));
            }else if(done){
                plaque(ui,x,y,130,49,green);
                productArt(g,x-38,y+1,i,36);
                ui.word(a.collectLabel,x+17,y+1,76,19,milk);
            }else{
                const label=spare?'喂'+crop.name+' ×1':ingredientButton(ingredient(me,{i:a.feed,qty:goal},now),now);
                const held=!spare&&me.stock[a.feed]>0;
                plaque(ui,x,y,143,held?51:47,spare?milk:gold);
                cropIcon(g,x-47,y+1,a.feed,30);
                if(held)ui.word(crop.name+'已预留',x+16,y+10,92,14,brown);
                ui.word(label,x+16,y+(held?-8:1),94,held?16:17,spare?ink:brown);
            }
            ui.area('ranch-pen-'+i,ax,feet+pens[i].w*.48,pens[i].w+15,pens[i].w+10,visit);
            ui.area('ranch-action-'+i,x,y,150,63,visit);
        }
        this.tray(ui);
    }
    private tray(ui:FarmUI){
        const {g,me}=ui;
        if(!me.ranch?.pens.some(p=>p.owned)&&pastures[this.region].slots.includes(firstPen)){
            const hen=LIVESTOCK[firstPen];
            plaque(ui,0,-238,354,103);
            this.scene.portrait(-129,-234,firstPen,78);
            ui.word(hen.name,-36,-218,91,20,ink);
            cropIcon(g,-67,-252,hen.feed,32);
            ui.word(CROPS[hen.feed].name+' ×1',-13,-251,74,16,brown);
            ribbon(ui,'领养 '+hen.cost+' 金币',101,-237,125);
            ui.area('ranch-first',101,-237,131,65,()=>this.ask(ui,'adopt',firstPen,true));
            return;
        }
        plaque(ui,0,-238,364,106,'#FFE5A1');
        for(const i of pastures[this.region].slots){
            const {x,y}=productSpot(i),a=LIVESTOCK[i];
            const qty=penOf(me,i).stock,free=sellableProduct(me,i,ui.now);
            ui.box(x,-237,83,87,free?green:'#FFF7D8',11);
            productArt(g,x,y,i,39);
            ui.word(a.product+' ×'+qty,x,-245,78,16,free?milk:brown);
            const label=!qty?'单价 '+a.sell+' 金币':!free?'预留 · 餐单 ›':(free<qty?'卖余量 +':'出售 +')+free*a.sell;
            ui.word(label,x,-266,78,14,free?gold:ink);
            if(qty&&!free)ui.area('ranch-menu-'+i,x,-237,86,94,()=>ui.change('meals'));
            else ui.area('ranch-product-'+i,x,-237,86,94,()=>{
                if(free)this.ask(ui,'sellProduct',i);
                else ui.tip('还没有'+a.product+'，去看看'+a.name+'吧');
            });
        }
    }

    private ask(ui:FarmUI,kind:Trade,i:number,guide=false){
        const a=LIVESTOCK[i],qty=sellableProduct(ui.me,i,ui.now);
        const terms=kind==='adopt'?{cost:a.cost}:kind==='feedAnimal'?{qty:1}:{qty,cost:qty*a.sell};
        this.scene.stopFlights();
        this.offer={kind,i,guide,action:{type:kind,slot:i,quote:ranchQuote(ui.me,i,ui.now),...terms}};
    }
    drawer(ui:FarmUI){
        const offer=this.offer;
        if(!offer)return;
        const {kind,i,action}=offer,{g,me,now}=ui,a=LIVESTOCK[i];
        const buy=kind==='adopt',feed=kind==='feedAnimal',crop=CROPS[a.feed];
        const missing=buy?Math.max(0,a.cost-me.coins):0;
        const stale=ranchQuote(me,i,now)!==action.quote;
        // Keep confirmation outside the original animal / product hit band.
        const dy=offer.guide||feed&&berth(i)<2?96:buy||feed?-107:0;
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
            feed&&spare<me.stock[a.feed]?'不动用预留食材':
            !feed&&penOf(me,i).stock>(action.qty??0)?'已为餐单留好'+a.product:'';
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
                if(buy){this.region=regionOf(i);ui.change('ranch');}
                if(buy||feed)this.scene.react(i);
            }
        },green,55,18,'','ranch-confirm');
    }
}
