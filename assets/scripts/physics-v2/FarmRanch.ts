import {GROWTH_RULES} from './FarmCatalog';
import {paint} from '../render/UIPrimitives';
import {taskSign} from './FarmTasks';
import type {Node} from 'cc';
import {toolArt} from './FarmTools';
import {dot,oval} from './FarmArt';
import {productArt} from './FarmAnimalArt';
import {Pasture,pens} from './FarmPasture';
import {cropIcon} from './FarmCrops';
import type {FarmUI} from './FarmUI';
import {ranchOpen,CROPS,LIVESTOCK,penOf,spareFeed,reservedStock,ranchQuote,barnLimit,barnStep,husbandry,type Action,type Farm} from './FarmCore';
import {glyph} from './FarmGlyphs';

const milk='#FFFBE6',brown='#6F361D',green='#287554',gold='#FFD46A',ink='#214D39';
type Trade='adopt'|'feedAnimal';
interface Offer {kind:Trade;i:number;action:Action;guide:boolean}
const sectionSize=2,shopSections=Math.ceil(LIVESTOCK.length/sectionSize);
const gateCrop=CROPS.findIndex(c=>c.id===GROWTH_RULES.ranchGate);
const firstPen=LIVESTOCK.findIndex(a=>a.id==='hen');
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
    private building=false;
    private spawnY=0;
    private cameraDown:{x:number;y:number;cx:number;cy:number;drag:boolean}|null=null;
    overview(){this.scene.camera.home();this.focusSlot=-1;this.cameraDown=null;}
    startPan(p:{x:number;y:number}){
        const c=this.scene.camera;
        if(c.zoom>1&&p.y<225&&p.y> -286)this.cameraDown={...p,cx:c.x,cy:c.y,drag:false};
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
    focus(slot:number){
        if(!LIVESTOCK[slot])return;
        this.shopPage=Math.floor(slot/sectionSize);this.scene.camera.focus(slot);
        this.lastAnimal=this.focusSlot=slot;this.focusTime=1.8;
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
            ui.area('market-zone-'+page,x,y,62,55,()=>{this.shopPage=page;});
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
    get ready(){return this.scene.ready;}
    get open(){return this.building||!!this.offer||this.lockedSlot!=null;}
    stopFlights(){this.scene.stopFlights();}
    reset(){this.building=false;this.offer=null;this.lockedSlot=null;this.focusSlot=-1;}
    hide(){this.scene.hide();}
    tick(dt:number,buttons?:{id:string;x:number;y:number}[]){
        this.scene.tick(dt);
        if(!buttons||!this.ready)return;
        if(this.focusSlot>=0&&(this.focusTime-=dt)<=0){
            this.focusSlot=-1;
            this.refresh();
            return;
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
            const locked=!p.owned&&requirements(me,i).length>0;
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
            ui.word(a.time/60+'分 · '+a.product,x+17,-69,99,16);
            if(locked){
                ui.box(x,-122,136,43,'#F2DFB1',13);
                padlock(ui,x-43,-122);
                ui.word('查看条件',x+12,-122,92,17,brown);
            }else if(p.owned){
                toolArt(g,'check',x-39,-120,26);
                ui.word('已领养',x+12,-121,96,18,milk);
            }else ribbon(ui,(me.barn??1)<barnStep(i)?'去扩建':'领养 '+a.cost+' 金币',x,-122,136);
            ui.area(id,x,-5,161,302,()=>{
                if(locked){this.inspect(i);return;}
                if(p.owned)ui.findProduct(i);
                else if((me.barn??1)<barnStep(i)){ui.change('ranch');this.overview();this.building=true;}
                else {this.spawnY=0;this.ask(ui,'adopt',i);}
            });
        }
        ui.box(0,-164,365,19,brown,7);ui.box(0,-159,363,13,'#F8AE51',5);
        ui.box(0,-155,355,3,'#FFEF9C',1);

        ui.button('去牧舍  ›',0,-265,251,()=>{
            this.overview();ui.change('ranch');
        },gold,58,18,'','market-ranch');
    }
    private model(ui:FarmUI){
        const {me}=ui,from=me.barn??1,can=barnLimit(me),to=Math.max(from+1,can);
        const spec=LIVESTOCK.find(a=>barnStep(a.slot)===to);
        ui.modal(0,430,()=>this.reset());
        plaque(ui,0,0,355,430);
        ui.word(to-from>1?'一并扩建侧翼与花廊':to===2?'扩建木廊与草窝':'扩建采蜜花廊与高棚',0,174,306,22,brown);
        const both=to-from>1;
        if(both){
            this.scene.preview(2,-78,99,150);
            this.scene.preview(3,78,99,150);
        }else this.scene.preview(to,0,81,291);
        const guests=LIVESTOCK.filter(a=>barnStep(a.slot)>from&&barnStep(a.slot)<=to&&pens[a.slot].placed);
        guests.forEach((a,j)=>{
            const x=both?(j-1.5)*76:j?74:-74;
            this.scene.portrait(both?x:x-38,both?13:-16,a.slot,60);
            ui.word(a.name,both?x:x+22,both?-37:-17,75,18,ink);
        });
        if(can<=from&&spec){
            const extra=guests.find(a=>a.level<spec.level);
            ui.word('种植 '+spec.level+' 级 · 畜牧 '+spec.herd+' 级',0,-78,310,18,brown);
            if(extra)ui.word('或种植 '+extra.level+' 级 · 畜牧 '+extra.herd+' 级',0,-106,310,16,brown);
        }else ui.word('免费扩建，动物需单独领养',0,-91,313,17,green);
        ui.button('返回',-89,-160,118,()=>this.reset(),gold,55,17,'','build-close');
        if(can>from)ui.button('免费扩建',91,-160,156,()=>{
            if(!this.building)return;
            this.reset();
            if(ui.play({type:'expandBarn',slot:can,cost:0}))this.overview();
        },green,55,18,'','build-confirm');
        else ui.button('查看等级',71,-160,156,()=>{this.reset();ui.levels();},green,55,18,'','build-levels');
    }
    draw(ui:FarmUI){
        const {g,me,now}=ui;
        if(!this.assembled(ui))return;
        this.scene.show(me,now);
        if(!ranchOpen(me)){this.preview(ui);return;}
        const cam=this.scene.camera,z=cam.zoom,level=me.barn??1;
        const outside=LIVESTOCK.findIndex((a,i)=>{
            const p=penOf(me,i),q=cam.project(pens[i].x,pens[i].y+32);
            return p.readyAt>0&&p.readyAt<=now&&(Math.abs(q.x)>162||q.y>207||q.y< -252);
        });
        if(ui.returnOrder)ui.button('回订单',-128,279,112,()=>ui.change('stock'),milk,47,17,'order','ranch-order');
        else if(ui.returnMeal)ui.button('回餐单',-128,279,112,()=>ui.change('meals'),milk,47,17,'order','ranch-meal');
        else if(z>1)ui.button('‹ 全景',-128,279,112,()=>this.overview(),milk,47,17,'','barn-home');
        else ui.button('领养',-128,279,112,()=>ui.change('animals'),milk,47,17,'shop','barn-shop');
        taskSign(ui,0,279,true,this.taskAnimal(me));
        ui.button('牧产',129,279,104,ui.showProducts,milk,47,17,'','barn-stock');
        productArt(g,99,280,0,28);
        if(outside>=0){
            ui.box(145,-258,78,53,green,20);productArt(g,133,-258,outside,38);
            ui.word('›',164,-258,25,25,milk);
            ui.area('barn-ready',145,-258,81,61,()=>this.focus(outside));
        }
        const reserved=reservedStock(me,now);
        for(const a of LIVESTOCK){
            const i=a.slot;
            if(barnStep(i)>level||!pens[i].placed)continue;
            const b=pens[i],p=penOf(me,i),left=b.x<0;
            const locked=!p.owned&&requirements(me,i).length>0,goal=reserved[a.feed]+1;
            const waiting=p.readyAt>now,done=!!p.readyAt&&!waiting;
            const {x,y}=cam.project(b.x,b.y+31);
            if(Math.abs(x)>207||y< -277||y>219)continue;
            const cx=Math.max(-149,Math.min(149,x)),cy=Math.max(-254,Math.min(201,y));
            const bubble=cx+(left?1:-1)*Math.min(64,50*z);
            const bx=Math.min(161,Math.max(-161,bubble)),by=cy+8;
            const visit=()=>{
                this.lastAnimal=i;this.spawnY=cy;
                if(!p.owned){
                    if(locked)this.inspect(i);
                    else this.ask(ui,'adopt',i);
                }else if(done){
                    if(ui.play({type:'collectAnimal',slot:i,quote:ranchQuote(me,i,now)}))this.scene.collect(i);
                }else if(waiting){
                    this.scene.react(i);
                    const sec=Math.ceil((p.readyAt-now)/1000);
                    ui.tip((a.id==='bee'?'采蜜中':a.product)+' · 还需 '+Math.floor(sec/60)+'分'+sec%60+'秒');
                }else if(spareFeed(me,i,now))this.ask(ui,'feedAnimal',i);
                else ui.findIngredient(a.feed,goal,i);
            };
            if(this.focusSlot===i)oval(g,cx,cy-29*z,47*z,9,'#FFDE5C',196);
            if(!p.owned){
                const r=z>1?40:30;
                ui.box(cx,cy-23,10,34,brown,5);
                dot(g,cx,cy,r,brown);dot(g,cx,cy+2,r-2,'#FFCE64');dot(g,cx,cy+2,r-5,milk);
                this.scene.portrait(cx,cy+3,i,r*2-10);
                const x0=cx+(left?1:-1)*(r-2);
                if(locked)padlock(ui,x0,cy-16);
                else{
                    dot(g,x0,cy-16,15,milk);dot(g,x0,cy-16,13,green);
                    ui.box(x0,cy-16,14,3,milk,1);ui.box(x0,cy-16,3,14,milk,1);
                }
            }else if(waiting){
                const ratio=Math.max(0,Math.min(1,1-(p.readyAt-now)/1000/a.time));
                ui.box(cx,cy-33*z,67,12,brown,6);ui.box(cx,cy-33*z,63,8,milk,4);
                if(ratio>0)ui.box(cx-31+31*ratio,cy-33*z,Math.max(2,62*ratio),7,green,3);
            }else{
                dot(g,bx,by-2,25,brown);dot(g,bx,by,25,done?green:gold);dot(g,bx,by,21,milk);
                if(done){
                    productArt(g,bx,by,i,38);dot(g,bx+16,by+16,10,green);
                    toolArt(g,'check',bx+16,by+16,17);
                }else{
                    cropIcon(g,bx,by,a.feed,34);
                    if(!spareFeed(me,i,now)){
                        dot(g,bx+16,by-15,11,brown);ui.word('›',bx+16,by-14,19,20,milk);
                    }
                }
            }
            // One action surface covers the actor's entire walking lane and the adjoining bubble.
            const l=Math.max(z===1?-149:-191,Math.min(cx-50,bx-25)),r=Math.min(z===1?149:191,Math.max(cx+50,bx+25));
            ui.area('ranch-pen-'+i,(l+r)/2,cy,r-l,Math.min(120,83*z),visit);
            if(z===1){
                const edge=left?-171:171;
                // Show which side panel can bring this stall closer.
                oval(g,edge,cy,13,13,'#28543A',182);
                dot(g,edge-2,cy+2,7,milk);
                dot(g,edge-2,cy+2,5,'#386C54');
                for(let k=3;k<=7;k++)dot(g,edge+k,cy-k,1.6,milk);
                ui.area('barn-zoom-'+i,edge,cy,44,83,()=>this.focus(i));
            }
        }
        if(level<3&&z===1){
            const y=level===1?-99:-180,active=barnLimit(me)>level;
            ui.box(0,y-27,12,64,brown,4);plaque(ui,0,y,164,57,active?gold:milk);
            glyph(g,30,-51,y+1,39);
            ui.word(active?'免费扩建 ›':'扩建预览',18,y+1,108,18,brown);
            ui.area('barn-build',0,y,169,68,()=>{this.spawnY=y;this.building=true;});
        }
        if(z>1)ui.area('barn-blank',0,-20,390,538,()=>this.overview());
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
    private ask(ui:FarmUI,kind:Trade,i:number,guide=false){
        const a=LIVESTOCK[i];
        const terms=kind==='adopt'?{cost:a.cost}:{qty:1};
        this.scene.stopFlights();
        this.offer={kind,i,guide,action:{type:kind,slot:i,quote:ranchQuote(ui.me,i,ui.now),...terms}};
    }
    drawer(ui:FarmUI){
        if(this.building){this.model(ui);return;}
        if(this.lockedSlot!=null){this.unlockInfo(ui,this.lockedSlot);return;}
        const offer=this.offer;
        if(!offer)return;
        const {kind,i,action}=offer,{g,me,now}=ui,a=LIVESTOCK[i];
        const buy=kind==='adopt',crop=CROPS[a.feed],bee=a.id==='bee';
        const missing=buy?Math.max(0,a.cost-me.coins):0;
        const stale=ranchQuote(me,i,now)!==action.quote;
        // Put the primary button on the opposite side of the triggering enclosure.
        const dy=this.spawnY< -90?145:-86;
        ui.modal(dy-27,266,()=>this.reset());
        plaque(ui,0,dy-27,353,266);
        ui.word(buy?'领养'+a.name:bee?'摆花采蜜':'给'+a.name+'喂食',0,dy+70,310,23,brown);
        if(buy){
            this.scene.portrait(-110,dy,i,103);
            cropIcon(g,-39,dy+21,a.feed,33);
            productArt(g,-39,dy-14,i,31);
        }else cropIcon(g,-108,dy,a.feed,72);
        const spare=spareFeed(me,i,now);
        const first=buy?(bee?'每次摆':'每次喂')+crop.name+' ×1':crop.name+' '+spare+' → '+Math.max(0,spare-1);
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
                if(buy){ui.change('ranch');this.focus(i);}
                this.scene.react(i);
            }
        },green,55,18,'','ranch-confirm');
    }
}
