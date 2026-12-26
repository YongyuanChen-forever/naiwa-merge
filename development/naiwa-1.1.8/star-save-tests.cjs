'use strict';
// Use the game's storage implementation on a private in-memory port and
// produce actual 18-level records with the previous version's StarBook.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {registerHooks}=require('node:module');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const staged=process.env.STAR_COMPILED==='1';
const assets=resolve(__dirname,staged?require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'temp/naiwa-1.1.8/assets'):'../naiwa-map2-animals/assets');
const src=staged?resolve(assets,'scripts/physics-v2'):__dirname;
const store=pathToFileURL(resolve(assets,'vendor/wechat-minigame-kit/src/store.js')).href;
registerHooks({resolve(id,context,next){
    if(id==='./StarCore')return {shortCircuit:true,url:new URL('./StarCore.ts',context.parentURL).href};
    if(id==='../../vendor/wechat-minigame-kit/src/store.js')return {shortCircuit:true,url:store};
    return next(id,context);
}});
const {StarBook,STAR_NAMESPACE}=require(resolve(src,'StarBook.ts'));
const current=require(resolve(src,'StarCore.ts'));
const {StarBook:OldBook}=require('../naiwa-islands2/StarBook.ts');
const old=require('../naiwa-islands2/StarCore.ts');
const routes=require('./star-routes.json');
const key='naiwa.stars.v1:save';
function memory(){
    let raw;
    return {
        writes:[],fault:'',
        read(k){
            assert.equal(k,key);
            if(this.fault==='read')throw Error('Read failed');
            return raw;
        },
        write(k,text){
            assert.equal(k,key);
            this.writes.push(text);
            if(this.fault==='reject')return false;
            if(this.fault==='throw')throw Error('Write failed');
            raw=text;
            if(this.fault==='uncertain')throw Error('Missing acknowledgment');
            return true;
        },
        saved(){return JSON.parse(raw);},
    };
}
function board(level,n=routes[level-1].length,core=current){
    return routes[level-1].slice(0,n).reduce((s,path)=>core.starStep(s,path).state,core.openStar(level));
}
function legacy(completed){
    const port=memory(),book=new OldBook(port);
    for(let i=1;i<=completed;i++)assert.ok(book.commit(board(i,undefined,old)));
    return {port,book};
}

test('Migrate all 18 old skies and keep prior bests even when a replay was in progress',()=>{
    assert.equal(STAR_NAMESPACE+':save',key);
    assert.deepEqual(old.SKIES,current.SKIES.slice(0,18));
    const {book,port}=legacy(18);
    assert.ok(book.commit(board(8,3,old)));
    const before=port.saved(),migrated=new StarBook(port),after=port.saved();
    assert.equal(before.schemaVersion,1);
    assert.equal(after.schemaVersion,2);
    assert.equal(after.revision,before.revision+1);
    assert.equal(migrated.notice,'');
    assert.deepEqual([migrated.count,migrated.focus,migrated.unlocked],[18,8,19]);
    for(let l=1;l<=18;l++){
        assert.equal(migrated.best(l),book.best(l));
        assert.deepEqual(migrated.board(l),book.board(l));
    }
    for(let l=19;l<=23;l++){
        assert.equal(migrated.best(l),0);
        assert.deepEqual(migrated.board(l),current.openStar(l));
    }
    assert.deepEqual(new StarBook(port).board(),book.board());
    assert.deepEqual(port.saved(),after);
});

test('Migrate a partly played old game, choose 23 first, then return to 1 and 3',()=>{
    const {book,port}=legacy(2);
    assert.ok(book.commit(board(3,2,old)));
    let b=new StarBook(port);
    assert.equal(b.focus,3);
    assert.deepEqual(b.board(),book.board());
    assert.ok(b.commit(board(23,5)));
    assert.ok(b.commit(current.openStar(1)));
    b=new StarBook(port);
    assert.equal(b.focus,1);
    assert.equal(b.best(1),book.best(1));
    assert.deepEqual(b.board(23),board(23,5));
    assert.deepEqual(b.board(3),book.board(3));
    assert.deepEqual([b.count,b.unlocked],[2,3]);
});

test('Any sky can be chosen from a clean save, and strokes survive reload without free clears',()=>{
    const port=memory();
    let b=new StarBook(port);
    assert.equal(b.count,0);
    const order=[23,1,22,2,21,3,20,4,19,...Array.from({length:14},(_,k)=>5+k)];
    for(const [idx,l] of order.entries()){
        let state=b.board(l);
        assert.deepEqual(state,current.openStar(l));
        for(const p of routes[l-1]){
            state=current.starStep(state,p).state;
            assert.ok(b.commit(state));
            b=new StarBook(port);
            assert.equal(b.notice,'');
            assert.equal(b.focus,l);
            assert.deepEqual(b.board(),state);
            const won=state.status==='won';
            assert.equal(b.count,idx+Number(won));
            assert.equal(b.best(l),won?state.score:0);
        }
        if(idx===0)assert.equal(b.unlocked,1);
        if(idx===1)assert.equal(b.unlocked,2);
    }
    assert.deepEqual([b.count,b.unlocked],[23,23]);
    const best=b.best(23);
    assert.ok(b.commit(board(23,1)));
    assert.equal(b.best(23),best);
    assert.equal(b.count,23);
    assert.equal(port.saved().revision,routes.flat().length+1);
    for(const level of [-1,0,24,1.2,NaN])assert.equal(b.commit({...b.board(),level}),false);
    assert.equal(port.saved().revision,routes.flat().length+1);
});

for(const fault of ['reject','throw','uncertain']){
    test('Migration retries the same pending revision on '+fault,()=>{
        const {port}=legacy(1),oldText=port.read(key);
        port.fault=fault;
        const b=new StarBook(port),pending=port.writes.at(-1);
        assert.ok(b.notice);
        assert.equal(b.commit(board(23,1)),false);
        assert.equal(port.read(key),fault==='uncertain'?pending:oldText);
        port.fault='';
        assert.equal(b.retry(),true);
        assert.equal(port.read(key),pending);
        assert.equal(port.saved().revision,2);
        assert.equal(port.writes.length,fault==='uncertain'?2:3);
        assert.deepEqual(new StarBook(port).board(),board(1));
    });
}

test('Bad, inconsistent, foreign and newer saves are never overwritten',()=>{
    const {port}=legacy(1),original=port.saved();
    const valid=new StarBook(port);
    assert.equal(valid.notice,'');
    for(const [snapshot,changes] of [[original,[
        s=>s.data.best.pop(),s=>s.data.focus=4,s=>s.data.rounds[0].seed++,
        s=>s.data.rounds[2]=board(3,1),
    ]],[port.saved(),[
        s=>s.data.rounds.pop(),s=>s.data.focus=24,s=>s.data.rounds[0].history=[],
        s=>s.data.best[20]=5000,s=>s.namespace='other',s=>s.schemaVersion=3,
    ]]]){
        for(const change of changes){
            const bad=structuredClone(snapshot);
            change(bad);
            const text=JSON.stringify(bad);
            port.write(key,text);
            const b=new StarBook(port);
            assert.ok(b.notice);
            assert.equal(b.commit(board(1)),false);
            assert.equal(b.retry(),false);
            assert.equal(port.read(key),text);
        }
    }
});

test('Conflicting windows and transient read failures protect the latest round',()=>{
    const port=memory(),a=new StarBook(port),b=new StarBook(port);
    assert.ok(a.commit(board(23,5)));
    assert.equal(b.commit(board(1,2)),false);
    assert.ok(b.conflict);
    assert.equal(b.retry(),false);
    assert.ok(b.reloadLatest());
    assert.deepEqual(b.board(),a.board());
    port.fault='read';
    const c=new StarBook(port);
    assert.ok(c.notice);
    assert.equal(c.commit(board(2,1)),false);
    port.fault='';
    assert.ok(c.retry());
    assert.deepEqual(c.board(),b.board());
    assert.equal(port.writes.length,1);
});
