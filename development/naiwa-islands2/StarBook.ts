import kit from '../../vendor/wechat-minigame-kit/src/store.js';
import type {SaveStore,StoragePort,SaveResult} from '../../vendor/wechat-minigame-kit/src/store.js';
import {SKIES,openStar,restoreStar} from './StarCore';
import type {StarState} from './StarCore';

export const STAR_NAMESPACE='naiwa.stars.v1';
interface Book {
    focus:number;
    best:number[];
    rounds:(StarState|null)[];
}
function empty():Book{
    return {focus:1,best:SKIES.map(()=>0),rounds:SKIES.map(()=>null)};
}
function validate(raw:unknown):Book{
    const bad=()=>{throw Error('Invalid constellation save');};
    if(!raw||typeof raw!=='object')return bad();
    const r=raw as Partial<Book>, n=SKIES.length;
    if(!Array.isArray(r.best)||!Array.isArray(r.rounds)||r.best.length!==n||r.rounds.length!==n)return bad();
    const book=empty();
    let unlocked=1;
    for(let i=0;i<n;i++){
        const score=r.best[i],source:unknown=r.rounds[i];
        if(!Number.isSafeInteger(score)||score<0||score>10000000)return bad();
        const minimum=50*SKIES[i].stars.length+25*SKIES[i].ice.length+20;
        if(score>0&&(source===null||score%5!==0||score<minimum))return bad();
        if(i>=unlocked&&(score||source!==null))return bad();
        if(source!==null){
            const state=restoreStar(source);
            if(!state||state.level!==i+1||(state.status==='won'&&score<state.score))return bad();
            book.rounds[i]=state;
        }
        book.best[i]=score;
        if(score>0)unlocked=Math.min(n,i+2);
    }
    if(typeof r.focus!=='number'||!Number.isInteger(r.focus)||r.focus<1||r.focus>unlocked)return bad();
    book.focus=r.focus;
    return book;
}

// Commit at the accepted move, even when the animation or the app is interrupted.
// One local record, separate from classic. Revisiting a previous level keeps later attempts.
export class StarBook {
    private readonly store:SaveStore<Book>;
    private data=empty();
    private revision=0;
    private error='';
    constructor(storage:StoragePort){
        this.store=kit.createSaveStore<Book>({namespace:STAR_NAMESPACE,schemaVersion:1,storage,initial:empty,validate});
        this.receive(this.store.load());
    }
    get focus(){return this.data.focus;}
    get conflict(){return this.error==='conflict';}
    reloadLatest(){
        return this.conflict&&this.receive(this.store.discardPendingAndReload());
    }
    get notice(){
        if(!this.error)return '';
        if(this.error==='save-failed')return '进度未写入，请重试';
        if(this.error==='conflict')return '另一窗口已更新进度';
        if(this.error==='read-failed')return '暂时无法读取进度';
        return '存档不兼容，已保留原文件';
    }
    get unlocked(){const i=this.data.best.indexOf(0);return Math.min(SKIES.length,i<0?SKIES.length:i+1);}
    get count(){return this.data.best.filter(n=>n>0).length;}
    get title(){return this.notice?'读取进度':this.data.rounds.some(Boolean)?'第 '+this.focus+' 关':'去连线';}
    best(level:number){return this.data.best[level-1];}
    board(level=this.focus){return this.data.rounds[level-1]??openStar(level);}
    private receive(result:SaveResult<Book>){
        if(result.snapshot){
            this.data=result.snapshot.data;
            this.revision=result.snapshot.revision;
        }
        const ok=['new','loaded','migrated','committed'].includes(result.status);
        this.error=result.issue?.code??(!ok?result.status:this.revision===Number.MAX_SAFE_INTEGER?'revision-limit':'');
        return !this.error;
    }
    retry(){return this.receive(this.store.retry());}
    commit(state:StarState){
        if(this.error||state.level<1||state.level>this.unlocked)return false;
        const at=state.level-1;
        return this.receive(this.store.transact(this.revision,book=>{
            book.focus=state.level;
            book.rounds[at]=state;
            if(state.status==='won')book.best[at]=Math.max(state.score,book.best[at]);
            return {status:'checkpoint',changed:true,state:book};
        }));
    }
}
