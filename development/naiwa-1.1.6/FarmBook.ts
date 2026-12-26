import kit from '../../vendor/wechat-minigame-kit/src/store.js';
import type {StoragePort,SaveStore} from '../../vendor/wechat-minigame-kit/src/store.js';
import {act,type Action,makeFarm,cropAt,type Farm,CROPS,validOrders,order,validYard,dayOf,advanceYard} from './FarmCore';

export const LOCALS=['奶兔','奶狗','奶蛙'];
interface Village {self:Farm; homes:Farm[]; season:number; visit:number}
const natural=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function validFarm(x:unknown):x is Farm{
    const f=x as Farm;
    return !!f&&[f.level,f.xp,f.coins,f.dogUntil,f.bags,f.orders,f.picked,f.visits].every(natural)&&f.level>0&&
        Number.isSafeInteger(f.day)&&validOrders(f)&&validYard(f)&&
        [f.seeds,f.stock].every(ar=>Array.isArray(ar)&&ar.length===CROPS.length&&ar.every(natural))&&
        Array.isArray(f.plots)&&f.plots.length>=6&&f.plots.length<=9&&f.plots.every(p=>p===null||(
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
    const i=(index+j)%CROPS.length;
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
export class FarmBook {
    private store:SaveStore<Village>;
    data:Village;
    constructor(storage:StoragePort,now:number){
        const initial=()=>({self:makeFarm(now),homes:LOCALS.map((_,i)=>neighbor(i,now)),season:now,visit:now});
        this.store=kit.createSaveStore<Village>({storage,namespace:'naiwa.garden.local',schemaVersion:1,initial,
            validate:raw=>{
                const v=raw as Village;
                if(!v||!validFarm(v.self)||!natural(v.season)||!natural(v.visit)||!Array.isArray(v.homes)||
                    v.homes.length!==LOCALS.length||!v.homes.every(validFarm))throw Error('本地农场存档异常');
                return v;
            }});
        this.data=this.store.load().snapshot?.data??initial();
    }
    get issue(){return this.store.getIssue()?.code;}
    retry(){
        const result=this.issue==='conflict'?this.store.discardPendingAndReload():this.store.retry();
        if(result.snapshot)this.data=result.snapshot.data;
    }
    private update(fn:(v:Village)=>string){
        const snap=this.store.getSnapshot();
        if(this.issue||!snap)return '请先恢复存档';
        let msg='';
        const r=this.store.transact(snap.revision,v=>{
            // Additive migration: the store runs this inside the draft, never on read.
            v.self.ticket??=order(v.self);v.self.picnic??=0;
            msg=fn(v);return {status:'garden',state:v,changed:true};
        });
        if(r.snapshot&&r.snapshot.revision!==snap.revision)this.data=r.snapshot.data;
        return r.issue?.message||msg;
    }
    play(a:Action,now:number,target=-1){
        if(!Number.isInteger(target)||target< -1||target>=LOCALS.length)return '没有这位邻居';
        return this.update(v=>{
            const msg=act(v.self,a,now,v.homes[target],'我');
            if(target>=0)tendHomes(v,now,target,true);
            return msg;
        });
    }
    refresh(now:number,viewing=-1){
        const y=this.data.self.yard;
        if(this.issue||!natural(now)||now-this.data.visit<120000&&(!y||dayOf(now)<=y.day)&&!tendHomes(this.data,now,viewing,false))return;
        this.update(v=>{
            advanceYard(v.self,now);
            if(now-v.visit>=120000){
                v.visit=now;
                const k=Math.floor(now/120000)%LOCALS.length, f=v.self;
                let slot=f.plots.findIndex(p=>p&&p.end<=now&&!p.taken.length&&f.dogUntil<=now);
                if(slot>=0)act(v.homes[k],{type:'steal',slot},now,f,LOCALS[k]);
                else {
                    slot=f.plots.findIndex(p=>p&&p.end>now&&!p.wet);
                    if(slot>=0)act(v.homes[k],{type:'water',slot},now,f,LOCALS[k]);
                }
            }
            tendHomes(v,now,viewing,true);
            if(now-v.season>=WINDOW)v.season=now;
            return '';
        });
    }
}
