import {Graphics,Label,Node,UITransform} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import {createCocosStorage} from '../platform/CocosStorage';
import type {Point} from '../ui/TouchInput';
import type {NaiwaTheme} from './view/NaiwaTheme';
import type {V2Audio} from './V2Audio';
import {FarmBook,LOCALS,teaOf,giftOf} from './FarmBook';
import {FarmTea} from './FarmTea';
import {FARM_ORIGIN,FarmOnline,type Kind} from './FarmOnline';
import {type Action,CROPS,areaCost,dayOf,nextXp,order,PICNIC,sharedPicnic,extraValue,reservedStock,dailyMenu,decorOpen,yardOf,STYLE_COSTS} from './FarmCore';
import {dish,swatch} from './FarmDishes';
import {coin,dot,lensArt,navArt,produce} from './FarmArt';
import {FarmPicnic} from './FarmPicnic';
import {FarmScene} from './FarmScene';
import {FarmHarvest} from './FarmHarvest';
import {FIELDS} from './FarmLens';
import {toolArt} from './FarmTools';
import type {Plant} from './FarmCore';
import type {Site} from './FarmLens';

type Page='meals'|'yard'|'picnic'|'land'|'shop'|'stock'|'friends'|'diary'|'code'|'connect'|'tools'|'visits'|'tea'|'celebrate';
const night='#253970',shine='#FFDA77';
const spots=['桌布','花架','路灯'];
const styles=[['红格','海浪','星夜'],['雏菊','蔷薇','向日葵'],['暖铜','萤火','星月']];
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
    private readonly g:Graphics;
    private readonly pressGlow:Graphics;
    private readonly caption:Node;
    private readonly scene:FarmScene;
    private readonly harvest:FarmHarvest;
    private talking=false;
    private lastPicked:number[]=[];
    private pickedUntil=0;
    private readonly album:FarmPicnic;
    private readonly teaCard:FarmTea;
    private readonly faces:Node[]=[];
    private received=false;
    private get tea(){return teaOf(this.local.data);}
    private guide=false;
    private touring=false;
    private tourTime=0;
    private returnTo:Page='land';
    private replay=false;
    private dragging=false;
    private site:Site=null;
    private used=0;
    private readonly labels:Label[]=[];
    private buttons:Touch[]=[];
    private pressed:Touch|null=null;
    private slot=-1;
    private seed=0;
    private neighbor=-1;
    private notice='';
    private lastCare:{x:number,y:number,until:number}|null=null;
    private expires=0;
    private keypad='';
    private offset=0;
    private last=0;
    private confirm='';
    private spot=0;
    private sample=0;
    private get yardState(){return yardOf(this.me);}
    private get menuState(){return dailyMenu(this.me,this.now());}
    constructor(parent:Node,theme:NaiwaTheme,private readonly audio:V2Audio,
        private readonly toggleSound:(key:'music'|'effects')=>string){
        this.scene=new FarmScene(parent,theme);
        this.g=uiNode(parent,'Garden').addComponent(Graphics);
        for(const rank of [6,5,8] as const){
            const n=uiNode(parent,'Neighbor');n.active=false;
            theme.mountPortrait(n,rank,rank===5?35:31,false,false);
            this.faces.push(n);
        }
        this.teaCard=new FarmTea(parent,theme);
        this.caption=uiNode(parent,'Text');
        this.album=new FarmPicnic(this.scene.world,parent,theme);
        this.pressGlow=uiNode(parent,'FarmPress').addComponent(Graphics);
        this.harvest=new FarmHarvest(parent);
    }
    private get synced(){return this.online?this.net.state:null;}
    private get me(){return this.synced?.self??this.local.data.self;}
    private get guest(){return this.synced?this.synced.other:this.local.data.homes[this.neighbor];}
    private get farm(){return this.guest??this.me;}
    private now(){return this.online?this.net.now():Date.now();}
    enter(){
        this.stopTransient();
        this.audio.prepareFarmFx();
        this.touring=false;this.guide=false;
        this.clear();this.scene.reset();this.scene.load();this.page='land';this.slot=-1;this.neighbor=-1;this.confirm='';this.notice='';
        if(this.online){void this.send('view');return;}
        this.local.refresh(Date.now());this.draw();
    }
    dispose(){this.dead=true;this.clear();this.stopTransient();this.teaCard.dispose();this.scene.dispose();this.album.dispose();}
    private stopTransient(){
        this.harvest.clear();this.lastCare=null;this.lastPicked=[];this.pickedUntil=0;
        if(this.talking){this.talking=false;this.notice='';}
    }
    clear(){if(this.pressed)this.pressGlow.clear();this.pressed=null;this.dragging=false;this.site=null;this.scene.lens.clear();}
    suspend(){
        this.clear();this.scene.clearFeedback();
        const chat=this.talking;this.stopTransient();
        if(this.confirm){this.confirm='';this.notice='';this.draw();}
        else if(chat)this.draw();
    }
    private showTable(replay=false){
        this.returnTo=replay?'picnic':this.page==='stock'?'stock':'land';
        this.page='land';this.tourTime=0;this.touring=true;this.replay=replay;
        this.guide=false;this.slot=-1;this.confirm='';
    }
    private finishTour(){
        this.touring=false;this.page=this.returnTo;this.scene.position();
        this.draw();
    }
    private hit(p:Point){return this.buttons.find(b=>Math.abs(b.x-p.x)<=b.w/2&&Math.abs(b.y-p.y)<=b.h/2);}
    private inVillage(p:Point){
        return this.page==='land'&&!this.error&&!this.pending&&p.y>-181&&p.y<275&&
            !(p.y>226&&(this.notice||this.online));
    }
    begin(p:Point){
        this.clear();
        // The crop can ripen under the finger or bulk actions can close the panel.
        const last=this.lastCare;
        if(last&&Date.now()<last.until&&Math.abs(p.x-last.x)<26&&Math.abs(p.y-last.y)<26)return false;
        this.lastCare=null;
        if(this.touring){this.finishTour();return true;}
        if(this.pending)return false;
        this.pressed=this.hit(p)??null;
        if(this.pressed){
            const {x,y,w,h}=this.pressed;
            const g=this.pressGlow;
            g.fillColor=paint('#174A32',48);
            g.roundRect(x-w/2,y-h/2,w,h,Math.min(15,h*.4));g.fill();
            g.strokeColor=paint('#FFF7B6',218);g.lineWidth=2.5;
            g.roundRect(x-w/2+2,y-h/2+2,w-4,h-4,Math.min(14,h*.4));g.stroke();
            return true;
        }
        if(!this.inVillage(p))return false;
        const l=this.scene.lens;
        this.dragging=true;this.site=l.at(p);l.start(p);return true;
    }
    move(p:Point){
        // A drag out of a control cancels the tap, even on returning to it.
        if(this.pressed&&this.hit(p)?.id!==this.pressed.id){this.clear();return;}
        if(!this.dragging)return;
        this.scene.lens.move(p);this.scene.position();
        if(this.scene.lens.moved&&this.talking){this.talking=false;this.notice='';this.draw();}
    }
    release(p:Point){
        if(this.dragging){
            this.move(p);
            const l=this.scene.lens,site=this.site;
            const tap=!l.moved&&this.inVillage(p)&&!this.hit(p)&&site===l.at(p);
            this.clear();
            if(tap&&site!==null){
                if(typeof site==='number'&&!this.guest&&Date.now()<this.pickedUntil&&this.lastPicked.includes(site))return;
                this.talking=false;
                this.notice='';this.confirm='';
                if(typeof site==='number')this.visitField(site);
                else if(site==='host')this.askHost();
                else if(!this.guest){
                    if(site==='picnic'&&p.y<l.y&&!this.online&&this.tea.rounds)this.change('celebrate');
                    else this.change(site);
                }
                if(typeof site!=='number'||this.slot>=0&&this.farm.plots[this.slot]?.end===undefined)this.audio.farmFx('nav');
                this.draw();
            }
            return;
        }
        const t=this.pressed;this.clear();
        if(t&&this.hit(p)?.id===t.id&&!this.pending){
            this.talking=false;
            this.notice='';
            if(!t.id.startsWith('确认')&&!t.id.startsWith('全部出售'))this.confirm='';
            const page=this.page,prior=this.me;
            t.run();
            if(prior!==this.me&&(t.id.startsWith('care-')||t.id.startsWith('batch-')||t.id.startsWith('quick-')))
                this.lastCare={x:p.x,y:p.y,until:320+Date.now()};
            if(prior===this.me&&!this.error&&(page!==this.page||t.id.startsWith('lens')||t.id.startsWith('audio')||t.id.startsWith('tab')))this.audio.farmFx('nav');
            this.draw();
        }
    }
    tick(_dt:number){
        this.scene.tick(_dt);
        this.harvest.tick(_dt);
        if(this.touring){
            this.tourTime+=_dt;
            if(this.tourTime>=2.65){this.finishTour();return;}
            this.scene.peek(Math.min(1,this.tourTime/.46,(2.65-this.tourTime)/.33));
            this.album.tick(_dt,this.tourTime);return;
        }
        this.album.tick(_dt,null);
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
            if(this.notice||this.error||changed||ripe||guardEnded||this.page==='tools'&&this.me.plots.some(p=>p&&p.end>this.last&&p.end<=t)||this.page==='picnic'||this.page==='meals'&&this.menuState.pick>=0&&!this.menuState.done||
                this.page==='land'&&(this.farm.plots.some(p=>p&&p.end>=this.last)||this.farm.dogUntil>=this.last||this.guest))this.draw();
            this.last=t;
        }
    }
    private get error(){return !this.online&&this.local.issue;}
    private tip(message:string,ms=2200){
        this.talking=false;
        this.notice=message;this.expires=Date.now()+ms;
    }
    private change(p:Page){
        this.stopTransient();
        if(p!=='picnic')this.scene.reset();
        this.received=false;
        if(p==='tea'||p==='celebrate'||p==='friends'||p==='visits')this.neighbor=-1;
        this.guide=false;this.page=p;this.confirm='';this.slot=-1;this.offset=0;this.keypad='';
        if(p==='yard')this.chooseSpot(0);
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
                this.audio.farmFx(action.type);
                if((this.me.picnic??0)>stage)this.showTable();
            }
        }catch(e){
            this.tip(e instanceof Error?e.message:'请刷新后再试');
        }finally{
            this.pending=false;if(!this.dead)this.draw();
        }
    }
    private play(type:string,slot=this.slot,crop=this.seed){
        const a:Action={type};
        const kitchen=['takeMeal','serveMeal','buyStyle','wearStyle'].includes(type);
        if(kitchen||['water','weed','bug','feed','plant','steal','harvest','order','picnic','sellExtra'].includes(type))a.slot=slot;
        if(kitchen||['sell','buy','plant','sow'].includes(type))a.crop=crop;
        if(this.online){void this.send('action',this.synced?.target,a);return;}
        const previous=this.farm.plots,prior=this.me,stage=prior.picnic??0;
        const before=this.me.level;
        const now=this.now();
        const msg=this.local.play(a,now,this.neighbor);
        this.tip(this.me.level>before?'升到 '+this.me.level+' 级！金币 +10，肥料 +1':msg);
        if(!this.error&&prior!==this.me){
            if(kitchen&&this.me.level===before)this.notice='';
            const fields:number[]=[];
            for(let i=0;i<previous.length;i++){
                const p=previous[i],n=this.farm.plots[i];
                if(!!p!==!!n||p?.wet!==n?.wet||p?.trouble!==n?.trouble||p?.fed!==n?.fed||p?.taken.length!==n?.taken.length)fields.push(i);
            }
            this.audio.farmFx(type);
            if(fields.length)this.scene.animateFields(fields,type,previous);
            if(fields.length&&this.page==='land'){
                const happy=type==='harvest'||type==='reap'||type==='feed'||!!this.guest&&type!=='steal';
                this.scene.companion.react(happy,fields.length===1?FIELDS[fields[0]][0]:0);
                if(!this.guest&&(type==='harvest'||type==='reap')){
                    const amount=this.me.stock.reduce((n,v,i)=>n+v-prior.stock[i],0);
                    if(amount>0){
                        this.harvest.play(fields,previous,this.scene.lens,amount);
                        const clock=Date.now();
                        if(clock>=this.pickedUntil)this.lastPicked=[];
                        this.lastPicked.push(...fields);this.pickedUntil=clock+380;
                        if(type==='reap'&&this.me.level===before)
                            this.tip('收获 '+fields.length+' 块田  ·  入库 '+amount+' 个  ·  经验 +'+(this.me.xp-prior.xp));
                    }
                }
            }
            if(!this.guest&&this.me.level===before){
                const p=previous[slot],next=this.me.plots[slot];
                if(p&&next&&(type==='water'||type==='feed')){
                    const seconds=Math.max(0,(p.end-next.end)/1000);
                    const gain=seconds<10?Number(seconds.toFixed(1))+'秒':duration(seconds);
                    this.tip((type==='water'?'浇水':'施肥')+'  ·  '+(next.end<=now?'成熟啦！':'提前 '+gain)+'  ·  经验 +1',1450);
                }else if(type==='plant')this.tip('种下'+CROPS[crop].name+'，点下方水壶浇水',1500);
            }
            if((this.me.picnic??0)>stage)this.showTable();
        }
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
    private button(s:string,x:number,y:number,w:number,run:()=>void,c=green,h=43,size=16,icon='',id=''){
        this.box(x,y-3,w,h,c===green?'#185537':c===gold?'#D29543':'#CDAD78');
        this.box(x,y,w,h,c);
        const d=icon?Math.min(h-8,w<=90?22:29):0;
        if(icon)toolArt(this.g,icon,x-w/2+6+d/2,y,d);
        this.word(s,x+d/2,y,w-9-d,size,c===green?'#FFFFFF':c===gold?brown:ink);
        this.area(id||s+x+y,x,y,w,Math.max(h,42),run);
    }
    private draw(){
        this.used=0;this.buttons=[];this.g.clear();
        const f=this.farm,now=this.now(),guest=this.guest;
        this.last=now;
        if(this.expires<Date.now()){this.notice='';this.talking=false;}
        if(this.page!=='land'||guest||this.error||this.touring)this.harvest.clear();
        const who=f.dogUntil>now?1:!this.online&&guest?this.neighbor:0;
        this.scene.refresh(f,now,this.slot,who,guest?this.synced?.code??'我':'',this.page==='land'&&!this.error,this.guide);
        const stage=f.picnic??0,task=PICNIC[stage],ready=!!task&&task.needs.every(c=>f.stock[c.i]>=c.qty);
        const look=this.yardState.styles.map((v,i)=>decorOpen(this.me,i)?v:-1);
        const local=!guest&&!this.online&&!this.error,tea=this.tea;
        const lit=local&&tea.rounds>0,party=this.page==='celebrate',card=party||this.page==='tea';
        for(const n of this.faces)n.active=false;
        this.teaCard.refresh(local&&card,tea.mask,party,party?tea.rounds:tea.rounds+1);
        this.scene.lens.hasTable=!guest&&(look[0]>=0||lit);
        const editing=this.page==='yard'&&!this.error&&!guest;
        if(editing)look[this.spot]=this.sample;
        const daily=dailyMenu(this.me,now);
        this.album.refresh(stage,ready,!!guest,this.touring?'tour':editing?'yard':this.page==='picnic'&&!this.error?'card':'off',this.replay,look,
            !guest&&daily.done?daily.choices[daily.pick].id:-1,lit);
        if(this.touring){
            for(const l of this.labels)l.node.active=false;
            return;
        }
        this.box(0,348,184,46,'#356554',21);
        this.box(0,351,184,46,'#FFF6CC',21);
        this.word(guest?(this.online?this.synced!.target:LOCALS[this.neighbor])+'的农场':card?'星灯茶会':'奶家农场',0,351,168,26);
        if(guest)this.button(this.online?'刷新':'换一家',145,351,81,()=>{
            if(this.online)void this.send('view',this.synced?.target);
            else {this.neighbor=-1;this.change('friends');}
        },milk,37,15);
        else {
            const back=['tools','picnic','meals','yard','tea','celebrate','visits','friends'].includes(this.page);
            this.button(back?'回田地':'农具箱',144,351,88,()=>this.change(back?'land':'tools'),milk,40,15,back?'back':'expand');
        }
        this.box(-99,300,172,36,'#357048',18);
        this.box(-99,302,172,35,milk,17);
        this.box(-154,302,57,30,green,15);
        this.word('Lv.'+f.level,-154,302,49,15,milk);
        this.box(-71,302,99,17,'#DEE8C8',8);
        if(!guest){
            const v=Math.round(99*f.xp/nextXp(f.level));
            if(v>1)this.box(-120.5+v/2,302,v,17,'#9DD764',8);
            this.word(f.xp+' / '+nextXp(f.level),-71,302,92,13);
            if(!this.error){
                const m=daily,chosen=m.choices[m.pick];
                const serve=!m.blocked&&!m.done&&chosen&&chosen.needs.every(n=>f.stock[n.i]>=n.qty);
                this.button(serve?'去交餐':m.done?'已交餐':'每日单',35,302,83,()=>this.change('meals'),serve?gold:green,35,15);
            }
        }else{
            this.word(this.online?'好友':'角色邻居',-71,302,92,13);
            if(!this.online&&!this.error)this.button('茶会 '+this.countStamps()+'/3',35,302,83,()=>this.change('tea'),milk,35,14);
        }
        this.box(134,300,101,36,'#A56B28',18);this.box(134,302,101,35,milk,17);
        coin(this.g,103,302);this.word(String(this.me.coins),147,302,58,18,brown);
        if(this.error){
            this.notice='';this.confirm='';
            this.box(0,0,340,230,milk);this.word('农场存档未同步',0,52,310,23);
            this.button(this.error==='conflict'?'放弃本次，载入最新进度':'重试读取或保存',0,-26,255,()=>this.local.retry());
        }else{
            if(this.page==='land'){
                this.land(now);
                if(!guest)this.button(stage===3?'野餐合照  ›':ready?'开饭啦  ›':'野餐会  '+stage+'/3',0,-157,116,
                    ()=>this.change('picnic'),ready?gold:milk,35,15);
            }
            else {
                this.box(0,-16,362,547,'#96B968',22);this.box(0,-12,362,547,milk,22);
                if(this.page==='picnic')this.picnicPage(now);
                if(this.page==='meals'||this.page==='yard'){
                    this.button('每日订单',-82,231,156,()=>this.change('meals'),this.page==='meals'?green:milk,38);
                    this.button('布置小院',82,231,156,()=>this.change('yard'),editing?green:milk,38);
                    if(editing)this.yardPage();else this.mealsPage(now);
                }
                if(this.page==='shop')this.shop();
                if(this.page==='stock')this.stock(now);
                if(this.page==='friends'||this.page==='visits')this.friends(now);
                if(card)this.teaPage(now);
                if(this.page==='diary')this.diary(now);
                if(this.page==='code')this.code();
                if(this.page==='connect')this.connect();
                if(this.page==='tools')this.tools();
            }
            if(guest)this.button('回到我的农场',0,-338,250,()=>{
                if(this.online)void this.send('view');else {this.neighbor=-1;this.change('land');}
            });
            else {
                const tabs:Page[]=['land','shop','stock','friends','diary'];
                this.box(0,-342,371,73,'#774727',23);this.box(0,-339,371,73,'#DAA663',23);
                this.box(0,-336,368,71,milk,22);
                const o=order(f);
                tabs.forEach((p,i)=>{
                    const x=(i-2)*73,on=this.page===p||p==='friends'&&(card||this.page==='visits');
                    if(on){this.box(x,-338,66,61,'#175032',17);this.box(x,-335,66,61,green,17);}
                    navArt(this.g,x,-324,i);
                    if(p==='stock'&&f.stock[o.i]>=o.qty||p==='diary'&&(dayOf(now)>f.day||ready)||
                        p==='friends'&&local&&(this.local.unread||tea.mask===7&&dayOf(now)>tea.day)){
                        dot(this.g,x+18,-315,5.6,milk);dot(this.g,x+18,-315,4.3,'#EB5326');
                    }
                    this.word(['田地','种子店','仓库','邻居','手记'][i],x,-352,63,14,on?milk:ink);
                    this.area('tab'+i,x,-337,71,68,()=>this.change(p));
                });
            }
        }
        if(this.talking&&this.notice&&!this.error&&!this.pending&&this.page==='land')this.hostCard(now,who);
        else if(this.pending||this.notice){
            const y=this.page==='land'?252:this.page==='meals'||editing||card||this.page==='friends'||this.page==='visits'?351:226;
            if(this.page!=='land')for(let i=0;i<this.used;i++)if(Math.abs(this.labels[i].node.position.y-y)<=23)this.labels[i].node.active=false;
            if(y===351)this.buttons=this.buttons.filter(t=>t.y!==351);
            const x=y===351?38:0,w=y===351?295:345;
            this.box(x,y,w,45,'#184832',20);this.word(this.pending?'正在同步…':this.notice,x,y,w-20,16,milk);
        }
        for(let i=this.used;i<this.labels.length;i++)this.labels[i].node.active=false;
    }
    private askHost(){
        this.scene.companion.react(true,0);
        if(this.guest){
            const now=this.now(),f=this.farm;
            const count=f.plots.filter(p=>p&&p.end<=now&&!p.taken.includes(this.synced?.code??'我')&&p.taken.length<2).length;
            this.tip(f.dogUntil>now?'奶狗正在守田，可以帮忙照料':count?'还有 '+count+' 块田可以摘菜':'看看有没有要浇水或除虫的幼苗吧');
            this.talking=true;this.expires=Date.now()+4200;return;
        }
        const o=order(this.me),need=o.qty-this.me.stock[o.i],crop=CROPS[o.i].name;
        this.tip(need>0?'订单还差 '+need+' 个'+crop:crop+'备齐啦，能交货了！',4500);
        this.talking=true;
    }
    private hostCard(now:number,who:number){
        const l=this.scene.lens,high=l.y+175*l.zoom>192;
        const y=high?244:222;
        this.box(0,y-3,340,63,'#9C6735',21);
        this.box(0,y,340,63,'#FFFBE5',21);
        if(!high){
            this.g.fillColor=paint('#FFFBE5');
            this.g.moveTo(l.x-12,y-29);this.g.lineTo(l.x,y-42);this.g.lineTo(l.x+11,y-29);
            this.g.close();this.g.fill();
        }
        const name=LOCALS[who];
        const o=order(this.me),ready=this.me.stock[o.i]>=o.qty;
        const target=this.me.plots.findIndex(p=>p&&p.crop===o.i&&p.end<=now);
        const slot=target>=0?target:this.me.plots.findIndex(p=>p?.crop===o.i);
        if(this.guest){
            this.word(name+'  ·  邻里小帮手',0,y+13,306,14,brown,false);
            this.word(this.notice,0,y-10,305,17);
        }else{
            dot(this.g,-137,y,23,'#FFE8A0');produce(this.g,-137,y,o.i,.89);
            this.word(name+'  ·  交货得 '+o.price+' 金币',-22,y+12,169,14,brown,false);
            this.word(this.notice,-22,y-10,169,17);
            this.button(ready?'去仓库':slot>=0?'找作物':'看种子',113,y,89,()=>{
                if(ready||slot<0){this.change(ready?'stock':'shop');return;}
                this.scene.reset();this.slot=slot;this.guide=false;
                this.tip((this.me.plots[slot]?.end??0)<=this.now()?'找到啦，点亮起的田收获':'这块田里种着'+CROPS[o.i].name+'，看看还要多久');
                this.audio.farmFx('nav');
            },green,43,16,'','host-guide');
        }
        // Catch taps on the speech itself before testing the buildings behind it.
        this.area('host-card',0,y,340,64,()=>{});
    }
    private visitField(i:number){
        this.guide=false;
        const f=this.farm,c=f.plots[i],g=!!this.guest;
        this.slot=i;
        if(i>=f.plots.length){
            this.slot=-1;
            if(g){this.tip('这块地尚未开垦');return;}
            if(i!==f.plots.length){this.tip('请先开垦第 '+(f.plots.length+1)+' 块田');return;}
            if(f.level<i-4){this.tip((i-4)+' 级可开垦，需 '+areaCost(i)+' 金币');return;}
            this.slot=i;return;
        }
        if(!c){if(!g)this.play('plant');else this.tip('邻居正在休耕');return;}
        if(c.end<=this.now()){this.play(g?'steal':'harvest');this.slot=-1;}
        else this.audio.farmFx('nav');
    }
    private careCard(p:Plant,now:number,guest:boolean){
        const crop=CROPS[p.crop],remain=Math.max(0,p.end-now);
        // Care shortens the remaining time, not the crop's original growing time.
        const progress=Math.min(1,Math.max(0,1-remain/(crop.time*1000)));
        const x=-72,w=105,y=-201;
        produce(this.g,-149,y,p.crop,.65);
        this.word(crop.name,-108,y,54,16);
        this.box(x+w/2,y,w,12,'#D3DFB7',6);
        this.box(x+w/2,y+1,w-3,9,'#E6EFD5',5);
        const filled=Math.max(5,(w-2)*progress);
        this.box(x+1+filled/2,y,filled,10,'#6FB84A',5);
        this.box(x+2+(filled-2)/2,y+2,filled-2,3,'#ACE664',2);
        this.word(duration(remain/1000)+' 后成熟',100,y,124,15,brown);
        const tool=(id:string,pos:number,label:string,sub:string,done:boolean,bg:string,edge:string,fg:string,tip='')=>{
            const width=guest?158:106,cy=-251,cx=pos-width/2+25;
            const off=done||!!tip;
            this.box(pos,cy-4,width,61,off?'#C7CDB5':edge,16);
            this.box(pos,cy,width,61,off?'#E8ECD9':bg,16);
            this.box(pos,cy+1,width-4,56,off?'#E8ECD9':bg,14);
            if(!off)this.box(pos,cy+26,width-25,3,'#FFFEED',2);
            const tx=pos+20;
            if(id==='healthy'||done&&id==='care')toolArt(this.g,'check',cx,cy,32);
            else{
                toolArt(this.g,id,cx,cy,40);
                if(done){dot(this.g,cx+12,cy-13,9,milk);toolArt(this.g,'check',cx+12,cy-13,15);}
            }
            this.word(label,tx,cy+9,width-47,17,off?'#465E51':fg);
            this.word(sub,tx,cy-12,width-46,13,off?'#526755':fg,false);
            if(!done)this.area('care-'+id,pos,cy,width,65,()=>tip?this.tip(tip):this.play(id));
        };
        const side=guest?83:112;
        tool('water',-side,p.wet?'已浇水':'浇水',p.wet?'已湿润':'促生长',p.wet,'#BDECF5','#4D9AAF','#155069');
        const pest=p.trouble==='bug';
        tool(p.trouble||(p.cared?'care':'healthy'),guest?side:0,p.trouble?(pest?'除虫':'除草'):p.cared?'已清理':'健康',
            p.trouble?'增加收成':'无虫草',!p.trouble,'#D8F3AB','#79AD4D','#235730');
        if(!guest)tool('feed',side,p.fed?'已施肥':'施肥','余 '+this.me.bags+' 袋',p.fed,
            '#FFE38E','#D19032','#774010',!this.me.bags?'肥料用完了，去种子店补充吧':'');
    }
    private land(now:number){
        const f=this.farm,g=!!this.guest,p=f.plots[this.slot],seed=CROPS[this.seed];
        const protectedNow=f.dogUntil>now;
        if(!this.notice&&!this.pending){
            if(this.online&&!g)this.button('刷新  ·  '+this.synced!.code,-77,252,160,()=>void this.send('view',this.synced?.target),milk,38,15);
            const event=this.local.unread;
            if(!g&&!this.online&&event&&this.scene.lens.y===0){
                const who=LOCALS[event.who],what=event.kind==='water'?'帮你浇了水':'来摘过菜';
                this.button(who+what+'  ·  看看 ›',-78,252,201,()=>this.change('visits'),milk,35,15);
            }
            if(protectedNow){
                this.box(134,252,96,32,milk);
                this.word('守田 '+duration((f.dogUntil-now)/1000),134,252,89,13);
            }
        }
        const scene=this.scene;
        for(const x of [101,152]){
            lensArt(this.g,x,-158,x===152,scene.lens.zoom>1);
            this.area('lens'+x,x,-158,46,46,()=>{
                if(x===152)scene.reset();
                else {scene.lens.toggle();scene.position();}
            });
        }
        const ripe=f.plots.filter(c=>c&&c.end<=now).length;
        const dry=f.plots.filter(c=>c&&c.end>now&&!c.wet).length;
        if(!this.online&&g)this.guestTools(now);
        if(!g&&ripe)this.button('收获 '+ripe+' 块',-123,-157,114,()=>{this.slot=-1;this.play('reap');},gold,39,15,'harvest','quick-reap');
        else if(!g&&dry>1)this.button('浇水 '+dry+' 块',-123,-157,114,()=>this.play('irrigate'),milk,39,15,'water','quick-irrigate');
        else if(!g)this.button('布置小院',-123,-157,114,()=>this.change('yard'),gold,39,15,'shop');
        this.box(0,-241,356,111,'#AF6F34',22);this.box(0,-237,356,111,'#FFE2A4',22);
        this.box(0,-236,350,104,milk,20);
        if(!this.online&&g&&this.confirm.startsWith('gift-')){
            this.confirmGift(now);
        }else if(!g&&this.slot===f.plots.length&&this.slot<9){
            const next=this.slot;
            this.word('开垦第 '+(next+1)+' 块田需 '+areaCost(next)+' 金币',0,-210,310,18);
            this.button('取消',-80,-254,140,()=>{this.slot=-1;},milk);
            this.button('确认开垦',80,-254,140,()=>{this.slot=-1;this.play('expand');},gold,47,17,'expand');
        }else if(p&&now<p.end){
            this.careCard(p,now,g);
        }else if(g){
            const stamp=!this.online&&(this.tea.mask&(1<<this.neighbor));
            this.word(stamp?'已收下'+LOCALS[this.neighbor]+'印章，点成熟作物可摘菜':'点成熟作物摘菜，点幼苗帮忙照料',0,-219,337,17);
            this.word('每人每茬可摘一次，至少留两份给田主',0,-259,330,15,brown,false);
        }else{
            const left=f.seeds[this.seed];
            this.box(-135,-220,51,51,'#FFE7AC',24);
            produce(this.g,-135,-220,this.seed,1.04);
            this.word(seed.name+'种子 ×'+left,-39,-209,130,18);
            this.word(left?duration(seed.time)+' 成熟':'播种扣 '+seed.cost+' 金币／颗',-39,-233,132,14,brown,false);
            this.button('换种子',98,-221,127,()=>this.change('shop'),gold,49,17,'plant');
            const next=Math.min(...f.plots.map(c=>c&&c.end>now?c.end:Infinity));
            const guide=ripe?(this.menuState.pick>=0&&!this.menuState.done?'点成熟作物收获，回每日单交餐':'点成熟作物收获，去仓库交订单'):isFinite(next)?'点幼苗照料  ·  '+duration((next-now)/1000)+' 后有收成':f.picked?'点空地种菜，拖动画面逛农场':'点空地播种，点'+(protectedNow?'奶狗':'奶兔')+'问订单';
            this.word(guide,0,-267,327,15,brown,false);
        }
    }
    private tools(){
        const f=this.me,now=this.now(),count=f.seeds[this.seed];
        const empty=f.plots.filter(p=>!p).length,dry=f.plots.filter(p=>p&&!p.wet&&p.end>now).length;
        const ripe=f.plots.filter(p=>p&&p.end<=now).length;
        this.word('农具箱',0,226,300,23);
        this.word('批量播种只用库存，不会花金币',0,183,334,15,brown,false);
        const items:[string,string,string,string,string][]=[
            ['sow','播种'+CROPS[this.seed].name,empty+' 块空地 · 种子 '+count+' 颗',!empty?'无空地':count<empty?'缺 '+(empty-count)+' 颗':'','#DFEEC2'],
            ['irrigate','一键浇水',dry?dry+' 块田需要浇水':'暂无缺水的幼苗',dry?'':'不用浇','#D2F1F9'],
            ['reap','一键收获',ripe?ripe+' 块田的收成可入库':'等作物成熟再来收获',ripe?'':'未成熟','#FFE9B3']
        ];
        items.forEach(([type,name,desc,reason,bg],i)=>{
            const y=111-i*101;
            this.box(0,y-3,328,86,'#D7C9A5',17);this.box(0,y,328,86,bg,17);
            dot(this.g,-124,y,30,milk);toolArt(this.g,type,-124,y,52);
            this.word(name,-16,y+14,153,19);
            this.word(desc,-16,y-15,153,14,brown,false);
            this.box(111,y-2,85,47,reason?'#B6BCA5':'#145239',17);
            this.box(111,y,85,47,reason?'#F6F6E7':green,17);
            this.word(reason||['播种','浇水','收获'][i],111,y,80,16,reason?'#526652':milk);
            if(!reason)this.area('batch-'+type,0,y,327,87,()=>{
                this.change('land');this.play(type);
            });
        });
        if(this.online)this.button('刷新联网进度',0,-220,213,()=>void this.send('view'));
        else{
            this.word('游戏声音  ·  碰碰池可单独静音',0,-163,330,14,brown,false);
            for(const key of ['music','effects'] as const){
                const music=key==='music',x=music?-84:84,on=music?this.audio.musicEnabled:this.audio.effectsEnabled;
                this.box(x,-224,157,62,'#C8BC93',16);this.box(x,-221,157,62,on?'#DEF1D0':'#EEEEDC',16);
                toolArt(this.g,music?'music':on?'sound':'mute',x-51,-221,34);
                this.word(music?'音乐':'音效',x-9,-221,44,16);
                this.box(x+43,-221,51,29,on?green:'#7C826E',15);
                dot(this.g,x+43+(on?11:-11),-221,11,milk);
                this.word(on?'开':'关',x+43+(on?-10:10),-221,22,13,milk);
                this.area('audio-'+key,x,-221,158,63,()=>{
                    const issue=this.toggleSound(key);if(issue)this.tip(issue);
                });
            }
        }
    }
    private shop(){
        const f=this.me;
        this.word('种子店',0,226,280,24);
        CROPS.forEach((c,i)=>{
            const y=163-i*64,available=f.level>=c.level;
            this.box(0,y,336,58,i===this.seed?'#FFE5A0':available?'#E7F1D0':'#F2F1DE');
            dot(this.g,-141,y,22,milk);
            produce(this.g,-141,y,i,.86);
            this.word(c.name+' ×'+f.seeds[i],-71,y+10,91,17);
            this.word(duration(c.time)+'成熟',-71,y-12,98,12,brown,false);
            if(available){
                this.button('买  '+c.cost+'币',22,y,78,()=>this.play('buy',-1,i),milk,43,15);
                this.button(i===this.seed?'去种':'选种',114,y,85,()=>{this.seed=i;this.change('land');},green,43);
            }else{
                this.box(74,y,153,34,'#E4E5CB',16);
                this.word(c.level+' 级解锁',74,y,142,16,'#586544');
            }
        });
        for(const dog of [false,true]){
            const x=dog?84:-84,id=dog?'dog':'bag',guarding=dog&&f.dogUntil>this.now();
            this.box(x,-229,160,53,guarding?'#C3CDAD':'#CF9945');
            this.box(x,-225,160,53,guarding?'#DCEAC7':'#FFD875');
            dot(this.g,x-53,-225,21,milk);toolArt(this.g,id,x-53,-225,37);
            this.word(dog?'奶狗守田':'肥料 ×'+f.bags,x+21,-215,104,16);
            this.word(dog?guarding?'正在守田':'30 金币 / 小时':'5 金币 / 袋',x+21,-235,109,13,brown,false);
            if(!guarding)this.area(id,x,-225,160,55,()=>this.play(id));
        }
        this.word('无存种时播种会按单价购买一颗',0,-267,334,13,brown,false);
    }
    private mealsPage(now:number){
        const f=this.me,menu=this.menuState,cooked=(f.picnic??0)+this.yardState.made;
        const reset='北京时间 0 点换单，未交订单到时结束';
        if(menu.blocked){
            this.word('今日菜单暂时无法更新',0,63,310,23);
            this.word('请校准设备日期后再来，食材会保留',0,12,321,16,brown);
            this.button('返回田地',0,-91,209,()=>this.change('land'));return;
        }
        if(menu.pick<0){
            this.word('今天选一单，接单后不能换',0,177,320,17);
            menu.choices.forEach((meal,i)=>{
                const y=81-183*i;
                const fast=i===0;
                this.box(0,y-3,330,153,fast?'#BBD293':'#EDC189',18);
                this.box(0,y,330,153,fast?'#EAF5D7':'#FFF0CE',18);
                this.box(-109,y+10,88,87,milk,41);
                dish(this.g,-109,y+10,meal.id,1.02);
                this.box(-28,y+46,56,25,fast?green:'#B55728',12);
                this.word(fast?'快单':'备餐',-28,y+46,53,15,milk);
                this.word(meal.name,76,y+46,136,21);
                meal.needs.forEach((n,j)=>this.word(CROPS[n.i].name+' ×'+n.qty,-6,y+(fast?-5:7-23*j),102,15));
                this.word('种植最长 '+duration(Math.max(...meal.needs.map(n=>CROPS[n.i].time))),-100,y-51,125,13,brown,false);
                this.word(meal.price+' 金币  ·  '+meal.xp+' 经验',59,y-50,196,16,brown);
                this.button('接这单',103,y-8,95,()=>this.play('takeMeal',menu.day,meal.id),fast?green:gold,43,16);
            });
            this.word(cooked<3?'再做 1 道菜，解锁'+spots[cooked]:'每日单已完成 '+this.yardState.made+' 次',0,-215,321,16);
            this.word(reset,0,-256,331,14,brown,false);
            return;
        }
        const meal=menu.choices[menu.pick];
        const missing=meal.needs.filter(n=>f.stock[n.i]<n.qty);
        const show=missing.find(n=>!f.plots.some(p=>p?.crop===n.i))??missing[0];
        this.word((menu.pick===0?'今日快单':'今日备餐')+'   ·   '+meal.name,0,168,322,23);
        this.box(0,86,146,111,'#FFEAB1',52);
        dish(this.g,0,81,meal.id,1.6);
        this.word((menu.done?'已获得 ':'交付得 ')+meal.price+' 金币  ·  '+meal.xp+' 经验',0,4,318,17,brown);
        if(menu.done){
            this.box(0,-75,319,104,'#E6F3CF');
            this.word('今天的菜上桌啦！',0,-56,312,21,green);
            this.word('累计做菜 '+cooked+' 道   ·   小院装饰 '+Math.min(3,cooked)+'/3',0,-97,307,16);
            this.word('已摆上野餐桌  ·  明天 0 点换新菜',0,-162,319,15,brown,false);
            this.button('去布置小院',0,-226,242,()=>{
                this.change('yard');this.chooseSpot(Math.min(2,cooked-1));
            },green,48,18);
            return;
        }
        meal.needs.forEach((n,i)=>{
            const y=(meal.needs.length===1?-77:-50)-i*57,have=f.stock[n.i],crop=CROPS[n.i];
            const first=Math.min(...f.plots.map(p=>p?.crop===n.i?p.end:Infinity));
            const desc=have>=n.qty?'已备齐':first<=now?'去收获':isFinite(first)?duration((first-now)/1000)+' 后成熟':'还差 '+(n.qty-have)+' 个';
            this.box(0,y,320,50,have>=n.qty?'#E5F1CF':'#FFEFCD');
            produce(this.g,-132,y,n.i,.82);
            this.word(crop.name+'  '+have+'/'+n.qty,-58,y,103,17);
            this.word(desc,77,y,151,15,brown);
        });
        this.word(reset,0,-166,330,14,brown,false);
        if(!show)this.button('交付'+meal.name,0,-226,254,()=>this.play('serveMeal',menu.day,meal.id),green,49,18);
        else{
            const ready=f.plots.some(p=>p?.crop===show.i&&p.end<=now);
            this.button((ready?'去收':'去种')+CROPS[show.i].name,0,-226,240,()=>{
                this.change('land');this.guide=!ready;this.seed=show.i;
                this.tip(ready?'点成熟作物，收获后回每日单交餐':f.plots.some(p=>!p)?'已选'+CROPS[show.i].name+'，点空地播种':'先收获腾出空地，已选'+CROPS[show.i].name);
            },green,49,18);
        }
    }
    private chooseSpot(i:number){
        this.spot=i;this.sample=this.yardState.styles[i];this.confirm='';
    }
    private yardPage(){
        const f=this.me,yard=this.yardState,k=this.spot,j=this.sample,open=decorOpen(f,k);
        const cooked=(f.picnic??0)+yard.made;
        const name=styles[k][j]+spots[k],cost=STYLE_COSTS[k][j];
        const owned=!!(yard.owned[k]&(1<<j)),equipped=open&&yard.styles[k]===j;
        spots.forEach((name,i)=>{
            const x=(i-1)*109;
            this.button(name,x,-44,102,()=>this.chooseSpot(i),k===i?green:milk,39,16);
        });
        styles[k].forEach((title,i)=>{
            const x=(i-1)*109,y=-117,active=j===i;
            this.box(x,y-2,101,76,active?green:'#DFCCA0',13);
            this.box(x,y,active?96:99,active?69:73,active?'#E3F4D1':'#FFF3D5',11);
            swatch(this.g,x,y+20,k,i);
            this.word(title,x,y,96,15);
            this.word(!open?'可试摆':yard.styles[k]===i?'使用中':(yard.owned[k]&(1<<i))?'已拥有':STYLE_COSTS[k][i]+' 金币',x,y-21,94,13,brown,false);
            this.area('sample'+k+i,x,y,101,76,()=>{this.sample=i;this.confirm='';});
        });
        const key='buy-'+k+'-'+j,confirm=this.confirm===key;
        const caption=!open?'试摆中 · 再做 '+(k+1-cooked)+' 道菜解锁'+spots[k]:
            equipped?'正在使用 · '+name:owned?'试摆中 · 已拥有，随时免费换回':
            confirm?'换上'+name+'，将花费 '+cost+' 金币':'试摆中 · 购买后永久拥有';
        this.word(caption,0,-181,330,15,brown);
        if(!open)this.button('查看每日订单',0,-231,247,()=>this.change('meals'),green,46);
        else if(equipped)this.word('野餐和每日单都能解锁装饰',0,-231,320,16,green);
        else if(owned)this.button('免费换上'+name,0,-231,252,()=>this.play('wearStyle',k,j),green,46);
        else if(f.coins<cost)this.word('还差 '+(cost-f.coins)+' 金币，可交单或卖菜',0,-231,327,16);
        else if(confirm){
            this.button('取消',-116,-231,85,()=>{this.confirm='';},milk,46);
            this.button('确认花 '+cost+' 金币换上',45,-231,218,()=>{
                if(this.confirm!==key)return;
                this.confirm='';this.play('buyStyle',k,j);
            },green,46);
        }else this.button(cost+' 金币购买并换上',0,-231,252,()=>{this.confirm=key;},gold,46,17);
        this.word('累计做菜 '+cooked+' 道   ·   解锁 '+Math.min(cooked,3)+'/3 处',0,-271,322,13,brown,false);
    }
    private picnicPage(now:number){
        const f=this.me,stage=f.picnic??0,task=PICNIC[stage];
        this.word('奶家野餐会   ·   '+stage+'/3',0,233,328,22);
        if(!task){
            this.word('小院开席啦！',0,-53,320,24);
            this.word('奶兔、奶狗和奶蛙都来啦',0,-99,312,18);
            this.word('桌布和食物留在河畔，合照收进了手记',0,-145,338,15,brown,false);
            this.button('重温野餐合照',0,-235,236,()=>this.showTable(true),green,47,18);
            return;
        }
        this.word(['奶兔的萝卜篮','奶狗的番茄盘','奶蛙的玉米沙拉'][stage],0,-41,312,20);
        const missing=task.needs.find(c=>f.stock[c.i]<c.qty);
        task.needs.forEach(({i,qty},j)=>{
            const x=(j-(task.needs.length-1)/2)*168,w=task.needs.length===1?252:162;
            const left=qty-f.stock[i],crop=CROPS[i];
            const first=Math.min(...f.plots.map(p=>p?.crop===i?p.end:Infinity));
            const when=first<=now?'可收获':isFinite(first)?duration((first-now)/1000)+'后熟':f.level<crop.level?crop.level+'级解锁':duration(crop.time)+'成熟';
            this.box(x,-98,w,72,left>0?'#FCECC1':'#E3F2CB');
            produce(this.g,x-51,-85,i,.63);
            this.word(crop.name+' '+f.stock[i]+'/'+qty,x+14,-85,w-35,16);
            this.word(left>0?'缺 '+left+' · '+when:'已备齐',x,-115,w-4,14,brown,false);
        });
        this.word('交付得 '+task.price+' 金币  ·  '+task.xp+' 经验',0,-157,316,17);
        this.word(sharedPicnic(f)?'和仓库是同一单，只需交一次':'野餐单与仓库订单分别交付',0,-185,322,14,brown,false);
        if(!missing)this.button('送到野餐桌',0,-235,230,()=>this.play('picnic',stage),green,47,18);
        else{
            const c=CROPS[missing.i],locked=c.level>f.level;
            this.button(locked?'回田地升级':'去种'+c.name,0,-235,230,()=>{
                this.change('land');
                if(locked){this.tip('收获和照料作物，升到 '+c.level+' 级解锁'+c.name);return;}
                this.seed=missing.i;this.guide=true;
                this.tip(f.plots.some(p=>!p)?'已选'+c.name+'，点亮起的空地播种':'已选'+c.name+'，收获后可腾出空地');
            },green,47,18);
        }
    }
    private stock(now:number){
        const f=this.me,o=order(f);
        this.word('收成仓库',0,226,290,24);
        const lack=o.qty-f.stock[o.i];
        this.box(0,154,331,82,lack>0?'#FFEDC8':'#DAEFBD');
        dot(this.g,-131,154,26,milk);produce(this.g,-131,154,o.i,.96);
        this.word((sharedPicnic(f)?'野餐单  ':'订单   ')+CROPS[o.i].name+' ×'+o.qty,-28,168,145,17);
        this.word(o.price+' 金币 · 6 经验',-28,140,143,15,brown);
        if(lack<=0)this.button('交付',104,155,95,()=>this.play('order',o.id),green,47,17,'order');
        else{
            this.box(104,155,95,43,milk);
            this.word('还差 '+lack+' 个',104,155,92,15,brown);
        }
        const keep=reservedStock(f,now);
        CROPS.forEach((c,i)=>{
            const y=74-49*i;
            this.box(0,y,331,45,f.stock[i]?'#E9F4D8':'#F4F0DC',11);
            produce(this.g,-137,y,i,.74);
            this.word(c.name+' ×'+f.stock[i],-74,y,86,16);
            this.word(keep[i]?c.sell+'币 · 留'+keep[i]:c.sell+' 金币/个',21,y,92,14,brown,false);
            if(f.stock[i])this.button(this.confirm==='row'+i?'确认卖完':'卖完',114,y,76,()=>{
                if(keep[i]&&this.confirm!=='row'+i){
                    this.confirm='row'+i;
                    this.tip('会卖完所有'+c.name+'，包括预留食材');
                }else{this.confirm='';this.play('sell',-1,i);}
            },gold,38,15);
            else this.word('暂无',114,y,79,14,'#68765E',false);
        });
        const extra=extraValue(f,now);
        if(extra)this.button('只卖多余',-82,-232,151,()=>this.play('sellExtra',dayOf(now)),green,44,16,'sell');
        else this.muted('无多余收成',-82,-232,151);
        if(f.stock.some(n=>n>0))this.button(this.confirm==='sell'?'确认全部出售':'全部出售',82,-232,151,()=>{
            if(this.confirm==='sell'){this.play('sellAll');this.confirm='';}else this.confirm='sell';
        },this.confirm==='sell'?'#FFBD96':gold);
        else this.muted('仓库空空',82,-232,151);
        this.word(this.confirm==='sell'?'全部出售会卖掉所有预留食材':'保留订单、野餐和已接每日单，多余可卖 '+extraValue(f,now)+' 金币',0,-270,342,13,brown,false);
    }
    private muted(s:string,x:number,y:number,w:number){
        this.box(x,y,w,44,'#E6EAD8');
        this.word(s,x,y,w-10,16,'#54654C');
    }
    private diary(now:number){
        const f=this.me;
        this.word('农场手记',0,226,240,24);
        this.word('收获 '+f.picked+' 块   ·   摘菜 '+f.visits+' 次   ·   订单 '+f.orders,0,184,325,16);
        if(dayOf(now)>f.day)this.button('领取今日礼包',0,133,224,()=>this.play('daily'),gold,44,17,'harvest');
        else{this.muted('今日礼包已领取',0,133,224);toolArt(this.g,'check',-83,133,26);}
        const tea=!this.online&&this.tea.rounds>0;
        this.button((f.picnic??0)===3?'重温野餐合照  ›':'奶家野餐会  ·  '+(f.picnic??0)+'/3   ›',tea?-66:0,78,tea?192:230,()=>this.change('picnic'),green,39,16);
        if(tea)this.button('重温茶会',100,78,120,()=>this.change('celebrate'),gold,39,16);
        if(!f.log.length)this.word('去田里种下第一颗种子吧',0,25,311,16,brown);
        f.log.slice(this.offset,this.offset+6).forEach((msg,i)=>{
            const y=38-39*i;this.box(0,y,328,33,'#F1F2D8');
            this.word(msg,0,y,319,15,ink,false);
        });
        this.pager(f.log.length,6,-208);
        this.word(this.online?'好友使用农场码互访':'邻居的长周期作物首次见熟后保留 10 分钟',0,-258,324,14,brown,false);
    }
    private pager(count:number,n:number,y:number){
        if(this.offset>=n)this.button('上一页',-88,y,130,()=>{this.offset-=n;},milk,37,15);
        if(count>this.offset+n)this.button('下一页',88,y,130,()=>{this.offset+=n;},milk,37,15);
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
            this.button('印章 '+this.countStamps()+'/3',-125,-157,109,()=>this.change('tea'),milk,38,16);
            this.button(next<0?'看茶会':'去'+LOCALS[next]+'家',1,-157,123,()=>next<0?this.change('tea'):this.visit(next),gold,38,16);
            return;
        }
        this.button('找幼苗',-128,-157,100,()=>{
            const at=this.now();
            const k=this.farm.plots.findIndex(p=>p&&p.end>at&&(!p.wet||p.trouble));
            if(k<0){this.tip('暂时不用照料，也可以送一份余粮');return;}
            this.scene.reset();this.slot=k;this.tip('选好了，点下方按钮帮忙得印章');
        },green,38,16);
        const crop=giftOf(this.me,now);
        this.button(crop<0?'送菜集章':'送'+CROPS[crop].name+'集章',-3,-157,132,()=>{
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
        this.button('取消',-93,-251,113,()=>{this.confirm='';},milk,43,16);
        this.button('确认送出',75,-251,174,()=>{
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
            this.word(this.received?'获得 1 袋肥料，点幼苗可施肥':'茶会留影  ·  奶家伙伴都到齐啦',0,-65,320,17,brown);
            this.word('河畔小院的星灯已经点亮',0,-105,310,17);
            this.word('回到田地，向上拖动就能看见',0,-145,315,15,brown,false);
            this.button('看看小院',-82,-226,151,()=>this.change('yard'),gold,47,17);
            this.button('回到邻居',82,-226,151,()=>this.change('friends'),green,47,17);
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
            this.button('用 3 枚章开茶会',0,-155,258,()=>{
                const msg=this.local.play({type:'tea',slot:day},this.now());
                if(this.error||this.tea.rounds!==t.rounds+1){this.tip(msg);return;}
                this.audio.farmFx('tea');this.change('celebrate');this.received=true;
            },gold,48,18);
        }else{
            this.word(day<=t.day?'今天已开席，明天再来吧':'点上方伙伴，浇水、除草、除虫或送菜',0,-133,328,16);
            this.word('每位伙伴一枚章，没集齐也会保留',0,-167,326,15,brown,false);
        }
        this.word(t.rounds?'每天可开席一次  ·  每场得 1 袋肥料':'开席得 1 袋肥料，首次点亮小院星灯',0,-209,332,15,brown);
        if(t.rounds)this.button('重温茶会',-81,-253,145,()=>this.change('celebrate'),milk,36,15);
        this.button('回到邻居',t.rounds?81:0,-253,145,()=>this.change('friends'),green,36,15);
    }
    private localList(now:number){
        const visits=this.page==='visits',t=this.tea,day=dayOf(now);
        this.button('角色邻居',-82,228,156,()=>this.change('friends'),visits?milk:green,40);
        this.button('来访记录',82,228,156,()=>this.change('visits'),visits?green:milk,40);
        if(this.local.unread)dot(this.g,133,234,5,'#EB5326');
        this.word('本地伙伴  ·  不连接微信好友',0,182,327,14,brown,false);
        if(visits){
            if(!t.events.length){
                produce(this.g,0,83,3,1.6);
                this.word('还没有伙伴来过',0,14,322,21);
                this.word('种下作物后，伙伴会来浇水或摘菜',0,-27,330,16,brown,false);
                this.button('去田里种菜',0,-95,188,()=>this.change('land'));
            }else{
                t.events.slice(this.offset,this.offset+4).forEach((e,i)=>{
                    const y=124-i*66,d=day-dayOf(e.at),name=LOCALS[e.who];
                    const m=Math.floor(e.at/60000+480)%1440;
                    const time=(d===0?'今天':d===1?'昨天':d>1?d+'天前':'来访')+' '+Math.floor(m/60)+':'+('0'+m%60).slice(-2);
                    this.box(0,y,333,60,i%2?'#FFF0D0':'#ECF2D9');
                    produce(this.g,-135,y,e.crop,.91);
                    this.word(name+(e.kind==='water'?'给'+CROPS[e.crop].name+'浇了水':'摘走了'+CROPS[e.crop].name+' ×1'),-21,y+11,177,16);
                    this.word(time,-21,y-12,177,13,brown,false);
                    this.button('回访',118,y,81,()=>this.visit(e.who),green,40);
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
            this.button('拜访',103,y,94,()=>this.visit(i),green,44,17);
        });
        if(FARM_ORIGIN){this.button('进入联网农场',0,-218,251,()=>this.change('connect'));return;}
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
        this.button('添加好友',-84,168,149,()=>this.change('code'));
        this.button('切回本地',84,168,149,()=>{this.online=false;this.seed=0;this.enter();},milk);
        const list=s.requests.concat(s.friends,s.sent);
        if(!list.length)this.word('输入对方的六位农场码，等待对方同意',0,42,323,16);
        list.slice(this.offset,this.offset+5).forEach((code,i)=>{
            const y=103-i*67,request=s.requests.includes(code),pending=s.sent.includes(code);
            this.word((pending?'已发 ':request?'申请 ':'好友 ')+code,-99,y,126,16);
            if(pending)this.word('待同意',12,y,83,14,brown);
            else this.button(request?'同意':'拜访',12,y,83,()=>void this.send(request?'accept':'view',code));
            this.button(this.confirm===code?'确认':pending?'撤回':request?'拒绝':'移除',111,y,82,()=>{
                if(this.confirm!==code)this.confirm=code;else void this.send('remove',code);
            },milk);
        });
        this.pager(list.length,5,-235);
    }
    private code(){
        this.word('输入好友农场码',0,226,300,21);
        this.word(this.keypad.padEnd(6,'_').split('').join(' '),0,154,310,26);
        for(let i=0;i<10;i++)this.button(String(i),i?((i-1)%3-1)*99:0,i?79-Math.floor((i-1)/3)*73:-140,86,
            ()=>{if(this.keypad.length<6)this.keypad+=i;},milk);
        this.button('退格',-99,-140,86,()=>{this.keypad=this.keypad.slice(0,-1);},gold);
        this.button('申请',99,-140,86,()=>{if(this.keypad.length===6)void this.send('add',this.keypad);else this.tip('请填满六位');});
        this.button('返回邻居',0,-222,209,()=>this.change('friends'),milk);
    }
    private connect(){
        this.word('联网农场',0,213,300,24);
        ['通过微信登录建立独立农场。','服务器保存账号标识、农场进度、','好友关系和最近动态。','农场码仅分享给你信任的人。','本地农场与联网农场独立保存。'].forEach((s,i)=>this.word(s,0,130-i*47,321,16));
        this.button('同意并登录',0,-171,246,()=>void this.send('view'));
    }
}
