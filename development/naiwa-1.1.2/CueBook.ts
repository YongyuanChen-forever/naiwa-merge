import kit from '../../vendor/wechat-minigame-kit/src/store.js';
import type {SaveStore,StoragePort} from '../../vendor/wechat-minigame-kit/src/store.js';
import {RACKS} from './CueCore';

interface Progress {cleared:number;next:number}
function validate(input:unknown,total:number):Progress{
    if(input&&typeof input==='object'){
        const {cleared,next}=input as Partial<Progress>;
        if(typeof cleared==='number'&&typeof next==='number'&&Number.isInteger(cleared)&&Number.isInteger(next)
            &&cleared>=0&&cleared<=total&&next>=1&&next<=total&&next<=cleared+1)return {cleared,next};
    }
    throw Error('Invalid cue progress');
}
export class CueBook{
    private readonly store:SaveStore<Progress>;
    constructor(storage:StoragePort,private readonly total:number=RACKS.length,namespace='naiwa.cue.v1'){
        this.store=kit.createSaveStore<Progress>({storage,namespace,schemaVersion:1,
            initial:()=>({cleared:0,next:1}),validate:raw=>validate(raw,total)});
        this.store.load();
    }
    get notice(){return this.store.getIssue()!==null||this.store.getSnapshot()?.revision===Number.MAX_SAFE_INTEGER;}
    get conflict(){return this.store.getIssue()?.code==='conflict';}
    get next(){return this.store.getSnapshot()?.data.next??1;}
    retry(){this.store.retry();return !this.notice;}
    reloadLatest(){if(!this.conflict)return false;this.store.discardPendingAndReload();return !this.notice;}
    change(level:number,won:boolean){
        const snap=this.store.getSnapshot();
        if(!snap||this.notice||!Number.isInteger(level)||level<1||level>this.total||level>snap.data.cleared+1)return false;
        const result=this.store.transact(snap.revision,prev=>{
            const cleared=won?Math.max(prev.cleared,level):prev.cleared;
            const next=won?Math.min(level+1,this.total):level;
            return {state:{next,cleared},status:'rack',changed:prev.cleared!==cleared||prev.next!==next};
        });
        return result.status==='committed'||result.status==='unchanged';
    }
}
