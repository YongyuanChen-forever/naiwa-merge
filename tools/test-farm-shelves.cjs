'use strict';
// Node 24. Load the actual menu/hit-registration code against an in-memory
// content extension. This checks layout callbacks, not pixels or Cocos touch.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks, stripTypeScriptTypes } = require('node:module');
const { resolve } = require('node:path');
const { readFileSync } = require('node:fs');
const { fileURLToPath } = require('node:url');

const source = resolve(__dirname, '../assets/scripts/physics-v2');
// Preserve the 1.1.16 six/four fixture and exercise its original 12/8 shelves.
const fixture=process.env.NAIWA_SHELF_CASE;
const future=fixture==='future';
const extended = future?[
    'for (const base of CROP_CONFIG.slice(0,2)) CROP_CONFIG.push({...base,slot:CROP_CONFIG.length,',
    '  id:"future-"+base.id,name:"新"+base.name,level:9,starter:0});',
    'for (const base of ANIMAL_CONFIG.slice(0,1)) ANIMAL_CONFIG.push({...base,slot:ANIMAL_CONFIG.length,',
    '  id:"future-"+base.id,name:"新"+base.name,zone:2,feedId:"future-"+base.feedId,',
    '  productId:"future-"+base.productId,level:9});',
].join('\n'):fixture==='old'?'CROP_CONFIG.splice(8);ANIMAL_CONFIG.splice(6);':
    fixture==='legacy'?'CROP_CONFIG.splice(6);ANIMAL_CONFIG.splice(4);':'';
registerHooks({
    resolve(id, context, next) {
        if (id === 'cc') return { shortCircuit: true, url: 'mock:cc' };
        if (/^\.\/Farm\w+$|^\.\.\/render\/UIPrimitives$/.test(id))
            return { shortCircuit: true, url: new URL(id + '.ts', context.parentURL).href };
        return next(id, context);
    },
    load(url, context, next) {
        if (url === 'mock:cc') return {
            shortCircuit: true, format: 'module',
            source: 'export class Color {static fromHEX(c){return c}};' +
                'export const Graphics=0,Label=0,Layers=0,Node=0,Rect=0,Size=0,_decorator={},Sprite=class {},SpriteFrame=0,' +
                'Texture2D=0,UITransform=0,isValid=0,assetManager=0,screen={},view={};'
        };
        // Cocos compiles the decorated lane shader in the Web build. It is
        // never mounted while exercising these in-memory menu callbacks.
        if (url.endsWith('/FarmLane.ts')) return {shortCircuit:true,format:'module',source:'export function mountLane(){}'};
        if (!url.endsWith('.ts')) return next(url, context);
        let text = readFileSync(fileURLToPath(url), 'utf8');
        // Node's type stripper doesn't lower native Cocos decorators.
        if (url.endsWith('/FarmLawn.ts')) text=text.replace("@_decorator.ccclass('ValleyLawn')",'');
        if (url.endsWith('/FarmPasture.ts')) text=text.replace("@_decorator.ccclass('FarmSalute')",'');
        if (url.endsWith('/FarmCatalog.ts')) text = text.replace('export const CROPS=indexed',extended+'\nexport const CROPS=indexed');
        if (future && url.endsWith('/FarmSupply.ts')) text = text.replace('const prices=',"residents['future-hen']=['small',1];\nconst prices=");
        return { shortCircuit: true, format: 'module', source: stripTypeScriptTypes(text,{ mode:'transform' }) };
    },
});
const current = name => require(resolve(source, 'Farm'+name+'.ts'));
const { makeFarm, CROPS, LIVESTOCK, act, validRanch, dayOf } = current('Core');
const { FarmMarket } = current('Market'), { FarmPanels } = current('Panels');
const { FarmRanch } = current('Ranch'), { BarnCamera, pens } = current('Pasture');
const { Walker } = current('Grazing');
const dual=pens.some((p,i)=>LIVESTOCK[i].id==='bee'&&p.speed===0&&p.placed);
const { taskBoard } = current('Tasks');
const now = Date.UTC(2026,1,1,5);
function scene() {
    const me = makeFarm(now), rectangles = new Map(), labels = [];
    me.level = 15;Object.assign(me.houses,{small:4,large:4,grass:6});
    me.stock.fill(7);
    me.seeds.fill(2);
    me.ranch = {version:2,revision:180,at:now,collected:65,
        pens:LIVESTOCK.map(() => ({owned:true,readyAt:0,stock:1}))};
    assert.ok(validRanch(me));
    const g = new Proxy({}, {get:() => () => {}});
    const ui = {
        me,now,seed:0,pressed:'',g,box(){},face(){},tip(msg){this.tipText=msg;},
        word(s){labels.push(s);}, modal(){rectangles.clear();},
        area(id,x,y,w,h,run) {
            assert.ok(!rectangles.has(id), 'Duplicate button '+id);
            assert.ok(Math.abs(x)+w/2<=195 && Math.abs(y)+h/2<=370, 'Clipped button '+id);
            for (const rect of rectangles.values()) {
                // Moving actor bodies and bubbles share the meadow. Their
                // priority and projections are tested independently below.
                if([id,rect.id].some(key=>/^ranch-(pen|bubble)-|^barn-blank/.test(key)))continue;
                assert.ok(Math.abs(rect.x-x)>=(rect.w+w)/2 || Math.abs(rect.y-y)>=(rect.h+h)/2,
                    'Overlapping buttons '+rect.id+' and '+id);
            }
            rectangles.set(id,{id,x,y,w,h,run});
        },
        button(label,x,y,w,run,color,h,size,icon,id) {
            labels.push(label);
            ui.area(id,x,y,w,h,run);
        },
        play(a){act(me,a,now);return true;},
        choose(crop,slot){this.selected={crop,slot};},
        findProduct(i){this.target=i;},
        change(page){ui.page=page;},
        levels(){ui.modalShown=true;},
        ranchLocked(){ui.lock=true;},
    };
    function draw(render) {
        labels.length=0;rectangles.clear();render();
    }
    function press(id) {
        const b=rectangles.get(id);
        assert.ok(b,'No button '+id);
        b.run();
        return b;
    }
    const ranch=Object.assign(Object.create(FarmRanch.prototype),{
        targets:new Map(),shopPage:0,focusSlot:-1,selected:-1,
        scene:{camera:new BarnCamera(),ready:true,portrait(){},show(){},stopFlights(){},stop(){},preview(){},builtRoom(){},feed(){},
            hitCenter:i=>pens[i],bounds(i){const {x,y,w}=pens[i];return {x,y:y+30,w,bx:x,by:y+73,visible:true};}},
    });
    return {ui,ranch,me,draw,press,rectangles,labels};
}

if(fixture){
    test('real crops and livestock, grouped browsing '+fixture,()=>{
        const {ui,me,draw,press,rectangles,ranch}=scene();
        assert.deepEqual([CROPS.length,LIVESTOCK.length],future?[14,9]:fixture==='old'?[8,6]:fixture==='legacy'?[6,4]:[12,8]);
        const before=structuredClone(me),market=new FarmMarket(),stock=new FarmPanels();
        const last=CROPS.length-1, shelf=Math.floor(last/6);
        const shop=()=>draw(()=>market.shop(ui));
        shop();
        for(let i=1;i<=shelf;i++){press('market-page-'+i);shop();}
        const [a,b]=[last-1,last].map(i=>rectangles.get('market-crop-'+i));
        if(CROPS.length%6)assert.equal(a.x,-b.x);else assert.equal(a.x,0);
        assert.ok(a.w>100&&b.h>100);
        press('market-crop-'+last);draw(()=>market.drawer(ui));press('market-cancel');
        market.pick(1,last);draw(()=>market.drawer(ui));press('seed-pick-'+last);
        assert.deepEqual(ui.selected,{crop:last,slot:1});
        const browse=()=>draw(()=>stock.stock(ui));
        browse();
        for(let i=0;i<shelf;i++){press('stock-next');browse();}
        press('stock-crop-'+last);draw(()=>stock.drawer(ui));press('panel-cancel');
        browse();press('stock-products');browse();
        for(const i of LIVESTOCK.map(a=>a.slot)){
            if(i===8){press('stock-herd-next');browse();}
            press('stock-product-'+i);draw(()=>stock.drawer(ui));press('panel-cancel');browse();
        }
        draw(()=>ranch.draw(ui));
        for(const slot of LIVESTOCK.map(a=>a.slot))assert.equal(rectangles.has('ranch-pen-'+slot),slot<8&&(dual||LIVESTOCK[slot].id!=='bee'));
        const herd=LIVESTOCK.length-1;
        ranch.focus(herd);draw(()=>market.shop(ui,ranch));press('market-animal-'+herd);
        assert.equal(ui.target,herd);
        const view={herd:true,animal:0},tasks=()=>draw(()=>taskBoard(ui,()=>{},()=>{},view));
        tasks();
        for(let i=0;i<Math.floor(herd/(LIVESTOCK.length>4?3:4));i++){press('task-next-group');tasks();}
        press('task-animal-'+herd);assert.equal(view.animal,herd);
        press(LIVESTOCK.length>4?'task-next-group':'task-animal-0');assert.equal(view.animal,0);
        assert.deepEqual(me,before);
    });
}else{
for(const fixture of ['legacy','old','current','future'])test('independent '+fixture+' shelf fixture',()=>{
    const env={...process.env,NAIWA_SHELF_CASE:fixture};
    delete env.NODE_TEST_CONTEXT;
    const r=require('node:child_process').spawnSync(process.execPath,[__filename],{env,encoding:'utf8'});
    assert.equal(r.status,0,r.stderr+r.stdout);
});
test('seed shop and planting drawer keep six full-size packets per page',()=>{
    const {ui,me,draw,press,rectangles}=scene(), market=new FarmMarket();
    const shop=()=>draw(()=>market.shop(ui));
    const drawer=()=>draw(()=>market.drawer(ui));
    const before=structuredClone(me);
    shop();
    assert.equal(CROPS.length,12);
    const size=rectangles.get('market-crop-0').h;
    assert.ok(!rectangles.has('market-crop-6'));
    press('market-page-1');shop();
    assert.equal(rectangles.get('market-crop-6').h,size);
    assert.ok(!rectangles.has('market-crop-0'));
    press('market-crop-11');drawer();press('market-cancel');
    assert.deepEqual(me,before);
    market.pick(3,11);drawer();
    press('picker-page-0');drawer();
    press('picker-page-1');drawer();
    press('seed-pick-11');
    assert.deepEqual(ui.selected,{crop:11,slot:3});
    assert.deepEqual(me,before);
    me.level=8;
    shop();press('market-crop-10');
    assert.match(ui.tipText,/12 级/);
    assert.ok(!market.open);
});

test('warehouse covers every basket and zone, including the total-value confirmation',()=>{
    const {ui,me,draw,press,rectangles,labels}=scene(), stock=new FarmPanels();
    const browse=()=>draw(()=>stock.stock(ui));
    const detail=()=>draw(()=>stock.drawer(ui));
    const before=structuredClone(me);
    browse();press('stock-next');browse();
    assert.ok(!rectangles.has('stock-crop-0'));
    press('stock-crop-11');detail();press('panel-cancel');
    browse();press('stock-products');browse();
    for(const i of LIVESTOCK.map(a=>a.slot)){
        const entry=press('stock-product-'+i);detail();
        for(const name of ['product-sell','product-less','product-more','product-max']){
            const b=rectangles.get(name);
            if(b)assert.ok(Math.abs(b.y-entry.y)>(b.h+entry.h)/2,name+' clear of slot '+i);
        }
        press('panel-cancel');browse();
    }
    press('stock-fruit');browse();
    assert.ok(!rectangles.has('stock-all'));
    press('stock-extra');detail();
    press('sale-next');detail();
    assert.ok(labels.some(s=>s.includes(CROPS[11].name)));
    press('panel-cancel');assert.deepEqual(me,before);
    browse();press('stock-extra');detail();press('stock-confirm');
    assert.equal(me.stock[11],0);
    assert.equal(me.stock[0],3,'order reserve');
    assert.equal(me.ranch.pens[7].stock,1,'only the crops were sold');
});

test('new pasture keeps full-size animals, product hit targets, and matching task slots',()=>{
    const {ui,me,ranch,draw,press,rectangles}=scene();
    assert.ok(!rectangles.has('pasture-page-1'));
    assert.equal(LIVESTOCK.length,8);
    const field=()=>draw(()=>ranch.draw(ui)),shop=()=>draw(()=>ranch.market(ui));
    field();
    const width=rectangles.get('ranch-pen-0').w;
    assert.ok(rectangles.has('ranch-pen-0'));
    assert.ok(rectangles.get('ranch-pen-4').w>=58&&width>=58);
    assert.ok(rectangles.get('ranch-bubble-4').w>=44);
    assert.ok(rectangles.has('ranch-pen-7')&&!rectangles.has('ranch-product-7'));
    ranch.focus(7);shop();press('market-animal-7');
    assert.equal(ui.target,7);
    ranch.overview();field();press('ranch-pen-7');
    assert.equal(ranch.offer.i,7);assert.equal(ranch.offer.kind,'feedAnimal');
    const view={herd:true,animal:0};
    const tasks=()=>draw(()=>taskBoard(ui,()=>{},()=>{},view));
    tasks();press('task-next-group');tasks();press('task-next-group');tasks();
    press('task-animal-7');assert.equal(view.animal,7);
    assert.equal(me.stock[7],7);
});

test('locked ranch preview offers a planting shortcut, never a purchase or feeding',()=>{
    const {ui,me,ranch,draw,press,rectangles}=scene();
    delete me.ranch;
    me.tasks={version:1,id:8,count:2,done:1,claimed:0,day:dayOf(now),gems:0};
    const before=structuredClone(me);
    for(const show of [()=>ranch.draw(ui),()=>ranch.market(ui)]){
        draw(show);
        assert.deepEqual(Array.from(rectangles.keys()),['ranch-locked']);
        press('ranch-locked');assert.equal(ui.lock,true);
        assert.deepEqual(me,before);
    }
    me.tasks.count=3;
    draw(()=>ranch.draw(ui));
    assert.ok(!rectangles.has('ranch-pen-0'),'no unowned portraits on the lawn');
    press('barn-shop');draw(()=>ranch.market(ui));
    const trigger=press('market-animal-0');
    draw(()=>ranch.drawer(ui));
    const confirm=rectangles.get('ranch-confirm');
    assert.ok(Math.abs(trigger.y-confirm.y)>(trigger.h+confirm.h)/2);
    press('ranch-cancel');assert.equal(me.ranch,undefined);
});

test('both barn signs quote one stage, keep adoption separate and select the correct market page',()=>{
    const {ui,me,ranch,draw,press,rectangles,labels}=scene();
    const rabbit=LIVESTOCK.find(a=>a.id==='angora-rabbit');
    Object.assign(me.houses,{small:2,large:3,grass:4});
    for(const i of [4,6,7])me.ranch.pens[i]={owned:false,stock:0,readyAt:0};
    me.coins=100;
    const field=()=>draw(()=>ranch.draw(ui));
    field();press('barn-small');field();
    assert.ok(labels.includes('扩建 100')&&labels.includes('长毛兔另付 225'));
    assert.ok(labels.some(s=>s.includes('领养还差 225')));
    const build=press('build-confirm');build.run();
    assert.deepEqual([me.houses.small,me.houses.large,me.coins,me.ranch.pens[rabbit.slot].owned],[3,3,0,false]);
    field();press('build-shop');draw(()=>ranch.market(ui));
    press('market-animal-'+rabbit.slot);draw(()=>ranch.drawer(ui));
    assert.ok(rectangles.has('ranch-warehouse')&&!rectangles.has('ranch-confirm'));
    press('ranch-cancel');assert.equal(me.coins,0);
});

test('grass and crop toggles are previews, and a second callback cannot spend a ration',()=>{
    const {ui,me,ranch,draw,press,rectangles}=scene();
    const field=()=>draw(()=>ranch.draw(ui)),drawer=()=>draw(()=>ranch.drawer(ui));
    const before=structuredClone(me);
    field();press('barn-grass');field();press('ranch-pen-3');drawer();
    assert.equal(ranch.offer.action.ration,'grass');
    press('ranch-crop');drawer();assert.equal(ranch.offer.action.ration,'crop');
    press('ranch-cancel');assert.deepEqual(me,before);
    field();press('ranch-bubble-3');drawer();
    const feed=press('ranch-confirm');feed.run();
    assert.equal(me.houses.grass,before.houses.grass-1);
    assert.deepEqual(me.stock,before.stock);
    assert.equal(me.ranch.pens[3].readyAt,now+LIVESTOCK[3].time*1000);
    field();assert.ok(!rectangles.has('ranch-bubble-3'));
});

test('projected feet determine foreground hits, with product bubbles above bodies',()=>{
    const {ui,ranch,draw}=scene();draw(()=>ranch.draw(ui));
    const bodies=[0,1].map(i=>({id:'ranch-pen-'+i,x:24,y:34,w:70,h:70}));
    const center={x:24,y:34};
    const front=dual?1:0;
    assert.ok(pens[front].y<pens[1-front].y);
    assert.equal(ranch.hit(center,bodies).id,'ranch-pen-'+front);
    assert.equal(ranch.hit(center,[...bodies].reverse()).id,'ranch-pen-'+front);
    assert.equal(ranch.hit(center,[...bodies,{...bodies[0],id:'ranch-bubble-0'}]).id,'ranch-bubble-0');
    ranch.focus(1);ranch.startPan(center);
    assert.equal(ranch.movePan({x:25,y:33}),false);
    assert.equal(ranch.movePan({x:61,y:35}),true);
    assert.equal(ranch.movePan(center),true);
});

test('open meadow visits a shared patch, the duck swims and a pause cannot move the target',()=>{
    const animals=pens.map((_,i)=>new Walker(i));animals.forEach(a=>a.owned=true);
    const tracks=animals.map(()=>[]),visits=new Set();
    for(let k=0;k<1800;k++){
        for(const w of animals){
            w.tick(1/60,animals);
            tracks[w.slot].push([w.x,w.y]);
            if(dual){
                if(w.x===25&&w.y===-27)visits.add(w.slot);
                if(w.slot!==2)assert.ok(w.x>=-41||w.y>=-61||w.y<=-168,'land animal in pond');
            }else if(pens[w.slot].placed){
                if(Math.hypot(w.x-25,w.y+49)<34)visits.add(w.slot);
                if(w.slot!==2)assert.ok(w.x>=-61||w.y<=17,'land animal in pond');
                assert.ok(w.x<=87||w.y<=29,'animal in hay');
            }
        }
    }
    assert.ok(visits.size>=2);
    tracks.forEach((pts,i)=>{
        const dx=pts.map(p=>p[0]),dy=pts.map(p=>p[1]);
        const range=Math.max(...dx)-Math.min(...dx)+Math.max(...dy)-Math.min(...dy);
        if(i===6)assert.equal(range,0);else assert.ok(range>70,LIVESTOCK[i].name);
    });
    assert.ok(tracks[2].some(([x,y])=>dual?y===-117&&x===-94:y===48&&x===-113));
    const target=animals[3],at=[target.x,target.y];
    target.hold=2;
    for(let i=0;i<119;i++)target.tick(1/60,animals);
    assert.deepEqual([target.x,target.y],at);
    target.graze();let fed=false;
    for(let i=0;i<600;i++){for(const a of animals)a.tick(1/60,animals);if(target.bite&&!target.grazing)fed=true;}
    assert.ok(fed);
});
}
