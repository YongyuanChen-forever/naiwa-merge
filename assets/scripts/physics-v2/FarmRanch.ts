import {speciesFamiliarity,type Familiarity} from './FarmFriendship';
import {GROWTH_RULES} from './FarmCatalog';
import {taskSign} from './FarmTasks';
import type {Node} from 'cc';
import {toolArt} from './FarmTools';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {Pasture,pens,lawn} from './FarmPasture';
import {cropIcon} from './FarmCrops';
import type {FarmUI} from './FarmUI';
import {ranchOpen,CROPS,LIVESTOCK,penOf,spareFeed,reservedStock,ranchQuote,houseOf,upgradeAction,upgradeCost,canGraze,grassState,type House,type Ration,barnLimit,barnStep,husbandry,type Action,type Farm} from './FarmCore';
import {glyph} from './FarmGlyphs';

const milk='#FFFBE6',brown='#6F361D',green='#287554',gold='#FFD46A',ink='#214D39';
type Trade='adopt'|'feedAnimal';
interface Offer {kind:Trade;i:number;action:Action}
const sectionSize=2,shopSections=Math.ceil(LIVESTOCK.length/sectionSize);
const gateCrop=CROPS.findIndex(c=>c.id===GROWTH_RULES.ranchGate);
const firstPen=LIVESTOCK.findIndex(a=>a.id==='hen');
const apiary=LIVESTOCK.findIndex(a=>a.id==='bee');
const minutes=(i:number)=>LIVESTOCK[i].time/60+' 分钟';

function requirements(f:Farm,i:number){
    const a=LIVESTOCK[i],level=husbandry(f).level,rows:string[]=[];
    if(f.level<a.level)rows.push('种植 '+f.level+' 级 → '+a.level+' 级');
    if(level<a.herd)rows.push('畜牧 '+level+' 级 → '+a.herd+' 级');
    return rows;
}
function padlock(ui:FarmUI,x:number,y:number){
    ui.box(x,y+5,16,16,brown,8);ui.box(x,y+5,9,10,milk,5);
    ui.box(x,y-4,23,17,brown,5);ui.box(x,y-3,19,13,gold,4);
    dot(ui.g,x,y-2,2.5,brown);ui.box(x,y-5,3,5,brown,1);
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
    private room:House|null=null;
    private door=false;
    private plan:Action|null=null;
    private grazers=false;
    private selected=-1;
    private away=-1;
    private readonly targets=new Map<string,number>();
    private spawnY=0;
    private cameraDown:{x:number;y:number;cx:number;cy:number;drag:boolean}|null=null;
    overview(){this.scene.camera.home();this.room=this.plan=null;this.door=false;this.grazers=false;this.focusSlot=-1;this.cameraDown=null;}
    startPan(p:{x:number;y:number}){
        const c=this.scene.camera;
        if(!this.room&&!this.door&&c.zoom>1&&p.y<225&&p.y> -286)this.cameraDown={...p,cx:c.x,cy:c.y,drag:false};
    }
    movePan(p:{x:number;y:number}){
        const a=this.cameraDown;
        if(!a)return false;
        const dx=p.x-a.x,dy=p.y-a.y;
        if(!a.drag&&Math.hypot(dx,dy)<13)return false;
        a.drag=true;this.scene.camera.pan(a.cx+dx,a.cy+dy);
        return true;
    }
    clearPan(){this.cameraDown=null;}
    private focusSlot=-1;
    private lastAnimal=-1;
    taskAnimal(me:Farm){
        return this.lastAnimal>=0&&penOf(me,this.lastAnimal).owned?this.lastAnimal:-1;
    }
    private focusTime=0;
    private offer:Offer|null=null;
    private lockedSlot:number|null=null;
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
    focus(slot:number,settle=2){
        if(!LIVESTOCK[slot])return;
        this.shopPage=Math.floor(slot/sectionSize);this.selected=slot;
        this.room=this.plan=null;this.door=false;this.grazers=false;
        if(pens[slot].placed){
            this.scene.camera.focus(this.scene.hitCenter(slot));this.scene.stop(slot,settle);
        }else this.scene.camera.home();
        this.lastAnimal=this.focusSlot=slot;this.focusTime=2;
    }
    shadeBadges(y:number,h:number){this.scene.shadeBadges(y,h);}
    clearBadges(){this.scene.clearBadges();}
    dispose(){this.scene.dispose();}
    private selector(ui:FarmUI){
        const y=-202;
        plaque(ui,0,y,330,53,'#FFE7AD');
        const pair=LIVESTOCK.slice(this.marketFirst,this.marketFirst+sectionSize);
        ui.word(pair.map(a=>a.name).join(' · ')+'   '+(this.shopPage+1)+'/'+shopSections,0,y,196,16,brown);
        for(const step of [-1,1]){
            const page=this.shopPage+step;
            if(page<0||page>=shopSections)continue;
            const x=step*128;
            ui.box(x,y+1,53,39,green,12);ui.word(step<0?'‹':'›',x,y+2,43,27,milk);
            ui.area('market-zone-'+page,x,y,62,55,()=>{this.shopPage=page;this.selected=-1;});
        }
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
    prepare(){this.scene.welcome();this.scene.load();}
    get prepared(){return this.scene.ready||this.scene.error;}
    get ready(){return this.scene.ready;}
    get open(){return this.door||!!this.offer||this.lockedSlot!=null;}
    stopFlights(){this.scene.stopFlights();}
    reset(){this.grazers=false;this.room=this.plan=null;this.door=false;this.offer=null;this.lockedSlot=null;this.focusSlot=-1;}
    hide(){this.scene.hide();}
    hit<T extends {id:string;x:number;y:number;w:number;h:number}>(p:{x:number;y:number},buttons:T[]){
        // Preserve the down-time slot. A visible product takes precedence over
        // the character below, then resolve overlapping bodies by foot depth.
        let body:T|undefined,bubble:T|undefined,other:T|undefined,depth=Infinity,nearest=24;
        for(const b of buttons){
            if(Math.abs(p.x-b.x)>b.w/2||Math.abs(p.y-b.y)>b.h/2)continue;
            const i=this.targets.get(b.id);
            if(i===undefined){
                if(b.id==='barn-blank'||b.id==='barn-grass'||b.id==='barn-small'||b.id==='barn-large'||b.id==='barn-door'){
                    other=other??b;continue;
                }
                return b;
            }
            const distance=Math.hypot(p.x-b.x,p.y-b.y);
            if(b.id.startsWith('ranch-bubble')){
                if(distance<=nearest){nearest=distance;bubble=b;}
                continue;
            }
            if(distance>b.w*.58)continue;
            // The transparent fringe of a foreground sprite must never
            // steal a tap on the exposed centre of the animal behind it.
            const y=this.scene.hitCenter(i).y+(distance>b.w*.4?400:0);
            if(y<depth){body=b;depth=y;}
        }
        return bubble??body??other;
    }
    press(id:string){
        const slot=this.targets.get(id);
        if(slot!==undefined)this.scene.stop(slot,1.1);
    }
    tick(dt:number,buttons?:{id:string;x:number;y:number}[]){
        if(!dt||!buttons||!this.ready)return;
        this.scene.tick(dt);
        if(this.room)return;
        if(this.focusSlot>=0&&(this.focusTime-=dt)<=0){this.focusSlot=-1;this.refresh();return;}
        let away=-1;
        for(const b of buttons){
            const i=this.targets.get(b.id);if(i===undefined)continue;
            const q=this.scene.bounds(i),bubble=b.id.startsWith('ranch-bubble');
            const center=Math.abs(q.x)<=194&&q.y<=229&&q.y>= -274;
            b.x=q.visible&&(!bubble||center)?(bubble?q.bx:q.x):10000;
            b.y=bubble?q.by:q.y;
            if(bubble&&!center&&this.scene.readyForPickup(i)&&away<0)away=i;
        }
        if(away!==this.away){this.away=away;this.refresh();}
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
            const large=houseOf(i)==='large';
            const locked=!p.owned&&requirements(me,i).length>0;
            ui.box(x,-9,160,302,this.selected===i?'#FFE76A':'#4B271B',55);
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
            if(large)glyph(g,0,x-48,-33,32);
            else cropIcon(g,x-41,-33,a.feed,32);
            ui.word((large?'草或':'')+CROPS[a.feed].name+' ×1',x+18,-33,104,16,brown);
            productArt(g,x-41,-69,i,33);
            ui.word(a.time/60+'分 · '+a.product,x+17,-69,99,16);
            if(locked){
                ui.box(x,-122,136,43,'#F2DFB1',13);
                padlock(ui,x-43,-122);
                ui.word('查看条件',x+12,-122,92,17,brown);
            }else if(p.owned){
                toolArt(g,'check',x-39,-120,26);
                ui.word('已领养',x+12,-121,96,18,milk);
            }else ribbon(ui,me.houses[houseOf(i)]<barnStep(i)?'去扩建':'领养 '+a.cost+' 金币',x,-122,136);
            ui.area(id,x,-5,161,302,()=>{
                if(locked){this.inspect(i);return;}
                if(p.owned)ui.findProduct(i);
                else if(me.houses[houseOf(i)]<barnStep(i)){ui.change('ranch');this.openHouse(ui,houseOf(i),i);}
                else {this.spawnY=0;this.ask(ui,'adopt',i);}
            });
        }
        ui.box(0,-164,365,19,brown,7);ui.box(0,-159,363,13,'#F8AE51',5);
        ui.box(0,-155,355,3,'#FFEF9C',1);

        ui.button('去牧舍  ›',0,-265,251,()=>{
            this.overview();ui.change('ranch');
        },gold,58,18,'','market-ranch');
    }
    private openHouse(ui:FarmUI,h:House,i=-1){
        this.overview();
        this.room=h;this.selected=i;
        this.plan=upgradeAction(ui.me,h);
        this.scene.camera.room(h);this.scene.stopFlights();
    }
    private model(ui:FarmUI,h:House){
        const {me}=ui,small=h==='small',from=me.houses[h],to=from+1;
        const guests=LIVESTOCK.filter(a=>houseOf(a.slot)===h);
        const next=guests.find(a=>barnStep(a.slot)===to);
        const visit=(i:number)=>{
            this.shopPage=Math.floor(i/sectionSize);this.selected=i;
            this.overview();ui.change('animals');
        };
        const can=to<=barnLimit(me,h),cost=upgradeCost(h,to);
        const forHive=small&&this.selected===apiary&&!!next;
        const title=forHive?'小舍 '+from+' 级 · '+barnStep(apiary)+' 级开蜂箱':(small?'小':'大')+'动物舍 · '+from+' 级';
        plaque(ui,0,-148,356,282);
        ui.word(title,0,-36,230,21,brown);
        const available=guests.filter(a=>barnStep(a.slot)<=from);
        available.forEach((a,j)=>{
            const x=(j-(available.length-1)/2)*80,i=a.slot;
            dot(ui.g,x,28,30,brown);dot(ui.g,x,29,28,milk);
            if(i===apiary)cropIcon(ui.g,x,31,a.feed,46);
            else this.scene.portrait(x,32,i,54);
            if(penOf(me,i).owned){
                dot(ui.g,x+20,10,11,green);toolArt(ui.g,'check',x+20,10,18);
            }else ui.word('+',x+22,10,25,23,green);
            ui.area('build-guest-'+i,x,29,76,65,()=>{
                if(!penOf(me,i).owned)visit(i);
                else if(i===apiary)ui.findProduct(i);
                else this.focus(i);
            });
        });
        const close=()=>this.overview();
        const target=available.find(a=>a.slot===this.selected)??available.find(a=>!penOf(me,a.slot).owned)??available[available.length-1];
        if(next){
            this.scene.preview(h,to,-101,-107,103);
            if(next.slot===apiary)cropIcon(ui.g,-7,-101,next.feed,63);
            else this.scene.portrait(-7,-103,next.slot,82);
            const change=small?['干草窝','谷物箱','田边蜂箱']:['木食槽','干草捆','麦穗架'];
            ui.word(change[to-2],102,-80,134,18,brown);
            ui.word(next.name+'另付 '+next.cost,102,-115,132,16,green);
            const left=me.coins-cost,more=next.cost-left;
            const stale=this.plan?.quote!==upgradeAction(me,h).quote;
            ui.word(stale?'报价变化，请重新打开':!can?'扩建 '+cost+' · 种植 '+next.level+' 级 · 畜牧 '+next.herd+' 级':left<0?'扩建 '+cost+' · 还差 '+(-left)+' 金币':
                '扩建后余 '+left+(more>0?' · 领养还差 '+more:' 金币'),0,-163,322,17,brown);
            ui.button(penOf(me,target.slot).owned?'查看住户':'看'+target.name,-97,-236,118,()=>visit(target.slot),gold,57,18,'','build-shop');
            if(stale)ui.button('返回',71,-236,167,close,green,57,18,'','build-close');
            else if(!can)ui.button('查看等级',71,-236,167,ui.levels,green,57,18,'','build-levels');
            else if(left<0)ui.button('去仓库',71,-236,167,()=>ui.change('stock'),green,57,18,'','build-warehouse');
            else ui.button((forHive?'升到 '+to+' 级 · ':'扩建 ')+cost,71,-236,167,()=>{
                if(!this.plan||this.room!==h)return;
                if(ui.play(this.plan)){
                    this.scene.builtRoom(h,to);this.plan=null;
                    if(this.selected<0)this.selected=next.slot;
                    this.shopPage=Math.floor(this.selected/sectionSize);
                    this.overview();
                }
            },green,57,18,'','build-confirm');
        }else{
            this.scene.preview(h,from,0,-107,126);
            ui.word(small?'田边蜂箱 · 已满级':'已满级',0,-166,210,17,green);
            ui.button('查看住户',0,-236,198,()=>visit(target.slot),green,57,18,'','build-shop');
        }
        ui.area('barn-blank',0,124,390,243,close);
    }
    draw(ui:FarmUI){
        const {g,me,now}=ui;
        this.targets.clear();
        if(!this.assembled(ui))return;
        // A task can point at an animal not yet adopted. Show the actual
        // house and its shop shortcut instead of zooming to an empty lawn.
        if(this.focusSlot>=0&&ranchOpen(me)&&!penOf(me,this.focusSlot).owned)
            this.openHouse(ui,houseOf(this.focusSlot),this.focusSlot);
        this.scene.show(me,now,this.room,this.focusSlot,this.grazers);
        if(!ranchOpen(me)){this.preview(ui);return;}
        const cam=this.scene.camera,z=cam.zoom;
        if(ui.returnOrder)ui.button('回订单',-128,279,112,()=>ui.change('stock'),milk,47,17,'order','ranch-order');
        else if(ui.returnMeal)ui.button('回餐单',-128,279,112,()=>ui.change('meals'),milk,47,17,'order','ranch-meal');
        else if(z>1)ui.button('‹ 全景',-128,279,112,()=>this.overview(),milk,47,17,'','barn-home');
        else ui.button('领养',-128,279,112,()=>ui.change('animals'),milk,47,17,'shop','barn-shop');
        taskSign(ui,0,279,true,this.taskAnimal(me));
        ui.button('牧产',129,279,104,ui.showProducts,milk,47,17,'','barn-stock');
        productArt(g,99,280,0,28);
        if(this.room){this.model(ui,this.room);return;}
        // Hit boxes follow the same painting as the floor. Project and clip
        // after panning, including when focused on an animal near a doorway.
        const floor=(id:string,x:number,w:number,open:()=>void)=>{
            const pos=cam.project(x,148),l=Math.max(-194,pos.x-z*w/2),r=Math.min(194,pos.x+z*w/2);
            const b=Math.max(-289,pos.y-46*z),t=Math.min(242,pos.y+46*z);
            if(r-l>12&&t-b>12)ui.area(id,(r+l)/2,(t+b)/2,r-l,t-b,open);
        };
        for(const h of ['small','large'] as const){
            const x=h==='small'?-87:87;
            const first=LIVESTOCK.find(a=>houseOf(a.slot)===h)!;
            if(z===1){
                plaque(ui,x,184,86,34,'#FFE5AC');
                this.scene.portrait(x-25,186,first.slot,36);
                ui.word((h==='small'?'小':'大')+' '+me.houses[h]+' ›',x+13,184,49,16,brown);
            }
            floor('barn-'+h,x,112,()=>this.openHouse(ui,h));
        }
        floor('barn-door',0,62,()=>{this.scene.stopFlights();this.door=true;});
        const grass=grassState(me,now),turf=cam.project(lawn[0]+12,lawn[1]-62);
        if(Math.abs(turf.x)<139&&turf.y> -257&&turf.y<215){
            plaque(ui,turf.x,turf.y,101,42,this.grazers?gold:milk);
            glyph(g,0,turf.x-28,turf.y+1,33);
            ui.word(grass.count+' / '+grass.cap,turf.x+14,turf.y,61,18,green);
            ui.area('barn-grass',turf.x,turf.y+29,112,119,()=>{
                this.grazers=!this.grazers;
                if(this.grazers)ui.tip(!grass.count?this.waitGrass(ui):LIVESTOCK.some(a=>canGraze(me,a.slot,now))?'点一只动物吃草':'暂无动物需要吃草');
            });
        }
        if(this.selected>=0&&z===1&&!penOf(me,this.selected).owned){
            const a=LIVESTOCK[this.selected];
            ui.button('查看'+a.name,-105,-248,160,()=>ui.change('animals'),green,54,18,'','build-shop');
        }
        const herd=LIVESTOCK.filter(a=>pens[a.slot].placed&&penOf(me,a.slot).owned)
            .sort((a,b)=>this.scene.hitCenter(a.slot).y-this.scene.hitCenter(b.slot).y);
        this.away=-1;
        for(const bubble of [true,false])for(const a of herd){
            const i=a.slot,p=penOf(me,i),q=this.scene.bounds(i);
            if(bubble&&p.readyAt>now)continue;
            const id=(bubble?'ranch-bubble-':'ranch-pen-')+i;
            this.targets.set(id,i);
            const size=bubble?46:Math.max(59,q.w*.85);
            const center=Math.abs(q.x)<=194&&q.y<=229&&q.y>= -274;
            if(bubble&&!center&&p.readyAt&&this.away<0)this.away=i;
            ui.area(id,q.visible&&(!bubble||center)?(bubble?q.bx:q.x):10000,bubble?q.by:q.y,size,size,()=>{
                this.visit(ui,i,bubble?q.by:q.y);
            });
        }
        if(this.away>=0){
            ui.box(145,-260,78,53,green,20);productArt(g,133,-260,this.away,38);
            ui.word('›',164,-260,25,25,milk);
            ui.area('barn-ready',145,-260,81,61,()=>this.focus(this.away));
        }
        if(z>1||this.grazers)ui.area('barn-blank',0,-20,390,538,()=>this.overview());
    }
    // A flower plot and a pasture animal use the same quoted transactions.
    // The apiary has no actor, collision body, feed balloon or flight here.
    hive(ui:FarmUI,y:number){
        if(apiary<0||!ranchOpen(ui.me))return;
        if(!penOf(ui.me,apiary).owned){ui.change('animals');this.focus(apiary);return;}
        this.visit(ui,apiary,y);
    }
    bond(i:number,rank:Familiarity,milestone:boolean){
        if(pens[i]?.placed)this.scene.greet(i,rank,milestone);
    }
    private visit(ui:FarmUI,i:number,y:number){
        const {me,now}=ui,p=penOf(me,i),a=LIVESTOCK[i];
        if(!p.owned)return;
        this.lastAnimal=i;this.spawnY=y;this.grazers=false;
        if(p.readyAt&&p.readyAt<=now){
            if(ui.play({type:'collectAnimal',slot:i,quote:ranchQuote(me,i,now)})&&i!==apiary)this.scene.collect(i);
        }else if(p.readyAt){
            if(i!==apiary)this.bond(i,speciesFamiliarity(me,a.id),false);
            const sec=Math.ceil((p.readyAt-now)/1000);
            ui.tip((i===apiary?'采蜜中':a.product)+' · 还需 '+Math.floor(sec/60)+'分'+sec%60+'秒');
        }else if(houseOf(i)==='large'||spareFeed(me,i,now))this.ask(ui,'feedAnimal',i);
        else ui.findIngredient(a.feed,reservedStock(me,now)[a.feed]+1,i);
    }
    private inspect(i:number){
        this.scene.stopFlights();
        this.lockedSlot=i;
    }
    private unlockInfo(ui:FarmUI,i:number){
        const a=LIVESTOCK[i],missing=requirements(ui.me,i);
        ui.modal(0,266,()=>this.reset());
        plaque(ui,0,0,346,266);
        ui.word('领养'+a.name+'的条件',0,93,294,22,brown);
        this.scene.portrait(-102,18,i,108);
        missing.forEach((s,j)=>ui.word(s,52,18+((missing.length-1)/2-j)*39,202,19,ink));
        ui.button('返回',-97,-85,117,()=>this.reset(),gold,56,18,'','levels-close');
        ui.button('查看农牧成长',64,-85,179,()=>{this.reset();ui.levels();},green,56,18,'','ranch-lock-levels');
    }
    private ask(ui:FarmUI,kind:Trade,i:number,ration:Ration=canGraze(ui.me,i,ui.now)?'grass':'crop'){
        const a=LIVESTOCK[i];
        const terms=kind==='adopt'?{cost:a.cost}:{qty:1,ration};
        this.scene.stopFlights();
        this.offer={kind,i,action:{type:kind,slot:i,quote:ranchQuote(ui.me,i,ui.now,ration),...terms}};
    }
    private waitGrass(ui:FarmUI){
        const next=grassState(ui.me,ui.now).nextAt;
        return '牧草还需 '+Math.max(1,Math.ceil((next-ui.now)/60000))+' 分钟';
    }
    drawer(ui:FarmUI){
        if(this.door){
            ui.modal(49,110,()=>this.overview());
            for(const h of ['small','large'] as const){
                const x=h==='small'?-85:85;
                const first=LIVESTOCK.find(a=>houseOf(a.slot)===h)!;
                plaque(ui,x,49,154,82);
                this.scene.portrait(x-39,51,first.slot,69);
                ui.word(h==='small'?'小动物':'大动物',x+28,63,81,19,ink);
                ui.word(ui.me.houses[h]+' 级 ›',x+28,36,69,17,brown);
                ui.area('door-'+h,x,49,154,82,()=>this.openHouse(ui,h));
            }
            return;
        }
        if(this.lockedSlot!=null){this.unlockInfo(ui,this.lockedSlot);return;}
        const offer=this.offer;
        if(!offer)return;
        const {kind,i,action}=offer,{g,me,now}=ui,a=LIVESTOCK[i];
        const buy=kind==='adopt',crop=CROPS[a.feed],bee=a.id==='bee';
        const missing=buy?Math.max(0,a.cost-me.coins):0;
        const stale=ranchQuote(me,i,now,action.ration)!==action.quote;
        // Put the primary button on the opposite side of the triggering enclosure.
        const dy=this.spawnY< -90?145:-86;
        const large=houseOf(i)==='large',spare=spareFeed(me,i,now);
        if(large&&!buy){
            const y=dy-16,grass=grassState(me,now),use=action.ration==='grass';
            ui.modal(y,296,()=>this.reset());plaque(ui,0,y,353,296);
            ui.word('给'+a.name+'喂食',0,y+114,309,23,brown);
            for(const kind of ['grass','crop'] as const){
                const leaf=kind==='grass',x=leaf?-80:80;
                const on=leaf===use;
                ui.box(x,y+47,146,69,on?green:'#CB934F',16);
                ui.box(x,y+47,139,62,on?'#DAF7C3':milk,14);
                if(leaf)glyph(g,0,x-39,y+47,46);
                else cropIcon(g,x-39,y+47,a.feed,42);
                ui.word(leaf?'牧草':crop.name,x+23,y+60,77,18,brown);
                ui.word(leaf?grass.count+' / '+grass.cap:'可用 '+spare,x+22,y+35,78,16,ink);
                if(on){dot(g,x+61,y+74,11,green);toolArt(g,'check',x+61,y+74,17);}
                ui.area('ranch-'+kind,x,y+47,146,69,()=>this.ask(ui,'feedAnimal',i,kind));
            }
            const have=use?grass.count:spare;
            ui.word(minutes(i)+'后收'+a.product+' ×1',0,y-12,313,17,brown);
            const tip=stale?'库存已更新，请重新确认':!grass.count?this.waitGrass(ui):
                !use&&spare<me.stock[a.feed]?'不动用预留食材':'';
            if(tip)ui.word(tip,0,y-46,314,16,green);
            ui.button('取消',-107,y-99,98,()=>this.reset(),gold,57,18,'','ranch-cancel');
            if(stale)ui.button('更新',57,y-99,186,()=>this.ask(ui,kind,i),green,57,18,'','ranch-refresh');
            else if(have)ui.button('喂'+(use?'牧草':crop.name)+' ×1',57,y-99,186,()=>{
                if(this.offer!==offer)return;
                if(ui.play(action)){
                    this.reset();this.overview();this.scene.feed(i,use);
                }
            },green,57,18,'','ranch-confirm');
            else if(!use||!spare)ui.button('去找'+crop.name,57,y-99,186,()=>{
                this.reset();ui.findIngredient(a.feed,reservedStock(me,now)[a.feed]+1,i);
            },green,57,18,'','ranch-ingredient');
            else ui.button('改用'+crop.name,57,y-99,186,()=>this.ask(ui,kind,i,'crop'),green,57,18,'','ranch-switch');
            return;
        }
        ui.modal(dy-27,266,()=>this.reset());
        plaque(ui,0,dy-27,353,266);
        ui.word(buy?'领养'+a.name:bee?'摆花采蜜':'给'+a.name+'喂食',0,dy+70,310,23,brown);
        if(buy){
            this.scene.portrait(-110,dy,i,103);
            cropIcon(g,-39,dy+21,a.feed,33);
            productArt(g,-39,dy-14,i,31);
        }else cropIcon(g,-108,dy,a.feed,72);
        const first=buy&&large?'牧草或'+crop.name+' ×1':buy?(bee?'每次摆':'每次喂')+crop.name+' ×1':crop.name+' '+spare+' → '+Math.max(0,spare-1);
        ui.word(first,buy?62:47,dy+21,buy?170:207,18);
        ui.word(minutes(i)+'后收'+a.product+' ×1',buy?62:47,dy-12,buy?170:207,17,brown);
        const tip=stale?'库存已更新，请重新确认':missing?'领养需 '+a.cost+' 金币，还差 '+missing+' 金币':
            buy?'余额 '+me.coins+' → '+(me.coins-a.cost)+' 金币':spare<me.stock[a.feed]?'不动用预留食材':'';
        if(tip)ui.word(tip,0,dy-59,311,16,stale||missing?'#A83923':green);
        ui.button('取消',stale?0:-106,dy-109,stale?194:96,()=>this.reset(),gold,55,18,'','ranch-cancel');
        if(stale||missing){
            if(missing&&!stale)ui.button('去仓库卖菜 ›',53,dy-109,196,()=>ui.change('stock'),green,55,18,'','ranch-warehouse');
            return;
        }
        ui.button(buy?'领养 · '+a.cost+' 金币':(bee?'摆':'喂')+crop.name+' ×1',53,dy-109,196,()=>{
            if(this.offer!==offer)return;
            this.reset();
            if(ui.play(action)){
                if(bee){if(buy)ui.findProduct(i);}
                else if(buy){ui.change('ranch');this.overview();this.scene.enter(i);this.focus(i,.48);}
                else this.scene.feed(i,false);
            }
        },green,55,18,'','ranch-confirm');
    }
}
