'use strict';
// Node 24. Every "platform" in this file is a local substitute. It cannot attest to WeChat UI.
const {test,afterEach}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {createNaiwaShare}=require('../assets/scripts/platform/NaiwaShare.ts');
const saved=globalThis.wx;
afterEach(()=>{if(saved===undefined)delete globalThis.wx;else globalThis.wx=saved;});
function host(platform='ohos',extra={}){
    const friends=new Set(),timelines=new Set(),menu=[],active=[],events=[];
    globalThis.wx={
        getDeviceInfo:()=>({platform}),
        getAppBaseInfo:()=>({version:'8.0.99',SDKVersion:'3.9.8'}),
        getAccountInfoSync:()=>({miniProgram:{envVersion:'trial'}}),
        canIUse:()=>true,
        onShareAppMessage:f=>friends.add(f),offShareAppMessage:f=>friends.delete(f),
        onShareTimeline:f=>timelines.add(f),offShareTimeline:f=>timelines.delete(f),
        showShareMenu:options=>menu.push(options),shareAppMessage:payload=>active.push(payload),...extra
    };
    const sharing=createNaiwaShare((...args)=>events.push(args));
    sharing.register();
    return {menu,active,sharing,friends,timelines,events,friend:()=>[...friends][0]()};
}
test('Harmony callable friend methods survive false and throwing probes without forcing Android-only options',()=>{
    for(const [name,probe] of [['ohos',()=>false],['HarmonyOS',()=>{throw Error('not implemented');}]]){
        const {menu,sharing,friends,timelines,active,events,friend}=host(name,{canIUse:probe});
        assert.equal(sharing.harmony,true);
        assert.equal(friends.size,1);
        assert.equal(timelines.size,0);
        assert.equal(menu.length,1);
        assert.equal(menu[0].withShareTicket,false);
        assert.ok(!('menus' in menu[0]));
        menu[0].success();
        for(let i=0;i<50;i++)sharing.register();
        assert.deepEqual([menu.length,friends.size,active.length,events.length],[1,1,0,0]);
        const payload=friend();
        assert.match(payload.title,/合成奶家军/);
        assert.deepEqual(Object.keys(payload).sort(),['imageUrl','query','title']);
        assert.equal(payload.imageUrl,'naiwa-share-cover.png');
        assert.equal(payload.query,'mgk_ns=naiwa-v35&mgk_v=1');
        assert.deepEqual(events,[['menu']]);
        assert.equal(active.length,0);
        assert.match(sharing.describeDetails(),/好友菜单触发 1 次/);
        assert.match(sharing.describeDetails(),/微信 8.0.99 · 基础库 3.9.8/);
        const callback=[...friends][0];
        sharing.dispose();
        assert.equal(friends.size,0);
        assert.deepEqual(callback(),{});
        assert.equal(sharing.shareToFriend().status,'disposed');
    }
});
test('Harmony failures use minimal fallback and one foreground retry, without duplicate callbacks or identifiers',()=>{
    const {menu,sharing,friends}=host();
    const err={errMsg:'showShareMenu:fail invalid token=secret device=999',errCode:-42};
    menu[0].fail(err);menu[0].fail(err);menu[0].success();
    assert.equal(menu.length,2);
    assert.deepEqual(Object.keys(menu[1]).sort(),['fail','success']);
    menu[1].fail(err);
    const info=sharing.describeDetails();
    assert.match(info,/参数 -42/);
    assert.doesNotMatch(info,/secret|999|token/);
    sharing.register();
    assert.equal(menu.length,3);
    menu[2].fail(err);menu[3].fail(err);
    for(let i=0;i<100;i++)sharing.register();
    assert.deepEqual([menu.length,friends.size],[4,1]);
});
test('Android gets both buttons only when supported and falls back to friend on failure',()=>{
    const {sharing,timelines,menu,friend}=host('android');
    assert.deepEqual(menu[0].menus,['shareAppMessage','shareTimeline']);
    const timeline=[...timelines][0]();
    assert.equal(timeline.imagePreviewUrl,'naiwa-share-cover.png');
    assert.equal(timeline.title,friend().title);
    menu[0].fail('bad options');menu[1].success();sharing.register();
    assert.equal(menu.length,2);
    assert.ok(!menu[1].menus);
    sharing.dispose();
    assert.equal(timelines.size,0);
    for(const failure of [{canIUse:()=>false},{onShareTimeline:()=>{throw Error('unsupported');}}]){
        const {menu}=host('android',failure);
        assert.equal(menu[0].menus,undefined);
    }
});
test('listener and show throw independently, active listener is removed exactly once',()=>{
    let tries=0,calls=0;
    const callbacks=new Set();
    const {sharing,menu}=host('ohos',{
        onShareAppMessage(f){callbacks.add(f);if(!tries++)throw Error('not ready');},
        offShareAppMessage(f){callbacks.delete(f);},
        showShareMenu(opt){if(!calls++)throw Error('fail');opt.success();}
    });
    assert.equal(menu.length,0);
    assert.equal(callbacks.size,0);
    for(let i=0;i<10;i++)sharing.register();
    assert.deepEqual([calls,tries,callbacks.size],[2,2,1]);
    sharing.dispose();assert.equal(callbacks.size,0);
});
test('late menu fail after dispose and stale callbacks cannot reconfigure native menus',()=>{
    const {menu,sharing}=host();
    const t=Date.now;
    try{
        Date.now=()=>t()+5100;
        sharing.register();menu[0].fail();
        assert.equal(menu.length,2);
        sharing.dispose();menu[1].fail();sharing.register();
        assert.equal(menu.length,2);
    }finally{Date.now=t;}
});
test('summary scores stay in explicit share only; no automatic send even on return',()=>{
    const {sharing,active,friend,events}=host('ios');
    assert.equal(sharing.shareSummary('12,305',4).status,'requested');
    assert.equal(active[0].title,'我这局捧腹4次，得分12,305分，你能超过我吗？');
    assert.equal(active[0].imageUrl,'naiwa-share-cover.png');
    assert.ok(!friend().title.includes('12,305'));
    for(let i=0;i<20;i++)sharing.register();
    assert.equal(active.length,1);
    assert.deepEqual(events,[['button','封面'],['requested','封面'],['menu']]);
    assert.ok(!sharing.describeDetails().includes('已分享'));
    assert.equal(host('ohos',{shareAppMessage:undefined}).sharing.shareToFriend().status,'unsupported');
    assert.equal(host('ohos',{shareAppMessage(){throw Error('cancel');}}).sharing.shareToFriend().status,'failed');
});
test('late wx bridge can register and a receiving launch only recognizes the namespace',()=>{
    delete globalThis.wx;
    const share=createNaiwaShare(()=>{});
    assert.equal(share.register().friend,false);
    const {friend}=host('ios');
    let query=friend().query;
    globalThis.wx.getLaunchOptionsSync=()=>({query,referrerInfo:{extraData:'private'}});
    assert.ok(share.register().friend);
    assert.deepEqual(share.getLaunchInvite(),{namespace:'naiwa-v35',protocolVersion:1,data:{}});
    assert.match(share.describeDetails(),/匹配入口 是/);
    assert.doesNotMatch(share.describeDetails(),/private/);
    query='mgk_ns=wrong&mgk_v=1';
    assert.equal(share.getLaunchInvite(),null);
});
test('native API absent or disabled diagnostics remains safe and silent',()=>{
    globalThis.wx={};
    const share=createNaiwaShare();
    assert.deepEqual(share.register(),{friend:false,timeline:false,favorites:false});
    assert.equal(share.describeDetails(),'');
    assert.equal(share.shareSummary('0',0).status,'unsupported');
    share.shareDirectForReview();
    share.dispose();
});
test('share module provenance, cover dimensions and optional exported artifacts',()=>{
    const vendor=path.resolve(__dirname,'../assets/vendor/wechat-minigame-kit');
    const provenance=JSON.parse(fs.readFileSync(path.join(vendor,'kit-provenance.json'),'utf8'));
    for(const file of provenance.files.filter(f=>f.file.startsWith('src/share.'))){
        const bytes=fs.readFileSync(path.join(vendor,file.file));
        assert.equal(file.sha256,crypto.createHash('sha256').update(bytes).digest('hex'));
        assert.equal(file.bytes,bytes.length);
    }
    const png=fs.readFileSync(path.resolve(__dirname,'naiwa-share-cover.png'));
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[500,400]);
    for(const dir of (process.env.NAIWA_SHARE_BUILDS||'').split(path.delimiter).filter(Boolean)){
        assert.ok(png.equals(fs.readFileSync(path.join(dir,'naiwa-share-cover.png'))));
        if(!fs.existsSync(path.join(dir,'game.js')))continue;
        const files=fs.readdirSync(dir,{recursive:true}).filter(f=>f.endsWith('.js'));
        const scripts=files.map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n');
        assert.doesNotMatch(scripts,/\bhideShareMenu\s*\(/);
        for(const name of ['naiwa-share-cover.png','naiwa-v35','onShareAppMessage','showShareMenu'])
            assert.ok(scripts.includes(name),name);
    }
});
