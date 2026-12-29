import {ORIGINAL_CROPS} from './FarmCatalog';
import kit from '../../vendor/wechat-minigame-kit/src/store.js';
import type {StoragePort,SaveStore} from '../../vendor/wechat-minigame-kit/src/store.js';
import {act,type Action,makeFarm,cropAt,type Farm,CROPS,LIVESTOCK,migrateBarn,validHouses,validOrders,order,validYard,dayOf,advanceYard,reservedStock,
    INITIAL_FIELDS,MAX_FIELDS,areaLevel,validRanch,validTasks,enterTasks,taskDate} from './FarmCore';

export const LOCALS=['奶兔','奶狗','奶蛙'];
interface Visit {who:number;kind:'water'|'steal';crop:number;at:number}
interface Tea {mask:number;rounds:number;day:number;events:Visit[]}
interface Village {marketVersion?:1;self:Farm; homes:Farm[]; season:number; visit:number; tea?:Tea;seenAt?:number}
const natural=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const all=(1<<LOCALS.length)-1;
// Local-only progress. Older saves do not get stamps from activity text or total pick counts.
export function teaOf(v:Village):Tea{return v.tea??{mask:0,rounds:0,day:-1,events:[]};}
function validTea(v:Village){
    const t=v.tea;
    if(v.seenAt!==undefined&&(!natural(v.seenAt)||v.seenAt>v.visit||!t))return false;
    if(t===undefined)return true;
    return !!t&&natural(t.mask)&&t.mask<=all&&natural(t.rounds)&&
        (t.rounds===0?t.day===-1:natural(t.day)&&t.rounds<=t.day+1&&t.day<=(v.self.yard?.day??-1))&&
        Array.isArray(t.events)&&t.events.length<=6&&t.events.every((e,i)=>e&&natural(e.who)&&e.who<LOCALS.length&&
            (e.kind==='water'||e.kind==='steal')&&natural(e.crop)&&e.crop<CROPS.length&&
            natural(e.at)&&e.at<=v.visit&&(!i||t.events[i-1].at-e.at>=120000));
}
export function giftOf(f:Farm,now:number){
    const keep=reservedStock(f,now);
    let best=-1;
    for(let i=0;i<keep.length;i++)if(f.stock[i]>keep[i]&&(best===-1||CROPS[i].sell<CROPS[best].sell))best=i;
    return best;
}
function teaAction(v:Village,a:Action & {round?:number},now:number,target:number){
    const f=v.self,t=v.tea??=teaOf(v),day=dayOf(now);
    if(day<Math.max(f.day,f.yard?.day??-1,t.day))throw Error('请校准设备日期');
    if(a.slot!==day)throw Error('已换日，请重新确认');
    let msg:string;
    if(a.type==='gift'){
        if(target<0)throw Error('请先选择邻居');
        if(a.round!==t.rounds)throw Error('茶会已更新，请重新确认');
        if(t.mask&(1<<target))throw Error('已收下这位邻居的印章');
        const i=giftOf(f,now);
        if(i<0)throw Error('没有多余收成，可去邻居家帮忙');
        if(a.crop!==i)throw Error('收成有变化，请重新确认');
        f.stock[i]--;v.homes[target].stock[i]++;
        t.mask|=1<<target;
        msg='送给'+LOCALS[target]+CROPS[i].name+' ×1，获得印章';
    }else{
        if(target!==-1)throw Error('回家再办茶会吧');
        if(t.day===day)throw Error('今天已经办过茶会了');
        if(t.mask!==all)throw Error('集齐三枚印章再办茶会吧');
        t.mask=0;t.day=day;t.rounds++;f.bags++;
        msg='星灯茶会第 '+t.rounds+' 场，肥料 +1';
    }
    advanceYard(f,now);
    f.log.unshift(msg);f.log.length=Math.min(20,f.log.length);
    return msg;
}
type StoredFarm=Farm&{barn?:number};
export function validFarm(x:unknown):x is Farm{return validateFarm(x,false);}
function validateFarm(x:unknown,legacy:boolean):x is StoredFarm{
    const f=x as StoredFarm;
    return !!f&&[f.level,f.xp,f.coins,f.dogUntil,f.bags,f.orders,f.picked,f.visits].every(natural)&&f.level>0&&
        (legacy?f.houses===undefined&&(f.barn===undefined||natural(f.barn)&&f.barn>=1&&f.barn<=3):f.barn===undefined)&&
        (f.seedId===undefined||natural(f.seedId))&&Number.isSafeInteger(f.day)&&validOrders(f)&&validRanch(f)&&validYard(f)&&validTasks(f)&&(legacy||validHouses(f))&&
        [f.seeds,f.stock].every(ar=>Array.isArray(ar)&&ar.length>=ORIGINAL_CROPS.length&&ar.length<=CROPS.length&&ar.every(natural))&&
        f.seeds.length===f.stock.length&&
        Array.isArray(f.plots)&&f.plots.length>=INITIAL_FIELDS&&f.plots.length<=MAX_FIELDS&&
        // Leave historical plot eligibility intact. Only the new ring requires level 12 to 20.
        (f.plots.length<=16||f.level>=areaLevel(f.plots.length-1))&&f.plots.every(p=>p===null||(
            p&&natural(p.crop)&&p.crop<CROPS.length&&natural(p.start)&&natural(p.end)&&p.end>=p.start&&
            (p.visibleAt===undefined||natural(p.visibleAt)&&p.visibleAt>=p.end)&&
            typeof p.wet==='boolean'&&typeof p.fed==='boolean'&&typeof p.cared==='boolean'&&
            ['','weed','bug'].includes(p.trouble)&&Array.isArray(p.taken)&&p.taken.length<=2&&p.taken.every(t=>typeof t==='string')))&&
        Array.isArray(f.log)&&f.log.length<=20&&f.log.every(t=>typeof t==='string');
}
// Two starter beds offer something to pick on arrival. The other four keep their actual
// growth timers and their care history until a full window after the first ripe visit.
const WINDOW=600000;
function neighborPlant(f:Farm,index:number,j:number,t:number){
    const i=(index+j)%ORIGINAL_CROPS.length;
    const p=cropAt(f,i,j<2?Math.max(0,t-CROPS[i].time*1000):t,j);
    if(j<2){p.end=t;p.trouble='';p.visibleAt=t;}
    return p;
}
function neighbor(index:number,t:number):Farm {
    const f=makeFarm(t);f.level=index+3;
    f.plots=f.plots.map((_,j)=>neighborPlant(f,index,j,t));
    return f;
}
function tendHomes(v:Village,now:number,viewing:number,commit:boolean){
    for(let k=0;k<v.homes.length;k++){
        const f=v.homes[k];
        for(let j=0;j<f.plots.length;j++){
            const p=f.plots[j];
            if(!p||now<p.end)continue;
            // In older saves starter beds were pre-ripe when the player arrived.
            const seen=p.visibleAt??(j<2?p.end:undefined);
            if(seen===undefined&&k===viewing){
                if(!commit)return true;
                p.visibleAt=now;
            }else if(seen!==undefined&&now-seen>=WINDOW){
                if(!commit)return true;
                f.plots[j]=neighborPlant(f,k,j,now);
            }
        }
    }
    return false;
}
const namespace='naiwa.garden.local';
const primary=namespace+':save',checkpoint=namespace+':before-120',quarantine=namespace+':damaged-120';
const schemaVersion=3;
const farms=(v:Village)=>[v.self,...v.homes];
function validVillage(v:Village,legacy:boolean){
    return !!v&&v.marketVersion===1&&validateFarm(v.self,legacy)&&natural(v.season)&&natural(v.visit)&&
        Array.isArray(v.homes)&&v.homes.length===LOCALS.length&&v.homes.every(h=>validateFarm(h,legacy))&&validTea(v);
}
// The kit normally writes upgrades on load. Instead validate the previous wire format first,
// project a private copy and keep the exact previous bytes for conflict checks and backup.
function forReader(raw:unknown,now:number){
    if(typeof raw!=='string'||!raw)return raw;
    let save:{schemaVersion?:unknown;data?:Village}|null;
    try{save=JSON.parse(raw);}catch{return raw;}
    if(save?.schemaVersion!==1&&save?.schemaVersion!==2)return raw;
    const v=save.data;
    try{
        if(save.schemaVersion===1&&v&&typeof v==='object'&&!Array.isArray(v)&&v.marketVersion===undefined)v.marketVersion=1;
        if(!v||!validVillage(v,true))throw Error('旧版农场存档异常');
        for(const f of farms(v) as StoredFarm[]){
            migrateBarn(f,f.barn,now);
            delete f.barn;
        }
    }catch{
        // Retain the original envelope so the kit still checks namespace, revision and receipts.
        return JSON.stringify({...save,schemaVersion,data:null});
    }
    return JSON.stringify({...save,schemaVersion});
}
function checkpointText(storage:StoragePort){
    // A damaged newer checkpoint is never skipped in favour of a still older one.
    for(const key of [checkpoint,namespace+':before-119',namespace+':before-118']){
        const text=storage.read(key);
        if(text!=null&&text!=='')return text;
    }
}
function checked(raw:unknown):Village{
    const v=raw as Village;
    if(!validVillage(v,false))throw Error('本地农场存档异常');
    // The store supplies a private copy. A preview alone never writes a migration.
    for(const farm of farms(v)){
        while(farm.stock.length<CROPS.length){farm.seeds.push(0);farm.stock.push(0);}
        // The pre-ticket reader used the level BEFORE playing. Freeze that
        // price on this private copy for every household, including neighbours.
        farm.ticket??=order(farm);
        farm.picnic??=0;
    }
    return v;
}
function preserve(storage:StoragePort,key:string,raw:string){
    const existing=storage.read(key);
    if(existing!==undefined&&existing!==null&&existing!=='')return existing===raw;
    return storage.write(key,raw)===true&&storage.read(key)===raw;
}
// Invalid JSON may be recovered after confirmation. An unknown version or namespace
// must not offer replacement, even if a compatible older checkpoint happens to exist.
function recoverable(raw:string){
    let e:{namespace?:unknown;formatVersion?:unknown;schemaVersion?:unknown;data?:Village}|null;
    try{ e=JSON.parse(raw); }catch{return true;}
    if(!e||e.namespace!==namespace||(e.schemaVersion!==1&&e.schemaVersion!==2&&e.schemaVersion!==schemaVersion)||e.formatVersion!==1)return false;
    const v=e.data;
    if(!v||((e.schemaVersion!==1||v.marketVersion!==undefined)&&v.marketVersion!==1)||
        !Array.isArray(v.homes)||v.homes.length>LOCALS.length)return false;
    return (farms(v) as StoredFarm[]).every(f=>!f||(
        (f.ticket?.version===undefined||f.ticket.version===2)&&
        (f.yard?.version===undefined||f.yard.version===2)&&
        (f.tasks===undefined||f.tasks?.version===1||f.tasks?.version===2)&&
        (f.ranch===undefined||f.ranch?.version===1||f.ranch?.version===2)&&
        (e!.schemaVersion===schemaVersion?f.barn===undefined&&f.houses?.version===1:
            f.houses===undefined&&(f.barn===undefined||natural(f.barn)&&f.barn<=3))&&
        !(f.stock?.length>CROPS.length||f.seeds?.length>CROPS.length||
          (f.ranch?.pens?.length??0)>LIVESTOCK.length||f.plots?.length>MAX_FIELDS)));
}
export class FarmBook {
    private store:SaveStore<Village>;
    private storage:StoragePort;
    private migrationTime:number;
    private observed?:string|null;
    private missing=false;
    private opening=true;
    private before?:string;
    private backupFailed=false;
    private recovery?:{damaged:string|undefined|null;original:string;replacement:string};
    data:Village;
    constructor(storage:StoragePort,now:number){
        this.storage=storage;
        this.migrationTime=now;
        const initial=():Village=>({marketVersion:1,self:makeFarm(now),homes:LOCALS.map((_,i)=>neighbor(i,now)),season:now,visit:now});
        const guarded:StoragePort={
            read:key=>{
                this.missing=false;
                const raw=storage.read(key);
                this.observed=typeof raw==='string'||raw===null?raw:undefined;
                if(raw===undefined||raw===null||raw===''){
                    // A partial loss of storage must not initialize a new farm over a known migration.
                    const backup=checkpointText(storage);
                    if(backup!==undefined&&backup!==null&&backup!==''){
                        this.missing=true;
                        throw Error('Missing active farm');
                    }
                }
                // Never normalize a competing writer's bytes. Even a re-encoded
                // v1 snapshot must reach the kit as a conflict before we back up.
                return this.opening||this.before===raw?forReader(raw,this.migrationTime):raw;
            },
            write:(key,text)=>{
                // The kit has compared its baseline with the primary. Verify the original bytes
                // independently, then check the primary again across the extra storage calls.
                if(this.before!==undefined){
                    this.backupFailed=true;
                    if(!preserve(storage,checkpoint,this.before))return false;
                    this.backupFailed=false;
                    if(storage.read(key)!==this.before)return false;
                }
                return storage.write(key,text)===true&&storage.read(key)===text;
            },
        };
        this.store=kit.createSaveStore<Village>({storage:guarded,namespace,schemaVersion,initial,validate:checked});
        this.data=this.store.load().snapshot?.data??initial();
        this.afterLoad();
    }
    private afterLoad(){
        this.opening=false;
        this.before=undefined;
        this.recovery=undefined;
        const raw=this.observed;
        if(raw&&!this.issue){
            // The primary has already passed both envelope and village validation.
            if(JSON.parse(raw).schemaVersion<schemaVersion)this.before=raw;
        }else if(this.missing||this.issue==='invalid-save'&&raw&&recoverable(raw)){
            try{
                const original=checkpointText(this.storage);
                if(typeof original!=='string'||!original)return;
                const replacement=this.validateBackup(original);
                if(replacement)this.recovery={damaged:raw,original,replacement};
            }catch{ /* An inaccessible checkpoint is not a reason to change the primary. */ }
        }
    }
    private validateBackup(raw:string){
        const safe=kit.createSaveStore<Village>({storage:{read:()=>forReader(raw,this.migrationTime),write:()=>false},namespace,schemaVersion,
            initial:()=>{throw Error('missing checkpoint');},validate:checked});
        const {snapshot,status}=safe.load();
        if(status!=='loaded'||!snapshot||snapshot.revision===Number.MAX_SAFE_INTEGER)return;
        return JSON.stringify({...snapshot,revision:snapshot.revision+1});
    }
    get canRestore(){return !!this.recovery;}
    // Only call after the player chose the checkpoint AND explicitly confirmed the rollback.
    restoreBackup(){
        const r=this.recovery,s=this.storage;
        if(!r||!this.missing&&this.issue!=='invalid-save')return false;
        try{
            if(s.read(primary)!==r.damaged||checkpointText(s)!==r.original||
                this.validateBackup(r.original)!==r.replacement||r.damaged&&!preserve(s,quarantine,r.damaged)||
                checkpointText(s)!==r.original||s.read(primary)!==r.damaged)return false;
            try{s.write(primary,r.replacement);}catch{/* A lost acknowledgement is checked by reloading. */}
            this.retry();
            return !this.issue&&this.observed===r.replacement;
        }catch{return false;}
    }
    get issue(){
        const code=this.store.getIssue()?.code;
        return code==='save-failed'&&this.backupFailed?'backup-failed':code;
    }
    get unread(){
        const last=this.data.tea?.events[0];
        return last&&last.at>(this.data.seenAt??0)?last:undefined;
    }
    readVisits(){
        const event=this.unread;
        if(!event||this.issue)return;
        this.update(v=>{v.seenAt=event.at;return '';});
    }
    retry(){
        // Retry either persists the exact pending intent or opens a fresh snapshot.
        this.opening=this.store.getIssue()?.code!=='save-failed';
        this.backupFailed=false;
        const result=this.issue==='conflict'?this.store.discardPendingAndReload():this.store.retry();
        this.opening=false;
        if(result.snapshot)this.data=result.snapshot.data;
        if(result.status==='committed')this.before=undefined;
        else if(!result.snapshot||!result.issue)this.afterLoad();
    }
    private update(fn:(v:Village)=>string){
        const snap=this.store.getSnapshot();
        if(this.issue||!snap)return '请先恢复存档';
        let msg='';
        const r=this.store.transact(snap.revision,v=>{
            msg=fn(v);return {status:'garden',state:v,changed:true};
        });
        if(r.status==='committed')this.before=undefined;
        if(r.snapshot&&r.snapshot.revision!==snap.revision)this.data=r.snapshot.data;
        return r.issue?.message||msg;
    }
    play(a:Action & {round?:number},now:number,target=-1){
        if(!Number.isInteger(target)||target< -1||target>=LOCALS.length)return '没有这位邻居';
        if(!natural(now))return '农场时钟异常';
        return this.update(v=>{
            if(a.type==='gift'||a.type==='tea'){
                enterTasks(v.self,now);
                return teaAction(v,a,now,target);
            }
            const msg=act(v.self,a,now,v.homes[target],'我');
            if(target>=0)tendHomes(v,now,target,true);
            if(target>=0&&['water','weed','bug'].includes(a.type)){
                const t=v.tea??=teaOf(v),bit=1<<target;
                if(dayOf(now)<v.self.yard!.day)throw Error('请校准设备日期');
                if(!(t.mask&bit)){
                    t.mask|=bit;
                    return '获得'+LOCALS[target]+'印章，经验 +1';
                }
            }
            return msg;
        });
    }
    refresh(now:number,viewing=-1){
        const self=this.data.self,y=self.yard,t=self.tasks;
        const refreshTasks=dayOf(now)>=taskDate(self)&&(t?.version!==2||dayOf(now)>t.day);
        if(this.issue||!natural(now)||!refreshTasks&&now-this.data.visit<120000&&(!y||dayOf(now)<=y.day)&&!tendHomes(this.data,now,viewing,false))return;
        this.update(v=>{
            advanceYard(v.self,now);
            if(now-v.visit>=120000){
                v.visit=now;
                const k=Math.floor(now/120000)%LOCALS.length, f=v.self;
                const ripe=f.plots.findIndex(p=>p&&p.end<=now&&!p.taken.length&&f.dogUntil<=now);
                const kind=ripe>=0?'steal':'water';
                const slot=ripe>=0?ripe:f.plots.findIndex(p=>p&&p.end>now&&!p.wet);
                if(slot>=0){
                    act(v.homes[k],{type:kind,slot},now,f,LOCALS[k]);
                    const t=v.tea??=teaOf(v);
                    t.events.unshift({who:k,kind,crop:f.plots[slot]!.crop,at:now});
                    t.events.length=Math.min(t.events.length,6);
                }
            }
            tendHomes(v,now,viewing,true);
            enterTasks(v.self,now);
            if(now-v.season>=WINDOW)v.season=now;
            return '';
        });
    }
}
