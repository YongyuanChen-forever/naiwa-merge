import {clearGlyphs,shadeGlyphs} from './FarmGlyphs';
import {Graphics,Label,Node,UITransform} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import {createCocosStorage} from '../platform/CocosStorage';
import type {Point} from '../ui/TouchInput';
import type {NaiwaTheme} from './view/NaiwaTheme';
import type {V2Audio} from './V2Audio';
import {FarmBook,LOCALS,teaOf,giftOf} from './FarmBook';
import {productArt} from './FarmAnimalArt';
import {canDeliver} from './FarmCore';
import {FarmTea} from './FarmTea';
import {FARM_ORIGIN,FarmOnline,type Kind} from './FarmOnline';
import {type Action,type FarmTask,farmTasks,ranchOpen,canGraze,grassState,spareFeed,reservedStock,penOf,cropOpen,availableUnlocks,HERD_REWARDS,PLANT_REWARDS,CROPS,areaCost,barnStep,houseOf,dayOf,husbandry,LIVESTOCK,order,saleQuote,deliveryImpact,PICNIC,sharedPicnic,areaLevel,feedAdvance,type Farm,dailyMenu,decorOpen,yardOf} from './FarmCore';
import {ingredient,ingredientButton,kitchenPlan} from './FarmIngredients';
import {taskBoard} from './FarmTasks';
import {FarmYard} from './FarmYard';
import {dot,lensArt,navArt,produce} from './FarmArt';
import {lightMotion,toggleMotion} from './FarmMotion';
import {FarmPicnic} from './FarmPicnic';
import {FarmScene,type FarmLandscape} from './FarmScene';
import {speciesFamiliarity} from './FarmFriendship';
import {FarmHive,apiary} from './FarmHive';
import {FarmTrail} from './FarmTrail';
import {FarmHarvest} from './FarmHarvest';
import {toolArt} from './FarmTools';
import {SHOP_NAME,type Page,type FarmUI} from './FarmUI';
import {FarmMarket,seedPacket} from './FarmMarket';
import {FarmRanch} from './FarmRanch';
import {FarmPanels} from './FarmPanels';
import {resourcesBar,gardenSigns,levelsCard} from './FarmTray';
import type {Site} from './FarmLens';

const night='#253970',shine='#FFDA77';
interface Touch {id:string;x:number;y:number;w:number;h:number;run:()=>void}
const ink='#254D39',milk='#FFFCED',brown='#784423',gold='#FFD46A',green='#287554';
function duration(seconds:number){
    const s=Math.max(0,Math.ceil(seconds));
    return s<60?s+'秒':s<3600?Math.floor(s/60)+'分'+(s%60?s%60+'秒':''):Math.floor(s/3600)+'时'+(Math.floor(s/60)%60||'')+(Math.floor(s/60)%60?'分':'');
}
export class FarmGame {
    private readonly local=new FarmBook(createCocosStorage(),Date.now());
    private readonly net=new FarmOnline();
    private online=false;
    private pending=false;
    private dead=false;
    private page:Page='land';
    private readonly taskView={herd:false,animal:-1};
    private keepTrack=false;
    private followedGoal='';
    private feedReturn=-1;
    private readonly market=new FarmMarket();
    private readonly panels=new FarmPanels();
    private readonly ranch:FarmRanch;
    private readonly trail:FarmTrail;
    private readonly hive:FarmHive;
    private delivery:{action:Action;quote:string;warning:NonNullable<ReturnType<typeof deliveryImpact>>}|null=null;
    private dialog:'delivery'|'levels'|'expand'|'settings'|'care'|'detail'|null=null;
    private intent='';
    private startPoint={x:0,y:0};
    private source:Farm|null=null;
    private outside:{y:number;h:number;close:()=>void}|null=null;
    private readonly g:Graphics;
    private readonly pressGlow:Graphics;
    private readonly caption:Node;
    private readonly scene:FarmScene;
    private readonly harvest:FarmHarvest;
    private talking=false;
    private lastPicked:number[]=[];
    private pickedUntil=0;
    private readonly album:FarmPicnic;
    private readonly yard:FarmYard;
    private readonly teaCard:FarmTea;
    private readonly faces:Node[]=[];
    private received=false;
    private get tea(){return teaOf(this.local.data);}
    private touring=false;
    private tourTime=0;
    private returnTo:Page='land';
    private replay=false;
    private dragging=false;
    private site:Site|'trail'|'hive'=null;
    private previewAt=0;
    private used=0;
    private readonly labels:Label[]=[];
    private buttons:Touch[]=[];
    private pressed:Touch|null=null;
    private slot=-1;
    private seed=0;
    private neighbor=-1;
    private notice='';
    private lastCare:{x:number,y:number,until:number,packet?:Touch}|null=null;
    private expires=0;
    private keypad='';
    private offset=0;
    private last=0;
    private confirm='';
    private mealStock=-1;
    private viaKitchen=false;
    private viaOrder=false;
    private quickDetour=false;
    private fieldFrom:'stock'|'tasks'|'meals'|'picnic'|'ranch'|null=null;
    private dining=false;
    private spot=-1;
    private sample=0;
    private get yardState(){return yardOf(this.me);}
    private get menuState(){return dailyMenu(this.me,this.now());}
    constructor(parent:Node,theme:NaiwaTheme,private readonly audio:V2Audio,
        private readonly toggleSound:(key:'music'|'effects')=>string,landscape?:FarmLandscape,private readonly toMap:()=>void=()=>{}){
        this.scene=new FarmScene(parent,theme,landscape);
        this.g=uiNode(parent,'Garden').addComponent(Graphics);
        this.ranch=new FarmRanch(parent,this.g.node,()=>{
            if(!this.dead&&(this.page==='ranch'||this.page==='animals'||this.page==='tasks'))this.draw();
        });
        this.yard=new FarmYard(parent,this.scene.world);
        for(const rank of [6,5,8] as const){
            const n=uiNode(parent,'Neighbor');n.active=false;
            theme.mountPortrait(n,rank,rank===5?35:31,false,false);
            this.faces.push(n);
        }
        this.teaCard=new FarmTea(parent,theme);
        this.caption=uiNode(parent,'Text');
        this.album=new FarmPicnic(this.scene.world,parent,theme);
        this.trail=new FarmTrail(this.scene,theme);
        this.hive=new FarmHive(this.scene.world);
        this.pressGlow=uiNode(parent,'FarmPress').addComponent(Graphics);
        this.harvest=new FarmHarvest(parent);
    }
    private get synced(){return this.online?this.net.state:null;}
    private get me(){return this.synced?.self??this.local.data.self;}
    private get guest(){return this.synced?this.synced.other:this.local.data.homes[this.neighbor];}
    private get farm(){return this.guest??this.me;}
    private now(){return this.online?this.net.now():Date.now();}
    enter(){
        this.rescue='main';this.viaOrder=false;this.quickDetour=false;this.mealStock=-1;this.viaKitchen=false;this.ranch.overview();
        this.stopTransient();
        this.audio.prepareFarmFx();
        this.feedReturn=-1;this.touring=false;this.dining=false;this.fieldFrom=null;this.follow=null;this.dismiss();this.lastCare=null;
        this.clear();this.scene.reset();this.scene.load();this.page='land';this.keepTrack=false;this.slot=-1;this.neighbor=-1;this.confirm='';this.notice='';
        if(this.online){void this.send('view');return;}
        this.local.refresh(Date.now());this.draw();
    }
    dispose(){this.dead=true;this.clear();this.stopTransient();this.teaCard.dispose();this.hive.dispose();this.ranch.dispose();this.scene.dispose();this.album.dispose();}
    private stopTransient(){
        this.trail.stop();this.hive.hide();this.album.stopCheers();this.ranch.hide();
        this.harvest.clear();this.lastCare=null;this.lastPicked=[];this.pickedUntil=0;
        if(this.talking){this.talking=false;this.notice='';}
    }
    private canLift(id:string){
        return /^(market-crop|market-bag|market-dog|stock-crop|seed-pick)/.test(id);
    }
    private navDistance=0;
    // Keep the original harmless navigation target through a slight tremor.
    // Never expand a purchase, claim, harvest, or confirmation hit rectangle.
    private stayedOnButton(p:Point,t:Touch){
        const delta=Math.hypot(p.x-this.startPoint.x,p.y-this.startPoint.y);
        return this.navDistance>0?delta<=this.navDistance:delta<=12&&this.hit(p)?.id===t.id;
    }
    clear(repaint=true){
        const press=this.pressed;
        this.ranch.clearPan();
        this.navDistance=0;this.scene.pressBuilding(null);
        if(press)this.pressGlow.clear();
        this.scene.press(-1);this.trail.press(false);this.hive.press(false);
        this.pressed=null;this.dragging=false;this.site=null;this.previewAt=0;this.scene.lens.clear();
        if(repaint&&press&&this.canLift(press.id)&&!this.dead)this.draw();
    }
    suspend(){
        this.clear();this.scene.clearFeedback();this.stopTransient();
        this.dismiss();this.follow=null;this.slot=-1;this.notice='';
        if(this.page==='yard')this.chooseSpot(-1);
        this.draw();
    }
    private showTable(replay=false){
        this.returnTo=replay?'picnic':this.page==='stock'?'stock':'land';
        this.page='land';this.tourTime=0;this.touring=true;this.replay=replay;
        this.follow=null;this.slot=-1;this.confirm='';
    }
    private finishTour(){
        this.touring=false;this.page=this.returnTo;this.scene.position();
        this.draw();
    }
    get blocking(){return !!this.dialog||this.ranch.open||this.market.open||this.panels.open||this.confirm.startsWith('gift-')||this.page==='yard'&&this.confirm.startsWith('buy-');}
    private get screen(){return this.rescue+'|'+this.error+'|'+this.page+'|'+this.taskView.herd+'|'+this.taskView.animal+'|'+this.ranch.marketFirst+'|'+this.neighbor+'|'+this.confirm+'|'+(this.dialog||'')+'|'+this.blocking;}
    private hit(p:Point){
        if(this.page==='ranch'&&!this.blocking&&!this.error)return this.ranch.hit(p,this.buttons);
        return this.buttons.find(b=>Math.abs(b.x-p.x)<=b.w/2&&Math.abs(b.y-p.y)<=b.h/2);
    }
    private inVillage(p:Point){
        return this.page==='land'&&!this.blocking&&!this.error&&!this.pending&&p.y>(this.guest?-190:-298)&&p.y<313;
    }
    // Snapshot the intent, never reinterpret an old tap as a harvest, purchase or sow.
    private stamp(site:Site|'trail'|'hive',now:number){
        if(site==='hive'){
            const p=penOf(this.me,apiary);
            return [this.screen,dayOf(now),p.readyAt,p.readyAt<=now].join('|');
        }
        const plot=typeof site==='number'?this.farm.plots[site]:undefined;
        return [this.screen,this.follow,this.seed,dayOf(now),plot?.start,plot?.end,plot&&now>=plot.end,
            plot?.trouble,plot?.wet,plot?.fed,this.farm.dogUntil>now].join('|');
    }
    private blockRepeat(p:Point,packet?:Touch){
        this.lastCare={x:p.x,y:p.y,until:Date.now()+318,packet};
    }
    private targetAt(p:Point){
        if(this.hive.hit(p,this.scene.lens))return 'hive';
        const site=this.scene.at(p);
        return site===null&&this.trail.at(p)?'trail':site;
    }
    begin(p:Point){
        this.trail.leaveLane();this.clear();
        const last=this.lastCare;
        if(last&&Date.now()<last.until){
            if(Math.abs(p.x-last.x)<27&&Math.abs(p.y-last.y)<27)return false;
            const r=last.packet;
            if(r&&Math.abs(p.x-r.x)<=r.w/2&&Math.abs(p.y-r.y)<=r.h/2)return false;
        }
        if(this.trail.walking){this.trail.skip();return true;}
        if(this.touring){this.finishTour();return true;}
        if(this.pending)return false;
        this.pressed=this.hit(p)??null;
        this.source=this.me;
        this.startPoint={x:p.x,y:p.y};
        if(this.page==='ranch'&&!this.blocking&&!this.error)this.ranch.startPan(p);
        if(this.pressed){
            this.intent=this.stamp(this.dialog||this.pressed.id.startsWith('quick-feed-')?this.slot:null,this.last);
            const {x,y,w,h,id}=this.pressed;
            if(this.page==='ranch'&&!this.blocking)this.ranch.press(id);
            if(id==='tab1'||id==='tab2')this.navDistance=Math.max(12,this.scene.navigationTolerance());
            if(id==='modal-out'||id==='modal-body'||id==='toast'||id==='dinner-table')return true;
            if(this.canLift(id)){this.draw();return true;}
            const g=this.pressGlow;
            g.fillColor=paint('#174A32',48);
            g.roundRect(x-w/2,y-h/2,w,h,Math.min(15,h*.4));g.fill();
            g.strokeColor=paint('#FFF7B6',218);g.lineWidth=2.5;
            g.roundRect(x-w/2+2,y-h/2+2,w-4,h-4,Math.min(14,h*.4));g.stroke();
            return true;
        }
        if(!this.inVillage(p))return false;
        const l=this.scene.lens;
        this.dragging=true;this.site=this.targetAt(p);
        if(!this.guest&&(this.site==='shop'||this.site==='stock')){
            this.scene.pressBuilding(this.site);
            this.navDistance=this.scene.navigationTolerance();
        }
        l.start(p,this.navDistance||7);
        if(this.site==='trail')this.trail.press(true);
        if(this.site==='hive')this.hive.press(true);
        this.intent=this.stamp(this.site,this.last);
        if(typeof this.site==='number'){
            this.scene.press(this.site);
            const plant=this.farm.plots[this.site];
            if(plant&&!this.guest&&plant.end>this.last)this.previewAt=Date.now()+470;
        }
        return true;
    }
    move(p:Point){
        if(this.ranch.movePan(p)){this.pressed=null;this.pressGlow.clear();this.draw();return;}
        if(this.pressed&&!this.stayedOnButton(p,this.pressed)){
            this.clear();return;
        }
        if(!this.dragging)return;
        const l=this.scene.lens,wasHigh=l.y>80,byRiver=l.y>195*l.zoom;
        l.move(p);
        if(l.moved){
            this.scene.position();this.scene.pressBuilding(null);
            this.previewAt=0;
            this.scene.press(-1);this.trail.press(false);this.hive.press(false);
            if(this.talking||this.slot>=0||this.follow||wasHigh!==(l.y>80)||byRiver!==(l.y>195*l.zoom)){this.talking=false;this.notice='';this.slot=-1;this.follow=null;this.draw();}
        }
    }
    // Optional shortcut to inspect or feed before watering. The original
    // pointer is disarmed before the confirmation can appear under it.
    private previewSeedling(){
        const k=this.site;
        if(!this.previewAt||Date.now()<this.previewAt||typeof k!=='number'||!this.dragging||
            this.scene.lens.moved||this.guest||this.pending||this.blocking)return false;
        this.previewAt=0;
        const now=this.now(),plant=this.me.plots[k];
        if(!plant||plant.end<=now||this.source!==this.me||this.intent!==this.stamp(k,now))return false;
        this.clear();this.slot=k;this.follow=null;this.talking=false;this.notice='';
        this.dialog='detail';this.audio.farmFx('nav');this.draw();
        return true;
    }
    release(p:Point){
        if(this.ranch.movePan(p)){this.clear();this.draw();return;}
        if(this.dragging){
            this.move(p);
            const l=this.scene.lens,site=this.site;
            const tap=!l.moved&&this.inVillage(p)&&(this.navDistance>0||(!this.hit(p)&&site===this.targetAt(p)));
            const same=this.source===this.me&&this.intent===this.stamp(site,this.now());
            if(tap&&same&&this.previewSeedling())return;
            this.clear();
            if(!tap)return;
            if(!same){this.draw();return;}
            if(typeof site==='number'&&!this.guest&&Date.now()<this.pickedUntil&&this.lastPicked.includes(site))return;
            this.talking=false;this.notice='';this.confirm='';
            const prior=this.me;
            if(typeof site==='number')this.visitField(site);
            else if(site==='trail'){this.slot=-1;this.follow=null;if(ranchOpen(this.me)){this.ranch.prepare();this.trail.start();}else this.change('ranch');}
            else if(site==='hive'){
                this.slot=-1;this.follow=null;this.feedReturn=-1;
                const now=this.now(),pen=penOf(this.me,apiary);
                if(pen.readyAt>now)this.hive.bond(speciesFamiliarity(this.me,'bee'),false);
                this.ranch.hive(this.ui(now),p.y);
            }else if(site==='host')this.askHost();
            else if(site==='trellis'||site==='lantern'||site==='cloth'){
                this.change('yard');this.chooseSpot(site==='cloth'?0:site==='trellis'?1:2);
            }else if(site==='pup'||site==='frog'||site==='pot'){
                this.follow=null;this.slot=-1;
                this.scene.life.greet(site);
            }else if(site&&!this.guest){
                if(site==='picnic'&&p.y<l.y&&!this.online&&this.tea.rounds)this.change('celebrate');
                else this.change(site);
            }else{this.follow=null;this.slot=-1;}
            if(prior===this.me&&site!==null)this.audio.farmFx('nav');
            if(prior!==this.me||this.blocking||this.page!=='land')this.blockRepeat(p);
            this.draw();return;
        }
        const t=this.pressed;
        const valid=t&&this.stayedOnButton(p,t)&&!this.pending&&this.source===this.me&&
            this.intent===this.stamp(this.dialog||t.id.startsWith('quick-feed-')?this.slot:null,this.now());
        // Release always redraws after dispatch. Don't rebuild every shelf
        // twice here just to reset the previous down-state before the action.
        this.clear(false);
        if(!t||!valid){if(t)this.draw();return;}
        this.talking=false;this.notice='';
        const screen=this.screen,prior=this.me;
        t.run();
        if(prior!==this.me||screen!==this.screen||this.blocking&&!['market-more','market-less','product-more','product-less'].includes(t.id))
            this.blockRepeat(p,this.market.open&&t.id.startsWith('seed-pick-')?t:undefined);
        if(prior===this.me&&!this.error&&(screen!==this.screen||t.id.startsWith('lens')||t.id.startsWith('audio')||t.id.startsWith('tab')))this.audio.farmFx('nav');
        this.draw();
    }
    tick(_dt:number){
        this.scene.tick(_dt);this.hive.tick(_dt);this.trail.animate(_dt);this.yard.tick(_dt);this.ranch.tick(this.pressed||this.blocking?0:_dt,this.page==='ranch'?this.buttons:undefined);
        if(this.trail.walking){
            if(this.trail.tick(_dt,this.ranch.prepared)){this.change('ranch');this.draw();if(this.ranch.ready)this.trail.arrive(this.g.node);}
            return;
        }
        if(this.page!=='ranch'||this.error||this.blocking)this.trail.leaveLane();
        else if(this.ranch.ready)this.trail.advance(_dt);
        this.harvest.tick(_dt);
        if(this.previewAt)this.previewSeedling();
        if(this.touring){
            this.tourTime+=_dt;
            if(this.tourTime>=2.65){this.finishTour();return;}
            this.scene.peek(Math.min(1,this.tourTime/.46,(2.65-this.tourTime)/.33));
            this.album.tick(_dt,this.tourTime);return;
        }
        this.album.tick(_dt,null,(this.page==='yard'||this.dining)&&!this.dialog?this.buttons:undefined,!!this.pressed);
        this.teaCard.tick(_dt);
        const t=this.now();
        if(!this.pending&&!this.pressed&&!this.dragging&&(t-this.last>=1000||t<this.last)){
            const prev=this.farm;
            if(!this.online)this.local.refresh(t,this.neighbor);
            if(this.page==='visits'&&this.offset===0)this.local.readVisits();
            const changed=prev!==this.farm||dayOf(t)!==dayOf(this.last);
            const list=this.page==='friends'||this.page==='visits';
            const ripe=list&&this.local.data.homes.some(f=>f.plots.some(p=>p&&p.end>this.last&&p.end<=t));
            const guardEnded=this.page==='shop'&&this.me.dogUntil>this.last&&this.me.dogUntil<=t;
            const kitchenClock=this.page==='meals'&&!this.dining&&(
                this.me.plots.some(p=>p&&p.end>this.last)||this.me.ranch?.pens.some(p=>p.readyAt>this.last));
            // Refresh a stationary task board at shown minute boundaries or when
            // another field becomes harvestable. A press owns its original target.
            const taskClock=this.page==='tasks'&&!this.taskView.herd&&this.me.plots.some(p=>p&&p.end>this.last&&
                (p.end<=t||CROPS[p.crop].time>=1200&&Math.ceil((p.end-this.last)/60000)!==Math.ceil((p.end-t)/60000)));
            const nextGrass=this.page==='ranch'?grassState(this.me,this.last).nextAt:0;
            const grassClock=nextGrass>0&&(nextGrass<=t||this.ranch.open&&Math.ceil((nextGrass-this.last)/60000)!==Math.ceil((nextGrass-t)/60000));
            const animalClock=grassClock||(this.page==='ranch'||this.page==='land'||this.page==='tasks')&&
                this.me.ranch?.pens.some(p=>p.readyAt>this.last&&(this.page==='ranch'||p.readyAt<=t));
            if(this.notice||this.error||taskClock||animalClock||changed||ripe||guardEnded||this.page==='picnic'||kitchenClock||
                this.page==='land'&&(this.farm.plots.some(p=>p&&p.end>=this.last)||this.farm.dogUntil>=this.last||this.guest))this.draw();
            this.last=t;
        }
    }
    private rescue:'failed'|'main'|'discard'|'restore'|'help'='main';
    private saveIssue(code:string){
        this.notice='';this.dismiss();this.buttons=[];
        const future=code==='future-schema',conflict=code==='conflict';
        const retry=()=>{
            this.rescue='main';this.slot=-1;this.follow=null;
            this.local.retry();
            if(!this.error){this.local.refresh(this.now());this.tip('进度已同步');}
        };
        const help=this.rescue==='help', restore=this.rescue==='restore'&&this.local.canRestore;
        const discard=this.rescue==='discard'&&conflict;
        const backup=code==='backup-failed',write=code==='save-failed',read=code==='read-failed';
        const title=this.rescue==='failed'?'未能恢复，原进度已保留':restore?'恢复升级前的进度？':discard?'放弃未保存的修改？':help?'保护农场进度':
            future?'这份进度需要更新游戏':conflict?'其他窗口更新了进度':backup?'升级前备份未完成':
            write?'这次操作还没保存':read?'未能读取农场进度':'进度暂时无法读取';
        const lines=restore?['备份之后的进度将回退','请先确认当前进度无法使用']:
            discard?['将重新载入已保存的进度','本次未保存的操作会丢失']:
            help?['请保留微信数据，勿删除小游戏','完全退出后打开最新版本再试']:
            future?['退出小游戏，更新后重新打开','原存档已保留']:
            conflict?['已暂停写入','可载入最新进度或先回地图']:
            backup?['原存档已保留','请检查设备剩余空间再试']:
            write?['操作已暂存，请重试保存','关闭游戏可能丢失本次操作']:
            read?['未写入任何新进度','请稍后重试']:['原存档已保留','请先确认已打开最新版本'];
        this.box(0,2,344,292,milk,23);
        this.word(title,0,102,320,21);
        lines.forEach((line,n)=>this.word(line,0,55-n*30,317,16,brown));
        const back=()=>{this.rescue='main';};
        if(discard||restore){
            this.control('save-cancel','取消',0,-33,266,back,green,49);
            this.control('save-confirm',restore?'确认回退到备份':'放弃修改并重读',0,-98,262,()=>{
                back();
                if(restore){if(this.local.restoreBackup()){this.enter();this.tip('已恢复备份');}else this.rescue='failed';}
                else retry();
            },gold);
        }else{
            const split=!help&&this.local.canRestore;
            if(help)this.control('save-help-back','返回',0,-35,262,back);
            else if(future)this.control('save-help','如何更新',0,-35,262,()=>{this.rescue='help';});
            else if(conflict)this.control('save-discard','载入最新进度',0,-35,262,()=>{this.rescue='discard';});
            else if(write||read||backup)this.control('save-retry',read?'重新读取':backup?'重新备份':'重试保存',split?-78:0,-35,split?140:262,retry);
            else this.control('save-help','查看帮助',split?-78:0,-35,split?140:262,()=>{this.rescue='help';});
            this.control('save-home','回地图',0,-98,262,this.toMap,gold);
            if(split)this.control('save-restore','查看恢复选项',78,-35,146,()=>{this.rescue='restore';},'#F6DFB5');
        }
    }
    private get error(){return !this.online&&this.local.issue;}
    private tip(message:string,ms=2200){
        this.talking=false;
        this.notice=message;this.expires=Date.now()+ms;
    }
    private change(p:Page){
        if(p==='meals'&&this.page==='stock')this.mealStock=this.panels.selectedProduct;
        if(this.page==='tasks'&&p==='meals')this.mealStock=-1;
        this.viaOrder=p==='ranch'&&this.viaOrder&&this.feedReturn>=0
            ||this.viaOrder&&(p==='land'||p==='shop');
        this.quickDetour=false;
        if(p==='ranch')this.viaKitchen=this.page==='meals'||this.viaKitchen&&this.feedReturn>=0;
        else if(p!=='land'&&p!=='shop')this.viaKitchen=false;
        if(p==='stock')this.panels.produceOnly();
        const pen=this.feedReturn;
        const tracking=pen>=0&&this.keepTrack&&(p==='shop'||p==='land'||p==='ranch');
        if(p!=='shop'&&p!=='land')this.feedReturn=-1;
        if(!tracking)this.followedGoal='';
        if(p==='tasks'){
            if(!this.keepTrack){
                this.taskView.herd=ranchOpen(this.me)&&(this.page==='ranch'||this.page==='animals');
                this.taskView.animal=this.page==='ranch'?this.ranch.taskAnimal(this.me):-1;
            }
            this.keepTrack=false;
        }else this.keepTrack=tracking||this.page==='tasks';
        if(!this.online&&!this.error&&!this.guest&&(p==='land'||p==='stock')){
            const now=this.now(),type=p==='land'?'viewField':'viewStorage';
            if(farmTasks(this.me,now).daily.some(d=>d.kind===type&&d.count<d.goal))
                this.local.play({type},now);
        }
        this.stopTransient();
        if(p!=='picnic')this.scene.reset();
        this.dining=false;this.fieldFrom=null;
        this.dismiss();
        if(p==='ranch'){
            if(pen>=0&&pen!==apiary)this.ranch.focus(pen);
            else if(this.page==='land')this.ranch.overview();
            else if(this.page==='tasks'&&this.taskView.herd&&this.taskView.animal!==apiary)this.ranch.focus(this.taskView.animal);
        }
        this.received=false;
        if(p==='tea'||p==='celebrate'||p==='friends'||p==='visits')this.neighbor=-1;
        this.follow=null;this.page=p;this.confirm='';this.slot=-1;this.offset=0;this.keypad='';
        if(p==='yard'){
            this.scene.lens.showYard(true,true);this.scene.position();
            this.chooseSpot(-1);
        }
        if(p==='visits')this.local.readVisits();
    }
    private async send(kind:Kind,target?:string,action?:Action){
        if(this.pending||this.dead||!FARM_ORIGIN)return;
        const stage=this.me.picnic??0;
        this.pending=true;this.draw();
        try{
            await this.net.send(kind,target,action);
            if(this.dead)return;
            if(!this.online){this.online=true;this.seed=0;this.neighbor=-1;}
            if(kind==='view')this.change('land');
            else if(kind!=='action')this.change('friends');
            this.tip(this.net.state?.msg??'');
            if(kind==='action'&&action){
                this.afterFieldAction(action);
                this.audio.farmFx(action.type);
                if((this.me.picnic??0)>stage)this.showTable();
            }
        }catch(e){
            this.tip(e instanceof Error?e.message:'请刷新后再试');
        }finally{
            this.pending=false;if(!this.dead)this.draw();
        }
    }
    private afterFieldAction(a:Action){
        if(this.guest||this.page!=='land')return;
        if(a.type==='plant'||a.type==='buyPlant'){
            this.seed=a.crop!;this.slot=a.slot!;
            this.follow=this.me.plots.includes(null)?'plant':null;
        }else if(a.type==='harvest'||a.type==='water'){
            this.follow=a.type;
            if(this.targets(this.now()).length<2)this.follow=null;
        }
        else if(a.type!=='buy')this.follow=null;
    }
    private play(type:string,slot=this.slot,crop=this.seed){
        const a:Action={type};
        const kitchen=['takeMeal','serveMeal','buyStyle','wearStyle'].includes(type);
        if(kitchen||['water','weed','bug','feed','plant','steal','harvest','order','picnic','sellExtra'].includes(type))a.slot=slot;
        if(kitchen||['sell','buy','plant','sow'].includes(type))a.crop=crop;
        return this.commit(a);
    }
    private commit(a:Action,confirmed=false):boolean{
        if(!confirmed&&(a.type==='order'||a.type==='picnic'||a.type==='serveMeal')){
            const now=this.now(),warning=deliveryImpact(this.me,a.type,now);
            if(warning){
                this.delivery={action:a,warning,quote:saleQuote(this.me,now)};
                this.dialog='delivery';
                return false;
            }
        }
        if(this.online){void this.send('action',this.synced?.target,a);return false;}
        const type=a.type==='buyPlant'?'plant':a.type;
        const slot=a.slot??-1;
        const kitchen=['takeMeal','serveMeal','buyStyle','wearStyle'].includes(type);
        const previous=this.farm.plots,prior=this.me,stage=prior.picnic??0;
        const before=this.me.level;
        const now=this.now();
        const msg=this.local.play(a,now,this.neighbor);
        this.tip(this.me.level>before?'种植 '+this.me.level+' 级！金币 +'+PLANT_REWARDS.coins+'，肥料 +'+PLANT_REWARDS.bags:msg);
        if(!this.error&&prior!==this.me){
            if(type==='feedAnimal'||type==='collectAnimal'){
                const id=LIVESTOCK[slot].id,rank=speciesFamiliarity(this.me,id);
                const crossed=type==='collectAnimal'&&rank>speciesFamiliarity(prior,id);
                if(slot===apiary)this.hive.bond(rank,crossed);
                else this.ranch.bond(slot,rank,crossed);
            }
            if(type==='serveMeal'&&this.menuState.done)this.album.cheer();
            const rank=husbandry(this.me).level;
            if(rank>husbandry(prior).level){
                const old=availableUnlocks(prior);
                const spec=availableUnlocks(this.me).find(u=>!old.includes(u));
                this.tip('畜牧升到 '+rank+' 级'+(spec?' · 解锁'+spec.name:'！'));
            }else if(type==='collectAnimal')this.tip(msg+' · 畜牧经验 +'+HERD_REWARDS.collectXP,1300);
            this.afterFieldAction(a);
            if(type==='claimGrowth'&&this.me.level>before)
                this.tip('升至 '+this.me.level+' 级 · 金币 +'+(this.me.coins-prior.coins)+' · 肥料 +'+(this.me.bags-prior.bags),2700);
            if(this.me.level===before&&(kitchen||!this.guest&&['plant','sow','harvest','reap','bug','weed','irrigate'].includes(type)))this.notice='';
            if(!this.guest&&prior.level===1&&prior.picked===0&&(a.type==='plant'||type==='sow')&&
                prior.plots.every(p=>!p)&&prior.xp===0)this.tip('点水滴浇水 · 肥料可加速',2800);
            const fields:number[]=[];
            for(let i=0;i<previous.length;i++){
                const p=previous[i],n=this.farm.plots[i];
                if(!!p!==!!n||p?.wet!==n?.wet||p?.trouble!==n?.trouble||p?.fed!==n?.fed||p?.taken.length!==n?.taken.length)fields.push(i);
            }
            this.audio.farmFx(type==='claimGrowth'||type==='claimHerd'||type==='claimDaily'?'harvest':type);
            if(fields.length)this.scene.animateFields(fields,type,previous);
            if(fields.length&&this.page==='land'){
                const happy=type==='harvest'||type==='reap'||type==='feed'||!!this.guest&&type!=='steal';
                this.scene.companion.react(happy,fields.length===1?this.scene.lens.grid.cells[fields[0]].x:0);
                if(!this.guest&&(type==='harvest'||type==='reap')){
                    const amount=this.me.stock.reduce((n,v,i)=>n+v-prior.stock[i],0);
                    if(amount>0){
                        this.harvest.play(fields,previous,this.scene.lens,amount);
                        const clock=Date.now();
                        if(clock>=this.pickedUntil)this.lastPicked=[];
                        this.lastPicked.push(...fields);this.pickedUntil=clock+380;
                    }
                }
            }
            if(!this.guest&&this.me.level===before){
                const p=previous[slot],next=this.me.plots[slot];
                if(p&&next&&(type==='water'||type==='feed')){
                    const seconds=Math.max(0,(p.end-next.end)/1000);
                    const gain=seconds<10?Number(seconds.toFixed(1))+'秒':duration(seconds);
                    const prefix=type==='feed'?'肥料 −1 · ':'';
                    this.tip(prefix+(next.end<=now?'成熟啦！':'提前 '+gain),1350);
                }
            }
            if(!ranchOpen(prior)&&ranchOpen(this.me)){
                this.trail.unlock();
                this.tip('后山牧场开放啦',2600);
            }
            if((this.me.picnic??0)>stage)this.showTable();
            return true;
        }
        return false;
    }
    private word(s:string,x:number,y:number,w:number,size=16,c=ink,bold=true){
        const i=this.used++;let l=this.labels[i];
        if(!l){l=this.labels[i]=title(this.caption,'Caption'+i,'',w,size,c);}
        l.node.active=true;l.node.setPosition(x,y);l.fontSize=size;l.lineHeight=Math.ceil(size*1.15);
        l.node.getComponent(UITransform)!.setContentSize(w,Math.ceil(size*1.4));
        l.color=paint(c);l.isBold=bold;l.string=s;
    }
    private box(x:number,y:number,w:number,h:number,c:string,r=14){fillBox(this.g,x,y,w,h,Math.min(r,w/2,h/2),c);}
    private area(id:string,x:number,y:number,w:number,h:number,run:()=>void){
        this.buttons.push({id,x,y,w,h,run});
    }
    private control(id:string,s:string,x:number,y:number,w:number,run:()=>void,c=green,h=43,size=16,icon=''){
        this.box(x,y-3,w,h,c===green?'#185537':c===gold?'#D29543':'#CDAD78');
        this.box(x,y,w,h,c);
        const d=icon?Math.min(h-8,w<=90?22:29):0;
        if(icon)toolArt(this.g,icon,x-w/2+6+d/2,y,d);
        this.word(s,x+d/2,y,w-9-d,size,c===green?'#FFFFFF':c===gold?brown:ink);
        this.area(id,x,y,w,Math.max(h,42),run);
    }
    private ui(now:number):FarmUI{
        return {
            returnTask:this.keepTrack?{...this.taskView,key:this.followedGoal}:undefined,
            g:this.g,me:this.me,now,seed:this.seed,pressed:this.pressed?.id??'',teaRounds:this.tea.rounds,online:this.online,
            word:(...a)=>this.word(...a),box:(...a)=>this.box(...a),area:(...a)=>this.area(...a),
            button:(s,x,y,w,run,c,h,size,icon,id)=>this.control(id,s,x,y,w,run,c,h,size,icon),
            tip:s=>this.tip(s),change:p=>this.change(p),play:a=>this.commit(a),
            face:(i,x,y,s)=>{const face=this.faces[i];face.active=true;face.setPosition(x,y);face.setScale(s,s,1);},
            choose:(i,k)=>this.choose(i,k),
            findIngredient:(i,qty,animal)=>this.findIngredient(i,qty,animal),
            findProduct:i=>this.findProduct(i),
            showProducts:()=>{this.change('stock');this.panels.products();},
            returnMeal:this.viaKitchen,returnOrder:this.fieldFrom==='stock'||this.viaOrder,
            returnGrowth:this.quickDetour,
            detour:(i,product)=>{
                if(product)this.findProduct(i);
                else this.findIngredient(i,this.me.stock[i]+1);
                this.quickDetour=true;
            },
            ranchLocked:()=>{
                this.taskView.herd=false;this.taskView.animal=-1;
                const goal=farmTasks(this.me,this.now()).main;
                if(goal.count>=goal.goal)this.change('tasks');
                else this.taskTarget(goal);
            },
            levels:()=>{this.ranch.stopFlights();this.dialog='levels';},
            cheer:()=>this.album.cheer(),
            modal:(y,h,close)=>this.modal(y,h,close)
        };
    }
    private modal(y:number,h:number,close:()=>void){
        this.buttons=[];this.ranch.shadeBadges(y,h);shadeGlyphs(this.g,y,h);
        this.harvest.clear();
        for(const n of this.faces)n.active=false;
        for(let k=0;k<this.used;k++){
            const l=this.labels[k];
            if(Math.abs(l.node.position.y-y)<h/2+l.fontSize*(this.page==='animals' ? .5 : 1))l.node.active=false;
        }
        this.g.fillColor=paint('#193029',109);this.g.rect(-900,-1100,1800,2200);this.g.fill();
        this.outside={y,h,close};
    }
    private dismiss(){
        this.dialog=null;this.delivery=null;this.ranch.reset();this.market.reset();this.panels.reset();this.confirm='';this.outside=null;
    }
    private overlays(ui:FarmUI){
        this.outside=null;
        if(this.ranch.open)this.ranch.drawer(ui);
        else if(this.market.open)this.market.drawer(ui);
        else if(this.panels.open)this.panels.drawer(ui);
        else if(this.dialog)this.showDialog(ui);
        else if(this.confirm.startsWith('gift-')){
            this.modal(-235,122,()=>this.dismiss());
            this.box(0,-235,354,122,milk,18);this.confirmGift(ui.now);
        }
        this.catchOutside();
    }
    private catchOutside(){
        const b=this.outside;
        if(!b)return;
        this.area('modal-body',0,b.y,360,b.h,()=>{});
        this.area('modal-out',0,0,1800,2200,b.close);
    }
    private draw(){
        this.used=0;this.buttons=[];this.g.clear();clearGlyphs(this.g);this.yard.hide();this.ranch.clearBadges();
        const f=this.farm,now=this.now(),guest=this.guest;
        this.last=now;
        if(this.expires<Date.now()){this.notice='';this.talking=false;}
        if(this.page!=='land'||guest||this.error||this.touring||this.trail.walking)this.harvest.clear();
        const who=guest?(f.dogUntil>now?1:!this.online?this.neighbor:0):0;
        const editing=this.page==='yard'&&!this.error&&!guest;
        const daily=dailyMenu(this.me,now);
        const atTable=this.page==='meals'&&!this.error&&!guest&&daily.done&&!daily.blocked;
        if(atTable!==this.dining){
            this.dining=atTable;
            if(atTable)this.scene.lens.showYard(true);
            else {this.scene.lens.reset();this.album.stopCheers();}
            this.scene.position();
        }
        this.scene.world.active=this.page!=='ranch'||!!this.error||!this.ranch.ready;
        this.scene.refresh(f,now,this.slot,who,guest?this.synced?.code??'我':'',this.page==='land'&&!this.error,this.targets(now),['shop','animals','ranch'].includes(this.page)&&!this.error,editing||atTable,this.touring||this.trail.walking);
        if(guest||this.page!=='land'||this.touring||this.error||this.trail.walking)this.trail.show(false);
        const stage=f.picnic??0,task=PICNIC[stage],ready=!!task&&canDeliver(f,'picnic',now);
        const look=this.yardState.styles.map((v,i)=>decorOpen(this.me,i)?v:-1);
        const local=!guest&&!this.online&&!this.error,tea=this.tea;
        const lit=local&&tea.rounds>0,party=this.page==='celebrate',card=party||this.page==='tea';
        for(const n of this.faces)n.active=false;
        this.teaCard.refresh(local&&card,tea.mask,party,party?tea.rounds:tea.rounds+1);
        this.scene.lens.decorMask=guest?0:((look[1]>=0?2:0)|(look[2]>=0?4:0));
        if(editing&&this.spot>=0)look[this.spot]=this.sample;
        const lens=this.scene.lens;
        const inYard=editing||atTable||this.touring||(!guest&&!this.error&&!this.trail.walking&&this.page==='land'&&lens.y>195*lens.zoom);
        this.yard.light(inYard,look[2],now);
        this.hive.show(f,now,this.page==='land'&&!guest&&!inYard&&!this.error&&!this.trail.walking);
        this.audio.setYard(inYard);
        this.album.refresh(stage,ready,!!guest||this.trail.walking,this.touring?'tour':editing?'yard':atTable?'supper':this.page==='picnic'&&!this.error?'card':'off',this.replay,look,
            !guest&&daily.done?daily.choices[daily.pick].id:-1,lit);
        this.scene.lens.picnicStage=this.album.hasTable?stage:null;
        this.scene.life.tick(0,this.scene.lens);
        if(this.page!=='ranch'||this.error)this.ranch.hide();
        if(this.dialog==='settings'||this.dialog==='levels'){
            this.album.stopCheers();
            this.album.refresh(stage,ready,!!guest,'off',false,look,-1,lit);
            this.teaCard.refresh(false,tea.mask,false,0);
        }
        if(this.touring||this.trail.walking){
            for(const l of this.labels)l.node.active=false;
            return;
        }
        const ui=this.ui(now);
        if(!guest&&!this.error&&!editing)resourcesBar(ui,()=>{this.ranch.stopFlights();this.dialog='settings';},this.page==='ranch'||this.page==='animals'||this.page==='tasks'&&this.taskView.herd);
        else if(guest&&!this.error){
            this.box(0,351,178,44,milk);
            this.word((this.online?this.synced!.target:LOCALS[this.neighbor])+'的农场',0,351,167,21);
            this.control('host-switch',this.online?'刷新':'换一家',145,351,83,()=>{
                if(this.online)void this.send('view',this.synced?.target);
                else this.change('friends');
            },milk,43,15);
        }
        if(this.error){
            this.saveIssue(this.error);
        }else{
            switch(this.page){
                case 'land':this.land(ui);break;
                case 'tasks':taskBoard(ui,t=>{
                        this.taskTarget(t);
                        this.followedGoal=t.key;
                    },()=>{this.change('shop');this.market.fertilizer();},this.taskView,
                    this.blocking?undefined:(i,x,y,size)=>this.ranch.portrait(i,x,y,size));break;
                case 'shop':this.market.shop(ui);break;
                case 'animals':this.market.shop(ui,this.ranch);break;
                case 'ranch':this.ranch.draw(ui);break;
                case 'yard':
                    this.yard.draw(ui,{
                        spot:this.spot,sample:this.sample,confirm:this.confirm,
                        choose:(slot,style)=>this.chooseSpot(slot,style),
                        ask:key=>{this.confirm=key;},
                        album:this.album,
                    });
                    if(this.dialog)this.yard.hide();
                    break;
                case 'stock':this.panels.stock(ui);break;
                case 'meals':{
                    if(atTable)this.album.touches(ui);
                    this.panels.meals(ui);
                    if(atTable)ui.area('modal-out',0,122,400,200,()=>this.album.stopCheers());
                    const slot=this.mealStock;
                    this.control('meals-origin',slot>=0?'‹ 牧产':'‹ 任务',-146,267,76,()=>{
                        this.change(slot>=0?'stock':'tasks');
                        if(slot>=0)this.panels.products(slot,this.me,this.now());
                    },milk,47,16);
                    break;
                }
                case 'diary':this.panels.diary(ui);break;
                default:
                    this.box(0,-16,362,547,'#96B968',22);this.box(0,-12,362,547,milk,22);
                    if(this.page==='picnic')this.picnicPage(now);
                    if(this.page==='friends'||this.page==='visits')this.friends(now);
                    if(card)this.teaPage(now);
                    if(this.page==='code')this.code();
                    if(this.page==='connect')this.connect();
            }
            if(guest)this.control('home','回到我的农场',0,-338,250,()=>{
                if(this.online)void this.send('view');else {this.neighbor=-1;this.change('land');}
            });
            else if(!editing){
                const tabs:Page[]=['land','shop','stock','friends','diary'];
                this.box(0,-342,371,73,'#774727',23);this.box(0,-339,371,73,'#DAA663',23);
                this.box(0,-336,368,71,milk,22);
                const stocked=canDeliver(f,'order',now);
                tabs.forEach((p,i)=>{
                    const x=(i-2)*73,on=this.page===p||p==='shop'&&this.page==='animals'||p==='friends'&&(card||this.page==='visits');
                    if(on){this.box(x,-338,66,61,'#175032',17);this.box(x,-335,66,61,green,17);}
                    navArt(this.g,x,-324,i);
                    if(p==='stock'&&stocked||p==='diary'&&(dayOf(now)>f.day||ready)||
                        p==='friends'&&local&&(this.local.unread||tea.mask===7&&dayOf(now)>tea.day)){
                        dot(this.g,x+18,-315,5.6,milk);dot(this.g,x+18,-315,4.3,'#EB5326');
                    }
                    this.word(['田地',SHOP_NAME,'仓库','邻居','手记'][i],x,-352,63,14,on?milk:ink);
                    this.area('tab'+i,x,-337,71,68,()=>this.change(p));
                });
            }
        }
        if(!this.error)this.overlays(ui);
        if(!this.blocking&&this.talking&&this.notice&&!this.error&&!this.pending&&this.page==='land')this.hostCard(now,who);
        else if(this.pending||this.notice){
            const y=350;
            const x=16,w=228;
            for(let i=0;i<this.used;i++){
                const l=this.labels[i],pos=l.node.position;
                if(Math.abs(pos.y-y)<=23&&Math.abs(pos.x-x)<w/2+15)l.node.active=false;
            }
            this.buttons=this.buttons.filter(t=>Math.abs(t.y-y)>22||Math.abs(t.x-x)>w/2+t.w/2);
            this.area('toast',x,y,w,44,()=>{});
            this.box(x,y,w,42,'#184832',20);this.word(this.pending?'正在同步…':this.notice,x,y,w-18,16,milk);
        }
        for(let i=this.used;i<this.labels.length;i++)this.labels[i].node.active=false;
    }
    private askHost(){
        this.follow=null;this.slot=-1;
        this.scene.companion.react(true,0);
        if(this.guest){
            const now=this.now(),f=this.farm;
            const count=f.plots.filter(p=>p&&p.end<=now&&!p.taken.includes(this.synced?.code??'我')&&p.taken.length<2).length;
            this.tip(f.dogUntil>now?'奶狗正在守田，可以帮忙照料':count?'还有 '+count+' 块田可以摘菜':'看看有没有要浇水或除虫的幼苗吧');
            this.talking=true;this.expires=Date.now()+4200;return;
        }
        const o=order(this.me),product=o.kind==='product';
        const need=product?o.qty-penOf(this.me,o.i).stock:reservedStock(this.me,this.now())[o.i]-this.me.stock[o.i];
        const crop=product?LIVESTOCK[o.i].product:CROPS[o.i].name;
        this.tip(need>0?'订单还差 '+need+' 个'+crop:crop+'备齐啦，能交货了！',4500);
        this.talking=true;
    }
    private hostCard(now:number,who:number){
        const l=this.scene.lens,high=l.y+175*l.zoom>192;
        // Keep the order bubble below the fixed signs, even when zoomed.
        const y=216;
        this.box(0,y-3,340,63,'#9C6735',21);
        this.box(0,y,340,63,'#FFFBE5',21);
        if(!high){
            this.g.fillColor=paint('#FFFBE5');
            this.g.moveTo(l.x-12,y-29);this.g.lineTo(l.x,y-42);this.g.lineTo(l.x+11,y-29);
            this.g.close();this.g.fill();
        }
        const name=LOCALS[who];
        const o=order(this.me),ready=canDeliver(this.me,'order',now);
        const target=o.kind==='product'?null:ingredient(this.me,{i:o.i,qty:reservedStock(this.me,now)[o.i]},now);
        if(this.guest){
            this.word(name+'  ·  邻里小帮手',0,y+13,306,14,brown,false);
            this.word(this.notice,0,y-10,305,17);
        }else{
            dot(this.g,-137,y,23,'#FFE8A0');
            if(target)produce(this.g,-137,y,o.i,.89);else productArt(this.g,-137,y,o.i,46);
            this.word(name+'  ·  交货得 '+o.price+' 金币',-22,y+12,169,14,brown,false);
            this.word(this.notice,-22,y-10,169,17);
            const label=ready?'去仓库':!target?(o.i===apiary?'找蜂箱':'去牧舍'):target.step==='space'?'看田地':ingredientButton(target,now);
            this.control('host-guide',label,113,y,89,()=>{
                if(ready)this.change('stock');
                else if(target)this.findIngredient(o.i,target.qty);
                else this.findProduct(o.i);
            },green,43,16);
        }
        // Catch taps on the speech itself before testing the buildings behind it.
        this.area('host-card',0,y,340,64,()=>{});
    }
    // A shortcut records what was just done. It never changes the meaning of
    // tapping another crop. Only a visible packet can repeat on empty soil.
    private follow:'plant'|'water'|'harvest'|null=null;
    private choose(i:number,k:number){
        if(this.guest||!CROPS[i]||CROPS[i].level>this.me.level)return;
        this.seed=i;this.slot=k;
        if(k<0){
            this.follow=this.me.plots.includes(null)?'plant':null;
            if(!this.follow)this.tip('没有空地，等收获后再播种');
        }else if(!this.me.seeds[i])this.market.refill(k,i);
        else this.play('plant',k,i);
    }
    private taskTarget(t:FarmTask){
        if(t.kind==='viewStorage'||t.kind==='viewField'){
            this.change(t.kind==='viewField'?'land':'stock');
            return;
        }
        if(t.animal>=0){
            const now=this.now(),i=t.animal,p=penOf(this.me,i),a=LIVESTOCK[i];
            if(!ranchOpen(this.me)||!p.owned){
                if(i===apiary)this.findProduct(i);
                else {this.change('animals');this.ranch.focus(i);}
                return;
            }
            if(!p.readyAt&&!canGraze(this.me,i,now)&&spareFeed(this.me,i,now)===0){
                this.findIngredient(a.feed,reservedStock(this.me,now)[a.feed]+1,i);
                this.fieldFrom='tasks';
                return;
            }
            this.findProduct(i);
            this.tip(p.readyAt?(p.readyAt>now?a.product+'还需 '+duration((p.readyAt-now)/1000):
                (t.kind==='feedAnimal'?(a.id==='bee'?'先取蜜':'先收'+a.product):a.id==='bee'?'点蜂箱取蜜':'点'+a.name+'，'+a.collectLabel)):
                canGraze(this.me,i,now)?'点'+a.name+' · 吃牧草':
                (a.id==='bee'?'摆花':(t.kind==='collectAnimal'?'先喂':'喂')+a.name)+' · '+CROPS[a.feed].name+' ×1');
            return;
        }
        this.change('land');this.fieldFrom='tasks';
        const now=this.now(),plots=this.me.plots,empty=plots.includes(null);
        const options=CROPS.filter(c=>this.me.seeds[c.slot]>0&&cropOpen(this.me,c.slot)).sort((a,b)=>a.time-b.time);
        const crop=t.crop>=0?t.crop:options[0]?.slot??0;
        this.market.focus(crop);
        if(t.kind==='care'){
            this.slot=plots.findIndex(p=>p&&p.end>now&&p.trouble);
            this.tip(this.slot<0?'这茬已成熟，留意下一茬的虫草':'点亮起的作物，除虫或除草');
            return;
        }
        const ripe=plots.findIndex(p=>p&&p.end<=now&&(t.crop<0||p.crop===t.crop));
        const thirsty=plots.findIndex(p=>p&&p.end>now&&!p.wet);
        if(t.kind==='water'&&thirsty>=0){
            this.slot=thirsty;this.follow='water';this.tip('点水滴，给作物浇水');return;
        }
        if(t.kind==='harvest'&&ripe>=0){
            this.slot=ripe;this.tip('点亮起的作物收获');return;
        }
        // Focus a matching plant without touching it, or choose seeds without sowing.
        const growing=plots.reduce((best,p,i)=>{
            if(!p||p.end<=now||t.crop>=0&&p.crop!==t.crop)return best;
            return best<0||p.end<plots[best]!.end?i:best;
        },-1);
        const quick=t.crop<0&&empty&&!!options.length&&growing>=0&&dayOf(plots[growing]!.end)>dayOf(now);
        if(t.kind==='harvest'&&growing>=0&&!quick){
            this.slot=growing;this.tip('等'+CROPS[plots[growing]!.crop].name+'成熟后收获');return;
        }
        if(empty){
            this.choose(crop,-1);
            const name=CROPS[crop].name;
            this.tip(!this.me.seeds[crop]?'缺'+name+'种子，选地后可补种':
                t.kind==='plant'?'点空地种'+name:t.kind==='water'?'先播种，再点水滴':'先种'+name+'，成熟后收获');
            return;
        }
        this.slot=plots.reduce((best,p,i)=>p!.end<plots[best]!.end?i:best,0);
        this.tip(plots[this.slot]!.end<=now?'先收获，腾出空地':'等亮起的作物成熟后腾地');
    }
    private findProduct(i:number){
        const origin=this.page==='land'?this.fieldFrom:this.page;
        if(i===apiary&&penOf(this.me,i).owned){
            this.change('land');this.feedReturn=-1;this.hive.focus();
            if(origin==='stock'||origin==='meals'||origin==='tasks'||origin==='picnic')this.fieldFrom=origin;
            return;
        }
        if(i===apiary&&ranchOpen(this.me)&&this.me.houses[houseOf(i)]>=barnStep(i)){
            this.change('animals');this.ranch.focus(i);return;
        }
        this.change('ranch');this.viaOrder=origin==='stock';
        if(ranchOpen(this.me))this.ranch.focus(i);
    }
    private findIngredient(i:number,qty:number,animal=-1){
        const origin=this.page==='land'?this.fieldFrom:this.page;
        // Re-evaluate on release. Waiting at a button until a crop ripens
        // can only change the destination; it can never consume items.
        const now=this.now(),target=ingredient(this.me,{i,qty},now),crop=CROPS[i];
        if(target.step==='stored')return;
        this.change('land');
        this.feedReturn=animal;this.market.focus(i);
        if(origin==='stock'||origin==='meals'||origin==='picnic'||origin==='ranch'||origin==='tasks')this.fieldFrom=origin;
        if(target.step==='locked'){
            this.tip('到 '+crop.level+' 级解锁'+crop.name);
        }else if(target.step==='sow'){
            this.choose(i,-1);
            this.tip(this.me.seeds[i]?'点亮起的空地种'+crop.name:'缺'+crop.name+'种子，选地后可补种');
        }else{
            this.slot=target.slot;
            const plant=this.me.plots[target.slot]!;
            const name=CROPS[plant.crop].name;
            if(target.step==='space'){
                this.tip(target.end<=now?'田已满，先收'+name+'腾地':'田已满，'+name+'最先成熟');
            }else if(target.step==='gather')this.tip('点亮起的'+name+'收获');
            else this.tip(name+'已种下 · '+duration((target.end-now)/1000)+'后成熟');
        }
    }
    private targets(t:number){
        const ids:number[]=[],action=this.follow;
        if(action&&!this.guest)this.me.plots.forEach((p,i)=>{
            if(!p?action==='plant':p.end<=t?action==='harvest':action==='water'&&!p.wet)ids.push(i);
        });
        return ids;
    }
    private visitField(i:number){
        const f=this.farm,c=f.plots[i],guest=!!this.guest,now=this.now();
        const packet=this.follow==='plant';
        this.follow=null;this.slot=i;
        if(i===f.plots.length){
            if(!guest)this.dialog='expand';
            else this.slot=-1;
            return;
        }
        if(!c){
            if(guest)this.tip('邻居正在休耕');
            else if(packet)this.choose(this.seed,i);
            else this.market.pick(i,this.seed);
            return;
        }
        if(c.end<=now){if(this.play(guest?'steal':'harvest',i))this.slot=-1;}
        else if((c.trouble&&!c.wet)||(!guest&&!c.fed&&c.wet&&!c.trouble))this.dialog='care';
        else if(c.trouble)this.play(c.trouble,i);
        else if(!c.wet)this.play('water',i);
        else this.dialog='detail';
    }
    private batch(ids:number[],action:NonNullable<FarmGame['follow']>,paired:boolean){
        const type=action==='plant'?'sow':action==='water'?'irrigate':'reap',crop=this.seed;
        const missing=type==='sow'?ids.length-this.me.seeds[crop]:0;
        const text=missing>0?'补 '+missing+' 颗 · '+missing*CROPS[crop].cost+' 金币':
            '全田'+(type==='sow'?'播种':type==='irrigate'?'浇水':'收获')+' ×'+ids.length;
        this.control('batch-'+type,text,paired?93:0,-252,paired?176:198,()=>{
            const fresh=this.targets(this.now());
            if(action!==this.follow||ids.length!==fresh.length||fresh.some((id,i)=>id!==ids[i])){
                this.tip('可操作的地块有变化，请再选一次');return;
            }
            if(missing>0){this.market.bulk(crop);return;}
            if(this.play(type,-1,crop)||this.online){
                this.follow=null;this.slot=-1;
            }
        },gold,56,16,action);
    }
    private fieldActions(now:number){
        if(this.talking||this.blocking||this.pending)return;
        const ids=this.targets(now),p=this.me.plots[this.slot],k=this.slot;
        const packet=this.follow==='plant'&&ids.length>0;
        const growing=!!p&&p.end>now&&!packet;
        // A recipe or animal needs one planting first. Do not offer to restock
        // every empty field until the player actually starts planting.
        const batch=this.follow&&ids.length>1&&!(packet&&this.fieldFrom&&this.slot<0);
        // A neighbouring crop can ripen between taps. Never slide a
        // consumable under the player's previous whole-field water target.
        const x=batch||this.follow==='water'?-92:0,y=-252;
        if(packet){
            this.box(x,y-3,174,56,'#966338',18);this.box(x,y,174,56,milk,18);
            seedPacket(this.g,x-60,y,this.seed,43);
            this.word(CROPS[this.seed].name+' ×'+this.me.seeds[this.seed],x+16,y+10,125,16);
            this.word('换种  ›',x+16,y-11,125,15,brown);
            this.area('change-seed',x,y,174,58,()=>this.market.pick(-1,this.seed));
        }else if(growing){
            // The selected plot owns its tool. Do not cover a neighbouring bed.
            const w=p.fed?170:104,cx=p.fed?x:x-35;
            this.box(cx,y-3,w,58,'#966338',16);this.box(cx,y,w,58,milk,16);
            if(p.fed)produce(this.g,cx-57,y,p.crop,.83);
            const tx=cx+(p.fed?20:0);
            this.word(CROPS[p.crop].name+'  ›',tx,y+11,92,16);
            this.word(duration((p.end-now)/1000),tx,y-10,99,14,brown);
            this.area('plot-detail-'+k,cx,y,w,58,()=>{this.dialog='detail';});
            if(!p.fed)this.fertilizerIcon(x+55,y,'quick-feed-'+k,k);
        }
        if(batch&&this.follow)this.batch(ids,this.follow,packet||growing);
    }
    private fertilizerIcon(x:number,y:number,id:string,k:number){
        const stock=this.me.bags;
        this.box(x,y-3,64,58,'#AD6A29',16);this.box(x,y,64,58,stock?'#FFE194':milk,16);
        toolArt(this.g,'feed',x,y+9,35);
        this.word(stock?'施肥 ×1':'补肥料',x,y-16,60,14,brown);
        this.area(id,x,y,64,58,()=>{
            this.dismiss();
            if(!stock)this.market.fertilizer();
            else this.commit({type:'feed',slot:k});
        });
    }
    private land(ui:FarmUI){
        const {now}=ui,f=this.farm,p=f.plots[this.slot],l=this.scene.lens;
        if(!this.guest){


            const task=this.fieldFrom==='picnic'?PICNIC[f.picnic??0]:null;
            const sign=task?(canDeliver(f,'picnic',now)?'去送菜':'回野餐'):
                this.fieldFrom==='meals'?'回餐单':this.fieldFrom==='stock'?'回订单':'';
            gardenSigns(ui,sign,l.zoom>1,()=>{
                l.toggle();this.scene.position();this.slot=-1;
            },()=>{this.scene.reset();this.slot=-1;},!!task,this.feedReturn<0?undefined:{
                animal:this.feedReturn,go:()=>this.feedReturn===apiary?this.findProduct(apiary):this.change('ranch'),
                portrait:(x,y)=>!this.blocking&&this.ranch.portrait(this.feedReturn,x,y,32)
            });
            this.fieldActions(now);
            // The seed picker can leave an empty plot selected after Cancel.
            // Hide the footpath only while a real field action occupies its band.
            this.trail.show(!this.blocking&&!this.pending&&!this.talking&&
                !this.buttons.some(b=>b.y< -210),f.ranch?.pens.some((p,i)=>i!==apiary&&p.readyAt>0&&p.readyAt<=now),ranchOpen(f));
            const status=!p&&!this.follow&&!this.talking;
            if(status&&this.local.unread&&!this.online&&l.y===0)
                this.control('notice-visit','伙伴来访  ›',0,211,140,()=>this.change('visits'),milk,40,16,'diary');
            else if(status&&l.y<=80&&f.dogUntil>now){
                this.box(0,211,134,34,milk);this.word('守田 '+duration((f.dogUntil-now)/1000),0,211,127,14);
            }
        }else{
            this.box(0,-241,361,99,milk,22);
            if(!this.online)this.guestTools(now);
            this.word('帮忙照料可集章，点熟果摘菜',0,-266,325,16);
            if(!this.online)this.control('guest-tea','茶会 '+this.countStamps()+'/3',122,-223,95,()=>this.change('tea'),milk,45,15);
            for(const x of [100,159]){
                lensArt(this.g,x,277,x===159,l.zoom>1);
                this.area('guest-lens'+x,x,277,56,56,()=>{
                    if(x===159)this.scene.reset();else{l.toggle();this.scene.position();}
                });
            }
            this.box(-58,277,246,33,milk);
            this.word('长周期作物首次见熟后保留 10 分钟',-58,277,237,14,ink);
        }
        if(this.guest&&p&&l.y<=80&&!this.blocking&&now<p.end&&!this.talking){
            // A tag placed above or below the selected crop would own the next
            // row's tap. Keep the sign in the village, aligned to its column.
            const pos=l.center(this.slot);
            if(pos.y<168&&pos.y> -186&&Math.abs(pos.x)<191){
                const x=Math.max(-106,Math.min(106,pos.x));
                this.box(x,209,149,38,milk,17);
                this.word(CROPS[p.crop].name+' · '+duration((p.end-now)/1000)+'  ›',x,209,142,15,brown);
                this.area('plot-detail-'+this.slot,x,209,149,52,()=>{this.dialog='detail';});
            }
        }
    }
    private showDialog(ui:FarmUI){
        const {now}=ui,k=this.slot,p=this.farm.plots[k],cancel=()=>this.dismiss();
        const card=(y:number,h:number,w=348,x=0)=>{
            this.modal(y,h+8,cancel);
            this.box(x,y-4,w,h,'#8A512C',22);
            this.box(x,y,w,h,milk,22);
        };
        if(this.dialog==='delivery'&&this.delivery){
            const {warning,action,quote}=this.delivery;
            // Avoid every delivery target beneath the confirmation.
            const cy=action.type==='order'?-8:109;
            card(cy,245);
            this.word(warning.name+'还缺食材',0,cy+84,311,23);
            this.word(warning.names.join('、')+'已预留',0,cy+40,322,17,brown);
            warning.deficits.forEach(({i,qty},index)=>{
                const x=(index-(warning.deficits.length-1)/2)*148;
                produce(this.g,x-49,cy-4,i,.8);
                this.word(CROPS[i].name+' ×'+qty,x+20,cy-4,100,19);
            });
            this.control('delivery-cancel','取消',-86,cy-74,131,cancel,milk,56,18);
            this.control('delivery-find','去备货',75,cy-74,155,()=>{
                cancel();
                if(quote!==saleQuote(this.me,this.now()))this.tip('库存或日期已变，未交付');
                else {
                    const i=warning.deficits[0].i;
                    this.findIngredient(i,reservedStock(this.me,this.now())[i]);
                }
            },green,56,18);
            return;
        }
        if(this.dialog==='levels'){levelsCard(ui,cancel);return;}
        if(this.dialog==='settings'){
            card(0,399);
            this.word('农场设置',0,163,300,23);
            for(const key of ['music','effects','motion'] as const){
                const music=key==='music',motion=key==='motion',y=music?100:motion?-32:34;
                const on=motion?lightMotion():music?this.audio.musicEnabled:this.audio.effectsEnabled;
                this.box(0,y,306,57,on?'#DEF1D0':'#EEEEDC',16);
                if(!motion)toolArt(this.g,music?'music':on?'sound':'mute',-119,y,39);
                else toolArt(this.g,'reset',-119,y,34);
                this.word(motion?'减少动效':music?'背景音乐':'游戏音效',-45,y,101,18);
                this.box(96,y,76,36,on?green:'#687161',18);
                dot(this.g,96+(on?20:-20),y,14,milk);
                this.word(on?'开':'关',96+(on?-14:14),y,26,15,milk);
                this.area('audio-'+key,0,y,306,60,()=>{
                    if(key==='motion'){toggleMotion();return;}
                    const issue=this.toggleSound(key);if(issue)this.tip(issue);
                });
            }
            this.word('碰碰池可单独静音',0,-90,270,14,brown);
            this.control('refresh','刷新',-80,-145,143,()=>{
                cancel();
                if(this.online)void this.send('view',this.synced?.target);
                else {this.local.refresh(this.now(),this.neighbor);this.tip('农场已刷新',1100);}
            },gold,50,17);
            this.control('close-settings','返回',80,-145,143,cancel,green,50,17);
            return;
        }
        if(this.dialog==='expand'){
            const cost=areaCost(k),level=areaLevel(k);
            // Never put a paid action under the deed, even on a panned field.
            const dy=this.scene.lens.center(k).y<0?162:0;
            card(dy-24,250);
            toolArt(this.g,'expand',-99,dy+57,53);
            this.word('开垦第 '+(k+1)+' 块田',24,dy+57,221,22);
            const rank=this.me.level>=level,funds=this.me.coins>=cost;
            for(const left of [true,false]){
                const x=left?-81:81,ok=left?rank:funds;
                this.box(x,dy-9,154,64,ok?'#E0F2C4':'#FBE6C9',14);
                if(left)toolArt(this.g,'plant',x-50,dy+2,25);else toolArt(this.g,'coin',x-50,dy+2,24);
                this.word(left?'种植 '+level+' 级':cost+' 金币',x+12,dy+3,111,17,brown);
                this.word(ok?'已满足':left?'还差 '+(level-this.me.level)+' 级':'还差 '+(cost-this.me.coins)+' 金币',x,dy-24,148,15,ok?green:'#9B431F');
            }
            this.control('expand-cancel','取消',-84,dy-95,126,cancel,'#F5E7CB',53,17);
            if(rank&&funds){
                this.control('expand-'+k,'开垦 · '+cost+' 金币',70,dy-95,167,()=>{
                    if(this.commit({type:'expand',slot:k,cost})){cancel();this.follow=null;}
                },gold,53,17);
            }else this.control('expand-tasks','去做任务',70,dy-95,167,()=>this.change('tasks'),green,53,17);
            return;
        }
        if(!p){cancel();return;}
        const name=CROPS[p.crop].name,ripe=p.end<=now;
        if(this.dialog==='care'&&!ripe){
            const actions:string[]=[];
            if(p.trouble)actions.push(p.trouble);
            if(!p.wet)actions.push('water');
            if(!p.fed&&!this.guest)actions.push('feed');
            const pt=this.scene.lens.center(k),w=actions.length===3?251:181;
            const x=Math.max(w/2-184,Math.min(184-w/2,pt.x));
            const y=pt.y+(pt.y>77?-104:104);
            card(y,118,w,x);
            const until=(p.end-now)/1000,advance=feedAdvance(p,now)/1000;
            const effect=actions.includes('feed')&&this.me.bags&&until<=advance?'施肥即熟':duration(until);
            this.word(name+' · '+effect,x,y+36,w-14,16);
            actions.forEach((id,i)=>{
                const a=x+(actions.length===1?39:79*(i-(actions.length-1)/2)),cy=y-13;
                if(id==='feed'){this.fertilizerIcon(a,cy,'care-feed-'+k,k);return;}
                this.box(a,cy,69,62,id==='water'?'#CEF2FA':'#E7F4BD',15);
                toolArt(this.g,id,a,cy+9,37);
                this.word(id==='water'?'浇水':id==='bug'?'除虫':'除草',a,cy-18,63,15);
                this.area('care-'+id+'-'+k,a,cy,74,68,()=>{cancel();this.play(id,k);});
            });
            if(actions.length===1){
                this.control('feed-cancel','取消',x-41,y-13,71,cancel,'#F5E7CB',55,15);
            }
            this.area('care-back',x,y,w,118,()=>{});
            this.buttons.push({id:'modal-out',x:0,y:0,w:1800,h:2200,run:cancel});this.outside=null;
            return;
        }
        const canFeed=!ripe&&!p.fed&&!this.guest,feed=canFeed&&this.me.bags>0;
        card(-18,218);
        produce(this.g,-111,42,p.crop,1.42);
        this.word(name+(ripe?'  ·  已成熟':'  ·  '+duration((p.end-now)/1000)+'后成熟'),34,44,233,20);
        const gain=feedAdvance(p,now)/1000;
        const advance=p.end-now<=gain*1000?'立即成熟':duration(gain);
        const state=[p.wet?'已浇水':'可浇水',p.fed?'已施肥':'',p.trouble==='bug'?'有虫':p.trouble==='weed'?'有草':''].filter(Boolean);
        this.word(feed?'现有 '+this.me.bags+' 袋 · 用 1 袋'+(advance==='立即成熟'?advance:'提前 '+advance):
            canFeed?'肥料已用完，购买后需另行施肥':
            ripe?'回到田里收获':state.join('   ·   '),0,-9,314,17,brown);
        if(feed){
            this.control('feed-cancel','取消',-84,-81,129,cancel,milk,50);
            this.control('feed-'+k,'施肥 ×1',75,-81,161,()=>{
                if(this.commit({type:'feed',slot:k})||this.online)cancel();
            },gold,50,18,'feed');
        }else if(canFeed){
            this.control('feed-cancel','取消',-84,-81,129,cancel,milk,50);
            this.control('refill-bag','补肥料',75,-81,161,()=>{cancel();this.market.fertilizer();},gold,50,18,'feed');
        }else this.control('detail-close','返回田地',0,-81,210,cancel,green,49);
    }
    private chooseSpot(i:number,style=this.yardState.styles[i]??0){
        this.spot=i;this.sample=style;this.confirm='';
    }
    private picnicPage(now:number){
        const f=this.me,stage=f.picnic??0,task=PICNIC[stage];
        this.word('奶家野餐会   ·   '+stage+'/3',0,233,328,22);
        if(!task){
            this.word('小院开席啦！',0,-53,320,24);
            this.word('奶兔、奶狗和奶蛙都来啦',0,-99,312,18);
            this.word('桌布和食物留在河畔，合照收进了手记',0,-145,338,15,brown,false);
            this.control('album-play','重温野餐合照',0,-235,236,()=>this.showTable(true),green,47,18);
            return;
        }
        this.word(['奶兔的萝卜篮','奶狗的番茄盘','奶蛙的玉米沙拉'][stage],0,-41,312,20);
        const {rows,next}=kitchenPlan(f,task,now);
        rows.forEach(({i,qty,have,step,end},j)=>{
            const x=(j-(rows.length-1)/2)*168,w=rows.length===1?252:162;
            const crop=CROPS[i],done=step==='stored';
            const status=done?'已备齐':step==='gather'?'去收获':step==='growing'?duration((end-now)/1000)+'后熟':
                step==='space'?'田已满':step==='locked'?crop.level+'级解锁':'还缺 '+(qty-have)+' 个';
            this.box(x,-101,w,72,done?'#A6CA7F':'#D59A4D');
            this.box(x,-98,w,72,done?'#E3F2CB':'#FCECC1');
            produce(this.g,x-51,-85,i,.63);
            this.word(crop.name+' '+have+'/'+qty,x+14,-85,w-35,16);
            this.word(status+(done?'':'  ›'),x,-115,w-4,15,brown);
            if(!done)this.area('picnic-item-'+i,x,-98,w,72,()=>this.findIngredient(i,reservedStock(f,now)[i]));
        });
        this.word('交付得 '+task.price+' 金币  ·  '+task.xp+' 经验',0,-157,316,17);
        this.word(sharedPicnic(f)?'和仓库是同一单，只需交一次':'野餐单与仓库订单分别交付',0,-185,322,14,brown,false);
        if(!next)this.control('picnic-'+stage,'送到野餐桌',0,-235,230,()=>this.play('picnic',stage),green,47,18);
        else this.control('picnic-plant-'+next.i,ingredientButton(next,now),0,-235,230,
            ()=>this.findIngredient(next.i,reservedStock(f,now)[next.i]),green,47,18);
    }
    private pager(count:number,n:number,y:number){
        if(this.offset>=n)this.control('prev-'+this.offset,'上一页',-88,y,130,()=>{this.offset-=n;},milk,37,15);
        if(count>this.offset+n)this.control('next-'+this.offset,'下一页',88,y,130,()=>{this.offset+=n;},milk,37,15);
    }
    private visit(i:number){
        this.neighbor=i;
        this.local.refresh(this.now(),i);
        this.change('land');
    }
    private guestTools(now:number){
        const t=this.tea,i=this.neighbor;
        if(t.mask&(1<<i)){
            const next=LOCALS.findIndex((_,k)=>!(t.mask&(1<<k)));
            this.control('guest-tea-card','印章 '+this.countStamps()+'/3',-128,-223,103,()=>this.change('tea'),milk,38,16);
            this.control('guest-next-'+next,next<0?'看茶会':'去'+LOCALS[next]+'家',-15,-223,113,()=>next<0?this.change('tea'):this.visit(next),gold,38,16);
            return;
        }
        this.control('find-sprout','找幼苗',-128,-223,94,()=>{
            const at=this.now();
            const k=this.farm.plots.findIndex(p=>p&&p.end>at&&(!p.wet||p.trouble));
            if(k<0){this.tip('暂时不用照料，也可以送一份余粮');return;}
            this.scene.reset();this.slot=k;this.tip('点亮起的幼苗帮忙集章');
        },green,38,16);
        const crop=giftOf(this.me,now);
        this.control('gift-open-'+crop,crop<0?'送菜集章':'送'+CROPS[crop].name+'集章',-16,-223,119,()=>{
            if(crop<0){this.tip('没有多余收成，帮忙也能集章');return;}
            this.slot=-1;this.confirm=['gift',i,crop,t.rounds,dayOf(now)].join('-');
        },gold,38,16);
    }
    private confirmGift(now:number){
        const [_,who,crop,round,day]=this.confirm.split('-').map(Number);
        const key=this.confirm;
        if(who!==this.neighbor||round!==this.tea.rounds||day!==dayOf(now)||giftOf(this.me,now)!==crop){
            this.confirm='';
            this.word('库存或日期已变，未送出',0,-233,316,18);
            return;
        }
        this.word('送给'+LOCALS[who]+'  '+CROPS[crop].name+' ×1  ·  只用多余收成',0,-207,325,16);
        this.control('cancel-gift','取消',-93,-251,113,()=>{this.confirm='';},milk,43,16);
        this.control('gift-'+who+'-'+crop,'确认送出',75,-251,174,()=>{
            if(this.confirm!==key||this.neighbor!==who)return;
            this.confirm='';
            const msg=this.local.play({type:'gift',slot:day,crop,round},this.now(),who);
            if(!this.error&&this.tea.mask&(1<<who))this.audio.farmFx('gift');
            this.tip(msg);
        },green,43,17);
    }
    private countStamps(){return LOCALS.filter((_,i)=>this.tea.mask&(1<<i)).length;}
    private teaPage(now:number){
        const t=this.tea,day=dayOf(now);
        if(this.page==='celebrate'){
            this.word('第 '+t.rounds+' 场  ·  星灯茶会',0,-19,315,24,night);
            this.word(this.received?'获得 1 袋肥料，去田里施肥吧':'茶会留影  ·  奶家伙伴都到齐啦',0,-65,320,17,brown);
            this.word('河畔小院的星灯已经点亮',0,-105,310,17);
            this.word('去小院看看伙伴们吧',0,-145,315,15,brown,false);
            this.control('tea-yard','看看小院',-82,-226,151,()=>this.change('yard'),gold,47,17);
            this.control('tea-friends','回到邻居',82,-226,151,()=>this.change('friends'),green,47,17);
            return;
        }
        this.word('互助印章  '+this.countStamps()+' / 3',0,-10,310,21,night);
        LOCALS.forEach((name,i)=>{
            const x=[-108,108,0][i],on=!!(t.mask&(1<<i));
            this.box(x,-61,100,57,on?'#FFE094':'#ECF0E0',14);
            this.word(name,x,-49,95,16);
            this.word(on?'已集章':'去帮忙  ›',x,-73,95,14,on?brown:green);
            this.area('stamp'+i,x,-61,100,57,()=>this.visit(i));
        });
        if(t.mask===7&&day>t.day){
            this.control('tea-start','用 3 枚章开茶会',0,-155,258,()=>{
                const msg=this.local.play({type:'tea',slot:day},this.now());
                if(this.error||this.tea.rounds!==t.rounds+1){this.tip(msg);return;}
                this.audio.farmFx('tea');this.change('celebrate');this.received=true;
            },gold,48,18);
        }else{
            this.word(day<=t.day?'今天已开席，明天再来吧':'点上方伙伴，浇水、除草、除虫或送菜',0,-133,328,16);
            this.word('每位伙伴一枚章，没集齐也会保留',0,-167,326,15,brown,false);
        }
        this.word(t.rounds?'每天可开席一次  ·  每场得 1 袋肥料':'开席得 1 袋肥料，首次点亮小院星灯',0,-209,332,15,brown);
        if(t.rounds)this.control('tea-replay','重温茶会',-81,-253,145,()=>this.change('celebrate'),milk,36,15);
        this.control('tea-back','回到邻居',t.rounds?81:0,-253,145,()=>this.change('friends'),green,36,15);
    }
    private localList(now:number){
        const visits=this.page==='visits',t=this.tea,day=dayOf(now);
        this.control('neighbors','角色邻居',-82,228,156,()=>this.change('friends'),visits?milk:green,40);
        this.control('visits','来访记录',82,228,156,()=>this.change('visits'),visits?green:milk,40);
        if(this.local.unread)dot(this.g,133,234,5,'#EB5326');
        this.word('本地伙伴  ·  不连接微信好友',0,182,327,14,brown,false);
        if(visits){
            if(!t.events.length){
                produce(this.g,0,83,3,1.6);
                this.word('还没有伙伴来过',0,14,322,21);
                this.word('种下作物后，伙伴会来浇水或摘菜',0,-27,330,16,brown,false);
                this.control('visits-home','去田里种菜',0,-95,188,()=>this.change('land'));
            }else{
                t.events.slice(this.offset,this.offset+4).forEach((e,i)=>{
                    const y=124-i*66,d=day-dayOf(e.at),name=LOCALS[e.who];
                    const m=Math.floor(e.at/60000+480)%1440;
                    const time=(d===0?'今天':d===1?'昨天':d>1?d+'天前':'来访')+' '+Math.floor(m/60)+':'+('0'+m%60).slice(-2);
                    this.box(0,y,333,60,i%2?'#FFF0D0':'#ECF2D9');
                    produce(this.g,-135,y,e.crop,.91);
                    this.word(name+(e.kind==='water'?'给'+CROPS[e.crop].name+'浇了水':'摘走了'+CROPS[e.crop].name+' ×1'),-21,y+11,177,16);
                    this.word(time,-21,y-12,177,13,brown,false);
                    this.control('visit-'+e.who+'-'+e.at,'回访',118,y,81,()=>this.visit(e.who),green,40);
                });
                if(t.events.length===1){
                    const e=t.events[0],face=this.faces[e.who];
                    face.active=true;face.setPosition(0,20);face.setScale(1.48,1.48,1);
                    this.word(LOCALS[e.who]+'来串门啦',0,-58,301,21);
                    this.word('点「回访」去看看，帮忙照料就能集章',0,-101,334,15,brown,false);
                }
                this.pager(t.events.length,4,-137);
            }
        }else LOCALS.forEach((name,i)=>{
            const y=112-i*100,on=!!(t.mask&(1<<i)),home=this.local.data.homes[i];
            const ripe=home.plots.filter(p=>p&&p.end<=now&&!p.taken.includes('我')&&p.taken.length<2&&home.dogUntil<=now).length;
            const care=home.plots.filter(p=>p&&p.end>now&&(!p.wet||p.trouble)).length;
            this.box(0,y-2,334,90,'#DBC998',17);
            this.box(0,y,334,90,['#EAF3D5','#FFEDC9','#DDF3F0'][i],17);
            dot(this.g,-127,y,32,milk);
            const actor=this.faces[i];actor.active=true;actor.setScale(1,1,1);actor.setPosition(-127,y);
            this.word(name+'家',-55,y+15,72,19);
            this.box(13,y+14,58,23,on?green:milk,11);
            this.word(on?'已集章':'待集章',13,y+14,54,13,on?milk:brown);
            this.word('可摘 '+ripe+'  ·  待照料 '+care,-22,y-17,145,15,brown,false);
            this.control('visit-local-'+i,'拜访',103,y,94,()=>this.visit(i),green,44,17);
        });
        if(FARM_ORIGIN){this.control('connect','进入联网农场',0,-218,251,()=>this.change('connect'));return;}
        const count=this.countStamps();
        this.box(0,-217,337,88,'#142248',19);this.box(0,-213,337,88,night,19);
        for(const x of [-139,133]){
            dot(this.g,x,-202,3,shine);dot(this.g,x-12,-218,1.8,milk);dot(this.g,x+7,-230,1.5,shine);
        }
        this.word('星灯茶会    '+count+' / 3   ›',0,-197,242,21,shine);
        this.word(t.day===day?'今日已开席，可攒下次的章':count===3?'伙伴到齐，点这里去开席':'到三家帮忙或送菜，集章开茶会',0,-231,280,15,milk,false);
        this.area('tea',0,-213,337,88,()=>this.change('tea'));
    }
    private friends(now:number){
        const s=this.synced;
        if(!s){
            this.localList(now);
            return;
        }
        this.word('我的农场码  '+s.code,0,226,310,20);
        this.control('add','添加好友',-84,168,149,()=>this.change('code'));
        this.control('local','切回本地',84,168,149,()=>{this.online=false;this.seed=0;this.enter();},milk);
        const list=s.requests.concat(s.friends,s.sent);
        if(!list.length)this.word('输入对方的六位农场码，等待对方同意',0,42,323,16);
        list.slice(this.offset,this.offset+5).forEach((code,i)=>{
            const y=103-i*67,request=s.requests.includes(code),pending=s.sent.includes(code);
            this.word((pending?'已发 ':request?'申请 ':'好友 ')+code,-99,y,126,16);
            if(pending)this.word('待同意',12,y,83,14,brown);
            else this.control('view-'+code,request?'同意':'拜访',12,y,83,()=>void this.send(request?'accept':'view',code));
            this.control('remove-'+code,this.confirm===code?'确认':pending?'撤回':request?'拒绝':'移除',111,y,82,()=>{
                if(this.confirm!==code)this.confirm=code;else void this.send('remove',code);
            },milk);
        });
        this.pager(list.length,5,-235);
    }
    private code(){
        this.word('输入好友农场码',0,226,300,21);
        this.word(this.keypad.padEnd(6,'_').split('').join(' '),0,154,310,26);
        for(let i=0;i<10;i++)this.control('digit-'+i,String(i),i?((i-1)%3-1)*99:0,i?79-Math.floor((i-1)/3)*73:-140,86,
            ()=>{if(this.keypad.length<6)this.keypad+=i;},milk);
        this.control('erase','退格',-99,-140,86,()=>{this.keypad=this.keypad.slice(0,-1);},gold);
        this.control('apply','申请',99,-140,86,()=>{if(this.keypad.length===6)void this.send('add',this.keypad);else this.tip('请填满六位');});
        this.control('code-back','返回邻居',0,-222,209,()=>this.change('friends'),milk);
    }
    private connect(){
        this.word('联网农场',0,213,300,24);
        ['通过微信登录建立独立农场。','服务器保存账号标识、农场进度、','好友关系和最近动态。','农场码仅分享给你信任的人。','本地农场与联网农场独立保存。'].forEach((s,i)=>this.word(s,0,130-i*47,321,16));
        this.control('login','同意并登录',0,-171,246,()=>void this.send('view'));
    }
}
