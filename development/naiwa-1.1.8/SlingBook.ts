import kit from '../../vendor/wechat-minigame-kit/src/store.js';
import type {StoragePort,SaveStore} from '../../vendor/wechat-minigame-kit/src/store.js';

interface Progress {next:number; won:boolean[]}
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
export class SlingBook {
    private readonly store:SaveStore<Progress>;
    constructor(storage:StoragePort,private readonly total:number){
        const empty=():Progress=>({next:1,won:Array(total).fill(false)});
        this.store=kit.createSaveStore<Progress>({storage,namespace:'naiwa.sling.v1',schemaVersion:2,initial:empty,
            migrations:{1:(raw:unknown)=>{
                const r=raw as {next?:number;cleared?:number};
                if(!r||!integer(r.cleared,0,18)||!integer(r.next,1,Math.min(18,r.cleared+1)))throw Error('Invalid old sling progress');
                const p=empty();p.won.fill(true,0,r.cleared);
                p.next=r.cleared===18&&r.next===18?19:r.next;
                return p;
            }},
            validate:(raw:unknown)=>{
                const r=raw as Partial<Progress>;
                if(!r||!integer(r.next,1,total)||!Array.isArray(r.won)||r.won.length!==total||
                  r.won.some(b=>typeof b!=='boolean'))throw Error('Invalid level progress');
                return {next:r.next,won:r.won};
            }});
        this.store.load();
    }
    get notice(){return !!this.store.getIssue()||this.store.getSnapshot()?.revision===Number.MAX_SAFE_INTEGER;}
    get conflict(){return this.store.getIssue()?.code==='conflict';}
    get next(){return this.store.getSnapshot()?.data.next??1;}
    get won(){return this.store.getSnapshot()?.data.won??Array<boolean>(this.total).fill(false);}
    retry(){this.store.retry();return !this.notice;}
    reloadLatest(){if(!this.conflict)return false;this.store.discardPendingAndReload();return !this.notice;}
    change(level:number,won:boolean){
        const snap=this.store.getSnapshot();
        if(!snap||this.notice||!integer(level,1,this.total))return false;
        const result=this.store.transact(snap.revision,p=>{
            const first=won&&!p.won[level-1];
            if(won)p.won[level-1]=true;
            const next=won&&level<this.total?level+1:level;
            const changed=first||p.next!==next;
            p.next=next;
            return {state:p,status:'sling-level',changed};
        });
        return result.status==='committed'||result.status==='unchanged';
    }
}