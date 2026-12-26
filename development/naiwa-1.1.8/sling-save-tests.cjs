'use strict';
// Node 24. Use the real vendor store and the actual 1.1.2 writer with a
// private storage port. SLING_COMPILED=1 also checks Creator's staged copy.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {registerHooks,stripTypeScriptTypes}=require('node:module');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const staged=process.env.SLING_COMPILED==='1';
const assets=resolve(__dirname,staged?require('node:path').resolve(process.env.NAIWA_UX_WORK||require('node:path').resolve(__dirname,'../..'),'temp/naiwa-1.1.8/assets'):'../naiwa-map2-animals/assets');
const src=staged?resolve(assets,'scripts/physics-v2'):__dirname;
const store=pathToFileURL(resolve(assets,'vendor/wechat-minigame-kit/src/store.js')).href;
registerHooks({
    resolve(id,context,next){
        if(id==='../../vendor/wechat-minigame-kit/src/store.js')return {shortCircuit:true,url:store};
        if(id==='./CueCore'||id==='./CueSpin')return {shortCircuit:true,url:new URL(id+'.ts',context.parentURL).href};
        return next(id,context);
    },
    load(url,context,next){
        // Node's default strip-only mode cannot handle constructor parameter properties.
        if(url.endsWith('/CueBook.ts')||url.endsWith('/SlingBook.ts')){
            const source=stripTypeScriptTypes(readFileSync(new URL(url),'utf8'),{mode:'transform'});
            return {shortCircuit:true,format:'module',source};
        }
        return next(url,context);
    },
});
const {CueBook}=require('../naiwa-1.1.2/CueBook.ts');
const oldTotal=require('../naiwa-1.1.2/SlingCore.ts').COURSES.length;
const {SlingBook}=require(resolve(src,'SlingBook.ts'));
const total=require(resolve(src,'SlingCore.ts')).COURSES.length;
const namespace='naiwa.sling.v1',key=namespace+':save';
const open=port=>new SlingBook(port,total);
const cleared=book=>book.won.flatMap((done,i)=>done?[i+1]:[]);
function memory(raw){
    return {
        raw, fault:'', writes:[],
        read(k){
            assert.equal(k,key);
            if(this.fault==='read')throw Error('Read failed');
            return this.raw;
        },
        write(k,text){
            assert.equal(k,key);
            this.writes.push(text);
            if(this.fault==='reject')return false;
            if(this.fault==='throw')throw Error('Write failed');
            this.raw=text;
            if(this.fault==='uncertain')throw Error('Acknowledgment lost');
            return true;
        },
        saved(){return JSON.parse(this.raw);},
    };
}
function legacy(n,replay){
    const port=memory(),book=new CueBook(port,oldTotal,namespace);
    for(let l=1;l<=n;l++)assert.ok(book.change(l,true));
    if(replay)assert.ok(book.change(replay,false));
    return port;
}

test('1.1.2 migration carries forward partial progress, completed maps and selected replays exactly once',()=>{
    assert.deepEqual([oldTotal,total],[18,23]);
    for(const [n,replay,next] of [[1,0,2],[9,2,2],[17,0,18],[18,0,19],[18,4,4]]){
        const port=legacy(n,replay),before=port.saved(),book=open(port),after=port.saved();
        assert.equal(book.notice,false);
        assert.deepEqual([before.schemaVersion,after.schemaVersion,after.revision],[1,2,before.revision+1]);
        assert.equal(book.next,next);
        assert.deepEqual(book.won,Array.from({length:total},(_,i)=>i<n));
        assert.deepEqual(open(port).won,book.won);
        assert.deepEqual(port.saved(),after);
    }
});

test('Any level can be selected, restarted and replayed without fabricating earlier wins or erasing cleared tiles',()=>{
    const port=memory();
    let b=open(port);
    assert.deepEqual([b.next,cleared(b),port.writes.length],[1,[],0]);
    const order=[23,1,21,6,...Array.from({length:total},(_,i)=>i+1).filter(l=>![23,1,21,6].includes(l))];
    const wins=[];
    for(const level of order){
        assert.ok(b.change(level,false));
        b=open(port);
        assert.equal(b.next,level);
        const before=port.raw;
        assert.ok(b.change(level,false));
        assert.equal(port.raw,before);
        assert.deepEqual(cleared(b),wins);
        assert.ok(b.change(level,true));
        wins.push(level);wins.sort((a,b)=>a-b);
        const won=port.raw;
        assert.ok(b.change(level,true));
        assert.equal(port.raw,won);
        b=open(port);
        assert.equal(b.next,Math.min(level+1,total));
        assert.deepEqual(cleared(b),wins);
    }
    assert.ok(b.change(2,false));
    b.won.fill(false);
    assert.deepEqual([b.next,cleared(open(port)).length],[2,total]);
    const saved=port.raw;
    for(const level of [-1,0,24,1.2,Infinity,NaN,'2'])assert.equal(b.change(level,true),false);
    assert.equal(port.raw,saved);
});

for(const kind of ['migration','win'])for(const fault of ['reject','throw','uncertain']){
    test(kind+' retries one pending revision after '+fault,()=>{
        const port=legacy(3);
        if(kind==='win')assert.ok(open(port).change(22,false));
        const original=port.raw,revision=port.saved().revision;
        port.fault=fault;
        const b=open(port);
        if(kind==='win')assert.equal(b.change(22,true),false);
        const pending=port.writes.at(-1),count=port.writes.length;
        assert.ok(b.notice);
        assert.equal(b.change(20,true),false);
        assert.equal(port.raw,fault==='uncertain'?pending:original);
        port.fault='';
        assert.ok(b.retry());
        assert.equal(port.raw,pending);
        assert.equal(port.writes.length,count+Number(fault!=='uncertain'));
        assert.equal(port.saved().revision,revision+1);
        const saved=open(port);
        assert.deepEqual(cleared(saved),kind==='migration'?[1,2,3]:[1,2,3,22]);
        assert.equal(saved.next,kind==='migration'?4:23);
    });
}

test('Conflicting windows preserve the latest write and read failures do not reset progress',()=>{
    const port=memory(),a=open(port),b=open(port);
    assert.ok(a.change(18,true));
    assert.equal(b.change(13,true),false);
    assert.ok(b.conflict);
    assert.equal(b.retry(),false);
    assert.ok(b.reloadLatest());
    assert.deepEqual(cleared(b),[18]);
    port.fault='read';
    const c=open(port);
    assert.ok(c.notice);
    assert.equal(c.change(1,true),false);
    port.fault='';
    assert.ok(c.retry());
    assert.equal(c.next,19);
    assert.deepEqual(c.won,a.won);
    assert.equal(port.writes.length,1);
});

test('Invalid legacy, foreign, corrupt, future and exhausted saves remain untouched',()=>{
    const port=legacy(4),old=port.saved();
    assert.ok(open(port).change(23,true));
    const current=port.saved();
    const invalid=['{broken',JSON.stringify({...current,namespace:'naiwa.cue.v1'}),
        JSON.stringify({...current,schemaVersion:3}),JSON.stringify({...current,revision:Number.MAX_SAFE_INTEGER})];
    for(const patch of [{next:6},{cleared:19},{cleared:-1},{next:1.2}])
        invalid.push(JSON.stringify({...old,data:{...old.data,...patch}}));
    for(const patch of [{next:0},{next:24},{won:current.data.won.slice(0,18)},{won:Array(total).fill(1)}])
        invalid.push(JSON.stringify({...current,data:{...current.data,...patch}}));
    for(const text of invalid){
        const p=memory(text),b=open(p);
        assert.ok(b.notice);
        assert.equal(b.change(1,true),false);
        assert.equal(b.retry(),false);
        assert.equal(p.raw,text);
        assert.equal(p.writes.length,0);
    }
});
