'use strict';
// Node 24 + Playwright. Uses the actual 1.1.17 rule modules, then a Web export
// with isolated Chrome contexts. No player files, OS input or remote requests.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {load,memory,valid,versions,BACK}=require('./test-farm-compat.cjs');
const {serve,exercise,epoch,key}=require('./test-farm-touch.cjs');

async function makeLegacy(){
    const old=await load(17);
    const goat=old.LIVESTOCK.find(a=>a.id==='goat'),slot=goat.slot;
    assert.deepEqual([slot,goat.cost,goat.sell],[5,340,48]);
    const production=goat.time*1000;
    let now=epoch-121000-2*production;
    const data=new old.FarmBook(memory(),now).data;
    const f=data.self;
    f.level=7;f.coins=900;f.picked=48;f.stock[goat.feed]=3;
    f.ranch={version:2,at:now,collected:24,revision:56,
        pens:Array.from({length:4},()=>({owned:true,readyAt:0,stock:0}))};
    const p=memory(JSON.stringify({formatVersion:1,namespace:'naiwa.garden.local',schemaVersion:1,
        revision:7,appliedKeys:['order:7'],data}));
    const book=new old.FarmBook(p,now);
    const act=(type,details={})=>{
        const before=JSON.parse(p.raw).revision;
        const msg=book.play({type,slot,quote:old.ranchQuote(valid(book),slot,now),...details},now);
        assert.equal(JSON.parse(p.raw).revision,before+1,msg);
    };
    book.refresh(now);
    act('adopt',{cost:goat.cost});
    for(let cycle=0;cycle<2;cycle++){
        act('feedAnimal',{qty:1});
        now+=production;
        act('collectAnimal');
    }
    book.refresh(now);
    act('feedAnimal',{qty:1});
    const saved=valid(new old.FarmBook(p,now));
    const pen=saved.ranch.pens[slot];
    assert.deepEqual([saved.coins,saved.stock.length,saved.barn,saved.stock[goat.feed]],[560,8,undefined,0]);
    assert.deepEqual(pen,{owned:true,readyAt:now+production,stock:2});
    assert.ok(pen.readyAt>epoch);
    return {raw:p.raw,saved,pen,slot};
}

async function main(){
    const root=fs.realpathSync(process.argv[2]);
    assert.ok(fs.existsSync(path.join(root,'index.html')));
    const {chromium}=require(process.env.V2_PLAYWRIGHT);
    const {raw,saved,pen,slot}=await makeLegacy();
    const {server,origin}=await serve(root);
    let browser,finalText,restarted=false;
    const report={source:versions[17],build:path.basename(root),clock:'injected',rows:[]};
    function verify(stage,f,amount,balance,readyAt){
        const goat=f.ranch.pens[slot];
        assert.deepEqual([f.coins,goat.owned,goat.stock,goat.readyAt],[balance,true,amount,readyAt]);
        assert.deepEqual(f.ranch.pens.slice(0,slot),saved.ranch.pens.slice(0,slot));
        report.rows.push({stage,coins:balance,milk:amount,readyAt,revision:f.ranch.revision});
    }
    verify('source',saved,2,560,pen.readyAt);
    try{
        browser=await chromium.launch({executablePath:process.env.V2_CHROME,headless:true,args:['--mute-audio']});
        report.browser=browser.version();
        await exercise(browser,origin,390,844,raw,async function legacyGoat({page,read,hit,drag,capture,button}){
            assert.equal(await page.evaluate(k=>localStorage.getItem(k),BACK),raw);
            const entered=await read();
            assert.equal(entered.houses.large,3);
            assert.deepEqual(entered.ranch,saved.ranch);
            verify('entered',entered,2,560,pen.readyAt);
            await drag([144,-255]);
            await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.scene.ready);
            const ids=await page.evaluate(()=>farm().buttons.map(b=>b.id));
            assert.ok(!ids.some(id=>id.startsWith('ranch-zone-')));
            assert.deepEqual(ids.filter(id=>id.startsWith('ranch-pen-')).sort(),
                saved.ranch.pens.flatMap((p,i)=>p.owned?['ranch-pen-'+i]:[]).sort(),'only residents have outdoor actions');
            await capture('01-working');
            await hit('ranch-pen-'+slot);
            assert.deepEqual(await read(),entered,'pending milk cannot be collected early');
            await page.evaluate(t=>advance(t-Date.now()),pen.readyAt+1000);
            await hit('tab2');await hit('stock-products');await hit('stock-barn');
            await capture('02-ready');
            await hit('ranch-pen-'+slot);
            const collected=await read();
            verify('collected',collected,3,560,0);
            assert.equal(collected.ranch.collected,saved.ranch.collected+1);
            await hit('tab2');
            await hit('stock-products');
            await capture('03-warehouse');
            await hit('stock-product-'+slot);
            await hit('product-less');await hit('product-less');
            assert.equal(await page.evaluate(()=>farm().panels.sheet.qty),1);
            await hit('product-more');
            await button('product-sell');
            assert.equal(await page.evaluate(()=>farm().panels.sheet.qty),2);
            assert.deepEqual(await read(),collected);
            await capture('04-sell-two');
            await hit('product-sell');
            const sold=await read();
            verify('sold',sold,1,656,0);
            assert.equal(sold.ranch.revision,saved.ranch.revision+2);
            assert.equal(sold.ranch.collected,collected.ranch.collected);
            await capture('05-after-sale');
            finalText=await page.evaluate(k=>localStorage.getItem(k),key);
            assert.deepEqual(JSON.parse(finalText).data.self,sold);
            assert.equal(await page.evaluate(k=>localStorage.getItem(k),BACK),raw);
        });
        assert.ok(finalText,'legacyGoat was skipped, unset FARM_CASES');
        await exercise(browser,origin,390,844,finalText,async function legacyGoatRestart({read,hit,capture}){
            const reloaded=await read();
            assert.deepEqual(reloaded,JSON.parse(finalText).data.self);
            verify('restarted',reloaded,1,656,0);
            await hit('tab2');await hit('stock-products');
            await capture('06-restarted');
            restarted=true;
        },undefined,pen.readyAt+30000);
        assert.ok(restarted);
        console.table(report.rows);
        if(process.env.FARM_SHOTS)fs.writeFileSync(path.join(process.env.FARM_SHOTS,'legacy-goat.json'),JSON.stringify(report,null,2)+'\n');
    }finally{
        server.close();await browser?.close();
    }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
